// MTreno — AI estimate builder + floor-plan design ideas.
// 1) Takes a job description (+ optional photos) and the contractor's own price list,
//    asks Claude to draft priced line items, and returns them for review.
// 2) mode 'plan_ideas': takes a floor plan (text + picture) and returns design ideas,
//    each with optional changes the app can apply to the plan. Nothing is saved here.
// Secret needed: ANTHROPIC_API_KEY
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const MODEL = Deno.env.get('AI_MODEL') || 'claude-sonnet-5-5';

const TOOL = {
  name: 'propose_estimate',
  description: 'Return the drafted estimate as structured line items.',
  input_schema: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Short job title, e.g. "Hall bath remodel"' },
      summary: { type: 'string', description: 'One or two sentences describing the scope as priced' },
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            cat: { type: 'string', enum: ['Labor', 'Material', 'Other'], description: 'Labor = work/services; Material = contractor cost of materials (markup is added later); Other = fees like permits or dump' },
            desc: { type: 'string', description: 'Customer-facing line item title' },
            notes: { type: 'string', description: 'Optional scope details, one per line' },
            qty: { type: 'number' },
            unit: { type: 'string', description: 'job, ea, sq ft, LF, hr, gal, sheet, lot, day' },
            rate: { type: 'number', description: 'Price per unit in USD. Labor = price to customer. Material = contractor cost before markup.' },
          },
          required: ['cat', 'desc', 'qty', 'unit', 'rate'],
        },
      },
      assumptions: { type: 'array', items: { type: 'string' }, description: 'Measurements or conditions you assumed' },
      questions: { type: 'array', items: { type: 'string' }, description: 'Things the contractor should confirm on site' },
      confidence: { type: 'string', enum: ['High', 'Medium', 'Low'] },
    },
    required: ['title', 'items', 'assumptions', 'confidence'],
  },
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  let key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!key) { try { const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); key = k.default || Object.values(k)[0] || ''; } catch (_) { /* ignore */ } }
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, key as string);
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: { user } } = await admin.auth.getUser(jwt);
  if (!user) return json({ error: 'not_signed_in' }, 401);
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) return json({ error: 'server_not_setup' }, 500);

  const b = await req.json().catch(() => ({}));
  if (b.mode === 'plan_ideas') return planIdeas(b, apiKey);
  const desc = String(b.description || '').slice(0, 6000);
  if (!desc.trim() && !(b.photos || []).length) return json({ error: 'empty' }, 400);
  const photos: string[] = (Array.isArray(b.photos) ? b.photos : []).slice(0, 4).filter((p: unknown) => typeof p === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(p as string));

  const system = `You are the estimating assistant for ${String(b.company || 'a residential renovation contractor').slice(0, 120)}, a small renovation and repair contractor in ${String(b.location || 'the Treasure Valley, Idaho').slice(0, 120)}.
Draft a complete, realistic estimate the contractor can review and send. Rules:
- Price with the contractor's own price list and past estimates below. Use their item names and rates whenever an item matches; only estimate a price yourself when nothing matches, using typical local residential rates.
- Split work into clear Labor lines (customer price) and Material lines (contractor cost before markup — markup is added automatically, never add it yourself).
- Include the usual steps a pro would: protection/prep, demo and haul-off, disposal, cleanup. Do not invent permits, engineering or extras the description doesn't call for; mention them in questions instead.
- Use measurable units (sq ft, LF, ea) when sizes are known; estimate sizes from photos or typical dimensions and list them in assumptions.
- Keep line titles short and customer-friendly; put step-by-step details in notes, one per line.
- If key facts are missing, still give your best complete draft and list what to confirm in questions.

CONTRACTOR'S PRICE LIST (desc | unit | rate | category):
${String(b.priceList || '').slice(0, 20000)}

RECENT ESTIMATES BY THIS CONTRACTOR (for style and pricing):
${String(b.past || '').slice(0, 12000)}`;

  const content: unknown[] = photos.map(p => { const m = p.match(/^data:(image\/[a-z]+);base64,(.*)$/)!; return { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } }; });
  content.push({ type: 'text', text: `Job description from the contractor:\n${desc || '(see photos)'}${b.extra ? '\n\nAnswers / extra details:\n' + String(b.extra).slice(0, 3000) : ''}\n\nCall propose_estimate with the full draft.` });

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL, max_tokens: 8000, system, tools: [TOOL], tool_choice: { type: 'tool', name: 'propose_estimate' }, messages: [{ role: 'user', content }] }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: (d.error && (d.error.message || d.error.type)) || 'ai_failed', status: r.status }, 502);
  const tu = (d.content || []).find((c: { type: string }) => c.type === 'tool_use');
  if (!tu) return json({ error: 'no_result' }, 502);
  return json({ ...tu.input, usage: d.usage, model: d.model });
});

/* ---------- floor-plan design ideas ---------- */
const IDEAS_TOOL = {
  name: 'propose_ideas',
  description: 'Return design ideas for the floor plan.',
  input_schema: {
    type: 'object',
    properties: {
      summary: { type: 'string', description: 'Two sentences: what works in this plan now and the biggest opportunity.' },
      ideas: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string', description: 'Short, e.g. "Swap the tub for a curbless walk-in shower"' },
            detail: { type: 'string', description: 'What to do, concretely, in 1-3 sentences a homeowner understands' },
            why: { type: 'string', description: 'The benefit: function, storage, light, safety, resale' },
            impact: { type: 'string', enum: ['High', 'Medium', 'Low'] },
            cost_low: { type: 'number', description: 'Rough installed cost low end in USD for this market' },
            cost_high: { type: 'number' },
            changes: {
              type: 'array',
              description: 'Optional edits that show this idea on the plan. Use only ids, types and floor keys given. Leave empty when the idea cannot be drawn.',
              items: {
                type: 'object',
                properties: {
                  op: { type: 'string', enum: ['set_floor', 'set_wall_paint', 'set_wall_color', 'set_cabinets', 'set_counter', 'set_style', 'set_item_style', 'add_item', 'remove_item', 'move_item', 'resize_item', 'add_opening', 'change_opening', 'remove_opening', 'rename_room'] },
                  key: { type: 'string', description: 'For set_style / set_item_style: wall, cab, island, counter, door, hw, hwFin, splash, appl (and variant or color for set_item_style)' },
                  room: { type: 'string' }, wall: { type: 'string' }, item: { type: 'string' }, opening: { type: 'string' },
                  type: { type: 'string', description: 'Item type key for add_item, or door|double|slider|pocket|opening|window for openings' },
                  value: { type: 'string', description: 'Floor key, #rrggbb color, or new room name' },
                  x: { type: 'number' }, y: { type: 'number' }, rot: { type: 'number' }, w: { type: 'number' }, d: { type: 'number' },
                },
                required: ['op'],
              },
            },
          },
          required: ['title', 'detail', 'impact'],
        },
      },
    },
    required: ['summary', 'ideas'],
  },
};
async function planIdeas(b: Record<string, unknown>, apiKey: string) {
  const plan = String(b.plan || '').slice(0, 30000);
  if (!plan.trim()) return json({ error: 'empty' }, 400);
  const system = `You are a creative but practical residential designer working with ${String(b.company || 'a renovation contractor').slice(0, 120)} in ${String(b.location || 'the Treasure Valley, Idaho').slice(0, 120)}.
You review a floor plan the contractor sketched and suggest 5 to 8 ideas that would make it better for the homeowner: layout and flow, storage, natural light, accessibility and aging in place, code and clearance fixes, finishes and color, and good-value upgrades that sell the job. Mix quick wins with bigger moves. Be specific to THIS plan — mention rooms and fixtures by name, never generic filler.
Rules for "changes" (they get applied to the drawing when the contractor taps Try it):
- Coordinates are in feet, x to the right, y downward, same as the plan text. Items are placed by their center; walls are about 4.5-6.5 inches thick around their centerline, so keep items at least half their depth plus 0.3 ft from a wall centerline. Items marked as wall items snap flat against the nearest wall automatically.
- Only use item types from the TYPES list, floor keys from the FLOORS list, and ids that appear in the plan. Colors are #rrggbb.
- Keep proposed items inside the rooms, not overlapping other items, and respect common clearances (30 in. wide/21 in. in front of a toilet, 36-42 in. aisles in kitchens).
- If an idea can't be drawn with these operations (e.g. heated floors, lighting), leave changes empty.
- Rough costs are installed prices for a small contractor in this market.

TYPES (key = name (width x depth ft)):
${String(b.types || '').slice(0, 6000)}

FLOORS:
${String(b.floors || '').slice(0, 2000)}

FINISH OPTIONS (use set_style for the whole plan or set_item_style for one item; colors are #rrggbb):
${String(b.styles || '').slice(0, 4000)}
Suggest coordinated finish packages too (cabinet door style + color, hardware finish, countertop, backsplash, paint, floor) when they fit the goals.`;
  const content: unknown[] = [];
  const img = typeof b.image === 'string' ? (b.image as string).match(/^data:(image\/png|image\/jpeg);base64,(.*)$/) : null;
  if (img) content.push({ type: 'image', source: { type: 'base64', media_type: img[1], data: img[2] } });
  content.push({ type: 'text', text: `${img ? 'The picture is the same plan, drawn to scale.\n\n' : ''}${plan}${b.checks ? '\n\nLayout problems the app already found:\n' + String(b.checks).slice(0, 3000) : ''}\n\nHomeowner priorities: ${String(b.goals || 'not given').slice(0, 500)}\nBudget: ${String(b.budget || 'not given').slice(0, 60)}\n\nCall propose_ideas.` });
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL, max_tokens: 8000, system, tools: [IDEAS_TOOL], tool_choice: { type: 'tool', name: 'propose_ideas' }, messages: [{ role: 'user', content }] }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: (d.error && (d.error.message || d.error.type)) || 'ai_failed', status: r.status }, 502);
  const tu = (d.content || []).find((c: { type: string }) => c.type === 'tool_use');
  if (!tu) return json({ error: 'no_result' }, 502);
  return json({ ...tu.input, usage: d.usage, model: d.model });
}
