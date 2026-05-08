// linguistics.js -- Tier 0 expanded routing dimensions.
//
// All extractors are lexicon + regex, no model. Each runs in <1ms.
// Output merges into walkie.js's structural_fields, so map authors
// can route on hedging, intensity, speech_act, etc., not just token.

const HEDGE_WORDS = new Set([
  'maybe', 'perhaps', 'possibly', 'probably', 'somewhat', 'fairly',
  'quite', 'rather', 'seems', 'might', 'could', 'would', 'apparently',
  'arguably', 'roughly', 'approximately',
]);

const HEDGE_PHRASES = [
  'i think', 'i guess', 'i suppose', 'sort of', 'kind of', 'i mean',
  'not sure', "don't know", 'i feel like',
];

const INTENSIFIERS = new Set([
  'really', 'very', 'so', 'totally', 'absolutely', 'definitely',
  'extremely', 'super', 'crazy', 'wildly', 'immensely', 'tremendously',
  'incredibly', 'completely', 'utterly', 'entirely',
]);

const NEGATORS = new Set([
  'no', 'not', 'never', 'none', 'nothing', 'nobody', 'nowhere', 'neither',
  "don't", "doesn't", "didn't", "won't", "wouldn't", "can't", 'cannot',
  "shouldn't", "couldn't", "haven't", "hasn't", "hadn't", "isn't",
  "aren't", "wasn't", "weren't",
]);

const FIRST_PERSON = /\b(i|me|my|mine|we|us|our|ours)\b/gi;
const SECOND_PERSON = /\b(you|your|yours)\b/gi;
const THIRD_PERSON = /\b(he|she|they|them|their|theirs|his|hers|it|its)\b/gi;

const PAST_MARKERS = /\b(was|were|had|did|went|saw|came|gave|took|made|said|used\s+to|ago|yesterday|last\s+(?:week|month|year|night))\b/i;
const FUTURE_MARKERS = /\b(will|gonna|going\s+to|shall|tomorrow|next\s+(?:week|month|year)|later|soon|someday)\b/i;

const QUESTION_LEAD = /^(who|what|when|where|why|how|which|whose|is|are|was|were|do|does|did|will|would|can|could|should|have|has|had|may|might|am)\b/i;

const AFFECT = {
  joy:      new Set(['happy', 'glad', 'excited', 'wonderful', 'amazing', 'great', 'love', 'enjoyed', 'delighted', 'fun', 'awesome', 'beautiful']),
  surprise: new Set(['wow', 'whoa', 'unexpected', 'sudden', 'shocking', 'shocked', 'astonished', 'huh']),
  fear:     new Set(['scared', 'afraid', 'worried', 'nervous', 'anxious', 'terrified', 'panicked']),
  anger:    new Set(['angry', 'frustrated', 'mad', 'furious', 'annoyed', 'pissed', 'irritated', 'bitter']),
  sadness:  new Set(['sad', 'down', 'blue', 'depressed', 'lonely', 'disappointed', 'heartbroken', 'hurt']),
  disgust:  new Set(['gross', 'disgusting', 'yuck', 'nasty', 'horrible', 'awful', 'terrible']),
};

function countAny(words, vocab) {
  let n = 0;
  for (const w of words) if (vocab.has(w)) n++;
  return n;
}

function isQuestion(text) {
  const t = text.trim();
  if (!t) return false;
  if (t.endsWith('?')) return true;
  return QUESTION_LEAD.test(t);
}

function detectTense(text) {
  if (PAST_MARKERS.test(text)) return 'past';
  if (FUTURE_MARKERS.test(text)) return 'future';
  return 'present';
}

function detectSpeechAct(text) {
  const t = text.toLowerCase();
  if (isQuestion(text)) return 'question';
  if (/^(yes|yeah|yep|yup|sure|absolutely|right|correct|true|agreed|exactly)\b/.test(t)) return 'agree';
  if (/^(no|nope|nah|disagree|wrong|false)\b/.test(t)) return 'disagree';
  if (/\b(maybe|perhaps|i think|i guess|i wonder|i suppose)\b/.test(t)) return 'wonder';
  if (/\b(let's|we should|i'll|i will|i'm going to|gonna)\b/.test(t)) return 'decide';
  return 'assert';
}

function detectPerson(text) {
  const first = (text.match(FIRST_PERSON) || []).length;
  const second = (text.match(SECOND_PERSON) || []).length;
  const third = (text.match(THIRD_PERSON) || []).length;
  if (first === 0 && second === 0 && third === 0) return '';
  if (first >= second && first >= third) return 'first';
  if (second >= third) return 'second';
  return 'third';
}

function detectAffect(text) {
  const words = text.toLowerCase().match(/\b\w+\b/g) || [];
  let best = '';
  let bestScore = 0;
  for (const [emo, set] of Object.entries(AFFECT)) {
    const score = countAny(words, set);
    if (score > bestScore) { best = emo; bestScore = score; }
  }
  return best;
}

function specificity(text) {
  const properNouns = (text.match(/\b[A-Z][a-z]{2,}\b/g) || []).length;
  const numbers = (text.match(/\b\d+\b/g) || []).length;
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  if (!wordCount) return 0;
  return Math.min(1, (properNouns + numbers) / wordCount);
}

function lengthClass(wordCount) {
  if (wordCount <= 3) return 'terse';
  if (wordCount <= 12) return 'measured';
  return 'verbose';
}

export function linguistics(text) {
  const lower = text.toLowerCase();
  const words = lower.match(/\b[\w']+\b/g) || [];
  const wordCount = words.length;

  let hedgingHits = countAny(words, HEDGE_WORDS);
  for (const phrase of HEDGE_PHRASES) {
    if (lower.includes(phrase)) hedgingHits++;
  }

  let intensityHits = countAny(words, INTENSIFIERS);
  intensityHits += (text.match(/!/g) || []).length;
  intensityHits += (text.match(/\b[A-Z]{3,}\b/g) || []).length;

  const negationHits = countAny(words, NEGATORS);

  // Normalize counts to 0..1, scaled by sentence size so a single hedge
  // in a short sentence reads as more hedged than the same hedge in a
  // long monologue. floor of 3 keeps 1-word answers from saturating.
  const hedging = wordCount ? Math.min(1, hedgingHits / Math.max(3, wordCount / 3)) : 0;
  const intensity = wordCount ? Math.min(1, intensityHits / Math.max(2, wordCount / 4)) : 0;

  return {
    hedging,
    intensity,
    negation_count: negationHits,
    is_question: isQuestion(text),
    tense: detectTense(text),
    speech_act: detectSpeechAct(text),
    person: detectPerson(text),
    length_class: lengthClass(wordCount),
    affect: detectAffect(text),
    specificity: specificity(text),
  };
}
