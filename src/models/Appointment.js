import mongoose from 'mongoose';

const appointmentSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: Date, required: true },
    type: { type: String, enum: ['clinic', 'online'], default: 'clinic' },
    reason: String,
    scan: { type: mongoose.Schema.Types.ObjectId, ref: 'Scan' },
    status: { type: String, enum: ['requested', 'confirmed', 'declined', 'cancelled', 'completed'], default: 'requested' },
    doctorNote: String,
  },
  { timestamps: true }
);

export default mongoose.model('Appointment', appointmentSchema);
