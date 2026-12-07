import { Router } from 'express';
import auth from '../middleware/auth.js';
import Application from '../models/Application.js';
import Job from '../models/Job.js';
import Notification from '../models/Notification.js';
const router=Router();router.use(auth);
router.get('/',async(req,res,next)=>{try{const apps=await Application.find({user:req.user._id}).populate({path:'job',populate:{path:'createdBy',select:'name email role companyName'}}).sort({updatedAt:-1});res.json({applications:apps});}catch(e){next(e);}});
router.post('/',async(req,res,next)=>{try{
 const {jobId}=req.body;if(!jobId)return res.status(400).json({message:'jobId is required.'});const job=await Job.findById(jobId);if(!job)return res.status(404).json({message:'Job not found.'});
 let application=await Application.findOne({user:req.user._id,job:jobId});if(application)return res.json({application:await application.populate('job')});
 application=await Application.create({user:req.user._id,job:jobId,status:'Saved'});res.status(201).json({application:await application.populate('job')});
 }catch(e){if(e.code===11000)return res.status(409).json({message:'Job is already in your tracker.'});next(e);}});
router.post('/apply',async(req,res,next)=>{try{
 if(req.user.role==='employer')return res.status(403).json({message:'Organisation accounts cannot apply to jobs.'});
 const {jobId,coverLetter=''}=req.body;if(!jobId)return res.status(400).json({message:'jobId is required.'});
 const job=await Job.findById(jobId);if(!job)return res.status(404).json({message:'Job not found.'});
 if(job.listingStatus==='Closed')return res.status(400).json({message:'This Huntwise listing is closed.'});
 if(!job.createdBy)return res.status(400).json({message:'This job uses an external application process. Open the official listing and then mark it Applied in your tracker.'});
 if(String(job.createdBy)===String(req.user._id))return res.status(403).json({message:'You cannot apply to a job posted by your own account.'});
 let application=await Application.findOne({user:req.user._id,job:job._id});
 if(application){application.status='Applied';application.appliedAt=new Date();application.submittedAt=new Date();application.coverLetter=String(coverLetter).slice(0,5000);await application.save();}
 else application=await Application.create({user:req.user._id,job:job._id,status:'Applied',appliedAt:new Date(),submittedAt:new Date(),coverLetter:String(coverLetter).slice(0,5000)});
 const employerUser = await (await import('../models/User.js')).default.findById(job.createdBy).select('name email companyName');
 // Always persist an in-app notification. Email is an optional secondary delivery channel.
 await Notification.create({
   user: job.createdBy, actor: req.user._id, type: 'application_received',
   title: `New application for ${job.title}`,
   body: `${req.user.name} applied for ${job.title}${job.company ? ` at ${job.company}` : ''}. Open the Employer Portal to review the application.`,
   link: 'Employer portal', job: job._id, application: application._id
 });
 const {sendEmail}=await import('../services/email.js');
 let emailSent=false; if(employerUser?.email){const delivery=await sendEmail({to:employerUser.email,subject:`New application: ${job.title}`,text:`Hello ${employerUser.name},\n\n${req.user.name} (${req.user.email}) applied for ${job.title} at ${job.company}.\n\n${coverLetter ? `Cover letter:\n${String(coverLetter).slice(0,5000)}\n\n` : ''}Sign in to Huntwise to review the application.`});emailSent=delivery.sent;}
 res.status(201).json({application:await application.populate('job'),message:'Application submitted to this Huntwise organisation.',emailSent,notificationCreated:true});
 }catch(e){if(e.code===11000)return res.status(409).json({message:'An application already exists for this job.'});next(e);}});
router.patch('/:id',async(req,res,next)=>{try{
 const app=await Application.findOne({_id:req.params.id,user:req.user._id}).populate({path:'job',populate:{path:'createdBy',select:'name email companyName'}});
 if(!app)return res.status(404).json({message:'Application not found.'});
 const allowed=['Saved','Applied','Assessment','Interview','Offer','Offer Accepted','Offer Declined','Rejected','Withdrawn'];
 if(req.body.status!==undefined){const status=String(req.body.status);if(!allowed.includes(status))return res.status(400).json({message:'Invalid application status.'});app.status=status;if(status==='Applied'){app.appliedAt=new Date();app.submittedAt=new Date();}}
 if(req.body.notes!==undefined)app.notes=String(req.body.notes).slice(0,3000);
 await app.save();
 if(['Offer Accepted','Offer Declined'].includes(app.status)&&app.job?.createdBy){await Notification.create({user:app.job.createdBy._id||app.job.createdBy,actor:req.user._id,type:'offer_response',title:`Candidate ${app.status.toLowerCase()}`,body:`${req.user.name} ${app.status.toLowerCase()} the offer for ${app.job.title}.`,link:'Employer portal',job:app.job._id,application:app._id});if(app.job.createdBy.email){const {sendEmail}=await import('../services/email.js');await sendEmail({to:app.job.createdBy.email,subject:`Candidate ${app.status.toLowerCase()}: ${app.job.title}`,text:`Hello ${app.job.createdBy.name||app.job.company},\n\n${req.user.name} (${req.user.email}) has marked the offer for ${app.job.title} as ${app.status}.\n\nSign in to Huntwise to review the application.`});}}
 res.json({application:app});
 }catch(e){next(e);}});
router.delete('/:id',async(req,res,next)=>{try{const app=await Application.findOneAndDelete({_id:req.params.id,user:req.user._id});if(!app)return res.status(404).json({message:'Application not found.'});res.json({message:'Removed from tracker.'});}catch(e){next(e);}});
export default router;
