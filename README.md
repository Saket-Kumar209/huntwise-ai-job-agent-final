# Huntwise — AI Job Hunt Agent

A local full-stack student job-search and career-planning workspace. Stack: React + Vite, Express + MongoDB, and a Python FastAPI ML baseline.

## Features
- Account registration/login with JWT session persistence.
- Profile editing and PDF resume text extraction.
- Multi-filter Find Jobs search using JSearch/RapidAPI (API key is optional until live search is used), with keywords, domain, location, country, employment type, work mode, posting date, salary range, original apply links, and a 10-minute in-memory cache.
- Separate candidate and organisation accounts, organisation-owned job postings, in-app applications and cover letters, status tracking, candidate–employer messaging, interview scheduling, Jitsi video rooms, offer-letter drafts, and optional SMTP email notifications.
- Resume/job fit score, matched skills, missing skills, and tailored outreach suggestions using TF-IDF/cosine similarity and skill overlap.
- Application tracker and learning-loop recommendations.
- AI Study Coach chat and a four-week study-plan generator. Without an AI provider key, the coach uses a limited built-in career/study guide. Set `GEMINI_API_KEY` in `server/.env` to enable open-ended answers through the configured Gemini chat-completions API.

## Requirements
- Node.js 20+ recommended
- MongoDB running locally or a MongoDB connection string
- Python 3.10+ only if you want the separate ML service (the backend has a local matching fallback)

## Setup (Windows PowerShell)
1. Extract the ZIP and open PowerShell in the project root.
2. Copy `server/.env.example` to `server/.env` and edit the values. Set a strong `JWT_SECRET`, and ensure `MONGO_URI` points to a running MongoDB instance. `GEMINI_API_KEY` is optional.
3. Terminal 1 — backend:
   ```powershell
   cd server
   npm install
   npm run dev
   ```
4. Terminal 2 — frontend:
   ```powershell
   cd client
   npm install
   npm run dev
   ```
5. Open the Vite URL printed in the frontend terminal (usually `http://localhost:5173`). The API health check is `http://localhost:5000/api/health`.
6. Optional ML service, Terminal 3:
   ```powershell
   cd ml-service
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   uvicorn main:app --reload --port 8000
   ```

## Important notes
- Live listings depend on the external job-board API and internet availability; results can be empty or temporarily unavailable. The database may also contain clearly marked sample listings for demo purposes.
- “Apply on official site” opens the listing's URL. It does not automatically submit an application; users must complete the employer's process and then update their tracker.
- Match scores are estimates, not hiring probabilities. Always review AI-generated text before sending it.
- For real deployment, configure secure secrets, HTTPS, stricter CORS, logging, backups, and rate limits. Do not commit `.env` or API keys.


## AI Study Coach (Gemini)

The Study Coach can answer general questions, write and explain code, help debug errors, provide multiple options, and format tables using Markdown. The chat sends recent conversation turns to the backend so follow-up questions have context. Assistant replies are rendered with Markdown/GFM support in the frontend.

Configure `GEMINI_API_KEY` and a model available to your Google AI Studio API key in `server/.env`. Keep the real key out of `.env.example`, source control, and frontend code. Gemini usage may be subject to quotas and billing. Chat uses low thinking effort for faster responses and allows up to 60 seconds per request; only temporary 429/5xx provider responses are retried, once.


## Live jobs with JSearch (RapidAPI)

1. Create/subscribe to the JSearch Basic plan in RapidAPI, and check the current plan allowance before testing.
2. Add these values to `server/.env` (never put the key in React/client code):

   ```env
   JSEARCH_API_KEY=your_rapidapi_key_here
   JSEARCH_API_HOST=jsearch.p.rapidapi.com
   ```

3. Start the backend (`cd server` then `npm run dev`) and frontend (`cd client` then `npm run dev`).
4. Sign into Huntwise, open Find Jobs, enter a job title/skill such as `software developer intern`, and click Search/Discover. The current UI defaults to India; the location field comes from the saved profile.
5. Search uses one JSearch request per submit. Avoid pressing the button repeatedly because the provider quota is limited. Apply using the original listing URL.

If `JSEARCH_API_KEY` is missing, the route returns a clear configuration message. A `429` response means the provider has rate-limited or exhausted its available quota.

## Recruitment workflow (candidate + organisation accounts)

Huntwise now includes a basic two-sided recruitment workflow alongside the candidate dashboard:

- Register an **Organisation / recruiter** account from the sign-up form, providing an organisation name. Register a separate **Candidate** account to test the candidate side.
- Organisation accounts can post Huntwise roles and review in-app applications. Candidate accounts can submit a cover letter to those organisation-posted roles, track status, view offer-letter drafts, and message the organisation.
- The Find Jobs filter panel includes keywords, domain, location, country, job type, work mode, date posted, and salary range. JSearch results are cached in memory for ten minutes to avoid spending free quota on repeat searches.
- Aggregated external listings open their source URL for application. Huntwise cannot submit forms to third-party websites or provide private employer contacts unless that provider explicitly supports an authorised integration.
- Organisations can schedule interviews. Huntwise generates a Jitsi Meet room link and the Interviews page can embed the room, subject to internet access and browser microphone/camera permissions.
- Messaging and interview invitations can appear in Huntwise without SMTP, but sending email notifications and offer-letter emails needs SMTP configuration below.

### Optional SMTP email delivery

For actual email delivery, configure your own SMTP provider. For Gmail, use an App Password for a Google account with 2-Step Verification; do not put your regular account password in the project. Add the following to `server/.env` and replace the blank values locally:

```env
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_SECURE=false
MAIL_USER=your-sending-account@gmail.com
MAIL_PASS=your-16-character-app-password
MAIL_FROM=Huntwise <your-sending-account@gmail.com>
APP_TIMEZONE=Asia/Kolkata
```

Restart the backend after changing `.env`. If SMTP is not configured, the application still stores messages, interview schedules, and offer drafts, and the UI will tell you that automatic email delivery is unavailable. Never commit the real `server/.env` file.

### Demo flow to verify

1. Register/sign in as an **Organisation / recruiter**; post a job with a salary and location.
2. Sign out, register/sign in with a separate **Candidate** account; open Find Jobs, filter the new job, then apply in Huntwise with a short cover letter.
3. Sign back in as the organisation; review the applicant, send a message, schedule an interview, and prepare an offer letter.
4. Sign in as the candidate; view the message, open Interviews and join the video room, and view the offer draft. To test actual notification emails, set up SMTP first.

### Realistic product limits

No public job API indexes every job on the internet. JSearch returns listings available to its provider and its quota/licence rules. External jobs may have no salary, may expire, or may require application on the source website. The email and video workflows are practical MVP integrations; before public production, add organisation verification, abuse/spam controls, privacy/consent notices, retention rules, audit logs, HTTPS and appropriate meeting access controls. The generated offer letter is a draft and must be reviewed by the employer before it is treated as formal employment paperwork.

## Learning resources and notification center (enhancement)

- **Learning loop course library:** curated links open the original YouTube, Coursera, Microsoft Learn, or Udemy course page in a new tab. Covers are clickable. Course search filters by topic and listed price. Mark-complete progress is stored in the current browser's `localStorage` (not synchronized across accounts/devices).
- **In-app notifications:** the app polls `/api/notifications` while signed in; unread alerts appear in the sidebar. Applying to a job posted directly on Huntwise creates a persistent `application_received` notification for that employer even when SMTP is not configured. Messages, interview invites/cancellations, application status changes, offer drafts, and candidate offer responses also create notifications.
- **Notification email:** optional. Actual emails still require valid SMTP values in `server/.env` (`MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_PASS`, and `MAIL_FROM`). Do not commit real credentials.
- **Recruitment constraint:** external aggregator jobs use the provider's original application process and cannot notify the employer through Huntwise unless that job is posted and managed by an authenticated Huntwise employer account.
- **Recruiter workflow:** register an account with the Organisation / recruiter role to publish roles and manage applicants. Candidate accounts apply to Huntwise-posted jobs from inside the app.

### Course resource notes

- YouTube and Microsoft Learn resources are listed as free to access at the time of development; Coursera may charge for certificates, graded features, or some enrollment routes; paid course prices and availability vary by provider and region. Always verify provider terms before enrolling.
