// Turns a title into a URL slug.
//
// Rules: lowercase; accents dropped (é → e); every run of characters other than a-z and 0-9
// becomes one hyphen; no hyphen at either end. With `maxLength`, the slug is cut to at most that
// many characters at a hyphen, never mid-word, and never ends with a hyphen.

export function slugify(text, options = {}) {
  return text
}
