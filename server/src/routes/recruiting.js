import { Router } from 'express';
import auth from '../middleware/auth.js';
import Job from '../models/Job.js';
import Application from '../models/Application.js';
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import { sendEmail, escapeHtml } from '../services/email.js';

const router = Router();
router.use(auth);
const employerOnly = (req, res) => {
  if (req.user.role !== 'employer') { res.status(403).json({ message: 'This feature is for organisation accounts. Create or sign in to an employer account to continue.' }); return false; }
  return true;
};
const statuses = ['Saved', 'Applied', 'Assessment', 'Interview', 'Offer', 'Offer Accepted', 'Offer Declined', 'Rejected', 'Withdrawn'];

router.get('/jobs', async (req, res, next) => {
  try {
    if (!employerOnly(req, res)) return;
    const jobs = await Job.find({ createdBy: req.user._id, isSample: { $ne: true } }).sort({ createdAt: -1 }).lean();
    res.json({ jobs });
  } catch (error) { next(error); }
});

router.patch('/jobs/:id/status', async (req, res, next) => {
  try {
    if (!employerOnly(req, res)) return;
    const status = String(req.body.listingStatus || '');
    if (!['Open', 'Closed'].includes(status)) return res.status(400).json({ message: 'Listing status must be Open or Closed.' });
    const job = await Job.findOneAndUpdate({ _id: req.params.id, createdBy: req.user._id }, { $set: { listingStatus: status } }, { new: true, runValidators: true });
    if (!job) return res.status(404).json({ message: 'Job listing not found.' });
    res.json({ job, message: status === 'Closed' ? 'Listing closed; it will no longer appear in Find Jobs.' : 'Listing reopened.' });
  } catch (error) { next(error); }
});

router.post('/jobs', async (req, res, next) => {
  try {
    if (!employerOnly(req, res)) return;
    const { title, description } = req.body;
    if (!String(title || '').trim() || !String(description || '').trim()) return res.status(400).json({ message: 'Job title and description are required.' });
    const job = await Job.create({
      title: String(title).trim().slice(0, 180), company: req.user.companyName || req.user.name,
      location: String(req.body.location || 'Not specified').trim().slice(0, 180),
      domain: String(req.body.domain || 'Other').trim().slice(0, 80),
      type: ['Internship','Full-time','Part-time','Contract','Temporary','Apprenticeship'].includes(req.body.type) ? req.body.type : 'Full-time',
      workMode: ['Remote','Hybrid','On-site'].includes(req.body.workMode) ? req.body.workMode : 'On-site',
      salary: String(req.body.salary || 'Not disclosed').trim().slice(0, 180),
      salaryMin: Number.isFinite(Number(req.body.salaryMin)) && req.body.salaryMin !== '' ? Number(req.body.salaryMin) : null,
      salaryMax: Number.isFinite(Number(req.body.salaryMax)) && req.body.salaryMax !== '' ? Number(req.body.salaryMax) : null,
      salaryCurrency: String(req.body.salaryCurrency || 'INR').slice(0, 8), salaryPeriod: String(req.body.salaryPeriod || 'year').slice(0, 24),
      skills: Array.isArray(req.body.skills) ? [...new Set(req.body.skills.map(s => String(s).trim()).filter(Boolean))].slice(0, 40) : [],
      description: String(description).trim().slice(0, 15000), url: '', source: 'Huntwise organisation listing', isSample: false, createdBy: req.user._id,
      postedAt: new Date()
    });
    res.status(201).json({ job });
  } catch (error) { next(error); }
});

router.get('/applications', async (req, res, next) => {
  try {
    if (!employerOnly(req, res)) return;
    const jobs = await Job.find({ createdBy: req.user._id }).select('_id').lean();
    const applications = await Application.find({ job: { $in: jobs.map(j => j._id) } })
      .populate('user', 'name email location skills resumeText resumeFileName')
      .populate('job')
      .sort({ updatedAt: -1 }).lean();
    res.json({ applications });
  } catch (error) { next(error); }
});

router.patch('/applications/:id/status', async (req, res, next) => {
  try {
    if (!employerOnly(req, res)) return;
    const status = String(req.body.status || '');
    if (!statuses.includes(status)) return res.status(400).json({ message: 'Invalid application status.' });
    const app = await Application.findById(req.params.id).populate('job').populate('user', 'name email');
    if (!app || String(app.job?.createdBy || '') !== String(req.user._id)) return res.status(404).json({ message: 'Application not found for your organisation.' });
    app.status = status;
    if (status === 'Applied' && !app.appliedAt) app.appliedAt = new Date();
    await app.save();
    await Notification.create({ user: app.user._id, actor: req.user._id, type: 'application_status', title: `Application update: ${status}`, body: `Your application for ${app.job.title} at ${app.job.company} is now marked ${status}.`, link: 'My applications', job: app.job._id, application: app._id });
    if (status === 'Assessment' || status === 'Rejected') {
      const subject = status === 'Assessment' ? `Next step for ${app.job.title}` : `Update on your application for ${app.job.title}`;
      await sendEmail({ to: app.user.email, subject, text: `Hello ${app.user.name},\n\nYour application status for ${app.job.title} at ${app.job.company} is now: ${status}.\n\nSign in to Huntwise to view your application timeline.\n\n${app.job.company}` });
    }
    res.json({ application: app });
  } catch (error) { next(error); }
});

router.post('/applications/:id/offer', async (req, res, next) => {
  try {
    if (!employerOnly(req, res)) return;
    const app = await Application.findById(req.params.id).populate('job').populate('user', 'name email');
    if (!app || String(app.job?.createdBy || '') !== String(req.user._id)) return res.status(404).json({ message: 'Application not found for your organisation.' });
    const salary = String(req.body.salary || app.job.salary || 'As discussed').slice(0, 180);
    const joiningDate = String(req.body.joiningDate || 'To be mutually agreed').slice(0, 100);
    const employmentType = String(req.body.employmentType || app.job.type || 'Full-time').slice(0, 80);
    const notes = String(req.body.notes || '').slice(0, 2500);
    const offerLetter = `OFFER LETTER\n\nDate: ${new Date().toLocaleDateString('en-IN')}\n\nDear ${app.user.name},\n\nWe are pleased to offer you the position of ${app.job.title} at ${app.job.company}.\n\nEmployment type: ${employmentType}\nCompensation: ${salary}\nExpected joining date: ${joiningDate}\n\nAdditional terms: ${notes || 'Please coordinate with the organisation for the final terms, documents, and acceptance deadline.'}\n\nThis offer is subject to verification of information and completion of the organisation's standard onboarding process. Please reply to this email to discuss or confirm acceptance.\n\nSincerely,\n${req.user.name}\n${req.user.companyName || app.job.company}\n${req.user.email}\n\nGenerated via Huntwise. This draft should be reviewed and approved by the organisation before being treated as a formal legal offer.`;
    app.status = 'Offer'; app.offerLetter = offerLetter; app.offerSentAt = new Date(); await app.save();
    await Notification.create({ user: app.user._id, actor: req.user._id, type: 'offer', title: `Offer draft for ${app.job.title}`, body: `${req.user.companyName || app.job.company} has created an offer letter for your application. Sign in to review it.`, link: 'My applications', job: app.job._id, application: app._id });
    const delivery = await sendEmail({ to: app.user.email, subject: `Offer letter: ${app.job.title} at ${app.job.company}`, text: offerLetter, html: `<pre style="font-family:Arial,sans-serif;white-space:pre-wrap;line-height:1.6">${escapeHtml(offerLetter)}</pre>` });
    res.json({ message: delivery.sent ? 'Offer saved and email sent.' : 'Offer saved in Huntwise, but email could not be sent.', emailSent: delivery.sent, emailReason: delivery.reason || '', offerLetter, application: app });
  } catch (error) { next(error); }
});

export default router;
