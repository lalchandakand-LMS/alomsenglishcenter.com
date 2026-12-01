import { Router } from 'express';
import { generateStudyCoachResponse } from '../services/studyCoach.js';

export const studyCoachRouter = Router();

studyCoachRouter.post('/', async (req, res) => {
  try {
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
