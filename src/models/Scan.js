import mongoose from 'mongoose';

const scanSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    image: { type: String, required: true }, // base64 data URL
    prediction: String,
    confidence: Number,
    probabilities: { type: Map, of: Number },
    report: String, // AI-generated patient report (optional)
    status: { type: String, enum: ['pending', 'accepted', 'declined'], default: 'pending' },
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    doctorNote: String,
  },
  { timestamps: true }
);

export default mongoose.model('Scan', scanSchema);
