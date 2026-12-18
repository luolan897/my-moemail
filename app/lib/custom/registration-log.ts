import { sql } from "drizzle-orm"
import { createDb } from "@/lib/db"

/**
 * Custom feature (not in upstream MoeMail): record each new account's
 * registration IP and time, shown in the registered-accounts panel.
 *
 * Upstream's user table has no created_at or IP column, so this keeps
 * its own table (created lazily, no upstream schema or migration
 * changes, so upstream updates still merge cleanly). Accounts created
 * before this feature have no row here; the panel falls back to an
 * estimated time and shows the IP as unrecorded.
 *
 * Recording must never break registration or sign-in: every failure
 * is swallowed after logging.
 */

const TABLE = "custom_user_registration"

export function clientIpFromHeaders(headers: Headers): string | null {
  const cfIp = headers.get("cf-connecting-ip")
  if (cfIp) return cfIp.trim()
  const forwarded = headers.get("x-forwarded-for")
  if (forwarded) return forwarded.split(",")[0].trim()
  return headers.get("x-real-ip")
}

async function ensureTable() {
  const db = createDb()
  await db.run(
    sql.raw(
      `CREATE TABLE IF NOT EXISTS ${TABLE} (
        user_id TEXT PRIMARY KEY,
        ip TEXT,
        source TEXT,
        created_at INTEGER NOT NULL
      )`
    )
  )
  return db
}

export async function recordRegistration(
  userId: string,
  ip: string | null,
  source: string
) {
  try {
    const db = await ensureTable()
    await db.run(
      sql`INSERT OR IGNORE INTO ${sql.raw(TABLE)} (user_id, ip, source, created_at)
          VALUES (${userId}, ${ip}, ${source}, ${Date.now()})`
    )
  } catch (error) {
    console.error("Failed to record registration:", error)
  }
}

export interface RegistrationRecord {
  ip: string | null
  source: string | null
  createdAt: number
}

export async function getRegistrationRecords(
  userIds: string[]
): Promise<Map<string, RegistrationRecord>> {
  const records = new Map<string, RegistrationRecord>()
  if (userIds.length === 0) return records
  try {
    const db = await ensureTable()
    const rows = await db.all<{
      user_id: string
      ip: string | null
      source: string | null
      created_at: number
    }>(
      sql`SELECT user_id, ip, source, created_at FROM ${sql.raw(TABLE)}
          WHERE user_id IN (${sql.join(
            userIds.map((id) => sql`${id}`),
            sql`, `
          )})`
    )
    for (const row of rows) {
      records.set(row.user_id, {
        ip: row.ip,
        source: row.source,
        createdAt: Number(row.created_at),
      })
    }
  } catch (error) {
    console.error("Failed to read registration records:", error)
  }
  return records
}
