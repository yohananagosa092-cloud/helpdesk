// מציאת תיקיית server/fixtures, גם כשמריצים מקוד המקור (tsx) וגם מקוד מקומפל (dist)
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

// מחזיר את הנתיב לתיקיית fixtures: מנסה ../../fixtures (src/lib) ואז ../../../fixtures (dist/src/lib)
export function fixturesDir(): string {
  const candidates = [resolve(here, '../../fixtures'), resolve(here, '../../../fixtures')]
  const found = candidates.find((c) => existsSync(c))
  if (!found) throw new Error('fixtures folder not found')
  return found
}

// קורא קובץ JSON מתוך תיקיית fixtures (למשל inbound/course-login.json)
export function readFixture(relativePath: string): unknown {
  return JSON.parse(readFileSync(join(fixturesDir(), relativePath), 'utf8'))
}

// מחזיר את כל קובצי ה-JSON בתת-תיקייה (למשל kb)
export function listFixtures(subdir: string): string[] {
  return readdirSync(join(fixturesDir(), subdir))
    .filter((f) => f.endsWith('.json'))
    .map((f) => `${subdir}/${f}`)
}
