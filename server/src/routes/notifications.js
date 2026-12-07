import { Router } from 'express';
import mongoose from 'mongoose';
import auth from '../middleware/auth.js';
import Notification from '../models/Notification.js';

const router = Router();
router.use(auth);

router.get('/', async (req, res, next) => {
  try {
    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ user: req.user._id })
        .populate('actor', 'name role companyName')
        .populate('job', 'title company')
        .sort({ createdAt: -1 }).limit(100).lean(),
      Notification.countDocuments({ user: req.user._id, readAt: null })
    ]);
    res.json({ notifications, unreadCount });
  } catch (error) { next(error); }
});

router.patch('/:id/read', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid notification id.' });
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id, readAt: null },
      { $set: { readAt: new Date() } }, { new: true }
    );
    if (!notification) {
      const existing = await Notification.findOne({ _id: req.params.id, user: req.user._id });
      if (!existing) return res.status(404).json({ message: 'Notification not found.' });
      return res.json({ notification: existing });
    }
    res.json({ notification });
  } catch (error) { next(error); }
});

router.post('/read-all', async (req, res, next) => {
  try {
    const result = await Notification.updateMany({ user: req.user._id, readAt: null }, { $set: { readAt: new Date() } });
    res.json({ message: 'All notifications marked as read.', updated: result.modifiedCount });
  } catch (error) { next(error); }
});

export default router;
