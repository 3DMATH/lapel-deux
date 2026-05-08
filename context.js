// context.js -- a basic context window for the conversation.
//
// Where memory.js is a flat history (one entry per turn), the context
// window is a *running model* of the conversation so far: which topics
// have been raised, what tokens recurred, the mood drift, the user's
// emerging style. It updates incrementally, never queries history from
// scratch, and exposes a flat snapshot for fitness predicates and slot
// templates to read.
//
// This is the bridge between the Lapel-v1 voice-loop shape (turn ->
// turn -> turn) and the modern AI context shape (a running state the
// agent reasons over). Substrate-worker doctrine still holds: nothing
// here generates text -- it just accumulates and reports.

const NUMERIC_LENGTHS = ['terse', 'measured', 'verbose'];

export class ContextWindow {
  constructor() {
    this.reset();
  }

  reset() {
    this.turnCount = 0;
    this.topics = new Map();
    this.tokens = new Map();
    this.affects = new Map();
    this.basins = [];
    this.mood = {
      polaritySum: 0, polarityCount: 0,
      hedgingSum: 0, intensitySum: 0,
    };
    this.style = {
      lengthClasses: { terse: 0, measured: 0, verbose: 0 },
      totalWords: 0,
    };
  }

  ingest({ transcript, token, record }) {
    this.turnCount += 1;
    if (!record) return;

    const turnIndex = this.turnCount - 1;
    const sf = record.structural_fields ?? {};
    const prim = record.primitives ?? {};

    this._bumpKey(this.topics, sf.topic_band, turnIndex, transcript);
    this._bumpKey(this.tokens, token, turnIndex, transcript);

    const affect = sf.affect;
    if (affect) this.affects.set(affect, (this.affects.get(affect) ?? 0) + 1);

    const hex = prim.basin?.centroid_hex;
    if (hex) this.basins.push({ hex, turn: turnIndex, transcript });

    this.mood.polaritySum += sf.polarity ?? 0;
    this.mood.polarityCount += 1;
    this.mood.hedgingSum += sf.hedging ?? 0;
    this.mood.intensitySum += sf.intensity ?? 0;

    const lc = sf.length_class;
    if (lc && this.style.lengthClasses[lc] !== undefined) this.style.lengthClasses[lc] += 1;
    this.style.totalWords += sf.word_count ?? 0;
  }

  _bumpKey(map, key, turnIndex, transcript) {
    if (!key) return;
    const existing = map.get(key);
    if (existing) {
      existing.lastTurn = turnIndex;
      existing.count += 1;
      existing.mentions.push(transcript);
    } else {
      map.set(key, {
        firstTurn: turnIndex,
        lastTurn: turnIndex,
        count: 1,
        mentions: [transcript],
      });
    }
  }

  // --- queries -------------------------------------------------------

  topicSeen(topic)  { return this.topics.has(topic); }
  topicCount(topic) { return this.topics.get(topic)?.count ?? 0; }
  tokenSeen(token)  { return this.tokens.has(token); }
  tokenCount(token) { return this.tokens.get(token)?.count ?? 0; }

  firstMention(topic) {
    const t = this.topics.get(topic);
    return t?.mentions?.[0] ?? '';
  }

  recentTopic() {
    let best = null;
    let bestTurn = -1;
    for (const [t, info] of this.topics) {
      if (info.lastTurn > bestTurn) { best = t; bestTurn = info.lastTurn; }
    }
    return best ?? '';
  }

  firstTopic() {
    let best = null;
    let bestTurn = Infinity;
    for (const [t, info] of this.topics) {
      if (info.firstTurn < bestTurn) { best = t; bestTurn = info.firstTurn; }
    }
    return best ?? '';
  }

  averagePolarity() {
    return this.mood.polarityCount
      ? this.mood.polaritySum / this.mood.polarityCount
      : 0;
  }

  averageHedging() {
    return this.turnCount ? this.mood.hedgingSum / this.turnCount : 0;
  }

  dominantStyle() {
    let best = '';
    let bestCount = 0;
    for (const lc of NUMERIC_LENGTHS) {
      const c = this.style.lengthClasses[lc];
      if (c > bestCount) { best = lc; bestCount = c; }
    }
    return best;
  }

  dominantAffect() {
    let best = '';
    let bestCount = 0;
    for (const [a, c] of this.affects) {
      if (c > bestCount) { best = a; bestCount = c; }
    }
    return best;
  }

  // True if the latest basin is near (in hue) any prior basin.
  // Lets a branch fire when the user is circling territory we've covered.
  isRevisit(threshold = 24) {
    if (this.basins.length < 2) return false;
    const latest = this.basins[this.basins.length - 1];
    const latestHue = hexToHue(latest.hex);
    for (let i = 0; i < this.basins.length - 1; i++) {
      const prior = this.basins[i];
      if (hueDistance(latestHue, hexToHue(prior.hex)) < threshold) return true;
    }
    return false;
  }

  // Compact snapshot for slot resolution and fitness predicates.
  // Flat, so dotted slot access (`ctx.recent_topic`) works without
  // calling methods.
  snapshot() {
    const mention = {};
    for (const [topic, info] of this.topics) {
      mention[topic] = info.mentions[0] ?? '';
    }
    const topicCounts = {};
    for (const [topic, info] of this.topics) {
      topicCounts[topic] = info.count;
    }
    return {
      turn: this.turnCount,
      topics: [...this.topics.keys()],
      recent_topic: this.recentTopic(),
      first_topic: this.firstTopic(),
      topic_count: topicCounts,
      mention,
      polarity_avg: this.averagePolarity(),
      hedging_avg: this.averageHedging(),
      dominant_style: this.dominantStyle(),
      dominant_affect: this.dominantAffect(),
      revisit: this.isRevisit(),
    };
  }
}

function hexToHue(hex) {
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
