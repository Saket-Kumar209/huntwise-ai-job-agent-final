import mongoose from 'mongoose';
const messageSchema = new mongoose.Schema({
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', default: null, index: true },
  application: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', default: null, index: true },
  body: { type: String, required: true, trim: true, maxlength: 5000 },
  readAt: { type: Date, default: null }
}, { timestamps: true });
messageSchema.index({ sender: 1, recipient: 1, createdAt: -1 });
export default mongoose.model('Message', messageSchema);
