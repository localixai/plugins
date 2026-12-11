// Accounts and sessions: signup, login, logout, me, and who is asking.

import { body, fail, json, noContent, str, text } from './http.ts'
import { type User, db, newId, save } from './store.ts'

const COOKIE = 'session'

export const publicUser = (u: User) => ({ id: u.id, email: u.email, name: u.name })

function validEmail(email: string) {
  const parts = email.split('@')
  return parts.length === 2 && parts[0].length > 0 && parts[1].length > 0 && parts[1].includes('.')
}

function signIn(user: User, status: number) {
  const token = crypto.randomUUID() + crypto.randomUUID()
  db.sessions[token] = user.id
  save('sessions')
  const cookie = `${COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000`
  return json(publicUser(user), status, { 'set-cookie': cookie })
}

function token(req: Request): string | undefined {
  for (const part of (req.headers.get('cookie') ?? '').split(';')) {
    const [name, ...rest] = part.trim().split('=')
    if (name === COOKIE) return rest.join('=')
  }
}

/** The signed-in user, or undefined. */
export function currentUser(req: Request): User | undefined {
  const t = token(req)
  const id = t ? db.sessions[t] : undefined
  return id ? db.users.find((u) => u.id === id) : undefined
}

export async function signup(req: Request) {
  const b = await body(req)
  const email = str(b.email, 'email').toLowerCase()
  if (!validEmail(email)) fail(400, 'invalid email')
  const password = str(b.password, 'password')
  if (password.length < 8) fail(400, 'the password must have at least 8 characters')
  const name = text(b.name, 'name', 1, 60)
  if (db.users.some((u) => u.email === email)) fail(409, 'an account with this email exists')
  const user: User = { id: newId(), email, name, hash: await Bun.password.hash(password) }
  db.users.push(user)
  save('users')
  return signIn(user, 201)
}

export async function login(req: Request) {
  const b = await body(req)
  const email = str(b.email, 'email').toLowerCase()
  const password = str(b.password, 'password')
  const user = db.users.find((u) => u.email === email)
  if (!user || !(await Bun.password.verify(password, user.hash))) fail(401, 'wrong email or password')
  return signIn(user!, 200)
}

export function logout(req: Request) {
  const t = token(req)
  if (t && db.sessions[t]) {
    delete db.sessions[t]
    save('sessions')
  }
  return noContent({ 'set-cookie': `${COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0` })
}

export const me = (_req: Request, user: User) => json(publicUser(user))
