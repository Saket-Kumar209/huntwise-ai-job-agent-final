import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  type: { type: String, default: 'update', maxlength: 50 },
  title: { type: String, required: true, maxlength: 180 },
  body: { type: String, required: true, maxlength: 1500 },
  link: { type: String, default: 'Notifications', maxlength: 80 },
  job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', default: null },
  application: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', default: null },
  readAt: { type: Date, default: null, index: true }
}, { timestamps: true });

notificationSchema.index({ user: 1, readAt: 1, createdAt: -1 });
export default mongoose.model('Notification', notificationSchema);
