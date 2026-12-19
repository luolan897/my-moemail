/**
 * Custom permission (not in upstream): viewing the registered
 * accounts panel. Separate from MANAGE_EMAIL so the two can be
 * granted independently. Kept in its own client-safe file because
 * role-permissions.ts touches Cloudflare bindings (server only).
 */
export const VIEW_REGISTERED_ACCOUNTS = "view_registered_accounts"
