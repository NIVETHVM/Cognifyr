import { Router } from 'express'
import { query } from '../db.js'
import { requireAuth, requireRole } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth)

router.get('/', requireRole('agent', 'admin'), async (req, res) => {
  const result = await query('select * from admin_ai_rules order by created_at desc')
  res.json({ rules: result.rows })
})

router.post('/', requireRole('admin'), async (req, res) => {
  const { rule_type, condition, resulting_priority, weight } = req.body
  if (!rule_type || !condition || !resulting_priority) {
    return res.status(400).json({ error: 'rule_type, condition, and resulting_priority are required' })
  }
  const result = await query(
    `insert into admin_ai_rules (rule_type, condition, resulting_priority, weight, created_by)
     values ($1,$2,$3,$4,$5) returning *`,
    [rule_type, condition, resulting_priority, weight || 1, req.user.id]
  )
  res.status(201).json({ rule: result.rows[0] })
})

router.patch('/:id', requireRole('admin'), async (req, res) => {
  const { is_active } = req.body
  const result = await query('update admin_ai_rules set is_active = $1 where id = $2 returning *', [is_active, req.params.id])
  if (!result.rows[0]) return res.status(404).json({ error: 'Rule not found' })
  res.json({ rule: result.rows[0] })
})

router.delete('/:id', requireRole('admin'), async (req, res) => {
  await query('delete from admin_ai_rules where id = $1', [req.params.id])
  res.status(204).end()
})

export default router
