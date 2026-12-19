import { createDb } from "@/lib/db"
import { users, userRoles, roles, emails } from "@/lib/schema"
import { eq, like, or, sql, desc } from "drizzle-orm"
import { checkPermission } from "@/lib/auth"
import { VIEW_REGISTERED_ACCOUNTS } from "@/lib/custom/role-permissions"
import { PERMISSIONS, ROLES } from "@/lib/permissions"
import { getRegistrationRecords } from "@/lib/custom/registration-log"

/**
 * Custom feature (not in upstream MoeMail): list registered accounts
 * in the backend (profile page), including each account's mailboxes.
 *
 * Upstream only shows the user list inside the Emperor-only role
 * panel. This read-only view is open to anyone who can manage email
 * (Emperor / Duke / Knight) so the site owner can see who registered
 * without needing the Emperor account. Civilians get 403.
 *
 * Lives under /api/roles/ so the existing middleware matcher covers
 * it (session required) with no middleware changes. Password hashes
 * and tokens are never selected.
 */
export const runtime = "edge"

const MAX_MAILBOXES_PER_USER = 50

export async function GET(request: Request) {
  const canView = await checkPermission(
    VIEW_REGISTERED_ACCOUNTS as typeof PERMISSIONS.MANAGE_EMAIL
  )
  if (!canView) {
    return Response.json({ error: "权限不足" }, { status: 403 })
  }

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, Number(searchParams.get("page") || "1"))
  const pageSize = Math.min(50, Math.max(1, Number(searchParams.get("pageSize") || "20")))
  const search = searchParams.get("search")?.trim()

  const db = createDb()

  try {
    const searchCondition = search
      ? or(
          like(users.username, `%${search}%`),
          like(users.email, `%${search}%`),
          like(users.name, `%${search}%`)
        )
      : undefined

    const totalResult = await db
      .select({ count: sql<number>`count(*)` })
      .from(users)
      .where(searchCondition)
    const total = Number(totalResult[0].count)

    const roleRank = sql`CASE COALESCE(${roles.name}, ${ROLES.CIVILIAN})
      WHEN ${ROLES.EMPEROR} THEN 0
      WHEN ${ROLES.DUKE} THEN 1
      WHEN ${ROLES.KNIGHT} THEN 2
      WHEN ${ROLES.CIVILIAN} THEN 3
      ELSE 4
    END`

    const userList = await db
      .select({
        id: users.id,
        name: users.name,
        username: users.username,
        email: users.email,
        image: users.image,
        role: roles.name,
        roleCreatedAt: userRoles.createdAt,
      })
      .from(users)
      .leftJoin(userRoles, eq(userRoles.userId, users.id))
      .leftJoin(roles, eq(roles.id, userRoles.roleId))
      .where(searchCondition)
      .orderBy(roleRank, sql`LOWER(COALESCE(${users.username}, ${users.name}, ''))`)
      .limit(pageSize)
      .offset((page - 1) * pageSize)

    // Mailboxes for just this page of users, newest first.
    const now = Date.now()
    const countsByUser = new Map<string, { total: number; active: number }>()
    const earliestMailboxByUser = new Map<string, number>()
    const mailboxesByUser = new Map<
      string,
      { address: string; createdAt: number; expiresAt: number; permanent: boolean; active: boolean }[]
    >()
    if (userList.length > 0) {
      const allMailboxes = await db
        .select({
          address: emails.address,
          userId: emails.userId,
          createdAt: emails.createdAt,
          expiresAt: emails.expiresAt,
        })
        .from(emails)
        .orderBy(desc(emails.createdAt))
      const pageUserIds = new Set(userList.map((u) => u.id))
      for (const box of allMailboxes) {
        if (!box.userId || !pageUserIds.has(box.userId)) continue
        const counts = countsByUser.get(box.userId) || { total: 0, active: 0 }
        counts.total += 1
        if (box.expiresAt.getTime() > now) counts.active += 1
        countsByUser.set(box.userId, counts)
        const boxCreated = box.createdAt.getTime()
        const earliest = earliestMailboxByUser.get(box.userId)
        if (earliest === undefined || boxCreated < earliest) {
          earliestMailboxByUser.set(box.userId, boxCreated)
        }
        const list = mailboxesByUser.get(box.userId) || []
        if (list.length < MAX_MAILBOXES_PER_USER) {
          list.push({
            address: box.address,
            createdAt: box.createdAt.getTime(),
            expiresAt: box.expiresAt.getTime(),
            permanent: box.expiresAt.getFullYear() === 9999,
            active: box.expiresAt.getTime() > now,
          })
          mailboxesByUser.set(box.userId, list)
        }
      }
    }

    const registrationRecords = await getRegistrationRecords(
      userList.map((u) => u.id)
    )

    return Response.json({
      accounts: userList.map((u) => {
        const mailboxes = mailboxesByUser.get(u.id) || []
        const record = registrationRecords.get(u.id)
        // Upstream never stored registration time/IP. New accounts
        // have an exact record; older ones fall back to when their
        // role was first assigned (first sign-in), then to their
        // earliest mailbox, and are flagged as estimates.
        let registeredAt: number | null = null
        let registeredAtEstimated = false
        if (record) {
          registeredAt = record.createdAt
        } else if (u.roleCreatedAt) {
          registeredAt = u.roleCreatedAt.getTime()
          registeredAtEstimated = true
        } else if (earliestMailboxByUser.has(u.id)) {
          registeredAt = earliestMailboxByUser.get(u.id) as number
          registeredAtEstimated = true
        }
        return {
          registeredAt,
          registeredAtEstimated,
          registrationIp: record?.ip || null,
          id: u.id,
          name: u.name,
          username: u.username,
          email: u.email,
          image: u.image,
          role: u.role || null,
          mailboxCount: countsByUser.get(u.id)?.total || 0,
          activeMailboxCount: countsByUser.get(u.id)?.active || 0,
          mailboxes,
        }
      }),
      total,
      page,
      pageSize,
    })
  } catch (error) {
    console.error("Failed to list registered accounts:", error)
    return Response.json({ error: "获取已注册账户失败" }, { status: 500 })
  }
}
