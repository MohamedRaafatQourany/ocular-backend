import mongoose from 'mongoose';

const scanSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    scanner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    image: { type: String, required: true }, // base64 data URL
    // modelResult
    prediction: String,
    confidence: Number,
    probabilities: { type: Map, of: Number },
    report: String, // optional AI-written patient report
    // doctorResult
    doctorResult: {
      diagnosis: String,
      note: String,
      reviewedAt: Date,
    },
    status: { type: String, enum: ['pending', 'accepted', 'declined'], default: 'pending' },
  },
  { timestamps: true }
);

export default mongoose.model('Scan', scanSchema);
