// A small language: 32-bit integers, arrays, while and if. This runs a program by walking its tree.
//
//   let n = input;  let a = array 100;  a[n % 100] = n * 31;
//   while n > 0 { if n & 1 { n = n * 3 + 1; } else { n = n >> 1; } }  print n;

const TOKEN = /\s*(\d+|[a-z_]\w*|<<|>>|<=|==|[-+*/%&|^<>=;{}()[\]])/gy

function tokens(source) {
  TOKEN.lastIndex = 0
  const found = []
  for (let match; (match = TOKEN.exec(source)); ) found.push(match[1])
  return found
}

// From the loosest to the tightest.
const RANK = [['|'], ['^'], ['&'], ['=='], ['<', '<=', '>'], ['<<', '>>'], ['+', '-'], ['*', '/', '%']]

/** The tree of a program: arrays whose first item names what they are. */
export function parse(source) {
  const list = tokens(source)
  let at = 0
  const take = (want) => {
    if (want !== undefined && list[at] !== want) throw new Error(`expected ${want}, found ${list[at]}`)
    return list[at++]
  }
  const atom = () => {
    const token = take()
    if (/^\d/.test(token)) return ['number', Number(token) | 0]
    if (token === '(') {
      const inner = expression()
      take(')')
      return inner
    }
    if (token === 'input') return ['input']
    if (token === 'array') return ['array', atom()]
    if (list[at] !== '[') return ['name', token]
    take('[')
    const index = expression()
    take(']')
    return ['item', token, index]
  }
  const expression = (rank = 0) => {
    if (rank === RANK.length) return atom()
    let left = expression(rank + 1)
    while (RANK[rank].includes(list[at])) left = ['binary', take(), left, expression(rank + 1)]
    return left
  }
  const block = () => {
    const body = []
    take('{')
    while (list[at] !== '}') body.push(statement())
    take('}')
    return body
  }
  const statement = () => {
    const token = take()
    if (token === 'while') return ['while', expression(), block()]
    if (token === 'if') {
      const test = expression()
      const yes = block()
      const no = list[at] === 'else' ? (take(), block()) : []
      return ['if', test, yes, no]
    }
    let made
    if (token === 'print') made = ['print', expression()]
    else if (token === 'let') made = ['set', take(), (take('='), expression())]
    else if (list[at] === '[') {
      take('[')
      const index = expression()
      take(']')
      take('=')
      made = ['put', token, index, expression()]
    } else made = ['set', token, (take('='), expression())]
    take(';')
    return made
  }
  const program = []
  while (at < list.length) program.push(statement())
  return program
}

/** Runs a program on one number; returns what it prints. */
export function run(source, input) {
  const names = new Map()
  const printed = []
  const value = (node) => {
    switch (node[0]) {
      case 'number': return node[1]
      case 'input': return input
      case 'name': return names.get(node[1])
      case 'array': return new Int32Array(value(node[1]))
      case 'item': return names.get(node[1])[value(node[2])]
    }
    const left = value(node[2])
    const right = value(node[3])
    switch (node[1]) {
      case '+': return (left + right) | 0
      case '-': return (left - right) | 0
      case '*': return Math.imul(left, right)
      case '/': return (left / right) | 0
      case '%': return (left % right) | 0
      case '&': return left & right
      case '|': return left | right
      case '^': return left ^ right
      case '<<': return left << right
      case '>>': return left >> right
      case '<': return left < right ? 1 : 0
      case '<=': return left <= right ? 1 : 0
      case '>': return left > right ? 1 : 0
      case '==': return left === right ? 1 : 0
    }
  }
  const perform = (body) => {
    for (const node of body) {
      switch (node[0]) {
        case 'set': names.set(node[1], value(node[2])); break
        case 'put': names.get(node[1])[value(node[2])] = value(node[3]); break
        case 'print': printed.push(value(node[1])); break
        case 'if': perform(value(node[1]) ? node[2] : node[3]); break
        case 'while': while (value(node[1])) perform(node[2])
      }
    }
  }
  perform(parse(source))
  return printed
}
