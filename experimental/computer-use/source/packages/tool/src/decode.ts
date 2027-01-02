/**
 * Decoders: a function from `unknown` to a typed value or `null`, composed from a few pieces, so
 * input from outside (a page's message, a field of the wire) is parsed once at the edge and the
 * code behind it takes typed values (LS-TS-3). No dependency: the shapes here are small.
 */
export type Decoder<T> = (input: unknown) => T | null

/** Whether it is a plain object: neither null nor a list. */
const isRecord = (input: unknown): input is Record<string, unknown> =>
  typeof input === 'object' && input !== null && !Array.isArray(input)

/** A plain object, its fields still to be read. */
export const object: Decoder<Readonly<Record<string, unknown>>> = (input) =>
  isRecord(input) ? input : null

export const string: Decoder<string> = (input) => (typeof input === 'string' ? input : null)

export const number: Decoder<number> = (input) =>
  typeof input === 'number' && Number.isFinite(input) ? input : null

export const boolean: Decoder<boolean> = (input) => (typeof input === 'boolean' ? input : null)

/** The literal itself, for a discriminant. */
export function literal<const T extends string>(value: T): Decoder<T> {
  return (input) => (input === value ? value : null)
}

export function array<T>(item: Decoder<T>): Decoder<readonly T[]> {
  return (input) => {
    if (!Array.isArray(input)) return null
    const out: T[] = []
    for (const entry of input) {
      const value = item(entry)
      if (value === null) return null
      out.push(value)
    }
    return out
  }
}

type Shape = Record<string, Decoder<unknown>>
type Decoded<S extends Shape> = {
  readonly [K in keyof S]: S[K] extends Decoder<infer T> ? T : never
}

/** An object with these fields, each decoded; extra fields are dropped. */
export function fields<S extends Shape>(shape: S): Decoder<Decoded<S>> {
  return (input) => {
    if (!isRecord(input)) return null
    const out: Record<string, unknown> = {}
    for (const [key, decode] of Object.entries(shape)) {
      const value = decode(input[key] ?? null)
      if (value === null) return null
      out[key] = value
    }
    return out as Decoded<S>
  }
}

/**
 * A union told apart by a tag field: one decoder per tag value, typed over the union so a tag
 * without a decoder does not compile (LS-TYPE-3).
 */
export function tagged<const K extends string, U extends Record<K, string>>(
  key: K,
  decoders: { readonly [T in U[K]]: Decoder<Extract<U, Record<K, T>>> },
): Decoder<U> {
  return (input) => {
    if (!isRecord(input)) return null
    const tag = input[key]
    if (typeof tag !== 'string' || !Object.hasOwn(decoders, tag)) return null
    return (decoders as Record<string, Decoder<U>>)[tag]?.(input) ?? null
  }
}
