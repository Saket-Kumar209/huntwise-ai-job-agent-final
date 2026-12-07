import { Router } from 'express';
import auth from '../middleware/auth.js';
import Job from '../models/Job.js';
import Application from '../models/Application.js';
import { analyzeFit } from '../services/ml.js';

const router = Router();
router.use(auth);
const discoverCache = new Map();
const CACHE_TTL_MS = 10 * 60 * 1000;

// Search real job listings through JSearch. Results are cached in the existing Job collection.
router.post('/discover', async (req, res, next) => {
  try {
    const apiKey = process.env.JSEARCH_API_KEY;
    const apiHost = process.env.JSEARCH_API_HOST || 'jsearch.p.rapidapi.com';
    if (!apiKey) {
      return res.status(503).json({ message: 'JSearch is not configured. Add JSEARCH_API_KEY to server/.env.' });
    }

    const q = String(req.body.q || '').trim();
    const location = String(req.body.location || '').trim();
    const country = String(req.body.country || 'in').trim().toLowerCase();
    const type = String(req.body.type || 'Any').trim();
    const workMode = String(req.body.workMode || 'Any').trim();
    const datePosted = String(req.body.datePosted || 'month').trim();
    const minSalary = req.body.minSalary !== '' && req.body.minSalary != null && Number.isFinite(Number(req.body.minSalary)) ? Number(req.body.minSalary) : null;
    const maxSalary = req.body.maxSalary !== '' && req.body.maxSalary != null && Number.isFinite(Number(req.body.maxSalary)) ? Number(req.body.maxSalary) : null;
    const domain = String(req.body.domain || '').trim();
    const cacheKey = JSON.stringify({ q, location, country, type, workMode, datePosted, minSalary, maxSalary, domain });
    const cached = discoverCache.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      const cachedJobs = cached.ids.length ? await Job.find({ _id: { $in: cached.ids }, listingStatus: { $ne: 'Closed' } }).lean() : [];
      const byId = new Map(cachedJobs.map(job => [String(job._id), job]));
      const activeCachedJobs = cached.ids.map(id => byId.get(String(id))).filter(Boolean);
      return res.json({ jobs: activeCachedJobs, source: 'JSearch (cached)', count: activeCachedJobs.length, cached: true, message: 'Showing cached results to conserve the free API quota.' });
    }

    if (!q) return res.status(400).json({ message: 'Enter a job title, role, or skill to search.' });
    if (!/^[a-z]{2}$/.test(country)) return res.status(400).json({ message: 'Country must be a two-letter country code, such as in, us, gb, ca, or de.' });
    if (!['Any', 'Internship', 'Full-time', 'Part-time', 'Contract', 'Entry-level', 'Temporary', 'Apprenticeship'].includes(type)) {
      return res.status(400).json({ message: 'Unsupported job type filter.' });
    }
    if (!['Any', 'Remote', 'Hybrid', 'On-site'].includes(workMode)) return res.status(400).json({ message: 'Unsupported work mode filter.' });
    if (!['today', '3days', 'week', 'month', 'all'].includes(datePosted)) {
      return res.status(400).json({ message: 'Unsupported posting-date filter.' });
    }

    const effectiveQuery = [q, domain].filter(Boolean).join(' ').trim();
    const params = new URLSearchParams({
      query: effectiveQuery,
      country,
      page: '1',
      num_pages: '1',
      date_posted: datePosted,
      work_from_home: String(workMode === 'Remote')
    });
    if (location) params.set('location', location);
    if (minSalary !== null && minSalary >= 0) params.set('min_salary', String(minSalary));
    if (maxSalary !== null && maxSalary >= 0) params.set('max_salary', String(maxSalary));
    if (type === 'Internship') params.set('employment_types', 'INTERN');
    if (type === 'Full-time') params.set('employment_types', 'FULLTIME');
    if (type === 'Part-time') params.set('employment_types', 'PARTTIME');
    if (type === 'Contract') params.set('employment_types', 'CONTRACTOR');
    if (type === 'Entry-level') params.set('job_requirements', 'no_experience,under_3_years_experience');

    const response = await fetch(`https://jsearch.p.rapidapi.com/search-v2?${params.toString()}`, {
      headers: { 'X-RapidAPI-Key': apiKey, 'X-RapidAPI-Host': apiHost },
      signal: AbortSignal.timeout(30000)
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.status === 'ERROR') {
      console.error('JSearch error:', payload?.error || payload?.message || response.status);
      return res.status(response.status === 429 ? 429 : 502).json({
        message: response.status === 429
          ? 'JSearch request limit reached. Check your RapidAPI quota and try again later.'
          : 'JSearch could not return results. Check your API key, subscription, and backend terminal.'
      });
    }

    const rows = Array.isArray(payload.data?.jobs)
      ? payload.data.jobs
      : Array.isArray(payload.data) ? payload.data : [];
    const jobs = [];
    for (const r of rows) {
      const providerId = String(r.job_id || '').trim();
      const url = String(r.job_apply_link || r.job_google_link || '').trim();
      if (!providerId || !/^https?:\/\//i.test(url)) continue;

      const title = String(r.job_title || 'Untitled role').trim();
      const company = String(r.employer_name || 'Company not specified').trim();
      const employment = String(r.job_employment_type || '').toUpperCase();
      const isInternship = employment.includes('INTERN') || /intern|trainee|working student/i.test(title);
      const isRemote = Boolean(r.job_is_remote);
      if (type === 'Internship' && !isInternship) continue;
      if (type === 'Full-time' && (!employment.includes('FULLTIME') || isInternship)) continue;
      if (type === 'Part-time' && !employment.includes('PARTTIME')) continue;
      if (type === 'Contract' && !employment.includes('CONTRACTOR')) continue;
      if (type === 'Temporary' && !/temporary|seasonal|fixed-term/i.test(`${title} ${r.job_employment_type || ''}`)) continue;
      if (type === 'Apprenticeship' && !/apprentice/i.test(`${title} ${description}`)) continue;
      if (workMode === 'Remote' && !isRemote) continue;

      const place = [r.job_city, r.job_state, r.job_country].filter(Boolean).join(', ');
      const jobLocation = String(place || r.job_location || (isRemote ? 'Remote' : 'Not specified'));
      const description = String(r.job_description || '')
        .replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 5000);
      const skills = Array.isArray(r.job_required_skills) ? r.job_required_skills.map(String).slice(0, 30) : [];
      const salaryMin = r.job_min_salary !== undefined && r.job_min_salary !== null && r.job_min_salary !== '' && Number.isFinite(Number(r.job_min_salary)) ? Number(r.job_min_salary) : null;
      const salaryMax = r.job_max_salary !== undefined && r.job_max_salary !== null && r.job_max_salary !== '' && Number.isFinite(Number(r.job_max_salary)) ? Number(r.job_max_salary) : null;
      const salaryCurrency = String(r.job_salary_currency || '').trim();
      const salaryPeriod = String(r.job_salary_period || '').trim();
      const money = value => value == null ? '' : `${salaryCurrency ? salaryCurrency + ' ' : ''}${Number(value).toLocaleString('en-US')}`;
      const salary = salaryMin != null || salaryMax != null ? `${money(salaryMin)}${salaryMin != null && salaryMax != null ? ' – ' : ''}${money(salaryMax)}${salaryPeriod ? ` / ${salaryPeriod}` : ''}` : 'See official listing';
      const postedAt = r.job_posted_at_datetime_utc ? new Date(r.job_posted_at_datetime_utc) : new Date();
      const hybridLikely = /\bhybrid\b/i.test(`${title} ${description} ${r.job_location || ''}`);
      if (workMode === 'Hybrid' && !hybridLikely) continue;
      if (workMode === 'On-site' && (isRemote || hybridLikely)) continue;
      const jobData = {
        title: title.slice(0, 180), company: company.slice(0, 180), location: jobLocation.slice(0, 180), domain: domain || 'Other',
        type: isInternship ? 'Internship' : /apprentice/i.test(title) ? 'Apprenticeship' : /temporary|seasonal|fixed-term/i.test(`${title} ${employment}`) ? 'Temporary' : employment.includes('FULLTIME') ? 'Full-time' : employment.includes('PARTTIME') ? 'Part-time' : employment.includes('CONTRACTOR') ? 'Contract' : 'Any',
        workMode: isRemote ? 'Remote' : hybridLikely ? 'Hybrid' : 'On-site', salary: String(salary).slice(0, 180), salaryMin, salaryMax, salaryCurrency, salaryPeriod, skills,
        description: description || 'Open the original listing for the full job description.',
        url, source: `JSearch${r.job_publisher ? ` - ${String(r.job_publisher).slice(0, 100)}` : ''}`,
        listingStatus: 'Open', isSample: false, postedAt: Number.isNaN(postedAt.getTime()) ? new Date() : postedAt
      };

      // Update by URL to avoid duplicating the same external listing.
      let job = await Job.findOne({ url });
      if (job) {
        Object.assign(job, jobData);
        await job.save();
      } else {
        job = await Job.create(jobData);
      }
      jobs.push(job);
    }

    discoverCache.set(cacheKey, { at: Date.now(), ids: jobs.map(job => job._id) });
    if (discoverCache.size > 100) discoverCache.delete(discoverCache.keys().next().value);
    res.json({
      jobs, source: 'JSearch', count: jobs.length, requestId: payload.request_id || null, cached: false,
      message: jobs.length
        ? 'Live jobs loaded. Use the original listing link to apply.'
        : 'No jobs matched these filters. Try broader keywords, another location, or a different country.'
    });
  } catch (error) {
    console.error('JSearch discovery failed:', error.message);
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      return res.status(504).json({ message: 'JSearch took too long to respond. Please try again.' });
    }
    next(error);
  }
});

// List non-demo jobs already stored in MongoDB.
router.get('/', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const location = String(req.query.location || '').trim();
    const type = String(req.query.type || '').trim();
    const workMode = String(req.query.workMode || '').trim();
    const domain = String(req.query.domain || '').trim();
    const minSalary = req.query.minSalary !== undefined && Number.isFinite(Number(req.query.minSalary)) ? Number(req.query.minSalary) : null;
    const maxSalary = req.query.maxSalary !== undefined && Number.isFinite(Number(req.query.maxSalary)) ? Number(req.query.maxSalary) : null;
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 200);
    const filter = { isSample: { $ne: true }, listingStatus: { $ne: 'Closed' } };
    if (q) {
      const regex = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ title: regex }, { company: regex }, { description: regex }, { skills: regex }];
    }
    if (location) filter.location = new RegExp(escapeRegex(location), 'i');
    if (type && type !== 'Any') filter.type = type;
    if (workMode && workMode !== 'Any') filter.workMode = workMode;
    if (domain && domain !== 'Any') filter.domain = new RegExp(escapeRegex(domain), 'i');
    if (minSalary !== null) filter.$and = [...(filter.$and || []), { $or: [{ salaryMin: { $gte: minSalary } }, { salaryMax: { $gte: minSalary } }] }];
    if (maxSalary !== null) filter.$and = [...(filter.$and || []), { $or: [{ salaryMax: { $lte: maxSalary } }, { salaryMin: { $lte: maxSalary } }] }];

    const jobs = await Job.find(filter).populate('createdBy', 'name email role companyName').sort({ postedAt: -1, createdAt: -1 }).limit(limit).lean();
    const saved = await Application.find({ user: req.user._id, job: { $in: jobs.map(j => j._id) } })
      .select('job status matchScore').lean();
    const map = new Map(saved.map(a => [String(a.job), a]));
    res.json({ jobs: jobs.map(j => ({ ...j, application: map.get(String(j._id)) || null })) });
  } catch (error) { next(error); }
});

function escapeRegex(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

// Keep support for manually added jobs.
router.post('/', async (req, res, next) => {
  try {
    const { title, company, description } = req.body;
    if (typeof title !== 'string' || !title.trim() || typeof company !== 'string' || !company.trim() || typeof description !== 'string' || !description.trim()) {
      return res.status(400).json({ message: 'Job title, company and description are required.' });
    }
    const job = await Job.create({
      ...req.body, title: title.trim(), company: company.trim(), description: description.trim(),
      skills: Array.isArray(req.body.skills) ? req.body.skills : [], createdBy: req.user._id,
      source: 'User submitted', isSample: false
    });
    res.status(201).json({ job });
  } catch (error) { next(error); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const job = await Job.findById(req.params.id);
    if (!job) return res.status(404).json({ message: 'Job not found.' });
    res.json({ job });
  } catch (error) { next(error); }
});

router.post('/:id/analyze', async (req, res, next) => {
  try {
    const job = await Job.findById(req.params.id);
    if (!job) return res.status(404).json({ message: 'Job not found.' });
    const User = (await import('../models/User.js')).default;
    const profile = await User.findById(req.user._id);
    if (!profile) return res.status(404).json({ message: 'User profile not found.' });
    if (!profile.resumeText && !profile.skills?.length) {
      return res.status(400).json({ message: 'Add your skills or upload/paste your resume in Profile before analyzing a job.' });
    }
    const result = await analyzeFit(profile, job);
    const tailoredSummary = `${profile.targetRole || job.title} candidate with experience in ${(result.matched_skills || []).slice(0, 4).join(', ') || 'relevant foundational skills'}. Interested in applying these skills to ${job.title} at ${job.company}.`;
    const outreachMessage = `Hello ${job.company} team,\n\nI am interested in the ${job.title} opportunity. My background includes ${(result.matched_skills || []).slice(0, 5).join(', ') || 'relevant skills'}, and I am actively developing my capabilities in ${(result.missing_skills || []).slice(0, 3).join(', ') || 'the role requirements'}. I would appreciate the opportunity to discuss how I could contribute.\n\nThank you for your time.`;
    await Application.findOneAndUpdate(
      { user: req.user._id, job: job._id },
      {
        $set: {
          matchScore: result.match_score,
          matchedSkills: result.matched_skills,
          missingSkills: result.missing_skills,
          tailoredSummary,
          outreachMessage
        },
        $setOnInsert: { user: req.user._id, job: job._id }
      },
      { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true }
    );
    res.json({ analysis: result, tailoredSummary, outreachMessage });
  } catch (error) { next(error); }
});

export default router;
