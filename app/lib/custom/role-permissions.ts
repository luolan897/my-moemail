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

export { VIEW_REGISTERED_ACCOUNTS } from "./role-permissions-client"
import { VIEW_REGISTERED_ACCOUNTS } from "./role-permissions-client"

export const EDITABLE_ROLES: Role[] = [ROLES.DUKE, ROLES.KNIGHT, ROLES.CIVILIAN]

const ALL_PERMISSIONS = [
  ...(Object.values(PERMISSIONS) as Permission[]),
  VIEW_REGISTERED_ACCOUNTS,
] as string[]

function sanitize(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null
  return value.filter(
    (item): item is string =>
      typeof item === "string" && ALL_PERMISSIONS.includes(item)
  )
}

export type EffectivePermissions = Record<Role, string[]>

// Short isolate-level cache: checkPermission runs on many requests,
// and re-reading KV each time adds latency/CPU on the free plan
// (Error 1102 headroom). 30s staleness after an Emperor edit made
// in another isolate is acceptable; the saving isolate updates at once.
let cache: { value: EffectivePermissions; at: number } | null = null
const CACHE_MS = 30_000

export async function getEffectiveRolePermissions(): Promise<EffectivePermissions> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value
  const effective: EffectivePermissions = {
    emperor: [...ALL_PERMISSIONS],
    duke: [...ROLE_PERMISSIONS.duke, VIEW_REGISTERED_ACCOUNTS],
    knight: [...ROLE_PERMISSIONS.knight, VIEW_REGISTERED_ACCOUNTS],
    civilian: [...ROLE_PERMISSIONS.civilian],
  }
  try {
    const raw = await getRequestContext().env.SITE_CONFIG.get(KV_KEY)
    if (!raw) return effective
    const parsed = JSON.parse(raw) as Record<string, unknown>
    for (const role of EDITABLE_ROLES) {
      const permissions = sanitize(parsed[role])
      if (!permissions) continue
      // v1 saves predate the separate view-registered-accounts
      // permission: it rode on MANAGE_EMAIL then, so carry it over.
      if (
        parsed.__v !== 2 &&
        permissions.includes(PERMISSIONS.MANAGE_EMAIL) &&
        !permissions.includes(VIEW_REGISTERED_ACCOUNTS)
      ) {
        permissions.push(VIEW_REGISTERED_ACCOUNTS)
      }
      effective[role] = permissions
    }
  } catch (error) {
    console.error("Failed to read custom role permissions:", error)
  }
  cache = { value: effective, at: Date.now() }
  return effective
}

export async function hasEffectivePermission(
  userRoles: Role[],
  permission: string
): Promise<boolean> {
  if (userRoles.includes(ROLES.EMPEROR)) return true
  const effective = await getEffectiveRolePermissions()
  return userRoles.some((role) => effective[role]?.includes(permission))
}

export async function saveRolePermissions(
  input: Record<string, unknown>
): Promise<EffectivePermissions> {
  const overrides: Partial<Record<Role, string[]>> = {}
  for (const role of EDITABLE_ROLES) {
    const permissions = sanitize(input[role])
    if (permissions) overrides[role] = permissions
  }
  await getRequestContext().env.SITE_CONFIG.put(
    KV_KEY,
    JSON.stringify({ __v: 2, ...overrides })
  )
  cache = null
  return getEffectiveRolePermissions()
}
