import { Router } from 'express';
import mongoose from 'mongoose';
import auth from '../middleware/auth.js';
import Message from '../models/Message.js';
import Application from '../models/Application.js';
import Job from '../models/Job.js';
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import { sendEmail } from '../services/email.js';

const router = Router(); router.use(auth);
router.get('/', async (req, res, next) => {
  try {
    const messages = await Message.find({ $or: [{ sender: req.user._id }, { recipient: req.user._id }] })
      .populate('sender', 'name email role companyName').populate('recipient', 'name email role companyName')
      .populate('job', 'title company location').populate('application', 'status')
      .sort({ createdAt: -1 }).limit(200).lean();
    res.json({ messages: messages.reverse() });
  } catch (error) { next(error); }
});

router.post('/', async (req, res, next) => {
  try {
    const recipientId = String(req.body.recipientId || '');
    const applicationId = String(req.body.applicationId || '');
    const jobId = String(req.body.jobId || '');
    const body = String(req.body.body || '').trim();
    if (!mongoose.isValidObjectId(recipientId) || !body) return res.status(400).json({ message: 'Choose a recipient and enter a message.' });
    if (body.length > 5000) return res.status(400).json({ message: 'Message must be 5,000 characters or fewer.' });
    const recipient = await User.findById(recipientId).select('name email role companyName');
    if (!recipient || String(recipient._id) === String(req.user._id)) return res.status(400).json({ message: 'Invalid message recipient.' });
    let application = null; let job = null;
    if (applicationId && mongoose.isValidObjectId(applicationId)) {
      application = await Application.findById(applicationId).populate('job');
      if (!application) return res.status(404).json({ message: 'Related application not found.' });
      const candidateId = String(application.user);
      const employerId = String(application.job?.createdBy || '');
      const candidateSending = req.user.role !== 'employer' && candidateId === String(req.user._id) && employerId === String(recipient._id);
      const employerSending = req.user.role === 'employer' && employerId === String(req.user._id) && candidateId === String(recipient._id);
      if (!candidateSending && !employerSending) return res.status(403).json({ message: 'Messages are limited to a candidate and the organisation connected to an in-app application.' });
      job = application.job;
    } else {
      if (!mongoose.isValidObjectId(jobId)) return res.status(400).json({ message: 'Choose a job application to attach this message to.' });
      job = await Job.findById(jobId);
      if (!job || String(job.createdBy || '') !== String(recipient._id)) return res.status(403).json({ message: 'For safety, candidates can message the listed employer only for a job posted on Huntwise.' });
      if (req.user.role === 'employer') return res.status(400).json({ message: 'Choose an applicant from your application list to message them.' });
      application = await Application.findOne({ user: req.user._id, job: job._id });
      if (!application) return res.status(403).json({ message: 'Save or apply to this job before messaging the organisation.' });
    }
    const message = await Message.create({ sender: req.user._id, recipient: recipient._id, job: job?._id || null, application: application?._id || null, body });
    await Notification.create({ user: recipient._id, actor: req.user._id, type: 'message', title: `New message about ${job?.title || 'a job application'}`, body: `${req.user.name} sent you a message: ${body.slice(0, 220)}`, link: 'Messages', job: job?._id || null, application: application?._id || null });
    const email = await sendEmail({ to: recipient.email, subject: `New Huntwise message about ${job?.title || 'a job application'}`, text: `Hello ${recipient.name},\n\nYou have a new message from ${req.user.name} about ${job?.title || 'a job application'}:\n\n${body}\n\nSign in to Huntwise to reply.` });
    const hydrated = await Message.findById(message._id).populate('sender', 'name email role companyName').populate('recipient', 'name email role companyName').populate('job', 'title company location').populate('application', 'status').lean();
    res.status(201).json({ message: hydrated, emailSent: email.sent, emailReason: email.reason || '' });
  } catch (error) { next(error); }
});

router.patch('/:id/read', async (req, res, next) => {
  try {
    const message = await Message.findOneAndUpdate({ _id: req.params.id, recipient: req.user._id }, { $set: { readAt: new Date() } }, { new: true });
    if (!message) return res.status(404).json({ message: 'Message not found.' });
    res.json({ message });
  } catch (error) { next(error); }
});
export default router;
