"use client"

/**
 * Custom feature (not in upstream MoeMail): a plain-language panel in
 * the backend (profile page) spelling out what each role level can
 * do. The check marks are derived from the real ROLE_PERMISSIONS map
 * and the default daily send limits, so the panel stays truthful if
 * upstream changes them. Labels are self-contained zh/en; no
 * upstream i18n files are touched.
 */

import { useLocale } from "next-intl"
import { Check, Crown, X } from "lucide-react"
import { PERMISSIONS, ROLE_PERMISSIONS, ROLES, Role } from "@/lib/permissions"
import { EMAIL_CONFIG } from "@/config"
import { useRolePermission } from "@/hooks/use-role-permission"

const ROLE_ORDER: Role[] = [
  ROLES.EMPEROR,
  ROLES.DUKE,
  ROLES.KNIGHT,
  ROLES.CIVILIAN,
]

const ROLE_INFO: Record<Role, { zh: string; en: string; descZh: string; descEn: string }> = {
  emperor: {
    zh: "皇帝",
    en: "Emperor",
    descZh: "网站所有者，全部功能",
    descEn: "Site owner, everything",
  },
  duke: {
    zh: "公爵",
    en: "Duke",
    descZh: "超级用户",
    descEn: "Super user",
  },
  knight: {
    zh: "骑士",
    en: "Knight",
    descZh: "高级用户",
    descEn: "Advanced user",
  },
  civilian: {
    zh: "平民",
    en: "Civilian",
    descZh: "新注册默认等级，基本不能用，等皇帝提升",
    descEn: "Default for new sign-ups; basically unusable until promoted",
  },
}

interface Feature {
  zh: string
  en: string
  has: (role: Role) => boolean
  note?: (role: Role, zh: boolean) => string | null
}

const has = (role: Role, permission: (typeof PERMISSIONS)[keyof typeof PERMISSIONS]) =>
  ROLE_PERMISSIONS[role].includes(permission)

const FEATURES: Feature[] = [
  {
    zh: "使用邮箱（创建临时邮箱、收信、续期、分享、验证码一键复制）",
    en: "Use mailboxes (create, receive, renew, share, copy codes)",
    has: (role) => has(role, PERMISSIONS.MANAGE_EMAIL),
  },
  {
    zh: "发邮件",
    en: "Send email",
    has: (role) => EMAIL_CONFIG.DEFAULT_DAILY_SEND_LIMITS[role] !== -1,
    note: (role, zh) => {
      const limit = EMAIL_CONFIG.DEFAULT_DAILY_SEND_LIMITS[role]
      if (limit === -1) return zh ? "禁止发件" : "not allowed"
      if (limit === 0) return zh ? "不限量" : "unlimited"
      return zh ? `默认每天 ${limit} 封` : `default ${limit}/day`
    },
  },
  {
    zh: "Webhook 通知（新邮件推送到自己的地址）",
    en: "Webhook notifications for new mail",
    has: (role) => has(role, PERMISSIONS.MANAGE_WEBHOOK),
  },
  {
    zh: "API Key（用程序接口建邮箱、读邮件）",
    en: "API keys (programmatic access)",
    has: (role) => has(role, PERMISSIONS.MANAGE_API_KEY),
  },
  {
    zh: "看已注册账户（注册时间、IP 和他们的邮箱）",
    en: "View registered accounts (time, IP, mailboxes)",
    has: (role) => has(role, PERMISSIONS.MANAGE_EMAIL),
  },
  {
    zh: "提升/管理用户等级",
    en: "Promote and manage user roles",
    has: (role) => has(role, PERMISSIONS.PROMOTE_USER),
  },
  {
    zh: "网站配置（邮箱域名、发信服务、默认等级、安全验证等）",
    en: "Site config (domains, sending service, default role, Turnstile…)",
    has: (role) => has(role, PERMISSIONS.MANAGE_CONFIG),
  },
]

export function RolePermissionsPanel() {
  const locale = useLocale()
  const zh = locale.startsWith("zh")
  const { roles } = useRolePermission()
  const myRoles = new Set((roles || []).map((r) => r.name))

  return (
    <div className="bg-background rounded-lg border-2 border-primary/20 p-6">
      <div className="flex items-center gap-2 mb-4">
        <Crown className="w-5 h-5 text-primary" />
        <h2 className="text-lg font-semibold">
          {zh ? "各等级功能" : "What each role can do"}
        </h2>
      </div>

      <div className="space-y-5">
        {ROLE_ORDER.map((role) => {
          const info = ROLE_INFO[role]
          const mine = myRoles.has(role)
          return (
            <div
              key={role}
              className={mine ? "rounded-lg bg-primary/5 p-3 -m-1" : "p-3 -m-1"}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold">
                  {zh ? info.zh : info.en}
                </span>
                {mine && (
                  <span className="rounded bg-primary px-1.5 py-0.5 text-xs text-primary-foreground">
                    {zh ? "你现在是这个等级" : "You are here"}
                  </span>
                )}
                <span className="text-xs text-muted-foreground">
                  {zh ? info.descZh : info.descEn}
                </span>
              </div>
              <ul className="mt-2 space-y-1">
                {FEATURES.map((feature) => {
                  const allowed = feature.has(role)
                  const note = feature.note?.(role, zh)
                  return (
                    <li
                      key={feature.en}
                      className={`flex items-start gap-2 text-sm ${allowed ? "" : "text-muted-foreground"}`}
                    >
                      {allowed ? (
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
                      ) : (
                        <X className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/60" />
                      )}
                      <span>
                        {zh ? feature.zh : feature.en}
                        {note ? (
                          <span className="text-xs text-muted-foreground">
                            {" "}
                            （{note}）
                          </span>
                        ) : null}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </div>

      <p className="mt-4 text-xs text-muted-foreground">
        {zh
          ? "说明：发邮件要皇帝先在网站配置里启用发信服务；公爵、骑士的每日发件上限皇帝可以改；同时能用的邮箱数量上限是全站统一设置（默认 30 个），不分等级。"
          : "Notes: sending requires the Emperor to enable the email service; Duke/Knight daily send limits can be adjusted by the Emperor; the active-mailbox cap is site-wide (default 30), not per role."}
      </p>
    </div>
  )
}
