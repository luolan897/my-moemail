"use client"

import { useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import { Permission, Role, ROLE_PERMISSIONS } from "@/lib/permissions"

// Custom feature: role permissions can be edited by the Emperor in
// the backend, so the client asks the server for the effective map
// (falling back to the upstream defaults until it loads).
let cachedPermissions: Record<Role, Permission[]> | null = null
let pendingFetch: Promise<Record<Role, Permission[]>> | null = null

function fetchPermissions(): Promise<Record<Role, Permission[]>> {
  if (cachedPermissions) return Promise.resolve(cachedPermissions)
  if (!pendingFetch) {
    pendingFetch = fetch("/api/roles/permissions")
      .then(
        (response) =>
          response.json() as Promise<{
            permissions: Record<Role, Permission[]>
          }>
      )
      .then((data) => {
        cachedPermissions = data.permissions as Record<Role, Permission[]>
        return cachedPermissions
      })
      .catch(() => ROLE_PERMISSIONS as Record<Role, Permission[]>)
  }
  return pendingFetch
}

export function useRolePermission() {
  const { data: session } = useSession()
  const roles = session?.user?.roles
  const [permissions, setPermissions] = useState<Record<Role, Permission[]>>(
    cachedPermissions || (ROLE_PERMISSIONS as Record<Role, Permission[]>)
  )

  useEffect(() => {
    let cancelled = false
    fetchPermissions().then((effective) => {
      if (!cancelled) setPermissions(effective)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const checkPermission = (permission: Permission) => {
    if (!roles) return false
    return roles.some((role) =>
      permissions[role.name as Role]?.includes(permission)
    )
  }

  const hasRole = (role: Role) => {
    if (!roles) return false
    return roles.some(r => r.name === role)
  }

  return {
    checkPermission,
    hasRole,
    roles,
  }
}
