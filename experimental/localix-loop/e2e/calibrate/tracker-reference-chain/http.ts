// What every route shares: JSON answers, errors as thrown values, the body and its field checks.

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

export const fail = (status: number, message: string): never => {
  throw new HttpError(status, message)
}

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...headers } })

export const noContent = (headers: Record<string, string> = {}) => new Response(null, { status: 204, headers })

/** The request's body as a JSON object; anything else is 400. */
export async function body(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text()
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    fail(400, 'the body is not valid JSON')
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(400, 'the body must be an object')
  return value as Record<string, unknown>
}

export function str(value: unknown, field: string): string {
  if (typeof value !== 'string') fail(400, `${field} must be a string`)
  return value as string
}

/** A trimmed string of `min` to `max` characters. */
export function text(value: unknown, field: string, min: number, max: number): string {
  const s = str(value, field).trim()
  if (s.length < min || s.length > max) fail(400, `${field} must be ${min} to ${max} characters`)
  return s
}
