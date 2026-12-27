/** A Markdown file imported as text (`with { type: 'text' }`): the bundler inlines it. */
declare module '*.md' {
  const text: string
  export default text
}
