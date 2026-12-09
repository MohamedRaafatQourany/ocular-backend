import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User, { SECURITY_QUESTIONS } from '../models/User.js';
import { auth, allow } from '../middleware/auth.js';

const router = Router();
const sign = (user) => jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
const norm = (s) => String(s || '').trim().toLowerCase();

router.get('/security-questions', (req, res) => res.json(SECURITY_QUESTIONS));

// Patient sign up
router.post('/signup', async (req, res) => {
  const { name, email, password, age, phone, securityQuestion, securityAnswer } = req.body;
  if (!name || !email || !password) return res.status(400).json({ message: 'All fields are required' });
  if (!SECURITY_QUESTIONS.includes(securityQuestion) || !norm(securityAnswer))
    return res.status(400).json({ message: 'Choose a security question and answer it' });
  if (await User.findOne({ email: email.toLowerCase() })) return res.status(400).json({ message: 'Email already registered' });
  const user = await User.create({
    name, email, age, phone, role: 'patient',
    password: await bcrypt.hash(password, 10),
    securityQuestion, securityAnswer: await bcrypt.hash(norm(securityAnswer), 10),
  });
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

// Forgot password, step 1: get the account's security question
router.post('/forgot', async (req, res) => {
  const user = await User.findOne({ email: req.body.email?.toLowerCase(), isDeleted: false });
  if (!user?.securityQuestion)
    return res.status(400).json({ message: "This account can't reset its password here. Please ask the admin to reset it." });
  res.json({ question: user.securityQuestion });
});

// Forgot password, step 2: check the answer and save the new password
router.post('/reset', async (req, res) => {
  const { email, answer, password } = req.body;
  if (!password || password.length < 6) return res.status(400).json({ message: 'Password must be at least 6 characters' });
  const user = await User.findOne({ email: email?.toLowerCase(), isDeleted: false });
  if (!user?.securityAnswer || !(await bcrypt.compare(norm(answer), user.securityAnswer)))
    return res.status(400).json({ message: 'The answer is not correct' });
  user.password = await bcrypt.hash(password, 10);
  await user.save();
  res.json({ message: 'Password changed. You can sign in now.' });
});

// getMyAccount
router.get('/me', auth, (req, res) => res.json(req.user));

// Update my account
router.patch('/me', auth, async (req, res) => {
  const { name, age, phone, password, securityQuestion, securityAnswer } = req.body;
  if (name) req.user.name = name;
  if (age !== undefined) req.user.age = age;
  if (phone !== undefined) req.user.phone = phone;
  if (password) req.user.password = await bcrypt.hash(password, 10);
  if (securityQuestion && SECURITY_QUESTIONS.includes(securityQuestion) && norm(securityAnswer)) {
    req.user.securityQuestion = securityQuestion;
    req.user.securityAnswer = await bcrypt.hash(norm(securityAnswer), 10);
  }
  await req.user.save();
  res.json(req.user);
});

// Doctors list (scan department picks a reviewer, patients book appointments)
router.get('/doctors', auth, allow('scanner', 'admin', 'patient'), async (req, res) => {
  res.json(await User.find({ role: 'doctor', isDeleted: false }).select('name email').sort('name'));
});

export default router;
