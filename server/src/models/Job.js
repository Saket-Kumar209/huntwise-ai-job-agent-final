import mongoose from 'mongoose';
const jobSchema = new mongoose.Schema({
 title: { type: String, required: true, trim: true }, company: { type: String, required: true, trim: true },
 location: { type: String, default: 'Not specified' }, domain: { type: String, default: 'Other' }, listingStatus: { type: String, enum: ['Open','Closed'], default: 'Open', index: true }, type: { type: String, default: 'Full-time' },
 workMode: { type: String, default: 'Any' }, salary: { type: String, default: 'Not disclosed' }, salaryMin: { type: Number, default: null }, salaryMax: { type: Number, default: null }, salaryCurrency: { type: String, default: '' }, salaryPeriod: { type: String, default: '' },
 skills: { type: [String], default: [] }, description: { type: String, required: true },
 url: { type: String, default: '' }, source: { type: String, default: 'User submitted' },
 isSample: { type: Boolean, default: false }, postedAt: { type: Date, default: Date.now }, createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
}, { timestamps: true });
jobSchema.index({ title: 'text', company: 'text', description: 'text', skills: 'text' });
export default mongoose.model('Job', jobSchema);
