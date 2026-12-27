// A comment's three marks, built as DOM nodes so nothing typed is ever read as HTML: **bold** as
// <strong>, `code` as <code>, and [text](url) as a link only when the url is http or https; any
// other link stays the text it was.

const MARK = /\*\*([^*]+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g

function element(tag, text) {
  const el = document.createElement(tag)
  el.textContent = text
  return el
}

/** The nodes that show `body` with its marks. */
function renderMarks(body) {
  const nodes = []
  let last = 0
  for (const m of body.matchAll(MARK)) {
    const [whole, bold, code, label, url] = m
    let node
    if (bold !== undefined) node = element('strong', bold)
    else if (code !== undefined) node = element('code', code)
    else if (/^https?:\/\//i.test(url)) {
      node = element('a', label)
      node.setAttribute('href', url)
      node.setAttribute('rel', 'noopener noreferrer')
      node.setAttribute('target', '_blank')
    } else continue
    if (m.index > last) nodes.push(document.createTextNode(body.slice(last, m.index)))
    nodes.push(node)
    last = m.index + whole.length
  }
  if (last < body.length) nodes.push(document.createTextNode(body.slice(last)))
  return nodes
}
