import { Router } from 'express';
import auth from '../middleware/auth.js';
import User from '../models/User.js';
import Job from '../models/Job.js';
import { analyzeFit } from '../services/ml.js';
const router=Router();router.use(auth);
const courseMap={
 'SQL':{course:'SQLBolt interactive lessons',url:'https://sqlbolt.com/'},'Python':{course:'Python for Everybody',url:'https://www.py4e.com/'},'JavaScript':{course:'JavaScript Guide (MDN)',url:'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide'},'React':{course:'React Learn',url:'https://react.dev/learn'},'Node.js':{course:'Node.js Learn',url:'https://nodejs.org/en/learn'},'MongoDB':{course:'MongoDB University',url:'https://learn.mongodb.com/'},'Machine Learning':{course:'Google Machine Learning Crash Course',url:'https://developers.google.com/machine-learning/crash-course'},'Networking':{course:'Cisco Skills for All',url:'https://skillsforall.com/'},'Azure':{course:'Microsoft Learn',url:'https://learn.microsoft.com/training/'},'Git':{course:'Git Book',url:'https://git-scm.com/book/en/v2'},'Pandas':{course:'Pandas getting started',url:'https://pandas.pydata.org/docs/getting_started/index.html'},'Scikit-learn':{course:'scikit-learn tutorials',url:'https://scikit-learn.org/stable/tutorial/index.html'}
};
router.post('/learning-loop',async(req,res,next)=>{try{
 const profile=await User.findById(req.user._id);const jobs=await Job.find({}).limit(100);if(!jobs.length)return res.json({plan:[],message:'Add job listings first.'});
 const results=[];for(const job of jobs){try{const analysis=await analyzeFit(profile,job);results.push({job,analysis});}catch(e){return res.status(503).json({message:e.message});}}
 results.sort((a,b)=>b.analysis.match_score-a.analysis.match_score);const best=results.slice(0,5);const gaps={};for(const item of best)for(const skill of item.analysis.missing_skills||[])gaps[skill]=(gaps[skill]||0)+1;
 const plan=Object.entries(gaps).sort((a,b)=>b[1]-a[1]).slice(0,6).map(([skill,count],i)=>({skill,priority:i<2?'High':i<4?'Medium':'Explore',appearsInJobs:count,...(courseMap[skill]||{course:`Build a small project using ${skill}`,url:`https://www.google.com/search?q=${encodeURIComponent(skill+' beginner tutorial')}`})}));
 res.json({plan,topJobs:best.map(x=>({id:x.job._id,title:x.job.title,company:x.job.company,score:x.analysis.match_score})),message:'Learning priorities are based on missing skills across the top five matching listings. Update your profile after learning and run this loop again.'});
 }catch(e){next(e);}});
export default router;
