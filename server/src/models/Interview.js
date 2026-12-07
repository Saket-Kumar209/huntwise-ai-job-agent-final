import mongoose from 'mongoose';
const interviewSchema = new mongoose.Schema({
  application: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', required: true, index: true },
  job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
  candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  employer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  scheduledAt: { type: Date, required: true },
  durationMinutes: { type: Number, default: 30, min: 15, max: 180 },
  meetingUrl: { type: String, required: true },
  notes: { type: String, default: '', maxlength: 2000 },
  status: { type: String, enum: ['Scheduled', 'Canceled', 'Completed'], default: 'Scheduled' },
  emailSent: { type: Boolean, default: false }
}, { timestamps: true });
export default mongoose.model('Interview', interviewSchema);
