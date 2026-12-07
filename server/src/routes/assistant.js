// import { Router } from 'express';
// import auth from '../middleware/auth.js';

// const router = Router();
// router.use(auth);

// const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// async function askGemini(prompt, history = [], profileText = { targetRole: 'not set', skills: 'not provided' }) {
//   const apiKey = process.env.GEMINI_API_KEY?.trim();
//   const model = process.env.GEMINI_MODEL?.trim();
//   if (!apiKey) throw new Error('GEMINI_API_KEY is missing from server/.env.');
//   if (!model) throw new Error('GEMINI_MODEL is missing from server/.env.');

//   const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
//   const contents = [
//     ...history.slice(-8).map(item => ({
//       role: item.role === 'assistant' ? 'model' : 'user',
//       parts: [{ text: String(item.text || '').slice(0, 2000) }]
//     })),
//     { role: 'user', parts: [{ text: prompt }] }
//   ];
//   let lastError = 'Gemini request failed';

//   for (let attempt = 1; attempt <= 2; attempt++) {
//     try {
//       const response = await fetch(url, {
//         method: 'POST',
//         headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
//         body: JSON.stringify({
//           systemInstruction: { parts: [{ text: `You are Huntwise, a capable general-purpose AI assistant similar to a helpful ChatGPT-style tutor. Answer the user's actual question across academic, technical, creative, everyday, coding, math, science, career, and planning topics. Do not restrict yourself to career advice.

// Reason carefully before answering, but do not reveal hidden chain-of-thought. Give a concise conclusion followed by useful reasoning, steps, assumptions, or alternatives when appropriate. If the user asks for multiple options, provide several clearly distinguished options. If a comparison is useful, create a Markdown table. If asked to write code, provide complete runnable code where practical, name the language, use fenced code blocks, explain how to run it, and mention important edge cases. For debugging, identify likely causes and show a corrected example. Format with Markdown headings, lists, tables, inline code, and fenced code blocks when helpful. Adapt depth to the question and ask a focused clarifying question only when essential. Be honest about uncertainty, never invent sources or job listings, and distinguish examples from facts.

// User profile context: target role: ${profileText.targetRole}; skills: ${profileText.skills}.` }] },
//           contents,
//           generationConfig: {
//             temperature: 0.6,
//             maxOutputTokens: 2048,
//             thinkingConfig: { thinkingLevel: 'LOW' }
//           }
//         }),
//         signal: AbortSignal.timeout(60000)
//       });
//       const data = await response.json().catch(() => ({}));
//       if (!response.ok) {
//         const detail = data.error?.message || 'Gemini API request failed';
//         lastError = `HTTP ${response.status}: ${detail}`;
//         if (![429, 500, 502, 503, 504].includes(response.status) || attempt === 2) throw new Error(lastError);
//       } else {
//         const answer = data.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('\n').trim();
//         if (answer) return answer;
//         const reason = data.promptFeedback?.blockReason;
//         throw new Error(reason ? `Gemini blocked the prompt: ${reason}` : 'Gemini returned an empty response.');
//       }
//     } catch (error) {
//       lastError = error.message || 'Gemini request failed';
//       if (!/HTTP (429|500|502|503|504)/.test(lastError) || attempt === 2) throw new Error(lastError);
//     }
//     console.warn(`Gemini attempt ${attempt} failed; retrying.`);
//     await sleep(750);
//   }
//   throw new Error(lastError);
// }

// router.post('/chat', async (req, res, next) => {
//   try {
//     const message = String(req.body.message || '').trim();
//     if (!message) return res.status(400).json({ message: 'Type a question first.' });
//     if (message.length > 6000) return res.status(400).json({ message: 'Please keep each message under 6,000 characters.' });

//     if (!process.env.GEMINI_API_KEY?.trim()) {
//       return res.status(503).json({ message: 'Add GEMINI_API_KEY to server/.env and restart the backend.' });
//     }

//     const profile = req.user || {};
//     const profileText = {
//       targetRole: profile.targetRole || 'not set',
//       skills: (profile.skills || []).join(', ') || 'not provided'
//     };
//     const history = Array.isArray(req.body.history) ? req.body.history
//       .filter(item => item && ['user', 'assistant'].includes(item.role) && typeof item.text === 'string')
//       .slice(-12) : [];
//     const systemPrompt = `Question from the user:\n${message}`;

//     try {
//       const answer = await askGemini(systemPrompt, history, profileText);
//       return res.json({ answer, mode: 'gemini' });
//     } catch (error) {
//       console.error('Gemini provider unavailable:', error.message);
//       if (error.name === 'TimeoutError' || /aborted due to timeout/i.test(error.message)) {
//         return res.status(504).json({
//           message: 'Gemini took longer than 60 seconds to respond. Please try again; if this keeps happening, check the backend internet connection and Gemini API access.'
//         });
//       }
//       return res.status(502).json({ message: `Gemini is temporarily unavailable: ${error.message}. Please try again shortly.` });
//     }
//   } catch (error) {
//     next(error);
//   }
// });

// router.post('/study-plan', async (req, res) => {
//   const goal = String(req.body.goal || req.user.targetRole || 'internship readiness').trim();
//   const hours = Math.max(1, Math.min(8, Number(req.body.hours) || 2));
//   const weeks = Math.max(1, Math.min(16, Number(req.body.weeks) || 4));
//   const daily = Math.round(hours * 60);
//   const templates = [
//     { title: 'Foundations and baseline', tasks: [`Write down the skills and subjects required for ${goal}`, 'Review fundamentals and identify weak areas', 'Complete a short diagnostic quiz or baseline problems'] },
//     { title: 'Focused practice', tasks: [`Practice core concepts for ${Math.round(daily * 0.5)} minutes each study day`, 'Keep an error log and revisit mistakes', 'Explain one concept aloud without notes'] },
//     { title: 'Build proof of skill', tasks: [`Build or improve one small project relevant to ${goal}`, 'Write a README with setup, features, and trade-offs', 'Ask for feedback and fix the highest-impact issue'] },
//     { title: 'Apply and review', tasks: ['Update resume and portfolio using only truthful claims', 'Apply to relevant roles and track each application', 'Practice project explanations and review weak topics'] }
//   ];
//   const plan = Array.from({ length: weeks }, (_, index) => ({ week: index + 1, ...templates[index % templates.length] }));
//   res.json({ goal, hours, weeks: plan.length, dailyMinutes: daily, plan, disclaimer: 'Starter plan generated from your goal and available time. Adjust for exams, deadlines, and personal commitments.' });
// });

// export default router;






import { Router } from 'express';
import auth from '../middleware/auth.js';

const router = Router();

router.use(auth);

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const RETRYABLE_STATUS_CODES = [429, 500, 502, 503, 504];

async function askGemini(
  prompt,
  history = [],
  profileText = {
    targetRole: 'not set',
    skills: 'not provided'
  }
) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const primaryModel = process.env.GEMINI_MODEL?.trim();
  const fallbackModel = process.env.GEMINI_FALLBACK_MODEL?.trim();

  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is missing from server/.env.');
  }

  if (!primaryModel) {
    throw new Error('GEMINI_MODEL is missing from server/.env.');
  }

  const models = [...new Set(
    [primaryModel, fallbackModel].filter(Boolean)
  )];

  const contents = [
    ...history.slice(-8).map(item => ({
      role: item.role === 'assistant' ? 'model' : 'user',
      parts: [
        {
          text: String(item.text || '').slice(0, 2000)
        }
      ]
    })),
    {
      role: 'user',
      parts: [{ text: prompt }]
    }
  ];

  const systemInstruction = `
You are Huntwise, a capable general-purpose AI assistant
similar to a helpful ChatGPT-style tutor.

Answer questions across:
- Academics and education
- Programming and debugging
- Mathematics and science
- Career and internships
- Creative writing
- Everyday questions
- Study planning and productivity

Do not restrict yourself to career advice.

Give clear and useful answers.
Use Markdown headings, lists, tables and code blocks when helpful.

For programming questions:
- Provide complete runnable code where practical.
- Explain how to run the code.
- Mention important edge cases.

For debugging:
- Identify likely causes.
- Explain the solution step by step.

Be honest about uncertainty.
Never invent sources or job listings.
Do not reveal hidden chain-of-thought.

User profile:
Target role: ${profileText.targetRole}
Skills: ${profileText.skills}
`;

  // Keep the complete operation within approximately 55 seconds
  // so the frontend's 60-second timeout is less likely to expire.
  const deadline = Date.now() + 55000;

  let lastError = 'Gemini request failed';

  for (const model of models) {
    const url =
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    for (let attempt = 1; attempt <= 2; attempt++) {
      const remaining = deadline - Date.now();

      if (remaining <= 1000) {
        throw new Error(
          `Gemini request time budget exhausted. Last error: ${lastError}`
        );
      }

      const timeout = Math.min(25000, remaining - 500);
      const startedAt = Date.now();

      try {
        console.log(
          `Gemini request: model=${model}, attempt=${attempt}`
        );

        const response = await fetch(url, {
          method: 'POST',

          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },

          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: systemInstruction }]
            },

            contents,

            generationConfig: {
              maxOutputTokens: 2048,

              thinkingConfig: {
                thinkingLevel: 'LOW'
              }
            }
          }),

          signal: AbortSignal.timeout(timeout)
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          lastError =
            `HTTP ${response.status}: ${
              data.error?.message || 'Gemini API request failed'
            }`;

          console.error(
            `Gemini API error for ${model}: ${lastError}`
          );

          if (!RETRYABLE_STATUS_CODES.includes(response.status)) {
            throw new Error(lastError);
          }

          if (attempt === 2) {
            break;
          }
        } else {
          const answer = data.candidates?.[0]?.content?.parts
            ?.map(part => part.text || '')
            .join('\n')
            .trim();

          if (answer) {
            console.log(
              `Gemini success: model=${model}, duration=${Date.now() - startedAt}ms`
            );

            return answer;
          }

          const reason = data.promptFeedback?.blockReason;

          throw new Error(
            reason
              ? `Gemini blocked the prompt: ${reason}`
              : 'Gemini returned an empty response.'
          );
        }
      } catch (error) {
        const timedOut =
          error.name === 'TimeoutError' ||
          error.name === 'AbortError' ||
          /aborted due to timeout/i.test(error.message || '');

        lastError = timedOut
          ? `Gemini request timed out after ${Math.round(timeout / 1000)} seconds.`
          : error.message || 'Gemini request failed';

        console.error(
          `Gemini attempt ${attempt} failed for ${model}: ${lastError}`
        );

        const retryable =
          timedOut ||
          error.name === 'TypeError' ||
          /HTTP (429|500|502|503|504)/.test(lastError);

        if (!retryable) {
          throw new Error(lastError);
        }

        if (attempt === 2) {
          break;
        }
      }

      const remainingAfterAttempt = deadline - Date.now();

      if (remainingAfterAttempt > 1500) {
        await sleep(Math.min(1000 * attempt, remainingAfterAttempt - 500));
      }
    }

    console.warn(
      `Gemini primary/fallback model exhausted: ${model}`
    );
  }

  throw new Error(lastError);
}


// ==========================================
// AI STUDY COACH CHAT
// ==========================================

router.post('/chat', async (req, res, next) => {
  try {
    const message = String(req.body.message || '').trim();

    if (!message) {
      return res.status(400).json({
        message: 'Type a question first.'
      });
    }

    if (message.length > 6000) {
      return res.status(400).json({
        message: 'Please keep each message under 6,000 characters.'
      });
    }

    if (!process.env.GEMINI_API_KEY?.trim()) {
      return res.status(503).json({
        message: 'Add GEMINI_API_KEY to server/.env and restart the backend.'
      });
    }

    const profile = req.user || {};

    const skills = Array.isArray(profile.skills)
      ? profile.skills.join(', ')
      : String(profile.skills || '');

    const profileText = {
      targetRole: profile.targetRole || 'not set',
      skills: skills || 'not provided'
    };

    const history = Array.isArray(req.body.history)
      ? req.body.history
          .filter(item =>
            item &&
            ['user', 'assistant'].includes(item.role) &&
            typeof item.text === 'string'
          )
          .slice(-12)
      : [];

    const answer = await askGemini(
      message,
      history,
      profileText
    );

    return res.json({
      answer,
      mode: 'gemini'
    });

  } catch (error) {
    console.error(
      'Gemini provider unavailable:',
      error.message
    );

    if (
      error.name === 'TimeoutError' ||
      error.name === 'AbortError' ||
      /timed out|time budget exhausted|aborted due to timeout/i.test(
        error.message || ''
      )
    ) {
      return res.status(504).json({
        message: 'Gemini is taking too long to respond. Please try again shortly.'
      });
    }

    return res.status(502).json({
      message: `Gemini is temporarily unavailable: ${error.message}`
    });
  }
});


// ==========================================
// AI STUDY PLAN GENERATOR
// ==========================================

router.post('/study-plan', async (req, res) => {
  try {
    const goal = String(
      req.body.goal ||
      req.user?.targetRole ||
      'internship readiness'
    ).trim();

    const hours = Math.max(
      1,
      Math.min(8, Number(req.body.hours) || 2)
    );

    const weeks = Math.max(
      1,
      Math.min(16, Number(req.body.weeks) || 4)
    );

    const daily = Math.round(hours * 60);

    const templates = [
      {
        title: 'Foundations and baseline',

        tasks: [
          `Write down the skills and subjects required for ${goal}`,
          'Review fundamentals and identify weak areas',
          'Complete a short diagnostic quiz or baseline problems'
        ]
      },

      {
        title: 'Focused practice',

        tasks: [
          `Practice core concepts for ${Math.round(daily * 0.5)} minutes each study day`,
          'Keep an error log and revisit mistakes',
          'Explain one concept aloud without notes'
        ]
      },

      {
        title: 'Build proof of skill',

        tasks: [
          `Build or improve one small project relevant to ${goal}`,
          'Write a README with setup, features, and trade-offs',
          'Ask for feedback and fix the highest-impact issue'
        ]
      },

      {
        title: 'Apply and review',

        tasks: [
          'Update resume and portfolio using only truthful claims',
          'Apply to relevant roles and track each application',
          'Practice project explanations and review weak topics'
        ]
      }
    ];

    const plan = Array.from(
      { length: weeks },
      (_, index) => ({
        week: index + 1,
        ...templates[index % templates.length]
      })
    );

    return res.json({
      goal,
      hours,
      weeks: plan.length,
      dailyMinutes: daily,
      plan,

      disclaimer:
        'Starter plan generated from your goal and available time. Adjust for exams, deadlines, and personal commitments.'
    });

  } catch (error) {
    console.error('Study plan error:', error.message);

    return res.status(500).json({
      message: 'Unable to generate the study plan.'
    });
  }
});

export default router;
