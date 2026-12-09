import { Router } from 'express';
import multer from 'multer';
import Scan from '../models/Scan.js';
import User from '../models/User.js';
import Message from '../models/Message.js';
import { auth, allow } from '../middleware/auth.js';
import { generateReport } from '../report.js';
import { waitUntil } from '@vercel/functions';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 4 * 1024 * 1024 } });
const DIAGNOSES = ['cataract', 'diabetic_retinopathy', 'glaucoma', 'normal'];
const FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const isMember = (scan, user) =>
  user.role === 'admin' || [scan.patient, scan.doctor].some((p) => String(p?._id || p) === String(user._id));
const withPeople = (q) =>
  q.populate('patient', 'name email age').populate('doctor', 'name email').populate('scanner', 'name email');

// scanPhoto: send the photo to the Flask model API
async function runModel(file) {
  const form = new FormData();
  form.append('image', new Blob([file.buffer], { type: file.mimetype }), file.originalname);
  const r = await fetch(`${process.env.ML_API_URL}/predict`, { method: 'POST', body: form, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`Model API error ${r.status}`);
  return r.json();
}

// Scan department: add scan (photo + patient email + doctor)
router.post('/', auth, allow('scanner'), upload.single('image'), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Choose a fundus image' });
  const patient = await User.findOne({ email: req.body.patientEmail?.toLowerCase(), role: 'patient', isDeleted: false });
  if (!patient) return res.status(400).json({ message: 'No patient account with this email' });
  const doctor = await User.findOne({ _id: req.body.doctorId, role: 'doctor', isDeleted: false });
  if (!doctor) return res.status(400).json({ message: 'Choose a doctor' });

  let result;
  try {
    result = await runModel(req.file);
  } catch (e) {
    console.error(e);
    return res.status(502).json({ message: 'The model API is not responding, try again in a minute.' });
  }
  const scan = await Scan.create({
    patient: patient._id,
    scanner: req.user._id,
    doctor: doctor._id,
    image: `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`,
    prediction: result.prediction,
    confidence: result.confidence,
    probabilities: result.probabilities,
  });
  res.status(201).json(await withPeople(Scan.findById(scan._id)));
  // The AI report is written after the response, so the scan department doesn't wait for it
  if (process.env.GEMINI_API_KEY) {
    waitUntil(generateReport(result).then((report) => report && Scan.updateOne({ _id: scan._id }, { report })).catch((e) => console.error(e)));
  }
});

// getMyRequests — patient: my results, scanner: scans I added, doctor: requests assigned to me
router.get('/mine', auth, allow('patient', 'scanner', 'doctor'), async (req, res) => {
  const filter = { [req.user.role]: req.user._id };
  if (req.query.status) filter.status = req.query.status;
  const scans = await withPeople(Scan.find(filter)).sort('-createdAt').lean();
  const unread = await Message.aggregate([
    { $match: { scan: { $in: scans.map((s) => s._id) }, readBy: { $ne: req.user._id } } },
    { $group: { _id: '$scan', n: { $sum: 1 } } },
  ]);
  const byScan = Object.fromEntries(unread.map((u) => [String(u._id), u.n]));
  res.json(scans.map((s) => ({ ...s, unread: byScan[String(s._id)] || 0 })));
});

// Admin: all scans
router.get('/', auth, allow('admin'), async (req, res) => {
  res.json(await withPeople(Scan.find()).sort('-createdAt'));
});

// getSpecificScanned
router.get('/:id', auth, async (req, res) => {
  const scan = await withPeople(Scan.findById(req.params.id));
  if (!scan) return res.status(404).json({ message: 'Not found' });
  const me = String(req.user._id);
  const allowed = req.user.role === 'admin' || [scan.patient?._id, scan.doctor?._id, scan.scanner?._id].some((id) => String(id) === me);
  allowed ? res.json(scan) : res.status(403).json({ message: 'Not allowed' });
});

async function review(req, res, status) {
  const scan = await Scan.findOne({ _id: req.params.id, doctor: req.user._id });
  if (!scan) return res.status(404).json({ message: 'Request not found' });
  const diagnosis = status === 'accepted' ? scan.prediction : req.body.diagnosis;
  if (!DIAGNOSES.includes(diagnosis)) return res.status(400).json({ message: 'Choose the correct diagnosis' });
  scan.status = status;
  scan.doctorResult = { diagnosis, note: req.body.note || '', reviewedAt: new Date() };
  await scan.save();
  res.json(await withPeople(Scan.findById(scan._id)));
}

// Conversation about a scan (patient <-> doctor), with optional file / prescription
router.get('/:id/messages', auth, async (req, res) => {
  const scan = await Scan.findById(req.params.id).select('patient doctor');
  if (!scan || !isMember(scan, req.user)) return res.status(404).json({ message: 'Not found' });
  await Message.updateMany({ scan: scan._id, readBy: { $ne: req.user._id } }, { $addToSet: { readBy: req.user._id } });
  res.json(await Message.find({ scan: scan._id }).populate('sender', 'name role').sort('createdAt'));
});

router.post('/:id/messages', auth, allow('patient', 'doctor'), upload.single('file'), async (req, res) => {
  const scan = await Scan.findById(req.params.id).select('patient doctor');
  if (!scan || !isMember(scan, req.user)) return res.status(404).json({ message: 'Not found' });
  const text = (req.body.text || '').trim();
  if (!text && !req.file) return res.status(400).json({ message: 'Write a message or attach a file' });
  const msg = { scan: scan._id, sender: req.user._id, text, readBy: [req.user._id] };
  if (req.file) {
    if (!FILE_TYPES.includes(req.file.mimetype)) return res.status(400).json({ message: 'Attach an image or a PDF' });
    const kind = req.user.role === 'doctor' && req.body.prescription === 'true' ? 'prescription' : 'file';
    msg.attachment = { kind, name: req.file.originalname, mime: req.file.mimetype, data: `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}` };
  }
  const created = await Message.create(msg);
  res.status(201).json(await Message.findById(created._id).populate('sender', 'name role'));
});

// Doctor: acceptScan (model result is correct)
router.patch('/:id/accept', auth, allow('doctor'), (req, res) => review(req, res, 'accepted'));
// Doctor: declineScan (change result from model's result to doctor's result)
router.patch('/:id/decline', auth, allow('doctor'), (req, res) => review(req, res, 'declined'));

export default router;
