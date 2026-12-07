import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import auth from '../middleware/auth.js';
import crypto from 'node:crypto';
import { sendEmail, escapeHtml } from '../services/email.js';
const router = Router();
const tokenFor = id => jwt.sign({ id }, process.env.JWT_SECRET || 'development-only-change-me', { expiresIn: '7d' });
const safeUser = u => ({ id: u._id, name: u.name, email: u.email, role: u.role || 'candidate', companyName: u.companyName || '', companyWebsite: u.companyWebsite || '', targetRole: u.targetRole, location: u.location, skills: u.skills, resumeFileName: u.resumeFileName });
router.post('/register', async (req,res,next) => { try {
 const { name, email, password } = req.body;
 const role = req.body.role === 'employer' ? 'employer' : 'candidate';
 const companyName = String(req.body.companyName || '').trim();
 if (!name?.trim() || !email?.trim() || !password || password.length < 8) return res.status(400).json({ message: 'Name, email and a password of at least 8 characters are required.' });
 if (role === 'employer' && !companyName) return res.status(400).json({ message: 'Organisation name is required for employer accounts.' });
 if (await User.exists({ email: email.toLowerCase().trim() })) return res.status(409).json({ message: 'An account with this email already exists.' });
 const user = await User.create({ name: name.trim(), email: email.toLowerCase().trim(), passwordHash: await bcrypt.hash(password, 12), role, companyName: role === 'employer' ? companyName.slice(0, 160) : '' });
 res.status(201).json({ token: tokenFor(user._id), user: safeUser(user) });
 } catch(e) { next(e); } });
router.post('/login', async (req,res,next) => { try {
 const user = await User.findOne({ email: (req.body.email || '').toLowerCase().trim() });
 if (!user || !await bcrypt.compare(req.body.password || '', user.passwordHash)) return res.status(401).json({ message: 'Invalid email or password.' });
 res.json({ token: tokenFor(user._id), user: safeUser(user) });
 } catch(e) { next(e); } });

// Always return the same response so callers cannot discover whether an email is registered.
router.post('/forgot-password', async (req, res, next) => { try {
 const email = String(req.body.email || '').toLowerCase().trim();
 if (!email || email.length > 254) return res.status(400).json({ message: 'Enter a valid email address.' });
 const user = await User.findOne({ email });
 if (user) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  user.passwordResetTokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  user.passwordResetExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
  await user.save();
  const resetUrl = `${(process.env.CLIENT_ORIGIN || 'http://localhost:5173').replace(/\/$/, '')}/?resetToken=${encodeURIComponent(rawToken)}`;
  const safeName = escapeHtml(user.name);
  await sendEmail({
   to: user.email,
   subject: 'Reset your Huntwise password',
   text: `Hi ${user.name},\n\nUse this link to reset your Huntwise password. It expires in 15 minutes and can only be used once:\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
   html: `<p>Hi ${safeName},</p><p>We received a request to reset your Huntwise password.</p><p><a href="${resetUrl}">Reset my password</a></p><p>This link expires in 15 minutes and can only be used once. If you did not request this, ignore this email.</p>`
  });
 }
 res.json({ message: 'If an account exists for that email, a password-reset link has been sent. Please check your inbox and spam folder.' });
 } catch (e) { next(e); } });

router.post('/reset-password', async (req, res, next) => { try {
 const rawToken = String(req.body.token || '');
 const password = String(req.body.password || '');
 if (!/^[a-f0-9]{64}$/i.test(rawToken)) return res.status(400).json({ message: 'This reset link is invalid or has expired. Request a new one.' });
 if (password.length < 8 || password.length > 128) return res.status(400).json({ message: 'Password must be between 8 and 128 characters.' });
 const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
 const user = await User.findOne({ passwordResetTokenHash: tokenHash, passwordResetExpiresAt: { $gt: new Date() } }).select('+passwordResetTokenHash +passwordResetExpiresAt');
 if (!user) return res.status(400).json({ message: 'This reset link is invalid or has expired. Request a new one.' });
 user.passwordHash = await bcrypt.hash(password, 12);
 user.passwordResetTokenHash = null;
 user.passwordResetExpiresAt = null;
 await user.save();
 res.json({ message: 'Password updated successfully. You can now sign in with your new password.' });
 } catch (e) { next(e); } });

router.get('/me', auth, (req,res) => res.json({ user: safeUser(req.user) }));
export default router;
