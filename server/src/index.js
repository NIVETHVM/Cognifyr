import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import authRoutes from './routes/auth.js'
import ticketRoutes from './routes/tickets.js'
import aiRoutes from './routes/ai.js'
import adminRulesRoutes from './routes/adminRules.js'
import userRoutes from './routes/users.js'

dotenv.config()

const app = express()
app.use(cors())
app.use(express.json())

app.get('/health', (req, res) => res.json({ ok: true }))

app.use('/api/auth', authRoutes)
app.use('/api/tickets', ticketRoutes)
app.use('/api/ai', aiRoutes)
app.use('/api/admin/rules', adminRulesRoutes)
app.use('/api/users', userRoutes)

// centralized error fallback
app.use((err, req, res, next) => {
  console.error(err)
  res.status(500).json({ error: 'Internal server error' })
})

const PORT = process.env.PORT || 4000
app.listen(PORT, () => console.log(`Server running on port ${PORT}`))
