"use client"

/**
 * Custom feature (not in upstream MoeMail): registered-accounts panel
 * for the backend (profile page). Read-only; labels are self-contained
 * so no upstream i18n files are touched.
 */

import { useCallback, useEffect, useState } from "react"
import { useLocale } from "next-intl"
import { ChevronDown, ChevronRight, Loader2, RefreshCw, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

interface Mailbox {
  address: string
  createdAt: number
  expiresAt: number
  permanent: boolean
  active: boolean
}

interface Account {
  id: string
  name: string | null
  username: string | null
  email: string | null
  image: string | null
  role: string | null
  registeredAt: number | null
  registeredAtEstimated: boolean
  registrationIp: string | null
  mailboxCount: number
  activeMailboxCount: number
  mailboxes: Mailbox[]
}

const ROLE_LABELS: Record<string, { zh: string; en: string }> = {
  emperor: { zh: "皇帝", en: "Emperor" },
  duke: { zh: "公爵", en: "Duke" },
  knight: { zh: "骑士", en: "Knight" },
  civilian: { zh: "平民", en: "Civilian" },
}

const PAGE_SIZE = 20

export function RegisteredAccountsPanel() {
  const locale = useLocale()
  const zh = locale.startsWith("zh")
  const [accounts, setAccounts] = useState<Account[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)

  const fetchAccounts = useCallback(
    async (targetPage: number, keyword: string) => {
      setLoading(true)
      setError(null)
      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          pageSize: String(PAGE_SIZE),
        })
        if (keyword.trim()) params.set("search", keyword.trim())
        const response = await fetch(
          `/api/roles/registered-accounts?${params.toString()}`
        )
        const data = (await response.json()) as {
          error?: string
          accounts?: Account[]
          total?: number
        }
        if (!response.ok) {
          setError(data.error || (zh ? "加载失败" : "Failed to load"))
          setAccounts([])
          return
        }
        setAccounts(data.accounts || [])
        setTotal(data.total || 0)
        setPage(targetPage)
      } catch {
        setError(zh ? "网络错误，请稍后再试" : "Network error, please try again")
      } finally {
        setLoading(false)
      }
    },
    [zh]
  )

  useEffect(() => {
    fetchAccounts(1, "")
  }, [fetchAccounts])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="bg-background rounded-lg border-2 border-primary/20 p-6">
      <div className="flex items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-semibold">
            {zh ? "已注册账户" : "Registered accounts"}
          </h2>
          <span className="text-xs text-muted-foreground">
            {zh ? `共 ${total} 个` : `${total} total`}
          </span>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          title={zh ? "刷新" : "Refresh"}
          onClick={() => fetchAccounts(page, search)}
          disabled={loading}
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
        </Button>
      </div>

      <form
        className="flex gap-2 mb-4"
        onSubmit={(e) => {
          e.preventDefault()
          fetchAccounts(1, search)
        }}
      >
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={zh ? "搜索用户名 / 邮箱 / 昵称" : "Search username / email / name"}
          className="flex-1"
        />
        <Button type="submit" variant="outline" disabled={loading}>
          {zh ? "搜索" : "Search"}
        </Button>
      </form>

      {loading && accounts.length === 0 ? (
        <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin mr-2" />
          {zh ? "加载中…" : "Loading…"}
        </div>
      ) : error ? (
        <p className="py-6 text-center text-sm text-destructive">{error}</p>
      ) : accounts.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {zh ? "没有找到账户" : "No accounts found"}
        </p>
      ) : (
        <div className="divide-y divide-primary/10">
          {accounts.map((account) => {
            const roleLabel = account.role
              ? ROLE_LABELS[account.role]?.[zh ? "zh" : "en"] || account.role
              : zh
                ? "无角色"
                : "No role"
            const isOpen = expanded === account.id
            return (
              <div key={account.id} className="py-2.5">
                <button
                  type="button"
                  className="flex w-full items-center gap-3 text-left"
                  onClick={() => setExpanded(isOpen ? null : account.id)}
                >
                  {isOpen ? (
                    <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                  ) : (
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium">
                        {account.username || account.name || account.email || account.id}
                      </span>
                      <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-xs text-primary">
                        {roleLabel}
                      </span>
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {account.email || (zh ? "未绑定邮箱" : "No email bound")}
                      {account.name && account.username ? ` · ${account.name}` : ""}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {zh ? "注册" : "Registered"}{" "}
                      {account.registeredAt
                        ? `${new Date(account.registeredAt).toLocaleString()}${account.registeredAtEstimated ? (zh ? "（推算）" : " (estimated)") : ""}`
                        : zh
                          ? "时间未知"
                          : "time unknown"}
                      {" · IP "}
                      {account.registrationIp ||
                        (zh ? "无记录" : "not recorded")}
                    </div>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {zh
                      ? `邮箱 ${account.activeMailboxCount}/${account.mailboxCount} 有效`
                      : `${account.activeMailboxCount}/${account.mailboxCount} mailboxes active`}
                  </span>
                </button>

                {isOpen && (
                  <div className="ml-7 mt-2 space-y-1">
                    {account.mailboxes.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        {zh ? "还没有创建邮箱" : "No mailboxes yet"}
                      </p>
                    ) : (
                      account.mailboxes.map((box) => (
                        <div
                          key={box.address}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span className={`truncate font-mono ${box.active ? "" : "text-muted-foreground line-through"}`}>
                            {box.address}
                          </span>
                          <span className="shrink-0 text-muted-foreground">
                            {box.permanent
                              ? zh
                                ? "永久"
                                : "Permanent"
                              : `${zh ? "到期" : "Expires"} ${new Date(box.expiresAt).toLocaleString()}`}
                          </span>
                        </div>
                      ))
                    )}
                    {account.mailboxCount > account.mailboxes.length && (
                      <p className="text-xs text-muted-foreground">
                        {zh
                          ? `仅显示最近 ${account.mailboxes.length} 个邮箱`
                          : `Showing the latest ${account.mailboxes.length} mailboxes`}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <Button
            variant="outline"
            size="sm"
            disabled={loading || page <= 1}
            onClick={() => fetchAccounts(page - 1, search)}
          >
            {zh ? "上一页" : "Previous"}
          </Button>
          <span className="text-xs text-muted-foreground">
            {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={loading || page >= totalPages}
            onClick={() => fetchAccounts(page + 1, search)}
          >
            {zh ? "下一页" : "Next"}
          </Button>
        </div>
      )}
    </div>
  )
}
