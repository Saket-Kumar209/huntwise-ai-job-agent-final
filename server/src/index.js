import 'dotenv/config';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import authRoutes from './routes/auth.js';
import profileRoutes from './routes/profile.js';
import jobRoutes from './routes/jobs.js';
import applicationRoutes from './routes/applications.js';
import agentRoutes from './routes/agent.js';
import assistantRoutes from './routes/assistant.js';
import recruitingRoutes from './routes/recruiting.js';
import messagesRoutes from './routes/messages.js';
import interviewsRoutes from './routes/interviews.js';
import notificationsRoutes from './routes/notifications.js';
import Job from './models/Job.js';

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '2mb' }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false }));

let databaseReady;
const connectDatabase = async () => {
 if (mongoose.connection.readyState === 1) return;
 if (!databaseReady) {
  databaseReady = mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/ai_job_hunt_agent')
   .then(async () => {
    const count = await Job.countDocuments();
    if (!count) await Job.insertMany(seedJobs.map(j => ({ ...j, source: 'Sample listing', isSample: true })));
   })
   .catch(error => {
    databaseReady = undefined;
    throw error;
   });
 }
 await databaseReady;
};

app.use(async (_req, _res, next) => {
 try {
  await connectDatabase();
  next();
 } catch (error) {
  next(error);
 }
});

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'AI Job Hunt Agent API', time: new Date().toISOString() }));
app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/jobs', jobRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/agent', agentRoutes);
app.use('/api/assistant', assistantRoutes);
app.use('/api/recruiting', recruitingRoutes);
app.use('/api/messages', messagesRoutes);
app.use('/api/interviews', interviewsRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ message: err.message || 'Internal server error' });
});

const seedJobs = [
 {title:'Junior Data Analyst Intern',company:'Northstar Analytics',location:'Pune, India',type:'Internship',workMode:'Hybrid',salary:'₹12,000–₹18,000/month',skills:['SQL','Python','Excel','Power BI','Statistics'],description:'Analyze business datasets, write SQL queries, clean data with Python and build Power BI dashboards. Familiarity with statistics and communication is helpful.',url:'https://example.com/jobs/data-analyst-intern'},
 {title:'MERN Stack Developer Intern',company:'BuildSpring Labs',location:'Remote, India',type:'Internship',workMode:'Remote',salary:'₹10,000–₹20,000/month',skills:['JavaScript','React','Node.js','Express','MongoDB','REST API','Git'],description:'Build responsive React features, create Express REST endpoints, use MongoDB for persistence, write basic tests and collaborate with Git.',url:'https://example.com/jobs/mern-intern'},
 {title:'Machine Learning Intern',company:'ModelWorks',location:'Bengaluru, India',type:'Internship',workMode:'On-site',salary:'₹15,000–₹25,000/month',skills:['Python','Pandas','NumPy','Scikit-learn','Machine Learning','SQL'],description:'Prepare datasets, train and evaluate baseline classification and regression models, document experiments and communicate results.',url:'https://example.com/jobs/ml-intern'},
 {title:'Cloud Networking Trainee',company:'PacketPath Systems',location:'Pune, India',type:'Full-time',workMode:'Hybrid',salary:'₹3.5–5 LPA',skills:['Networking','TCP/IP','DNS','Linux','Azure','Cloud Networking','Security'],description:'Support network troubleshooting, document TCP/IP and DNS issues, work with Linux tools and learn cloud networking fundamentals.',url:'https://example.com/jobs/cloud-networking'},
 {title:'Frontend Developer Intern',company:'PixelFoundry',location:'Remote, India',type:'Internship',workMode:'Remote',salary:'₹8,000–₹15,000/month',skills:['HTML','CSS','JavaScript','React','Responsive Design','Git'],description:'Implement accessible responsive pages, connect frontend views to APIs and improve usability across desktop and mobile screens.',url:'https://example.com/jobs/frontend-intern'},
 {title:'Python Backend Intern',company:'API Harbor',location:'Mumbai, India',type:'Internship',workMode:'Hybrid',salary:'₹12,000–₹20,000/month',skills:['Python','FastAPI','REST API','SQL','Git','Testing'],description:'Develop and test REST APIs, validate requests, work with relational data and document service behavior.',url:'https://example.com/jobs/python-backend'}
];

if (!process.env.VERCEL) {
 const port = process.env.PORT || 5000;
 connectDatabase()
  .then(() => app.listen(port, () => console.log(`API listening on http://localhost:${port}`)))
  .catch(error => {
   console.error('Could not connect to MongoDB. Check MONGO_URI.', error.message);
   process.exit(1);
  });
}

export default app;
