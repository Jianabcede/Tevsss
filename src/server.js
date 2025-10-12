import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import OpenAI from 'openai';
import { z } from 'zod';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

const openaiApiKey = process.env.OPENAI_API_KEY || '';
const client = openaiApiKey ? new OpenAI({ apiKey: openaiApiKey }) : null;

const PlanSchema = z.object({
  coupleNames: z.string().min(1).describe('Names of the couple'),
  date: z.string().min(1).describe('Wedding date or timeframe'),
  venueStyle: z.string().optional(),
  budget: z.number().optional(),
  guests: z.number().optional(),
  priorities: z.array(z.string()).optional(),
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/ai/plan', async (req, res) => {
  try {
    const parsed = PlanSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid request', details: parsed.error.flatten() });
    }

    const { coupleNames, date, venueStyle, budget, guests, priorities } = parsed.data;

    if (!client) {
      return res.json({
        plan: `Sample plan for ${coupleNames} on ${date}.\n\n- Timeline: 12-month checklist\n- Budget: ${budget ?? 'Set your budget'}\n- Guests: ${guests ?? 'Estimate count'}\n- Venue: ${venueStyle ?? 'Decide indoor/outdoor'}\n- Priorities: ${(priorities && priorities.join(', ')) || 'List top 3'}\n\nNext: shortlist venues, book vendors, design invites.`,
      });
    }

    const prompt = `You are an experienced wedding planner. Create a concise, actionable wedding plan for the couple with the following details. Include a timeline by month/phase, a high-level budget allocation, and top next actions. Avoid fluff.\n\nCouple: ${coupleNames}\nDate/Timeframe: ${date}\nVenue Style: ${venueStyle ?? 'unspecified'}\nBudget (USD): ${budget ?? 'unspecified'}\nGuest Count: ${guests ?? 'unspecified'}\nPriorities: ${(priorities && priorities.join(', ')) || 'unspecified'}`;

    const completion = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'You create clear wedding plans with checklists and budgets.' },
        { role: 'user', content: prompt },
      ],
      temperature: 0.4,
    });

    const text = completion.choices?.[0]?.message?.content || 'No content';
    res.json({ plan: text });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'AI planning failed' });
  }
});

app.post('/api/ai/assistant', async (req, res) => {
  try {
    const question = (req.body?.question || '').toString();
    const context = req.body?.context || {};
    if (!question) return res.status(400).json({ error: 'Question is required' });

    if (!client) {
      return res.json({
        answer:
          'Set OPENAI_API_KEY to enable AI answers. Meanwhile, general tip: lock key vendors early (venue, catering, photo/video). Batch-book decor/florals and choose seasonal flowers to save cost.'
      });
    }

    const messages = [
      { role: 'system', content: 'You are a concise, practical wedding planning assistant.' },
      { role: 'user', content: `Context: ${JSON.stringify(context)}\n\nQuestion: ${question}` },
    ];
    const completion = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages,
      temperature: 0.4,
    });
    const text = completion.choices?.[0]?.message?.content || 'No content';
    res.json({ answer: text });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Assistant failed' });
  }
});

app.use(express.static(path.join(__dirname, '../public')));
app.get(/.*/, (_req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
