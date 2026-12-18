"use client"

/**
 * Custom feature (not in upstream MoeMail): renew an email address
 * from the email list. Labels are self-contained so no upstream
 * i18n files are touched.
 */

import { useState } from "react"
import { useLocale } from "next-intl"
import { CalendarPlus, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useToast } from "@/components/ui/use-toast"
import { EXPIRY_OPTIONS } from "@/types/email"

interface RenewEmailButtonProps {
  emailId: string
  expiresAt: number
  onRenewed: (emailId: string, expiresAt: number) => void
}

export function RenewEmailButton({
  emailId,
  expiresAt,
  onRenewed,
}: RenewEmailButtonProps) {
  const locale = useLocale()
  const zh = locale.startsWith("zh")
  const { toast } = useToast()
  const [renewing, setRenewing] = useState(false)

  // Already permanent: nothing to renew.
  if (new Date(expiresAt).getFullYear() === 9999) return null

  const optionLabels = zh
    ? ["续 1 小时", "续 24 小时", "续 3 天", "改为永久"]
    : ["Renew 1 hour", "Renew 24 hours", "Renew 3 days", "Make permanent"]

  const handleRenew = async (durationMs: number) => {
    setRenewing(true)
    try {
      const response = await fetch(`/api/emails/${emailId}/renew`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ durationMs }),
      })
      const data = (await response.json()) as {
        error?: string
        expiresAt?: number
      }
      if (!response.ok || !data.expiresAt) {
        toast({
          title: zh ? "续期失败" : "Renew failed",
          description: data.error || (zh ? "请稍后再试" : "Please try again later"),
          variant: "destructive",
        })
        return
      }
      onRenewed(emailId, data.expiresAt)
      toast({
        title: zh ? "续期成功" : "Renewed",
        description:
          new Date(data.expiresAt).getFullYear() === 9999
            ? zh
              ? "该邮箱已改为永久有效"
              : "This address is now permanent"
            : `${zh ? "新的到期时间" : "New expiry"}: ${new Date(
                data.expiresAt
              ).toLocaleString()}`,
      })
    } catch {
      toast({
        title: zh ? "续期失败" : "Renew failed",
        description: zh ? "网络错误，请稍后再试" : "Network error, please try again",
        variant: "destructive",
      })
    } finally {
      setRenewing(false)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          disabled={renewing}
          title={zh ? "续期邮箱" : "Renew address"}
          onClick={(e) => e.stopPropagation()}
        >
          {renewing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <CalendarPlus className="h-4 w-4 text-primary/70" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        {EXPIRY_OPTIONS.map((option, index) => (
          <DropdownMenuItem
            key={option.value}
            onSelect={() => handleRenew(option.value)}
          >
            {optionLabels[index]}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
