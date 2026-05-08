// memory.js -- conversation history, queryable.
//
// Each turn pushes { node, transcript, token, record } onto the stack.
// Helpers expose history-based predicates the fitness scorer can use:
// prev_topic, visited_count, near_basin, etc.

const HEX_DISTANCE_THRESHOLD = 24;  // basin "near" range, in hue degrees

function hexToHue(hex) {
  // Crude inverse: parse #rrggbb, compute HSL hue. Cheap, fine for
  // proximity scoring (we don't need perfect color science).
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  let h;
  const d = max - min;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return h;
}

function hueDistance(a, b) {
  const d = Math.abs(a - b);
  return Math.min(d, 360 - d);
}

export class Memory {
  constructor() {
    this.turns = [];
  }

  push(turn) {
    this.turns.push(turn);
  }

  clear() {
    this.turns = [];
  }

  recent(n = 1) {
    return this.turns.slice(-n);
  }

  prev() {
    return this.turns.length ? this.turns[this.turns.length - 1] : null;
  }

  prevTopic() {
    const t = this.prev();
    return t?.record?.structural_fields?.topic_band ?? '';
  }

  prevToken() {
    return this.prev()?.token ?? null;
  }

  visitedNode(nodeId) {
    return this.turns.filter(t => t.node === nodeId).length;
  }

  visitedTopic(topic) {
    return this.turns.filter(t => t?.record?.structural_fields?.topic_band === topic).length;
  }

  // True if any prior turn's basin is within the threshold of given hex.
  // Used for "we've heard something close to this before" detection.
  nearBasin(hex, threshold = HEX_DISTANCE_THRESHOLD) {
    if (!hex) return false;
    const targetHue = hexToHue(hex);
    for (const turn of this.turns) {
      const prior = turn?.record?.primitives?.basin?.centroid_hex;
      if (!prior) continue;
      if (hueDistance(targetHue, hexToHue(prior)) < threshold) return true;
    }
    return false;
  }

  // Polarity trend: simple sign of (latest - average of prior).
  polarityTrend() {
    if (this.turns.length < 2) return 0;
    const polarities = this.turns
      .map(t => t?.record?.structural_fields?.polarity)
      .filter(p => typeof p === 'number');
    if (polarities.length < 2) return 0;
    const latest = polarities[polarities.length - 1];
    const prior = polarities.slice(0, -1);
    const mean = prior.reduce((a, b) => a + b, 0) / prior.length;
    return Math.sign(latest - mean);
  }
}
