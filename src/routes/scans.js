import { Router } from 'express';
import multer from 'multer';
import Scan from '../models/Scan.js';
import { auth, allow } from '../middleware/auth.js';
import { generateReport } from '../report.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

// Scanner: send the photo to the Flask model API
async function scanPhoto(file) {
  const form = new FormData();
  form.append('image', new Blob([file.buffer], { type: file.mimetype }), file.originalname);
  const r = await fetch(`${process.env.ML_API_URL}/predict`, { method: 'POST', body: form });
  if (!r.ok) throw new Error(`Model API error ${r.status}`);
  return r.json();
}

// Patient: upload photo -> scan -> save
router.post('/', auth, allow('patient'), upload.single('image'), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Choose an image' });
  try {
    const result = await scanPhoto(req.file);
    const report = await generateReport(result);
    const scan = await Scan.create({
      patient: req.user._id,
      image: `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`,
      prediction: result.prediction,
      confidence: result.confidence,
      probabilities: result.probabilities,
      report,
    });
    res.status(201).json(scan);
  } catch (e) {
    console.error(e);
    res.status(502).json({ message: 'The model API is not responding. It may be waking up, try again in a minute.' });
  }
});

// Patient: my requests
router.get('/mine', auth, allow('patient'), async (req, res) => {
  res.json(await Scan.find({ patient: req.user._id }).populate('doctor', 'name').sort('-createdAt'));
});

// Doctor/Admin: all scans (optional ?status=pending)
router.get('/', auth, allow('doctor', 'admin'), async (req, res) => {
  const filter = req.query.status ? { status: req.query.status } : {};
  res.json(await Scan.find(filter).populate('patient', 'name email').populate('doctor', 'name').sort('-createdAt'));
});

// Doctor: my reviewed requests
router.get('/reviewed', auth, allow('doctor'), async (req, res) => {
  res.json(await Scan.find({ doctor: req.user._id }).populate('patient', 'name email').sort('-updatedAt'));
});

// Doctor/Admin: specific scan
router.get('/:id', auth, allow('doctor', 'admin'), async (req, res) => {
  const scan = await Scan.findById(req.params.id).populate('patient', 'name email').populate('doctor', 'name');
  scan ? res.json(scan) : res.status(404).json({ message: 'Not found' });
});

// Doctor: accept / decline
for (const action of ['accept', 'decline']) {
  router.patch(`/:id/${action}`, auth, allow('doctor'), async (req, res) => {
    const scan = await Scan.findByIdAndUpdate(
      req.params.id,
      { status: action === 'accept' ? 'accepted' : 'declined', doctor: req.user._id, doctorNote: req.body.note || '' },
      { new: true }
    );
    scan ? res.json(scan) : res.status(404).json({ message: 'Not found' });
  });
}

export default router;
