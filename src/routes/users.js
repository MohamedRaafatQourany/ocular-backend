import { Router } from 'express';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { auth, allow } from '../middleware/auth.js';

const router = Router();
router.use(auth, allow('admin'));

// getAll
router.get('/', async (req, res) => res.json(await User.find().sort('-createdAt')));

// get specific
router.get('/:id', async (req, res) => {
  const user = await User.findById(req.params.id);
  user ? res.json(user) : res.status(404).json({ message: 'Not found' });
});

// addUser (doctor / admin / patient)
router.post('/', async (req, res) => {
  const { name, email, password, role } = req.body;
  if (!name || !email || !password) return res.status(400).json({ message: 'All fields are required' });
  if (await User.findOne({ email })) return res.status(400).json({ message: 'Email already registered' });
  const user = await User.create({ name, email, role, password: await bcrypt.hash(password, 10) });
  res.status(201).json(user);
});

// updateUser
router.patch('/:id', async (req, res) => {
  const update = { ...req.body };
  if (update.password) update.password = await bcrypt.hash(update.password, 10);
  const user = await User.findByIdAndUpdate(req.params.id, update, { new: true });
  user ? res.json(user) : res.status(404).json({ message: 'Not found' });
});

// softDeleteUser
router.patch('/:id/soft-delete', async (req, res) => {
  const user = await User.findByIdAndUpdate(req.params.id, { isDeleted: true }, { new: true });
  user ? res.json(user) : res.status(404).json({ message: 'Not found' });
});

// deleteUser
router.delete('/:id', async (req, res) => {
  if (String(req.user._id) === req.params.id) return res.status(400).json({ message: "You can't delete yourself" });
  await User.findByIdAndDelete(req.params.id);
  res.json({ message: 'Deleted' });
});

export default router;
