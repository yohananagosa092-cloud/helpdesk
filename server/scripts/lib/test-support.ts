// תשתית משותפת לבדיקות מבודדות (מתכון T02).
// עוצרת לפני כל שינוי אם היעד אינו helpdesk_test בפורט 55433, מכינה את המסד,
// מפעילה שרת API, worker ולקוח נפרדים בפורטים של הבדיקות, וסוגרת רק תהליכים שהיא פתחה.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { createWriteStream, mkdirSync } from 'node:fs'
import net from 'node:net'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import { config, parse } from 'dotenv'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../../generated/prisma/client.js'
import { ensureStaffAccount } from '../../src/services/accounts.js'

// טוען את .env הראשי (בלי לדרוס משתנים שכבר הוגדרו בתהליך)
config({ path: resolve(import.meta.dirname, '../../../.env'), quiet: true })

// כתובת מסד הפיתוח כפי שהיא כתובה ב-.env. נקראת מהקובץ ולא מהתהליך,
// כי בתוך תהליכי הבדיקה DATABASE_URL כבר מצביע על מסד הבדיקות
const DEV_DATABASE_URL = parse(readFileSync(resolve(import.meta.dirname, '../../../.env'))).DATABASE_URL

const SERVER_DIR = resolve(import.meta.dirname, '../..')
const CLIENT_DIR = resolve(SERVER_DIR, '../client')
const LOG_DIR = resolve(SERVER_DIR, 'test-results/logs')

// קורא משתנה סביבה חובה בלי להדפיס את ערכו
function required(name: string): string {
  const v = process.env[name]
  if (!v) throw new Error(`${name} is missing. Run: npm run setup:test-env`)
  return v
}

// תצורת הבדיקות. כל ערך מגיע מ-TEST_* ולא מערכי הפיתוח
export function testConfig() {
  const apiPort = Number(process.env.TEST_API_PORT ?? 3101)
  const clientPort = Number(process.env.TEST_CLIENT_PORT ?? 5174)
  return {
    databaseUrl: required('TEST_DATABASE_URL'),
    apiPort,
    clientPort,
    apiUrl: `http://localhost:${apiPort}`,
    clientOrigin: `http://localhost:${clientPort}`,
    authSecret: required('TEST_BETTER_AUTH_SECRET'),
    admin: { email: required('TEST_ADMIN_EMAIL'), password: required('TEST_ADMIN_PASSWORD'), name: 'Test Admin' },
    agent: { email: required('TEST_AGENT_EMAIL'), password: required('TEST_AGENT_PASSWORD'), name: 'Test Agent' },
  }
}

// שומר הבטיחות: נכשל לפני כל שינוי אם היעד אינו מסד הבדיקות, או אם הפורטים זהים לפיתוח
export function assertTestTarget(cfg = testConfig()) {
  const url = new URL(cfg.databaseUrl)
  const problems: string[] = []
  if (url.pathname !== '/helpdesk_test') problems.push('database name is not helpdesk_test')
  if (url.port !== '55433') problems.push('database port is not 55433')
  if (DEV_DATABASE_URL && DEV_DATABASE_URL === cfg.databaseUrl) problems.push('TEST_DATABASE_URL equals the dev DATABASE_URL')
  if (DEV_DATABASE_URL && new URL(DEV_DATABASE_URL).port === url.port) problems.push('test database port equals the dev database port')
  if (cfg.apiPort === 3001) problems.push('test API port equals the dev API port')
  if (cfg.clientPort === 5173) problems.push('test client port equals the dev client port')
  if (problems.length) throw new Error(`Refusing to run tests against a non-test target: ${problems.join('; ')}`)
}

// לקוח Prisma שמחובר למסד הבדיקות בלבד (לא ה-singleton של הפיתוח)
export function testPrisma(cfg = testConfig()): PrismaClient {
  assertTestTarget(cfg)
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: cfg.databaseUrl }) })
}

// מחיל מיגרציות על מסד הבדיקות ויוצר חשבונות fixture של admin ו-agent (בטוח להרצה חוזרת)
export async function prepareTestDatabase() {
  const cfg = testConfig()
  assertTestTarget(cfg)
  const prismaCli = resolve(SERVER_DIR, 'node_modules/prisma/build/index.js')
  const env = { ...process.env, DATABASE_URL: cfg.databaseUrl }
  const deploy = spawnSync(process.execPath, [prismaCli, 'migrate', 'deploy'], { cwd: SERVER_DIR, env, encoding: 'utf8' })
  if (deploy.status !== 0) throw new Error(`prisma migrate deploy failed on the test database:\n${deploy.stderr}`)
  const prisma = testPrisma(cfg)
  try {
    for (const [role, acc] of [['admin', cfg.admin], ['agent', cfg.agent]] as const) {
      await ensureStaffAccount(prisma, { ...acc, role })
    }
  } finally {
    await prisma.$disconnect()
  }
}

// מוחק את נתוני הפניות ואת המשתמשים שבדיקות יצרו, רק במסד הבדיקות. חשבונות ה-fixture נשארים
export async function resetTestData(prisma: PrismaClient) {
  assertTestTarget()
  const cfg = testConfig()
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "MockMailbox", "Outbox", "Draft", "AuditEvent", "Message", "Ticket" RESTART IDENTITY CASCADE',
  )
  await prisma.user.deleteMany({ where: { email: { notIn: [cfg.admin.email, cfg.agent.email] } } })
  await prisma.session.deleteMany({})
  // בדיקה קודמת אולי מחקה או שינתה חשבון fixture. מחזירים אותו (ensure לא משנה חשבון תקין)
  for (const [role, acc] of [['admin', cfg.admin], ['agent', cfg.agent]] as const) {
    await prisma.user.updateMany({ where: { email: acc.email }, data: { role } })
    await ensureStaffAccount(prisma, { ...acc, role })
  }
}

// בודק שפורט פנוי. פורט תפוס = שגיאה, כדי לא לבדוק בטעות שירות אחר שכבר רץ עליו
export async function assertPortFree(port: number) {
  const inUse = await new Promise<boolean>((done) => {
    const socket = net.connect({ port, host: '127.0.0.1' })
    socket.once('connect', () => { socket.destroy(); done(true) })
    socket.once('error', () => done(false))
  })
  if (inUse) throw new Error(`Port ${port} is already in use. Stop whatever runs there; tests never reuse an existing service.`)
}

// סביבת ההרצה של שרת ה-API וה-worker בבדיקות
export function serviceEnv(cfg = testConfig()): NodeJS.ProcessEnv {
  return {
    ...process.env,
    NODE_ENV: 'test',
    DATABASE_URL: cfg.databaseUrl,
    PORT: String(cfg.apiPort),
    CLIENT_ORIGIN: cfg.clientOrigin,
    BETTER_AUTH_URL: cfg.clientOrigin,
    BETTER_AUTH_SECRET: cfg.authSecret,
    MAIL_MODE: 'mock',
    AI_MODE: 'mock',
    AI_TIMEOUT_MS: '1000',
    WORKER_POLL_MS: '300',
  }
}

export type Service = { name: string; child: ChildProcess; output: () => string }
const started: Service[] = []

// מפעיל תהליך node (בלי shell), שומר את הפלט לקובץ לוג ומחכה לסימן מוכנות
async function startNode(name: string, args: string[], cwd: string, env: NodeJS.ProcessEnv, ready: () => Promise<boolean>, timeoutMs = 60_000): Promise<Service> {
  mkdirSync(LOG_DIR, { recursive: true })
  const logFile = createWriteStream(resolve(LOG_DIR, `${name}.log`))
  const child = spawn(process.execPath, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] })
  let output = ''
  child.stdout!.on('data', (d) => { output += d; logFile.write(d) })
  child.stderr!.on('data', (d) => { output += d; logFile.write(d) })
  const service = { name, child, output: () => output }
  started.push(service)
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`${name} exited early (code ${child.exitCode}). See test-results/logs/${name}.log`)
    if (await ready().catch(() => false)) return service
    await new Promise((r) => setTimeout(r, 300))
  }
  throw new Error(`${name} did not become ready in ${timeoutMs / 1000}s. See test-results/logs/${name}.log`)
}

// מפעיל את שרת ה-API של הבדיקות ומחכה ל-health
export async function startApi(cfg = testConfig()) {
  await assertPortFree(cfg.apiPort)
  const tsx = resolve(SERVER_DIR, 'node_modules/tsx/dist/cli.mjs')
  return startNode('api', [tsx, 'src/index.ts'], SERVER_DIR, serviceEnv(cfg), async () => (await fetch(`${cfg.apiUrl}/api/health`)).ok)
}

// מפעיל worker של הבדיקות ומחכה לשורה WORKER_READY
export async function startWorker(cfg = testConfig(), name = 'worker') {
  const tsx = resolve(SERVER_DIR, 'node_modules/tsx/dist/cli.mjs')
  // startNode מכניס את השירות למערך started לפני ההמתנה, ולכן אפשר לקרוא משם את הפלט שלו
  return startNode(name, [tsx, 'src/worker.ts'], SERVER_DIR, serviceEnv(cfg), async () =>
    !!started.find((s) => s.name === name)?.output().includes('WORKER_READY'),
  )
}

// מפעיל את לקוח הבדיקות (Vite) בפורט נפרד, עם proxy לשרת הבדיקות.
// --bypass-lock: Vite חוסם מופע שני של אותו פרויקט, וכאן מופע נפרד בפורט אחר הוא בדיוק המטרה
export async function startClient(cfg = testConfig()) {
  await assertPortFree(cfg.clientPort)
  const vite = resolve(CLIENT_DIR, 'node_modules/vite/bin/vite.js')
  const env = { ...process.env, VITE_API_PROXY: cfg.apiUrl }
  return startNode('client', [vite, '--port', String(cfg.clientPort), '--strictPort', '--bypass-lock'], CLIENT_DIR, env, async () => (await fetch(`${cfg.clientOrigin}/login`)).ok)
}

// עוצר שירות אחד ומחכה שייסגר
export async function stopService(service: Service) {
  if (service.child.exitCode === null) {
    const exited = new Promise((r) => service.child.once('exit', r))
    service.child.kill()
    await Promise.race([exited, new Promise((r) => setTimeout(r, 5000))])
  }
  const i = started.indexOf(service)
  if (i >= 0) started.splice(i, 1)
}

// עוצר את כל התהליכים שהבדיקות פתחו (ורק אותם)
export async function stopAll() {
  for (const s of [...started].reverse()) await stopService(s)
}

// מריץ פקודה עד הסוף ומחזיר את קוד היציאה שלה, עם הפלט למסך
export function runToEnd(args: string[], env: NodeJS.ProcessEnv, cwd = SERVER_DIR): Promise<number> {
  return new Promise((done) => {
    const child = spawn(process.execPath, args, { cwd, env, stdio: 'inherit' })
    child.on('exit', (code) => done(code ?? 1))
  })
}

export const paths = { SERVER_DIR, CLIENT_DIR }
