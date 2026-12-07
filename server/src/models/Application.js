import mongoose from 'mongoose';
const applicationSchema = new mongoose.Schema({
 user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
 job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
 status: { type: String, enum: ['Saved','Applied','Assessment','Interview','Offer','Offer Accepted','Offer Declined','Rejected','Withdrawn'], default: 'Saved' },
 notes: { type: String, default: '' }, coverLetter: { type: String, default: '', maxlength: 5000 },
 submittedAt: { type: Date, default: null }, offerLetter: { type: String, default: '' }, offerSentAt: { type: Date, default: null },
 matchScore: { type: Number, default: null }, matchedSkills: { type: [String], default: [] }, missingSkills: { type: [String], default: [] },
 tailoredSummary: { type: String, default: '' }, outreachMessage: { type: String, default: '' }, appliedAt: { type: Date, default: null }
}, { timestamps: true });
applicationSchema.index({ user: 1, job: 1 }, { unique: true });
export default mongoose.model('Application', applicationSchema);
