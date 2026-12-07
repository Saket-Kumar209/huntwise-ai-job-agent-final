import { Router } from 'express';
import multer from 'multer';
import pdf from 'pdf-parse/lib/pdf-parse.js';
import auth from '../middleware/auth.js';
import User from '../models/User.js';
const router = Router(); const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (_req,file,cb) => cb(null, file.mimetype === 'application/pdf') });
router.use(auth);
router.get('/', (req,res) => { const u=req.user; res.json({ profile: { name:u.name,email:u.email,targetRole:u.targetRole,location:u.location,skills:u.skills,resumeText:u.resumeText,resumeFileName:u.resumeFileName,preferences:u.preferences } }); });
router.put('/', async (req,res,next) => { try {
 const allowed = ['name','targetRole','location','skills','resumeText','preferences']; const update = {};
 for (const key of allowed) if (req.body[key] !== undefined) update[key] = req.body[key];
 if (typeof update.resumeText === 'string') update.resumeText = update.resumeText.slice(0, 50000);
 if (Array.isArray(update.skills)) update.skills = [...new Set(update.skills.map(s=>String(s).trim()).filter(Boolean))].slice(0,100);
 const user = await User.findByIdAndUpdate(req.user._id, { $set: update }, { new:true, runValidators:true }).select('-passwordHash');
 res.json({ profile: { name:user.name,email:user.email,targetRole:user.targetRole,location:user.location,skills:user.skills,resumeText:user.resumeText,resumeFileName:user.resumeFileName,preferences:user.preferences } });
 } catch(e) { next(e); } });
router.post('/resume', upload.single('resume'), async (req,res,next) => { try {
 if (!req.file) return res.status(400).json({ message: 'Upload a PDF file (maximum 5 MB).' });
 const parsed = await pdf(req.file.buffer); const text = (parsed.text || '').trim();
 if (text.length < 40) return res.status(422).json({ message: 'Could not extract enough text. Please upload a text-based PDF or paste your resume text.' });
 const user = await User.findByIdAndUpdate(req.user._id, { resumeText: text.slice(0,50000), resumeFileName:req.file.originalname }, { new:true });
 res.json({ message:'Resume text extracted successfully.', resumeFileName:user.resumeFileName, resumeText:user.resumeText });
 } catch(e) { next(e); } });
export default router;
