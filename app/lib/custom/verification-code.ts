/**
 * Custom feature (not in upstream MoeMail): extract verification codes
 * from an email subject/body so the UI can offer one-tap copy.
 *
 * Kept in app/lib/custom/ so upstream updates merge cleanly: upstream
 * files only gain a one-line import + render of the banner/chip.
 */

const KEYWORDS = [
  "验证码",
  "校验码",
  "动态码",
  "确认码",
  "安全码",
  "一次性密码",
  "一次性代码",
  "verification code",
  "security code",
  "confirmation code",
  "one-time code",
  "one time code",
  "one-time password",
  "one time password",
  "passcode",
  "otp",
  "認証コード",
  "確認コード",
  "인증 코드",
  "인증번호",
]

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
}

export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|tr|li|h[1-6])>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
}

function isPlausibleCode(code: string): boolean {
  if (/^\d+$/.test(code)) {
    return code.length >= 4 && code.length <= 8
  }
  // Alphanumeric codes must mix letters and digits.
  return /[A-Z]/.test(code) && /\d/.test(code) && code.length >= 4 && code.length <= 8
}

/**
 * Return up to `max` verification codes found in the email, most
 * confident first. Returns [] when nothing looks like a code, so
 * ordinary mail shows no banner.
 */
export function extractVerificationCodes(
  subject?: string | null,
  content?: string | null,
  html?: string | null,
  max = 3
): string[] {
  const parts = [subject || "", content || ""]
  if (html) parts.push(htmlToText(html))
  const text = parts.join("\n")
  if (!text.trim()) return []

  const lower = text.toLowerCase()
  const hasKeyword = KEYWORDS.some((k) => lower.includes(k)) || /\bcode\b/i.test(text)

  const found: string[] = []
  const push = (raw: string | undefined) => {
    if (!raw) return
    const code = raw.replace(/[\s-]/g, "").toUpperCase()
    if (!isPlausibleCode(code)) return
    if (!found.includes(code)) found.push(code)
  }

  const keywordPattern = KEYWORDS.map((k) =>
    k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  ).join("|")

  // Filler between a keyword and its code: punctuation, Chinese
  // particles, or short English words like "is" / "your".
  const filler = "(?:[^0-9A-Za-z]+|\\b(?:is|are|was|your|the|a|an)\\b){0,8}?"

  // 1) Keyword first, code shortly after:
  //    "验证码：123456", "your security code is: AB12CD", spaced "88 44 22"
  const afterKeyword = new RegExp(
    "(?:" + keywordPattern + "|\\bcode\\b)" + filler +
      "(?<![0-9A-Za-z])([0-9](?:[ ]?[0-9]){3,7}|[A-Za-z0-9]{4,8})(?![0-9A-Za-z])",
    "gi"
  )
  for (const m of text.matchAll(afterKeyword)) push(m[1])

  // 2) Code first, keyword shortly after: "123456 是您的验证码"
  const beforeKeyword = new RegExp(
    "(?<![0-9A-Za-z])([0-9]{4,8})(?![0-9A-Za-z])[^0-9A-Za-z]{0,20}(?:" + keywordPattern + ")",
    "gi"
  )
  for (const m of text.matchAll(beforeKeyword)) push(m[1])

  if (hasKeyword) {
    // 3) Bracketed code anywhere
    const bracketed = /[【\[（(]\s*([0-9]{4,8})\s*[】\]）)]/g
    for (const m of text.matchAll(bracketed)) push(m[1])

    // 4) Code alone on its own line (common in HTML mail flattened to text)
    for (const m of text.matchAll(/^\s*([0-9]{4,8})\s*$/gm)) push(m[1])

    // 5) Fallback: a standalone 6-digit number (the most common shape),
    //    only because a keyword exists somewhere in the mail.
    if (found.length === 0) {
      for (const m of text.matchAll(/(?<!\d)([0-9]{6})(?!\d)/g)) push(m[1])
    }
  }

  return found.slice(0, max)
}
