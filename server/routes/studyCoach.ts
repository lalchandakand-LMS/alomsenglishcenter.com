import { Router } from 'express';
import { checkPersistentRateLimit } from '../middleware/auth.js';
import { generateStudyCoachResponse } from '../services/studyCoach.js';

export const studyCoachRouter = Router();

studyCoachRouter.post('/', async (req, res) => {
  try {
    const ipLimit = await checkPersistentRateLimit(`study-coach-ip:${req.ip || 'local'}`, 12, 5 * 60 * 1000);
    if (!ipLimit.allowed) {
      res.setHeader('Retry-After', String(ipLimit.retryAfterSeconds));
      res.status(429).json({ error: 'Too many study coach requests. Please wait a few minutes and try again.' });
      return;
    }
    const body = req.body as { prompt?: string; lang?: 'bn' | 'en' };
    const prompt = (body.prompt || '').trim();
    if (!prompt || prompt.length > 1000) {
      res.status(400).json({ error: 'Please provide a study question between 1 and 1000 characters.' });
      return;
    }
    const reply = await generateStudyCoachResponse(
      prompt,
      body.lang === 'bn' ? 'bn' : 'en'
    );
    res.json(reply);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to generate study coach guidance.',
    });
  }
});
