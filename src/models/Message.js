import mongoose from 'mongoose';

// Patient <-> doctor conversation about one scan. A message can carry a file (e.g. a prescription).
const messageSchema = new mongoose.Schema(
  {
    scan: { type: mongoose.Schema.Types.ObjectId, ref: 'Scan', required: true, index: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: String,
    attachment: {
      kind: { type: String, enum: ['prescription', 'file'] },
      name: String,
      mime: String,
      data: String, // base64 data URL
    },
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

export default mongoose.model('Message', messageSchema);
