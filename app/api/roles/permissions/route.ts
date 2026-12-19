import { auth } from "@/lib/auth"
import { ROLES } from "@/lib/permissions"
import {
  getEffectiveRolePermissions,
  saveRolePermissions,
} from "@/lib/custom/role-permissions"

/**
 * Custom feature (not in upstream MoeMail): read the effective
 * per-role permissions, and let the Emperor edit them.
 * Lives under /api/roles/ so the existing middleware matcher
 * covers it (session required) with no middleware changes.
 */
export const runtime = "edge"

export async function GET() {
  const permissions = await getEffectiveRolePermissions()
  return Response.json({ permissions })
}

export async function PUT(request: Request) {
  const session = await auth()
  const roles = session?.user?.roles?.map((r) => r.name) || []
  if (!roles.includes(ROLES.EMPEROR)) {
    return Response.json(
      { error: "只有皇帝能修改各等级权限" },
      { status: 403 }
    )
  }

  try {
    const body = (await request.json()) as Record<string, unknown>
    const permissions = await saveRolePermissions(body)
    return Response.json({ permissions })
  } catch (error) {
    console.error("Failed to save role permissions:", error)
    return Response.json({ error: "保存失败" }, { status: 500 })
  }
}
