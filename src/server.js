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

const AssistantSchema = z.object({
  question: z.string().min(1),
  context: z
    .object({
      coupleNames: z.string().optional(),
      date: z.string().optional(),
      venueStyle: z.string().optional(),
      budget: z.number().optional(),
      guests: z.number().optional(),
      priorities: z.array(z.string()).optional(),
    })
    .optional(),
});

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/ai/plan', async (req, res) => {
    try {
      const parsed = PlanSchema.safeParse(req.body);
      if (!parsed.success) {
        return res
          .status(400)
          .json({ error: 'Invalid request', details: parsed.error.flatten() });
      }

      const { coupleNames, date, venueStyle, budget, guests, priorities } =
        parsed.data;

      if (!client) {
        return res.json({
          plan: `Sample plan for ${coupleNames} on ${date}.\n\n- Timeline: 12-month checklist\n- Budget: ${
            budget ?? 'Set your budget'
          }\n- Guests: ${
            guests ?? 'Estimate count'
          }\n- Venue: ${
            venueStyle ?? 'Decide indoor/outdoor'
          }\n- Priorities: ${
            (priorities && priorities.join(', ')) || 'List top 3'
          }\n\nNext: shortlist venues, book vendors, design invites.`,
        });
      }

      const prompt = `You are an experienced wedding planner. Create a concise, actionable wedding plan for the couple with the following details. Include a timeline by month/phase, a high-level budget allocation, and top next actions. Avoid fluff.\n\nCouple: ${coupleNames}\nDate/Timeframe: ${date}\nVenue Style: ${
        venueStyle ?? 'unspecified'
      }\nBudget (USD): ${budget ?? 'unspecified'}\nGuest Count: ${
        guests ?? 'unspecified'
      }\nPriorities: ${(priorities && priorities.join(', ')) || 'unspecified'}`;

      const completion = await client.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'You create clear wedding plans with checklists and budgets.',
          },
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
      const parsed = AssistantSchema.safeParse(req.body);
      if (!parsed.success) {
        return res
          .status(400)
          .json({ error: 'Invalid request', details: parsed.error.flatten() });
      }
      const { question, context } = parsed.data;

      if (!client) {
        const lower = question.toLowerCase();
        let answer = '';
        if (lower.includes('budget')) {
          answer =
            'Budget tips:\n- Set a top-line budget and 10% contingency.\n- Allocate ~45% venue/catering, 10% photo/video, 10% music, 8% florals/decor, 7% attire/beauty, 5% stationery, 5% misc.\n- Get 3 vendor quotes and compare total + hidden fees.';
        } else if (lower.includes('timeline') || lower.includes('when')) {
          answer =
            'Timeline guidance:\n- 12+ months: define budget, guest count, shortlist venues.\n- 9-12 months: book venue + key vendors.\n- 6 months: send save-the-dates, finalize menu.\n- 3 months: invitations, attire fittings.\n- 1 month: final RSVPs, seating.\n- 1 week: confirm vendors, pack day-of kit.';
        } else if (lower.includes('seating')) {
          answer =
            'Seating suggestions:\n- Group by relationships and conversational fit.\n- Keep VIPs near head table.\n- Note accessibility and kids tables.\n- Balance sides loosely, not rigidly.';
        } else {
          answer =
            'General planning tip:\n- Clarify top 3 priorities, then align budget/time around them.\n- Lock venue/date early; vendors follow.\n- Keep shared doc for decisions, deadlines, and contacts.';
        }
        return res.json({ answer });
      }

      const sys =
        'You are a concise, practical wedding planning assistant. Prefer bullet points and clear next actions.';
      const ctx = context
        ? `Context:\nCouple: ${context.coupleNames ?? 'n/a'}\nDate: ${
            context.date ?? 'n/a'
          }\nVenue: ${context.venueStyle ?? 'n/a'}\nBudget: ${
            context.budget ?? 'n/a'
          }\nGuests: ${context.guests ?? 'n/a'}\nPriorities: ${
            (context.priorities && context.priorities.join(', ')) || 'n/a'
          }`
        : 'Context: n/a';

      const completion = await client.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: sys },
          { role: 'user', content: `${ctx}\n\nQuestion: ${question}` },
        ],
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
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(path.join(__dirname, '../public/index.html'));
  });

  return app;
}
