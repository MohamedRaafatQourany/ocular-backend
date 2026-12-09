import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    age: { type: Number, min: 0, max: 120 },
    image: String,
    role: { type: String, enum: ['patient', 'doctor', 'scanner', 'admin'], default: 'patient' },
    isDeleted: { type: Boolean, default: false }, // soft delete
  },
  { timestamps: true }
);

userSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

export default mongoose.model('User', userSchema);
