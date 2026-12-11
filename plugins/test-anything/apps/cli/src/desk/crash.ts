/**
 * A crash report of Apple's systems (`.ips`: a header line, then the report as JSON), the same on
 * a Mac and in the iOS Simulator, read into one finding's line.
 */

interface Ips {
  readonly exception?: { readonly type?: string; readonly signal?: string }
  readonly faultingThread?: number
  readonly threads?: readonly { readonly frames?: readonly { readonly symbol?: string }[] }[]
}

/**
 * One crash as a finding's line: the exception and the first frames that name a function, read
 * from the `.ips` report (a header line, then the report as JSON), and where the report is.
 */
export function crashLine(app: string, text: string, file: string): string {
  let body: Ips = {}
  try {
    body = JSON.parse(text.slice(text.indexOf('\n') + 1)) as Ips
  } catch {
    return `crash: ${app} (${file})`
  }
  const kind = [body.exception?.type, body.exception?.signal].filter(Boolean).join(' ')
  const frames = (body.threads?.[body.faultingThread ?? 0]?.frames ?? [])
    .map((frame) => frame.symbol ?? '')
    .filter((symbol) => symbol !== '' && !symbol.startsWith('<'))
    .slice(0, 3)
  const said = [kind, frames.join(' < ')].filter((part) => part !== '').join(' at ')
  return `crash: ${app}${said === '' ? '' : `: ${said}`} (${file})`
}
