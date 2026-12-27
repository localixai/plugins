// Glob patterns for protected paths, matched against repository-relative POSIX paths.
//
// `**` spans directories, `*` and `?` stay within one segment. A pattern with no glob character
// matches that path and everything under it, so `tests` protects the whole folder.

const cache = new Map()

function toRegExp(pattern) {
  let source = ''
  let i = 0
  const clean = pattern.replace(/^\.\//, '').replace(/\/+$/, '')
  while (i < clean.length) {
    const c = clean[i]
    if (c === '*' && clean[i + 1] === '*') {
      const slash = clean[i + 2] === '/'
      source += slash ? '(?:.*/)?' : '.*'
      i += slash ? 3 : 2
    } else if (c === '*') {
      source += '[^/]*'
      i++
    } else if (c === '?') {
      source += '[^/]'
      i++
    } else {
      source += c.replace(/[.+^${}()|[\]\\]/g, '\\$&')
      i++
    }
  }
  const hasGlob = /[*?]/.test(clean)
  return new RegExp(`^${source}${hasGlob ? '' : '(?:/.*)?'}$`)
}

/** Whether `path` (relative, POSIX) matches `pattern`. */
export function matches(pattern, path) {
  let re = cache.get(pattern)
  if (!re) {
    re = toRegExp(pattern)
    cache.set(pattern, re)
  }
  return re.test(path.replace(/^\.\//, ''))
}

/** The patterns among `patterns` that `path` matches. */
export function matchingPatterns(patterns, path) {
  return patterns.filter((pattern) => matches(pattern, path))
}

/** Whether any pattern matches `path`. */
export function isProtected(patterns, path) {
  return patterns.some((pattern) => matches(pattern, path))
}
