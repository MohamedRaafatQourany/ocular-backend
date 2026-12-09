import mongoose from 'mongoose';

export const SECURITY_QUESTIONS = [
  "What is your mother's first name?",
  'What was the name of your first school?',
  'In which city were you born?',
  'What is the name of your favourite teacher?',
];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    age: { type: Number, min: 0, max: 120 },
    phone: String,
    image: String,
    role: { type: String, enum: ['patient', 'doctor', 'scanner', 'admin'], default: 'patient' },
    // reset password (activity diagram: forget password -> reset password)
    securityQuestion: String,
    securityAnswer: String, // bcrypt hash, lowercase answer
    isDeleted: { type: Boolean, default: false }, // soft delete
  },
  { timestamps: true }
);

userSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.password;
  delete obj.securityAnswer;
  return obj;
};

export default mongoose.model('User', userSchema);
