import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import User from './models/User.js';
import authRoutes from './routes/auth.js';
import scanRoutes from './routes/scans.js';
import userRoutes from './routes/users.js';
import appointmentRoutes from './routes/appointments.js';

// Connect to MongoDB once and reuse the connection (works locally and on Vercel)
let ready = null;
function connectDB() {
  if (!ready) {
    ready = mongoose.connect(process.env.MONGO_URI).then(async () => {
      console.log('MongoDB connected');
      const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
      if (ADMIN_EMAIL && ADMIN_PASSWORD && !(await User.findOne({ email: ADMIN_EMAIL.toLowerCase() }))) {
        await User.create({ name: 'Admin', email: ADMIN_EMAIL, password: await bcrypt.hash(ADMIN_PASSWORD, 10), role: 'admin' });
        console.log('Admin created:', ADMIN_EMAIL);
      }
    }).catch((err) => { ready = null; throw err; });
  }
  return ready;
}

const app = express();
app.use(cors());
app.use(express.json());
app.use(async (req, res, next) => {
  try { await connectDB(); next(); } catch (err) { next(err); }
});

app.get('/', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', authRoutes);
app.use('/api/scans', scanRoutes);
app.use('/api/users', userRoutes);
app.use('/api/appointments', appointmentRoutes);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: err.message || 'Server error' });
});

// Local development: `npm run dev`. On Vercel the exported app is used directly.
if (!process.env.VERCEL) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
}

export default app;
