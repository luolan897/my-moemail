import { getRequestContext } from "@cloudflare/next-on-pages"
import {
  PERMISSIONS,
  ROLE_PERMISSIONS,
  ROLES,
  Permission,
  Role,
} from "@/lib/permissions"

/**
 * Custom feature (not in upstream MoeMail): the Emperor can edit
 * what each role level may do, from the backend panel.
 *
 * Overrides live in the existing SITE_CONFIG KV under
 * CUSTOM_ROLE_PERMISSIONS as JSON: { duke: [...], knight: [...],
 * civilian: [...] }. Roles without an override keep the upstream
 * defaults from ROLE_PERMISSIONS. The Emperor always has every
 * permission and cannot be edited, so the owner can never lock
 * themselves out. Any read/parse failure falls back to defaults.
 */

const KV_KEY = "CUSTOM_ROLE_PERMISSIONS"

export const EDITABLE_ROLES: Role[] = [ROLES.DUKE, ROLES.KNIGHT, ROLES.CIVILIAN]

const ALL_PERMISSIONS = Object.values(PERMISSIONS) as Permission[]

function sanitize(value: unknown): Permission[] | null {
  if (!Array.isArray(value)) return null
  return value.filter((item): item is Permission =>
    ALL_PERMISSIONS.includes(item as Permission)
  )
}

export async function getEffectiveRolePermissions(): Promise<
  Record<Role, Permission[]>
> {
  const effective: Record<Role, Permission[]> = {
    emperor: [...ALL_PERMISSIONS],
    duke: [...ROLE_PERMISSIONS.duke],
    knight: [...ROLE_PERMISSIONS.knight],
    civilian: [...ROLE_PERMISSIONS.civilian],
  }
  try {
    const raw = await getRequestContext().env.SITE_CONFIG.get(KV_KEY)
    if (!raw) return effective
    const parsed = JSON.parse(raw) as Record<string, unknown>
    for (const role of EDITABLE_ROLES) {
      const permissions = sanitize(parsed[role])
      if (permissions) effective[role] = permissions
    }
  } catch (error) {
    console.error("Failed to read custom role permissions:", error)
  }
  return effective
}

export async function hasEffectivePermission(
  userRoles: Role[],
  permission: Permission
): Promise<boolean> {
  if (userRoles.includes(ROLES.EMPEROR)) return true
  const effective = await getEffectiveRolePermissions()
  return userRoles.some((role) => effective[role]?.includes(permission))
}

export async function saveRolePermissions(
  input: Record<string, unknown>
): Promise<Record<Role, Permission[]>> {
  const overrides: Partial<Record<Role, Permission[]>> = {}
  for (const role of EDITABLE_ROLES) {
    const permissions = sanitize(input[role])
    if (permissions) overrides[role] = permissions
  }
  await getRequestContext().env.SITE_CONFIG.put(
    KV_KEY,
    JSON.stringify(overrides)
  )
  return getEffectiveRolePermissions()
}
