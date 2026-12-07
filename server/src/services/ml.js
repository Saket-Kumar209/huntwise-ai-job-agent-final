const base = process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000';
export async function analyzeFit(profile, job) {
 const response = await fetch(`${base}/analyze`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resume_text: profile.resumeText || '', profile_skills: profile.skills || [], target_role: profile.targetRole || '', job_title: job.title, job_description: job.description, job_skills: job.skills || [] }) });
 if (!response.ok) throw new Error('ML service is unavailable. Start the Python service on port 8000.');
 return response.json();
}
