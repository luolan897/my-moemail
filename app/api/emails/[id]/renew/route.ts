import { NextResponse } from "next/server"
import { createDb } from "@/lib/db"
import { emails } from "@/lib/schema"
import { eq, and } from "drizzle-orm"
import { getUserId } from "@/lib/apiKey"
import { EXPIRY_OPTIONS } from "@/types/email"

/**
 * Custom feature (not in upstream MoeMail): renew an email address.
 *
 * Lives under /api/emails/ so the existing middleware matcher and
 * MANAGE_EMAIL permission check cover it with no middleware changes.
 *
 * POST { durationMs: number }
 *   durationMs must be one of EXPIRY_OPTIONS values (1h / 24h / 3d),
 *   or 0 to make the address permanent.
 *   Renewal extends from max(now, current expiry), so renewing early
 *   never shortens the remaining time. An already-expired address
 *   that has not been cleaned up yet can still be revived.
 */
export const runtime = "edge"

const PERMANENT_EXPIRES = new Date("9999-01-01T00:00:00.000Z")

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getUserId()
  if (!userId) {
    return NextResponse.json({ error: "未授权" }, { status: 401 })
  }

  try {
    const { durationMs } = (await request.json()) as { durationMs?: number }
    if (
      typeof durationMs !== "number" ||
      !EXPIRY_OPTIONS.some((option) => option.value === durationMs)
    ) {
      return NextResponse.json({ error: "续期时长不合法" }, { status: 400 })
    }

    const db = createDb()
    const { id } = await params
    const email = await db.query.emails.findFirst({
      where: and(eq(emails.id, id), eq(emails.userId, userId)),
    })

    if (!email) {
      return NextResponse.json(
        { error: "邮箱不存在或无权限续期" },
        { status: 403 }
      )
    }

    const isPermanent = email.expiresAt.getFullYear() === 9999
    if (isPermanent) {
      return NextResponse.json({
        success: true,
        alreadyPermanent: true,
        expiresAt: email.expiresAt.getTime(),
      })
    }

    const now = new Date()
    const base = email.expiresAt > now ? email.expiresAt : now
    const expiresAt =
      durationMs === 0
        ? PERMANENT_EXPIRES
        : new Date(base.getTime() + durationMs)

    await db
      .update(emails)
      .set({ expiresAt })
      .where(and(eq(emails.id, id), eq(emails.userId, userId)))

    return NextResponse.json({
      success: true,
      alreadyPermanent: false,
      expiresAt: expiresAt.getTime(),
    })
  } catch (error) {
    console.error("Failed to renew email:", error)
    return NextResponse.json({ error: "续期邮箱失败" }, { status: 500 })
  }
}
