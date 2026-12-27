import type { FeedbackContext } from './model'

/**
 * Strips protocol, origin, query parameters, hash fragments, and control characters
 * so sensitive tokens, search params, or session parameters are never persisted.
 */
export function sanitizePagePath(raw: string | null | undefined): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined
  const trimmed = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim()
  if (!trimmed) return undefined

  let pathname = trimmed
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      pathname = new URL(trimmed).pathname
    } else {
      pathname = new URL(trimmed, 'https://testcraft.local').pathname
    }
  } catch {
    pathname = trimmed.split(/[?#]/)[0]
  }

  pathname = pathname.split(/[?#]/)[0].trim()
  if (!pathname.startsWith('/')) pathname = '/' + pathname.replace(/^\/+/, '')
  return pathname.slice(0, 240)
}

// Do not pass query strings or fragments from pasted links to the server.
export function cleanReportText(text: string) {
  return text.replace(/(?:https?:\/\/|\/)[^\s?#]*[?#][^\s]+/gi, link => link.split(/[?#]/, 1)[0])
}

// A reference may be a lesson title or a URL pasted by the reporter.
export function sanitizeReference(raw?: string | null) {
  const text = raw?.trim().split(/[?#]/, 1)[0].trim()
  if (!text) return null
  return /^(?:https?:)?\//i.test(text) ? sanitizePagePath(text) ?? null : text
}

/**
 * Extracts only a concise browser + OS label without storing raw User-Agent strings.
 */
export function summarizeUserAgent(ua: string | null | undefined): string | undefined {
  if (!ua || typeof ua !== 'string') return undefined
  const clean = ua.replace(/[\u0000-\u001f\u007f]/g, '')
  if (!clean) return undefined

  let browser = 'Browser'
  const matchEdge = clean.match(/Edg(?:A|iOS)?\/(\d+)/)
  const matchOpera = clean.match(/(?:OPR|Opera)\/(\d+)/)
  const matchChrome = clean.match(/(?:Chrome|CriOS)\/(\d+)/)
  const matchFirefox = clean.match(/(?:Firefox|FxiOS)\/(\d+)/)
  const matchSafari = clean.match(/Version\/(\d+).*Safari/)

  if (matchEdge) browser = `Edge ${matchEdge[1]}`
  else if (matchOpera) browser = `Opera ${matchOpera[1]}`
  else if (matchFirefox) browser = `Firefox ${matchFirefox[1]}`
  else if (matchChrome) browser = `Chrome ${matchChrome[1]}`
  else if (matchSafari) browser = `Safari ${matchSafari[1]}`

  let os = ''
  if (/Android/i.test(clean)) os = 'Android'
  else if (/iPhone|iPad|iPod/i.test(clean)) os = 'iOS'
  else if (/Windows/i.test(clean)) os = 'Windows'
  else if (/Mac OS X|Macintosh/i.test(clean)) os = 'macOS'
  else if (/Linux/i.test(clean)) os = 'Linux'

  return (os ? `${browser} · ${os}` : browser).slice(0, 80)
}

export function getAppVersion(): string {
  const raw = process.env.NEXT_PUBLIC_APP_VERSION || process.env.npm_package_version || ''
  return raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 32)
}

export function sanitizeFeedbackContext(
  raw: { page_path?: string | null; locale?: 'en' | 'ar' | null } | undefined,
  userAgent: string | null,
  fallbackLocale?: 'en' | 'ar',
): FeedbackContext {
  const page_path = sanitizePagePath(raw?.page_path)
  const locale = raw?.locale === 'ar' || raw?.locale === 'en' ? raw.locale : fallbackLocale
  const browser = summarizeUserAgent(userAgent)
  const app_version = getAppVersion()

  return {
    ...(page_path ? { page_path } : {}),
    ...(locale ? { locale } : {}),
    ...(app_version ? { app_version } : {}),
    ...(browser ? { browser } : {}),
  }
}
