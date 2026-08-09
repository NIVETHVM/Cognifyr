import { Router } from 'express'
import { query } from '../db.js'
import { requireAuth, requireRole } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth)

router.get('/agents', requireRole('agent', 'admin'), async (req, res) => {
  const result = await query(`select id, full_name, email from users where role = 'agent' order by full_name`)
  res.json({ agents: result.rows })
})

export default router
