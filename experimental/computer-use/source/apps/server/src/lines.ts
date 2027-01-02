/** Lines out of a stream that comes in parts, each whole, however it was cut. */
export function lines(heard: (line: string) => void): (part: string) => void {
  let parts: string[] = []
  return (part) => {
    const [first = '', ...rest] = part.split('\n')
    parts.push(first)
    for (const next of rest) {
      const line = parts.join('')
      parts = [next]
      heard(line)
    }
  }
}
