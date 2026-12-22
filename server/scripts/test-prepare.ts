// הכנת מסד הבדיקות (מתכון T02): מיגרציות + חשבונות fixture. נכשל לפני כל שינוי אם היעד שגוי.
// הרצה: npm run test:prepare
import { assertTestTarget, prepareTestDatabase, testConfig, testPrisma } from './lib/test-support.js'

// מכין את המסד ומדפיס כמה משתמשים יש לכל תפקיד (בלי פרטים)
async function main() {
  assertTestTarget()
  await prepareTestDatabase()
  const prisma = testPrisma()
  try {
    const cfg = testConfig()
    const admins = await prisma.user.count({ where: { email: cfg.admin.email, role: 'admin' } })
    const agents = await prisma.user.count({ where: { email: cfg.agent.email, role: 'agent' } })
    const accounts = await prisma.account.count({ where: { user: { email: { in: [cfg.admin.email, cfg.agent.email] } }, providerId: 'credential' } })
    console.log(`test database ready: admin fixtures=${admins}, agent fixtures=${agents}, credential accounts=${accounts}`)
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((err) => {
  console.error('test:prepare failed:', err instanceof Error ? err.message : err)
  process.exitCode = 1
})
