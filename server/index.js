import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static('public'));

// Simple heuristic planner if no API key present
function generateHeuristicPlan(input) {
  const {
    coupleNames = 'Couple',
    date = 'TBD',
    budget = 20000,
    guests = 100,
    style = 'classic',
    location = 'local',
    priorities = [],
  } = input || {};

  const perGuestFood = style === 'luxury' ? 120 : style === 'rustic' ? 55 : 85;
  const venueBase = location === 'destination' ? 8000 : 5000;
  const photoVideo = priorities.includes('photo') ? 3500 : 2500;
  const music = priorities.includes('music') ? 2500 : 1500;
  const decor = style === 'luxury' ? 5000 : style === 'rustic' ? 2000 : 3000;
  const attire = 2500;
  const misc = 1500;

  let allocations = [
    { item: 'Venue', amount: venueBase },
    { item: 'Catering', amount: perGuestFood * guests },
    { item: 'Photography + Video', amount: photoVideo },
    { item: 'Music/Entertainment', amount: music },
    { item: 'Decor + Florals', amount: decor },
    { item: 'Attire + Beauty', amount: attire },
    { item: 'Misc + Contingency', amount: misc },
  ];

  const totalSuggested = allocations.reduce((s, a) => s + a.amount, 0);
  const scale = budget / Math.max(totalSuggested, 1);
  allocations = allocations.map((a) => ({ ...a, amount: Math.round(a.amount * scale) }));

  const timeline = [
    { when: '9–12 months out', tasks: ['Set budget', 'Create guest list', 'Book venue', 'Hire planner (optional)'] },
    { when: '6–9 months out', tasks: ['Book photographer', 'Book entertainment', 'Start attire shopping', 'Reserve hotel block'] },
    { when: '4–6 months out', tasks: ['Choose caterer/menu', 'Design invitations', 'Plan decor + rentals'] },
    { when: '2–4 months out', tasks: ['Send invitations', 'Book hair/makeup', 'Finalize menu', 'Order cake'] },
    { when: '1 month out', tasks: ['Finalize seating chart', 'Confirm vendors', 'Create day-of timeline'] },
    { when: 'Week of', tasks: ['Rehearsal', 'Pack day-of kit', 'Final payments', 'Enjoy!'] },
  ];

  return {
    title: `Smart Plan for ${coupleNames}`,
    date,
    budget,
    guests,
    allocations,
    timeline,
    notes: [
      'Adjust allocations to fit personal priorities.',
      'Keep 10% contingency for overages.',
      'Vendor availability varies by season and location.',
    ],
  };
}

// AI endpoint – uses OpenAI if key is present, else heuristic
app.post('/api/plan', async (req, res) => {
  const input = req.body || {};
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    const plan = generateHeuristicPlan(input);
    return res.json({ provider: 'heuristic', plan });
  }

  try {
    // Lazy import to avoid dependency when not needed
    const { OpenAI } = await import('openai');
    const client = new OpenAI({ apiKey });

    const system = `You are an expert wedding planner. Produce a clear JSON plan with keys: title, date, budget, guests, allocations[{item,amount}], timeline[{when,tasks[]}], notes[]. Output ONLY JSON.`;
    const user = {
      role: 'user',
      content: `Create a wedding plan with:
coupleNames: ${input.coupleNames || 'Couple'}
date: ${input.date || 'TBD'}
budget: ${input.budget || 20000}
guests: ${input.guests || 100}
style: ${input.style || 'classic'}
location: ${input.location || 'local'}
priorities: ${(input.priorities || []).join(', ')}`,
    };

    const response = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: system },
        user,
      ],
      temperature: 0.7,
    });

    const text = response.choices?.[0]?.message?.content || '';
    let plan;
    try {
      plan = JSON.parse(text);
    } catch {
      // fallback to heuristic if parsing fails
      plan = generateHeuristicPlan(input);
    }
    return res.json({ provider: 'openai', plan });
  } catch (err) {
    console.error('AI error', err);
    const plan = generateHeuristicPlan(input);
    return res.json({ provider: 'heuristic', plan });
  }
});

app.listen(port, () => {
  console.log(`AI Wedding Planner listening on http://localhost:${port}`);
});

