// MTreno — AI estimate builder.
// Takes a job description (+ optional photos) and the contractor's own price list,
// asks Claude to draft priced line items, and returns them for review. Nothing is saved here.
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
