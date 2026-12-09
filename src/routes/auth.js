import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { auth, allow } from '../middleware/auth.js';

const router = Router();
const sign = (user) => jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });

// Patient sign up
router.post('/signup', async (req, res) => {
  const { name, email, password, age } = req.body;
  if (!name || !email || !password) return res.status(400).json({ message: 'All fields are required' });
  if (await User.findOne({ email: email.toLowerCase() })) return res.status(400).json({ message: 'Email already registered' });
  const user = await User.create({ name, email, age, password: await bcrypt.hash(password, 10), role: 'patient' });
  res.status(201).json({ message: 'Registration done successfully', user });
});

// Sign in (all roles)
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email?.toLowerCase(), isDeleted: false });
  if (!user || !(await bcrypt.compare(password || '', user.password)))
    return res.status(400).json({ message: 'Account not found or wrong password' });
  res.json({ token: sign(user), user });
});

// getMyAccount
router.get('/me', auth, (req, res) => res.json(req.user));

// Update my account (name, age, password)
router.patch('/me', auth, async (req, res) => {
  const { name, age, password } = req.body;
  if (name) req.user.name = name;
  if (age !== undefined) req.user.age = age;
  if (password) req.user.password = await bcrypt.hash(password, 10);
  await req.user.save();
  res.json(req.user);
});

// Doctors list (scan department picks the reviewing doctor)
router.get('/doctors', auth, allow('scanner', 'admin'), async (req, res) => {
  res.json(await User.find({ role: 'doctor', isDeleted: false }).select('name email').sort('name'));
});

export default router;
