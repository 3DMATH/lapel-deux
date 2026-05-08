// fitness.js -- score a branch against the current turn + context window.
//
// A branch's `when` is an object of constraints over routing dimensions.
// All constraints must hold (AND semantics). Among satisfied branches,
// the one with the most constraints wins; ties resolve by list order.
// If no branch is satisfied, the node's fallback is used.
//
// Constraints split into two namespaces:
//
//   Per-turn dims (read off the current record):
//     { token, topic, regime, polarity, coherence, hedging, intensity,
//       is_question, speech_act, tense, person, length_class, affect,
//       specificity, negation }
//
//   Context-window dims (read off the running snapshot):
//     { ctx_topic_seen: 'outdoors' }      topic ever raised
//     { ctx_topic_count: 'fruit:>1' }     comparison on count
//     { ctx_recent_topic: 'outdoors' }    most recent topic match
//     { ctx_revisit: true }               near a prior basin
//     { ctx_mood: '<0' }                  running polarity comparison
//     { ctx_style: 'terse' }              dominant length class
//     { ctx_affect: 'sadness' }           dominant affect
//     { ctx_turn: '>3' }                  turn count comparison
//
// Constraint forms (per-turn dims):
//   { token: 'YES' }                 exact match
//   { token: ['YES', 'AGREE'] }      any-of
//   { polarity: '>0.3' }             comparison: >, <, >=, <=, ==, !=
//   { is_question: true }            boolean

import { buildContext } from './slots.js';

const COMPARISON_RE = /^(>=|<=|==|!=|>|<)\s*(-?\d+(?:\.\d+)?)$/;
const KEYED_COMPARISON_RE = /^(\w+):(>=|<=|==|!=|>|<)\s*(-?\d+(?:\.\d+)?)$/;

function checkComparison(value, expr) {
  const match = COMPARISON_RE.exec(expr);
  if (!match) return value === expr;
  const [, op, numStr] = match;
  const num = parseFloat(numStr);
  const v = Number(value);
  if (Number.isNaN(v)) return false;
  switch (op) {
    case '>':  return v > num;
    case '<':  return v < num;
    case '>=': return v >= num;
    case '<=': return v <= num;
    case '==': return v === num;
    case '!=': return v !== num;
  }
  return false;
}

function checkValue(value, expected) {
  if (Array.isArray(expected)) return expected.includes(value);
  if (typeof expected === 'string' && COMPARISON_RE.test(expected)) {
    return checkComparison(value, expected);
  }
  return value === expected;
}

function getDim(name, ctx) {
  const c = ctx.context;
  const r = ctx.record;
  switch (name) {
    case 'token':         return c.token;
    case 'topic':         return c.topic;
    case 'regime':        return c.regime;
    case 'polarity':      return c.polarity;
    case 'coherence':     return c.coherence;
    case 'hedging':       return r?.structural_fields?.hedging ?? 0;
    case 'intensity':     return r?.structural_fields?.intensity ?? 0;
    case 'is_question':   return c.speech_act === 'question';
    case 'speech_act':    return c.speech_act;
    case 'tense':         return c.tense;
    case 'person':        return c.person;
    case 'length_class':  return c.length_class;
    case 'affect':        return c.affect;
    case 'specificity':   return r?.structural_fields?.specificity ?? 0;
    case 'negation':      return r?.structural_fields?.negation_count ?? 0;
    default:              return undefined;
  }
}

function checkCtxConstraint(name, expected, ctx) {
  const snap = ctx.context.ctx ?? {};
  switch (name) {
    case 'ctx_topic_seen':
      return Array.isArray(expected)
        ? expected.some(t => (snap.topic_count?.[t] ?? 0) > 0)
        : (snap.topic_count?.[expected] ?? 0) > 0;
    case 'ctx_topic_count': {
      // form: 'fruit:>1' (keyed comparison)
      if (typeof expected !== 'string') return false;
      const m = KEYED_COMPARISON_RE.exec(expected);
      if (!m) return false;
      const [, topic, op, numStr] = m;
      const value = snap.topic_count?.[topic] ?? 0;
      return checkComparison(value, op + numStr);
    }
    case 'ctx_recent_topic': return checkValue(snap.recent_topic, expected);
    case 'ctx_first_topic':  return checkValue(snap.first_topic, expected);
    case 'ctx_revisit':      return Boolean(snap.revisit) === Boolean(expected);
    case 'ctx_mood':         return checkComparison(snap.polarity_avg ?? 0, expected);
    case 'ctx_hedging':      return checkComparison(snap.hedging_avg ?? 0, expected);
    case 'ctx_style':        return checkValue(snap.dominant_style, expected);
    case 'ctx_affect':       return checkValue(snap.dominant_affect, expected);
    case 'ctx_turn':         return checkComparison(snap.turn ?? 0, expected);
    default:                 return undefined;
  }
}

function checkConstraint(name, expected, ctx) {
  // History-aware (memory) constraints.
  if (name === 'visited')       return ctx.memory.visitedNode(expected) > 0;
  if (name === 'visited_topic') return ctx.memory.visitedTopic(expected) > 0;

  // Context-window constraints.
  if (name.startsWith('ctx_')) {
    const result = checkCtxConstraint(name, expected, ctx);
    if (result !== undefined) return result;
    return false;
  }

  // Per-turn constraints.
  const value = getDim(name, ctx);
  if (value === undefined) return false;
  return checkValue(value, expected);
}

export function scoreBranch(branch, ctx) {
  const when = branch.when ?? {};
  const keys = Object.keys(when);
  if (!keys.length) return 0.001;
  for (const k of keys) {
    if (!checkConstraint(k, when[k], ctx)) return 0;
  }
  return keys.length;
}

export function pickBranch(branches, ctx) {
  let best = null;
  let bestScore = 0;
  for (const branch of branches) {
    const score = scoreBranch(branch, ctx);
    if (score > bestScore) {
      best = branch;
      bestScore = score;
    }
  }
  return best;
}

export function makeContext({ transcript, token, record, memory, contextWindow }) {
  return {
    context: buildContext({ transcript, token, record, contextWindow }),
    record,
    memory,
    contextWindow,
  };
}
