/**
 * Safe track-size DSL: literals, comma lists, and a whitelist expression language. Never uses eval
 * / Function.
 */

export type DslVars = {
  i: number
  n: number
  W: number
  g: number
}

const MAX_EXPR = 200

/** Parse a comma-separated list of finite numbers, or null if not a pure list. */
export function parseNumberList(src: string): number[] | null {
  const parts = src
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p.length > 0)
  if (parts.length === 0) return null
  const out: number[] = []
  for (const p of parts) {
    if (!/^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(p)) return null
    const v = Number(p)
    if (!Number.isFinite(v) || v < 0) return null
    out.push(v)
  }
  return out
}

type Tok =
  | { k: 'num'; v: number }
  | { k: 'id'; v: string }
  | { k: 'op'; v: string }
  | { k: 'lp' }
  | { k: 'rp' }
  | { k: 'comma' }
  | { k: 'q' }
  | { k: 'colon' }

const ID_RE = /^[A-Za-z_][A-Za-z0-9_]*/
const NUM_RE = /^[0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/
const TWO = [
  ['==', '=='],
  ['!=', '!='],
  ['<=', '<='],
  ['>=', '>='],
] as const

function tokenize(src: string): Tok[] | null {
  const s = src.replaceAll(/\s+/g, '')
  if (s.length === 0 || s.length > MAX_EXPR) return null
  const out: Tok[] = []
  let i = 0
  while (i < s.length) {
    const rest = s.slice(i)
    let matched = false
    for (const [lit, op] of TWO) {
      if (rest.startsWith(lit)) {
        out.push({ k: 'op', v: op })
        i += lit.length
        matched = true
        break
      }
    }
    if (matched) continue
    const ch = s[i]!
    if (ch === '(') {
      out.push({ k: 'lp' })
      i++
      continue
    }
    if (ch === ')') {
      out.push({ k: 'rp' })
      i++
      continue
    }
    if (ch === ',') {
      out.push({ k: 'comma' })
      i++
      continue
    }
    if (ch === '?') {
      out.push({ k: 'q' })
      i++
      continue
    }
    if (ch === ':') {
      out.push({ k: 'colon' })
      i++
      continue
    }
    if ('+-*/%<>'.includes(ch)) {
      out.push({ k: 'op', v: ch })
      i++
      continue
    }
    const nm = NUM_RE.exec(rest)
    if (nm) {
      out.push({ k: 'num', v: Number(nm[0]) })
      i += nm[0].length
      continue
    }
    const id = ID_RE.exec(rest)
    if (id) {
      out.push({ k: 'id', v: id[0] })
      i += id[0].length
      continue
    }
    return null
  }
  return out
}

type Node =
  | { t: 'num'; v: number }
  | { t: 'var'; v: keyof DslVars }
  | { t: 'bin'; op: string; a: Node; b: Node }
  | { t: 'call'; name: string; args: Node[] }
  | { t: 'tern'; c: Node; a: Node; b: Node }
  | { t: 'neg'; a: Node }

const VARS = new Set(['i', 'n', 'W', 'g'])
const FUNCS = new Set(['sin', 'cos', 'lerp', 'min', 'max', 'abs', 'pi'])
const CMP = new Set(['<', '>', '<=', '>=', '==', '!='])

class Parser {
  private i = 0
  constructor(private readonly toks: Tok[]) {}

  parse(): Node | null {
    const n = this.parseTern()
    return n != null && this.i === this.toks.length ? n : null
  }

  private peek(): Tok | undefined {
    return this.toks[this.i]
  }

  private take(): Tok | undefined {
    return this.toks[this.i++]
  }

  private parseTern(): Node | null {
    const c = this.parseCmp()
    if (c == null) return null
    if (this.peek()?.k !== 'q') return c
    this.take()
    const a = this.parseTern()
    if (a == null || this.peek()?.k !== 'colon') return null
    this.take()
    const b = this.parseTern()
    return b == null ? null : { t: 'tern', c, a, b }
  }

  private parseCmp(): Node | null {
    return this.parseBin(this.parseAdd.bind(this), (p) => p?.k === 'op' && CMP.has(p.v))
  }

  private parseAdd(): Node | null {
    return this.parseBin(
      this.parseMul.bind(this),
      (p) => p?.k === 'op' && (p.v === '+' || p.v === '-'),
    )
  }

  private parseMul(): Node | null {
    return this.parseBin(
      this.parseUnary.bind(this),
      (p) => p?.k === 'op' && (p.v === '*' || p.v === '/' || p.v === '%'),
    )
  }

  private parseBin(next: () => Node | null, pred: (p: Tok | undefined) => boolean): Node | null {
    let left = next()
    if (left == null) return null
    for (;;) {
      const p = this.peek()
      if (!pred(p) || p?.k !== 'op') break
      this.take()
      const right = next()
      if (right == null) return null
      left = { t: 'bin', op: p.v, a: left, b: right }
    }
    return left
  }

  private parseUnary(): Node | null {
    const p = this.peek()
    if (p?.k === 'op' && p.v === '-') {
      this.take()
      const a = this.parseUnary()
      return a == null ? null : { t: 'neg', a }
    }
    if (p?.k === 'op' && p.v === '+') {
      this.take()
      return this.parseUnary()
    }
    return this.parsePrimary()
  }

  private parseCallArgs(): Node[] | null {
    const args: Node[] = []
    if (this.peek()?.k === 'rp') return args
    for (;;) {
      const a = this.parseTern()
      if (a == null) return null
      args.push(a)
      if (this.peek()?.k !== 'comma') break
      this.take()
    }
    return args
  }

  private parsePrimary(): Node | null {
    const p = this.take()
    if (!p) return null
    if (p.k === 'num') return { t: 'num', v: p.v }
    if (p.k === 'lp') {
      const inner = this.parseTern()
      return inner != null && this.take()?.k === 'rp' ? inner : null
    }
    if (p.k !== 'id') return null
    if (p.v === 'pi') return { t: 'num', v: Math.PI }
    if (VARS.has(p.v)) return { t: 'var', v: p.v as keyof DslVars }
    if (!FUNCS.has(p.v) || this.peek()?.k !== 'lp') return null
    this.take()
    const args = this.parseCallArgs()
    if (args == null || this.take()?.k !== 'rp') return null
    return { t: 'call', name: p.v, args }
  }
}

const BIN: Record<string, (a: number, b: number) => number> = {
  '+': (a, b) => a + b,
  '-': (a, b) => a - b,
  '*': (a, b) => a * b,
  '/': (a, b) => (b === 0 ? 0 : a / b),
  '%': (a, b) => (b === 0 ? 0 : a % b),
  '<': (a, b) => (a < b ? 1 : 0),
  '>': (a, b) => (a > b ? 1 : 0),
  '<=': (a, b) => (a <= b ? 1 : 0),
  '>=': (a, b) => (a >= b ? 1 : 0),
  '==': (a, b) => (a === b ? 1 : 0),
  '!=': (a, b) => (a === b ? 0 : 1),
}

function callFn(name: string, args: number[]): number {
  if (name === 'sin') return Math.sin(args[0] ?? 0)
  if (name === 'cos') return Math.cos(args[0] ?? 0)
  if (name === 'abs') return Math.abs(args[0] ?? 0)
  if (name === 'min') return Math.min(...(args.length > 0 ? args : [0]))
  if (name === 'max') return Math.max(...(args.length > 0 ? args : [0]))
  if (name === 'lerp') {
    const a = args[0] ?? 0
    const b = args[1] ?? 0
    const t = args[2] ?? 0
    return a + (b - a) * t
  }
  return 0
}

function evalNode(n: Node, vars: DslVars): number {
  if (n.t === 'num') return n.v
  if (n.t === 'var') return vars[n.v]
  if (n.t === 'neg') return -evalNode(n.a, vars)
  if (n.t === 'tern') return evalNode(n.c, vars) ? evalNode(n.a, vars) : evalNode(n.b, vars)
  if (n.t === 'bin') {
    const fn = BIN[n.op]
    return fn ? fn(evalNode(n.a, vars), evalNode(n.b, vars)) : 0
  }
  return callFn(
    n.name,
    n.args.map((a) => evalNode(a, vars)),
  )
}

/**
 * Evaluate a size expression. Accepts a single number, a comma list (uses index `i % len`), or a
 * safe DSL expression. Returns null on parse failure.
 */
export function evalSizeExpr(expr: string, vars: DslVars): number | null {
  const trimmed = expr.trim()
  if (!trimmed) return null
  const list = parseNumberList(trimmed)
  if (list) {
    const v = list[vars.i % list.length]
    return v == null || !Number.isFinite(v) ? null : Math.max(0, v)
  }
  const toks = tokenize(trimmed)
  if (!toks) return null
  const ast = new Parser(toks).parse()
  if (!ast) return null
  const v = evalNode(ast, vars)
  if (!Number.isFinite(v) || v < 0) return null
  return v
}
