import mongoose from 'mongoose';
const userSchema = new mongoose.Schema({
 name: { type: String, required: true, trim: true, maxlength: 80 },
 email: { type: String, required: true, unique: true, lowercase: true, trim: true },
 passwordHash: { type: String, required: true },
 passwordResetTokenHash: { type: String, default: null, select: false },
 passwordResetExpiresAt: { type: Date, default: null, select: false },
 role: { type: String, enum: ['candidate', 'employer'], default: 'candidate', index: true },
 companyName: { type: String, default: '', trim: true, maxlength: 160 },
 companyWebsite: { type: String, default: '', trim: true, maxlength: 300 },
 companyDescription: { type: String, default: '', trim: true, maxlength: 3000 },
 targetRole: { type: String, default: '' },
 location: { type: String, default: '' },
 skills: { type: [String], default: [] },
 resumeText: { type: String, default: '' },
 resumeFileName: { type: String, default: '' },
 preferences: { workMode: { type: String, default: 'Any' }, jobType: { type: String, default: 'Any' } }
}, { timestamps: true });
export default mongoose.model('User', userSchema);
