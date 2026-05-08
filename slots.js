// slots.js -- template renderer for response shapes.
//
// Syntax: {{slot}} or {{slot.path}} pulls from a context object. Slots
// can reference the current turn (token, transcript, topic, polarity, ...)
// or the running context window (ctx.recent_topic, ctx.mention.outdoors,
// ctx.summary). Optional filter: {{token | lower}}, {{topic | title}}.
//
// This is the "fill" step of the substrate-worker doctrine: the engine
// picks a shape, slots populate it, no free-form generation happens.

const SLOT_RE = /\{\{\s*([\w.]+)(?:\s*\|\s*(\w+))?\s*\}\}/g;

function lower(s) { return (s ?? '').toString().toLowerCase(); }
function upper(s) { return (s ?? '').toString().toUpperCase(); }
function title(s) {
  const t = (s ?? '').toString();
  return t ? t[0].toUpperCase() + t.slice(1).toLowerCase() : '';
}

const FILTERS = { lower, upper, title };

export function fillSlots(template, context) {
  if (!template) return '';
  return template.replace(SLOT_RE, (_, key, filterName) => {
    const value = resolve(context, key);
    if (value == null || value === '') return '';
    const filter = filterName && FILTERS[filterName];
    return filter ? filter(value) : value.toString();
  });
}

function resolve(context, dottedKey) {
  const parts = dottedKey.split('.');
  let cur = context;
  for (const part of parts) {
    if (cur == null) return '';
    cur = cur[part];
  }
  return cur;
}

// Build the slot context for a given turn.
export function buildContext({ transcript, token, record, contextWindow }) {
  const sf = record?.structural_fields ?? {};
  const prim = record?.primitives ?? {};
  return {
    transcript: transcript ?? '',
    token: token ?? '',
    topic: sf.topic_band ?? '',
    regime: sf.regime ?? '',
    polarity: sf.polarity ?? 0,
    coherence: prim.coherence ?? 0,
    affect: sf.affect ?? '',
    speech_act: sf.speech_act ?? '',
    tense: sf.tense ?? '',
    person: sf.person ?? '',
    length_class: sf.length_class ?? '',
    basin: prim.basin?.centroid_hex ?? '',
    ctx: contextWindow?.snapshot?.() ?? {},
  };
}
