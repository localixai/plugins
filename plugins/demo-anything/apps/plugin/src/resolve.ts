/**
 * The resolve hook `register.ts` installs: `playwright` and its subpaths are looked up as if
 * imported from a file in the data folder, where the launcher installed them.
 */
interface Context {
  readonly parentURL?: string | undefined
  readonly conditions: readonly string[]
  readonly importAttributes: Record<string, string>
}
type Next = (specifier: string, context: Context) => Promise<unknown>

let parent = ''

export const initialize = (data: { readonly parent: string }): void => {
  parent = data.parent
}

export const resolve = (specifier: string, context: Context, next: Next): Promise<unknown> =>
  /^playwright(?:\/|$)/.test(specifier) && parent
    ? next(specifier, { ...context, parentURL: parent })
    : next(specifier, context)
