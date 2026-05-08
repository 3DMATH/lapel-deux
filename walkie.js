// walkie.js -- vanilla JS port of github.com/nickcottrell/walkie-talkie
//
// Boundary + encoder + schema + structural-header rendering, packed in
// one module. Stays in browser, zero dependencies. Async because of
// crypto.subtle.digest (used for stable text -> hue mapping).
//
// Lapel extension: linguistics dims (hedging, intensity, speech_act, ...)
// merge into structural_fields so map authors can route on them.
//
// Surface:
//   await encode(text, { extraBlacklist, basis }) -> Record
//   structuralHeader(record) -> string
//   applyBoundary(text, extraBlacklist) -> BoundaryResult  (sync)

import { linguistics } from './linguistics.js';

const SCHEMA_VERSION = 1;
const ENCODER_VERSION = '0.1.0-js';

// --- boundary --------------------------------------------------------

const PATTERNS = [
  ['email',          /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[EMAIL]'],
  ['phone_us',       /\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g, '[PHONE]'],
  ['ssn',            /\b\d{3}-\d{2}-\d{4}\b/g, '[SSN]'],
  ['credit_card',    /\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b/g, '[CARD]'],
  ['ipv4',           /\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[IP]'],
  ['street_address', /\b\d+\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\s+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Way)\b/g, '[ADDR]'],
  ['api_key_like',   /\b(?:sk|pk|api|key)[-_][A-Za-z0-9]{16,}\b/g, '[KEY]'],
];

const REFUSE_PATTERNS = [
  ['private_key_block', /-----BEGIN (?:RSA|EC|OPENSSH|DSA|PGP) PRIVATE KEY-----/],
];

function escapeRegex(s) {
  return s.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
}

export function applyBoundary(text, extraBlacklist = []) {
  for (const [name, pattern] of REFUSE_PATTERNS) {
    if (pattern.test(text)) {
      return {
        scrubbed_text: '',
        stripped_count: 0,
        policies_applied: ['refuse:' + name],
        refused: true,
        refused_reason: name,
      };
    }
  }

  let scrubbed = text;
  let strippedCount = 0;
  const applied = new Set();

  for (const [name, pattern, marker] of PATTERNS) {
    const matches = scrubbed.match(pattern);
    if (matches) {
      strippedCount += matches.length;
      applied.add('data-sensitivity:' + name);
      scrubbed = scrubbed.replace(pattern, marker);
    }
  }

  for (const needle of extraBlacklist) {
    if (!needle) continue;
    const re = new RegExp('\\b' + escapeRegex(needle) + '\\b', 'gi');
    const matches = scrubbed.match(re);
    if (matches) {
      strippedCount += matches.length;
      applied.add('data-blacklist:custom');
      scrubbed = scrubbed.replace(re, '[REDACTED]');
    }
  }

  return {
    scrubbed_text: scrubbed,
    stripped_count: strippedCount,
    policies_applied: [...applied].sort(),
    refused: false,
    refused_reason: '',
  };
}

// --- encoder ---------------------------------------------------------

const POSITIVE_WORDS = new Set([
  'good', 'great', 'yes', 'agree', 'love', 'happy', 'win', 'success',
  'positive', 'up', 'progress', 'ship', 'land', 'done', 'ready',
]);

const NEGATIVE_WORDS = new Set([
  'bad', 'no', 'fail', 'loss', 'down', 'wrong', 'broken', 'stuck',
  'negative', 'blocked', 'stale', 'stop', 'halt',
]);

const REGIME_KEYWORDS = {
  risk_on:   new Set(['buy', 'long', 'ship', 'expand', 'grow']),
  risk_off:  new Set(['sell', 'short', 'hold', 'wait', 'pause']),
  breakdown: new Set(['crash', 'broken', 'fail', 'halt', 'regress']),
};

// Topics extended for lapel domain (fruit, outdoors) on top of the
// walkie-talkie base set. Same shape, just more vocabularies.
const TOPIC_KEYWORDS = {
  policy:   new Set(['policy', 'policies', 'doctrine', 'statute', 'regulation', 'constitution']),
  build:    new Set(['build', 'ship', 'deploy', 'commit', 'code', 'encoder', 'decoder']),
  design:   new Set(['design', 'architecture', 'shape', 'schema', 'pattern']),
  review:   new Set(['review', 'audit', 'verify', 'check', 'approve']),
  memory:   new Set(['token', 'memory', 'context', 'summary', 'recent', 'session']),
  vrgb:     new Set(['vrgb', 'hex', 'basin', 'band', 'phase', 'coherence', 'geometric']),
  client:   new Set(['client', 'engagement', 'scope', 'contract', 'nda']),
  fruit:    new Set([
    'pear', 'grape', 'apple', 'strawberry', 'orange', 'peach', 'cherry',
    'pineapple', 'kiwi', 'watermelon', 'mango', 'lemon', 'banana',
    'cantaloupe', 'apricot', 'blackberry', 'papaya', 'tangerine',
    'pomegranate', 'cranberry',
  ]),
  outdoors: new Set([
    'camping', 'hiking', 'yosemite', 'mountain', 'river', 'trail',
    'forest', 'lake', 'park', 'tent', 'fire',
  ]),
};

function stem(word) {
  for (const suffix of ['ing', 'ed', 'es', 's']) {
    if (word.length > suffix.length + 2 && word.endsWith(suffix)) {
      return word.slice(0, -suffix.length);
    }
  }
  return word;
}

function wordMatches(text, vocab) {
  const words = text.toLowerCase().match(/\b\w+\b/g) || [];
  let count = 0;
  for (const w of words) {
    if (vocab.has(w) || vocab.has(stem(w))) count++;
  }
  return count;
}

function polarity(text) {
  if (!text.trim()) return 0;
  const pos = wordMatches(text, POSITIVE_WORDS);
  const neg = wordMatches(text, NEGATIVE_WORDS);
  if (pos + neg === 0) return 0;
  return (pos - neg) / (pos + neg);
}

function coherence(text) {
  const sentences = text.split(/[.!?]+/).map(s => s.trim()).filter(Boolean);
  if (sentences.length < 2) return 0.5;
  const lengths = sentences.map(s => s.split(/\s+/).filter(Boolean).length);
  const mean = lengths.reduce((a, b) => a + b, 0) / lengths.length;
  if (!mean) return 0.5;
  const variance = lengths.reduce((a, b) => a + (b - mean) ** 2, 0) / lengths.length;
  const cv = Math.sqrt(variance) / mean;
  return Math.max(0, Math.min(1, 1 - cv));
}

function detectRegime(text) {
  let best = '';
  let bestScore = 0;
  for (const [regime, kws] of Object.entries(REGIME_KEYWORDS)) {
    const score = wordMatches(text, kws);
    if (score > bestScore) { best = regime; bestScore = score; }
  }
  return best;
}

function detectTopic(text) {
  let best = '';
  let bestScore = 0;
  for (const [topic, kws] of Object.entries(TOPIC_KEYWORDS)) {
    const score = wordMatches(text, kws);
    if (score > bestScore) { best = topic; bestScore = score; }
  }
  return best;
}

// SHA-256 prefix -> stable hue (0-360). Same input always maps to the
// same hue, so basin/band addresses are deterministic.
async function hashToHue(text) {
  const buf = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', buf);
  const bytes = new Uint8Array(digest);
  const raw =
    (bytes[0] * 0x1000000) +
    (bytes[1] * 0x10000) +
    (bytes[2] * 0x100) +
    bytes[3];
  return (raw % 36000) / 100;
}

function hslToHex(h, s, l) {
  const hh = (((h % 360) + 360) % 360) / 360;
  const hue2rgb = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const r = hue2rgb(p, q, hh + 1 / 3);
  const g = hue2rgb(p, q, hh);
  const b = hue2rgb(p, q, hh - 1 / 3);
  const toHex = v => Math.round(v * 255).toString(16).padStart(2, '0');
  return '#' + toHex(r) + toHex(g) + toHex(b);
}

async function bands(text, basis) {
  const sentences = text.split(/[.!?]+/).map(s => s.trim()).filter(Boolean);
  if (!sentences.length) return [];
  const out = [];
  for (const s of sentences.slice(0, 3)) {
    const hue = await hashToHue(s);
    out.push({
      axis: basis,
      centroid: hue,
      width: Math.max(5, s.split(/\s+/).filter(Boolean).length * 1.5),
      phase_deg: hue,
    });
  }
  return out;
}

// --- record assembly -------------------------------------------------

function emptyRecord() {
  return {
    version: SCHEMA_VERSION,
    encoded_at: new Date().toISOString(),
    primitives: {
      basis: 'vrgb-default',
      phase_deg: 0,
      coherence: 0,
      bands: [],
      basin: null,
    },
    hex_addresses: [],
    structural_fields: {},
    boundary: {
      policies_applied: [],
      stripped_count: 0,
      refused: false,
      refused_reason: '',
    },
    auditability: {
      encoder_version: ENCODER_VERSION,
      round_trip_lossy: true,
      no_pii_invariant: true,
    },
  };
}

export async function encodeFromScrubbed(scrubbed, boundaryResult, basis = 'vrgb-default') {
  const record = emptyRecord();
  record.boundary = {
    policies_applied: boundaryResult.policies_applied,
    stripped_count: boundaryResult.stripped_count,
    refused: boundaryResult.refused,
    refused_reason: boundaryResult.refused_reason,
  };

  if (boundaryResult.refused) return record;

  const pol = polarity(scrubbed);
  const coh = coherence(scrubbed);
  const reg = detectRegime(scrubbed);
  const bds = await bands(scrubbed, basis);

  // Phase wheel: positive polarity -> 120° (forward), neutral -> 240°
  // (steady), negative -> 0° (halt). Continuous along the wheel.
  let phaseDeg;
  if (pol >= 0) phaseDeg = 240 - pol * 120;
  else phaseDeg = 240 + Math.abs(pol) * 120;
  phaseDeg = ((phaseDeg % 360) + 360) % 360;

  const basinHue = await hashToHue(scrubbed || ' ');
  const basinHex = hslToHex(basinHue, 0.6, 0.5);
  const wordCount = scrubbed.split(/\s+/).filter(Boolean).length;
  const basinSize = Math.min(1, wordCount / 100);

  record.primitives = {
    basis,
    phase_deg: phaseDeg,
    coherence: coh,
    bands: bds,
    basin: { centroid_hex: basinHex, size: basinSize },
  };

  record.hex_addresses = [
    ...bds.map(b => hslToHex(b.centroid, 0.7, 0.5)),
    basinHex,
  ];

  record.structural_fields = {
    polarity: Math.round(pol * 1000) / 1000,
    regime: reg,
    topic_band: detectTopic(scrubbed),
    word_count: wordCount,
    sentence_count: scrubbed.split(/[.!?]+/).filter(s => s.trim()).length,
    ...linguistics(scrubbed),
  };

  return record;
}

export async function encode(text, { extraBlacklist = [], basis = 'vrgb-default' } = {}) {
  const boundary = applyBoundary(text, extraBlacklist);
  return encodeFromScrubbed(boundary.scrubbed_text, boundary, basis);
}

// --- structural header rendering -------------------------------------

function phaseLabel(deg) {
  const p = ((deg % 360) + 360) % 360;
  if (p >= 100 && p <= 140) return 'forward';
  if (p >= 220 && p <= 260) return 'steady';
  if (p >= 350 || p <= 10) return 'halted';
  if (p < 100) return 'trailing';
  if (p < 220) return 'ascending';
  return 'receding';
}

function coherenceLabel(c) {
  if (c >= 0.75) return 'tight';
  if (c >= 0.5) return 'aligned';
  if (c >= 0.25) return 'loose';
  return 'scattered';
}

function polarityLabel(p) {
  if (p > 0.3) return 'positive';
  if (p < -0.3) return 'negative';
  return 'neutral';
}

export function structuralHeader(record) {
  if (record.boundary.refused) {
    return '[refused: ' + record.boundary.refused_reason + ']';
  }
  const p = record.primitives;
  const sf = record.structural_fields;
  const basinHex = (p.basin && p.basin.centroid_hex) || '#000000';
  const parts = [
    'basin=' + basinHex,
    'phase=' + Math.round(p.phase_deg) + '° (' + phaseLabel(p.phase_deg) + ')',
    'coherence=' + p.coherence.toFixed(2) + ' (' + coherenceLabel(p.coherence) + ')',
    'polarity=' + polarityLabel(sf.polarity ?? 0),
  ];
  if (sf.regime) parts.push('regime=' + sf.regime);
  if (sf.topic_band) parts.push('topic=' + sf.topic_band);
  return '[' + parts.join(' ') + ']';
}
