// vocabulary.js -- recognized tokens + matcher.
//
// TOKENS are the global slot library: canonical names mapped to accepted
// variants (case-insensitive). Maps can extend TOKENS by passing extra
// tokens to match() -- this lets each conversation add domain-specific
// vocabulary (e.g. YOSEMITE, TENT, FRESH) without touching the base.

export const TOKENS = {
  YES: ['yes', 'yeah', 'yep', 'yup', 'sure', 'absolutely', 'of course', 'i have'],
  NO: ['no', 'nope', 'nah', 'never', 'not really', "haven't"],

  // Fruit lexicon, kept global for cross-map reuse.
  PEAR: ['pear'],
  GRAPE: ['grape', 'grapes'],
  APPLE: ['apple'],
  STRAWBERRY: ['strawberry', 'strawberries'],
  ORANGE: ['orange'],
  PEACH: ['peach'],
  CHERRY: ['cherry', 'cherries'],
  PINEAPPLE: ['pineapple'],
  KIWI: ['kiwi'],
  WATERMELON: ['watermelon'],
  MANGO: ['mango'],
  LEMON: ['lemon'],
  BANANA: ['banana'],
  CANTALOUPE: ['cantaloupe', 'canteloupe'],
  APRICOT: ['apricot'],
  BLACKBERRY: ['blackberry', 'blackberries'],
  PAPAYA: ['papaya'],
  TANGERINE: ['tangerine'],
  POMEGRANATE: ['pomegranate'],
  CRANBERRY: ['cranberry', 'cranberries'],

  // Common preparation tokens, used by fruit_followup and similar.
  FRESH: ['fresh', 'raw', 'whole'],
  DRIED: ['dried', 'dehydrated'],
  BAKED: ['baked', 'cooked', 'in a pie', 'in a tart', 'in a cake'],
  GRANITE: ['granite', 'rock', 'walls', 'cliff', 'cliffs'],

  // Quality / mood tokens, shared across maps that ask "how is X".
  GREAT: ['great', 'amazing', 'wonderful', 'fantastic', 'awesome', 'excellent', 'incredible'],
  GOOD: ['good', 'nice', 'pretty good', 'solid'],
  OK: ['ok', 'okay', 'fine', 'alright', 'decent', 'so-so', 'meh'],
  ROUGH: ['rough', 'tough', 'hard', 'bad', 'terrible', 'awful', 'brutal'],

  // Sensory tokens, used by field-guide and similar.
  VISUAL: ['saw', 'seen', 'looked', 'watched', 'visual', 'sight', 'view'],
  SOUND: ['heard', 'sound', 'sounded', 'listened', 'noise', 'quiet', 'loud'],
  SMELL: ['smelled', 'smell', 'scent', 'aroma', 'fragrant'],
  TASTE: ['tasted', 'taste', 'flavor', 'flavour'],
  TEXTURE: ['felt', 'touch', 'texture', 'rough', 'smooth', 'soft'],

  // Action verb tokens, used by voice-cuesheet and similar intent routers.
  LOG: ['log', 'note', 'jot', 'record'],
  REMIND: ['remind', 'reminder', 'remember to', 'tell me later'],
  SEND: ['send', 'message', 'email', 'text'],
  SEARCH: ['search', 'find', 'look up', 'lookup'],
  OPEN: ['open', 'launch', 'start'],
};

const REGEX_ESCAPE = /[-/\\^$*+?.()|[\]{}]/g;
function escapeForRegex(s) { return s.replace(REGEX_ESCAPE, '\\$&'); }

function tryMatch(text, tokenMap) {
  // Pass 1: word-boundary match (avoids "no" matching "snow").
  for (const [token, variants] of Object.entries(tokenMap)) {
    for (const v of variants) {
      const re = new RegExp('\\b' + escapeForRegex(v) + '\\b', 'i');
      if (re.test(text)) return token;
    }
  }
  // Pass 2: substring fallback for multi-word patterns ("of course").
  for (const [token, variants] of Object.entries(tokenMap)) {
    for (const v of variants) {
      if (text.includes(v.toLowerCase())) return token;
    }
  }
  return null;
}

export function match(transcript, extraTokens = {}) {
  if (!transcript) return null;
  const text = transcript.toLowerCase().trim();

  // Map-specific tokens win over global ones (more specific to the
  // current conversation domain).
  const fromExtra = tryMatch(text, extraTokens);
  if (fromExtra) return fromExtra;

  return tryMatch(text, TOKENS);
}
