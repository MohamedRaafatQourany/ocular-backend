import { Router } from 'express';
import Appointment from '../models/Appointment.js';
import User from '../models/User.js';
import { auth, allow } from '../middleware/auth.js';

const router = Router();
const withPeople = (q) => q.populate('patient', 'name email age phone').populate('doctor', 'name email');

// Patient: book an appointment
router.post('/', auth, allow('patient'), async (req, res) => {
  const { doctorId, date, type, reason, scanId } = req.body;
  const doctor = await User.findOne({ _id: doctorId, role: 'doctor', isDeleted: false });
  if (!doctor) return res.status(400).json({ message: 'Choose a doctor' });
  const when = new Date(date);
  if (isNaN(when) || when < new Date()) return res.status(400).json({ message: 'Choose a future date and time' });
  const appt = await Appointment.create({ patient: req.user._id, doctor: doctor._id, date: when, type, reason, scan: scanId || undefined });
  res.status(201).json(await withPeople(Appointment.findById(appt._id)));
});

// My appointments (patient or doctor); admin sees all
router.get('/', auth, async (req, res) => {
  const filter = req.user.role === 'admin' ? {} : { [req.user.role]: req.user._id };
  if (!['patient', 'doctor', 'admin'].includes(req.user.role)) return res.json([]);
  res.json(await withPeople(Appointment.find(filter)).sort('date'));
});

// Doctor: confirm / decline / complete — Patient: cancel
router.patch('/:id', auth, allow('patient', 'doctor'), async (req, res) => {
  const appt = await Appointment.findOne({ _id: req.params.id, [req.user.role]: req.user._id });
  if (!appt) return res.status(404).json({ message: 'Appointment not found' });
  const { status, doctorNote, date } = req.body;
  const allowed = req.user.role === 'doctor' ? ['confirmed', 'declined', 'completed'] : ['cancelled'];
  if (!allowed.includes(status)) return res.status(400).json({ message: 'Not allowed' });
  appt.status = status;
  if (doctorNote !== undefined) appt.doctorNote = doctorNote;
  if (date && req.user.role === 'doctor') appt.date = new Date(date); // doctor can propose another time
  await appt.save();
  res.json(await withPeople(Appointment.findById(appt._id)));
});

export default router;
