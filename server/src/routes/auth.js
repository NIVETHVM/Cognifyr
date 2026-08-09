import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { query } from '../db.js'

const router = Router()

function signToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, email: user.email, full_name: user.full_name },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  )
}

router.post('/signup', async (req, res) => {
  const { full_name, email, password } = req.body
  if (!full_name || !email || !password) return res.status(400).json({ error: 'full_name, email, password are required' })
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' })

  try {
    const existing = await query('select id from users where email = $1', [email])
    if (existing.rows.length > 0) return res.status(409).json({ error: 'Email already registered' })

    const hash = await bcrypt.hash(password, 10)
    const result = await query(
      `insert into users (full_name, email, password_hash, role)
       values ($1, $2, $3, 'customer') returning id, full_name, email, role, customer_type`,
      [full_name, email, hash]
    )
    const user = result.rows[0]
    res.status(201).json({ token: signToken(user), user })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.post('/login', async (req, res) => {
  const { email, password } = req.body
  if (!email || !password) return res.status(400).json({ error: 'email and password are required' })

  try {
    const result = await query('select * from users where email = $1', [email])
    const user = result.rows[0]
    if (!user) return res.status(401).json({ error: 'Invalid email or password' })

    const valid = await bcrypt.compare(password, user.password_hash)
    if (!valid) return res.status(401).json({ error: 'Invalid email or password' })

    const { password_hash, ...safeUser } = user
    res.json({ token: signToken(user), user: safeUser })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.get('/me', async (req, res) => {
  // used by frontend on refresh to re-validate token and fetch fresh profile
  const header = req.headers.authorization
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null
  if (!token) return res.status(401).json({ error: 'Missing token' })
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET)
    const result = await query('select id, full_name, email, role, customer_type from users where id = $1', [payload.id])
    if (!result.rows[0]) return res.status(401).json({ error: 'User not found' })
    res.json({ user: result.rows[0] })
  } catch {
    res.status(401).json({ error: 'Invalid token' })
  }
})

export default router
