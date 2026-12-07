import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import auth from '../middleware/auth.js';
import Interview from '../models/Interview.js';
import Application from '../models/Application.js';
import Job from '../models/Job.js';
import { sendEmail, escapeHtml } from '../services/email.js';
import Notification from '../models/Notification.js';

const router = Router(); router.use(auth);
router.get('/', async (req, res, next) => {
  try {
    const filter = req.user.role === 'employer' ? { employer: req.user._id } : { candidate: req.user._id };
    const interviews = await Interview.find(filter).populate('job', 'title company location').populate('candidate', 'name email').populate('employer', 'name email companyName').sort({ scheduledAt: 1 }).lean();
    res.json({ interviews });
  } catch (error) { next(error); }
});
router.post('/', async (req, res, next) => {
  try {
    if (req.user.role !== 'employer') return res.status(403).json({ message: 'Only an organisation account can schedule an interview.' });
    const { applicationId } = req.body;
    if (!mongoose.isValidObjectId(String(applicationId || ''))) return res.status(400).json({ message: 'A valid application is required.' });
    const application = await Application.findById(applicationId).populate('job').populate('user', 'name email');
    if (!application || String(application.job?.createdBy || '') !== String(req.user._id)) return res.status(404).json({ message: 'Application not found for your organisation.' });
    const scheduledAt = new Date(req.body.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() < Date.now() - 60000) return res.status(400).json({ message: 'Choose a future interview date and time.' });
    const durationMinutes = Math.min(180, Math.max(15, Number(req.body.durationMinutes) || 30));
    const meetingUrl = `https://meet.jit.si/huntwise-${randomUUID().slice(0, 8)}-${randomUUID().slice(0, 4)}`;
    const interview = await Interview.create({ application: application._id, job: application.job._id, candidate: application.user._id, employer: req.user._id, scheduledAt, durationMinutes, meetingUrl, notes: String(req.body.notes || '').slice(0, 2000) });
    application.status = 'Interview'; await application.save();
    await Notification.create({ user: application.user._id, actor: req.user._id, type: 'interview', title: `Interview scheduled: ${application.job.title}`, body: `Your video interview is scheduled for ${scheduledAt.toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:process.env.APP_TIMEZONE||'Asia/Kolkata'})}.`, link: 'Interviews', job: application.job._id, application: application._id });
    const when = scheduledAt.toLocaleString('en-IN', { dateStyle: 'full', timeStyle: 'short', timeZone: process.env.APP_TIMEZONE || 'Asia/Kolkata' });
    const text = `Hello ${application.user.name},\n\nYou are invited to a video interview for ${application.job.title} at ${application.job.company}.\n\nWhen: ${when} (India time)\nDuration: ${durationMinutes} minutes\nJoin video interview: ${meetingUrl}\n\n${req.body.notes ? `Notes: ${String(req.body.notes).slice(0, 2000)}\n\n` : ''}You can open the interview link at the scheduled time. If you need to reschedule, reply to this email or message the organisation in Huntwise.\n\n${req.user.companyName || application.job.company}`;
    const delivery = await sendEmail({ to: application.user.email, subject: `Video interview invitation: ${application.job.title}`, text, html: `<pre style="font-family:Arial,sans-serif;white-space:pre-wrap;line-height:1.6">${escapeHtml(text)}</pre><p><a href="${escapeHtml(meetingUrl)}">Join video interview</a></p>` });
    const hydrated = await Interview.findById(interview._id).populate('job', 'title company location').populate('candidate', 'name email').populate('employer', 'name email companyName').lean();
    res.status(201).json({ interview: { ...hydrated, emailSent: delivery.sent }, emailSent: delivery.sent, emailReason: delivery.reason || '', message: delivery.sent ? 'Interview scheduled and invitation email sent.' : 'Interview scheduled. Configure SMTP in server/.env to send the invitation email.' });
  } catch (error) { next(error); }
});
router.patch('/:id/cancel', async (req, res, next) => {
  try {
    const filter = req.user.role === 'employer' ? { employer: req.user._id } : { candidate: req.user._id };
    const interview = await Interview.findOneAndUpdate({ _id: req.params.id, ...filter }, { $set: { status: 'Canceled' } }, { new: true }).populate('job', 'title company location').populate('candidate', 'name email').populate('employer', 'name email companyName');
    if (!interview) return res.status(404).json({ message: 'Interview not found.' });
    const other = req.user.role === 'employer' ? interview.candidate : interview.employer;
    if (other?._id) await Notification.create({ user: other._id, actor: req.user._id, type: 'interview', title: `Interview canceled: ${interview.job?.title || 'Huntwise interview'}`, body: `${req.user.name} canceled the scheduled interview. Please message the other participant to reschedule.`, link: 'Interviews', job: interview.job?._id || null, application: interview.application || null });
    await sendEmail({ to: other?.email, subject: `Interview canceled: ${interview.job?.title || 'Huntwise interview'}`, text: `The interview scheduled for ${interview.job?.title || 'your role'} has been canceled by ${req.user.name}. Please message the other participant to reschedule.` });
    res.json({ interview, message: 'Interview canceled.' });
  } catch (error) { next(error); }
});
export default router;
