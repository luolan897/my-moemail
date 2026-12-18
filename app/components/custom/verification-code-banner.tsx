"use client"

/**
 * Custom feature (not in upstream MoeMail): verification-code banner
 * with one-tap copy, shown in the message list and message view.
 * Labels are self-contained so no upstream i18n files are touched.
 */

import { useMemo, useState } from "react"
import { useLocale } from "next-intl"
import { Check, Copy, KeyRound } from "lucide-react"
import { extractVerificationCodes } from "@/lib/custom/verification-code"

interface CodeProps {
  subject?: string | null
  content?: string | null
  html?: string | null
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const ta = document.createElement("textarea")
    ta.value = text
    ta.style.position = "fixed"
    ta.style.opacity = "0"
    document.body.appendChild(ta)
    ta.select()
    let ok = false
    try {
      ok = document.execCommand("copy")
    } catch {
      ok = false
    }
    document.body.removeChild(ta)
    return ok
  }
}

function useLabels() {
  const locale = useLocale()
  const zh = locale.startsWith("zh")
  return {
    title: zh ? "验证码" : "Verification code",
    copy: zh ? "复制" : "Copy",
    copied: zh ? "已复制" : "Copied",
  }
}

/** Big banner for the message detail view. Renders nothing without a code. */
export function VerificationCodeBanner({ subject, content, html }: CodeProps) {
  const labels = useLabels()
  const [copied, setCopied] = useState<string | null>(null)
  const codes = useMemo(
    () => extractVerificationCodes(subject, content, html),
    [subject, content, html]
  )
  if (codes.length === 0) return null

  const onCopy = async (code: string) => {
    if (await copyText(code)) {
      setCopied(code)
      setTimeout(() => setCopied(null), 2000)
    }
  }

  return (
    <div className="mx-4 mt-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3">
      <div className="flex items-center gap-2 text-xs font-medium text-primary">
        <KeyRound className="h-3.5 w-3.5" />
        {labels.title}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {codes.map((code) => (
          <button
            key={code}
            type="button"
            onClick={() => onCopy(code)}
            title={labels.copy}
            className="flex items-center gap-2 rounded-md bg-background px-3 py-1.5 font-mono text-lg font-bold tracking-[0.2em] shadow-sm transition-colors hover:bg-primary/10"
          >
            {code}
            {copied === code ? (
              <span className="flex items-center gap-1 text-xs font-normal tracking-normal text-green-600">
                <Check className="h-4 w-4" />
                {labels.copied}
              </span>
            ) : (
              <Copy className="h-4 w-4 text-gray-400" />
            )}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Compact chip for a message-list row. Renders nothing without a code. */
export function VerificationCodeChip({ subject, content, html }: CodeProps) {
  const labels = useLabels()
  const [copied, setCopied] = useState(false)
  const codes = useMemo(
    () => extractVerificationCodes(subject, content, html, 1),
    [subject, content, html]
  )
  if (codes.length === 0) return null
  const code = codes[0]

  return (
    <button
      type="button"
      title={`${labels.title}: ${code} · ${labels.copy}`}
      onClick={async (e) => {
        e.stopPropagation()
        if (await copyText(code)) {
          setCopied(true)
          setTimeout(() => setCopied(false), 2000)
        }
      }}
      className="mt-1.5 inline-flex items-center gap-1.5 rounded bg-primary/10 px-2 py-0.5 font-mono text-xs font-bold tracking-[0.15em] text-primary transition-colors hover:bg-primary/20"
    >
      <KeyRound className="h-3 w-3" />
      {code}
      {copied ? <Check className="h-3 w-3 text-green-600" /> : <Copy className="h-3 w-3 opacity-60" />}
    </button>
  )
}
