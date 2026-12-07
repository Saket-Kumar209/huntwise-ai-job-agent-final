import jwt from 'jsonwebtoken';
import User from '../models/User.js';
export default async function auth(req, res, next) {
 try {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ message: 'Please log in to continue.' });
  const payload = jwt.verify(token, process.env.JWT_SECRET || 'development-only-change-me');
  const user = await User.findById(payload.id).select('-passwordHash');
  if (!user) return res.status(401).json({ message: 'Account not found.' });
  req.user = user; next();
 } catch { return res.status(401).json({ message: 'Session expired. Please log in again.' }); }
}
