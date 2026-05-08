// mcp-bridge.js -- pluggable tool-dispatch layer.
//
// Lapel branches can declare an `action`:
//   { tool: 'log_note', args: { text: '{{transcript}}' } }
// When that branch fires, the engine passes through this bridge.
// The bridge's transport decides how the call is made: in-browser
// mock (default, ships with the public demo), HTTP to a local
// MCP-bridge server, or any custom transport implementing the
// minimal { listTools, invoke } surface.
//
// Transport contract:
//   listTools() -> Promise<[{ name, description, schema? }]>
//   invoke(name, args) -> Promise<any>     // shape is tool-specific
//
// HTTP protocol (HttpTransport):
//   GET  /tools                 -> JSON array of tool descriptors
//   POST /invoke { tool, args } -> JSON result
// A small Node/Python wrapper around real MCP servers can speak this
// in ~50 LOC. Lapel doesn't ship it; it lives wherever the user runs
// their MCP fabric (e.g. cue-vox in maestro).

export class MCPBridge {
  constructor(transport) {
    this.transport = transport ?? new MockTransport();
    this._toolListCache = null;
  }

  setTransport(transport) {
    this.transport = transport;
    this._toolListCache = null;
  }

  async listTools() {
    if (this._toolListCache) return this._toolListCache;
    this._toolListCache = await this.transport.listTools();
    return this._toolListCache;
  }

  async invoke(toolName, args = {}) {
    if (!toolName) return { ok: false, error: 'no_tool' };
    try {
      const result = await this.transport.invoke(toolName, args);
      return { ok: true, ...result };
    } catch (err) {
      return { ok: false, error: err?.message ?? String(err) };
    }
  }
}

// --- MockTransport: in-browser fake for the public demo --------------

export class MockTransport {
  constructor() {
    this.log = [];
    this.counter = 0;
  }

  async listTools() {
    return [
      { name: 'log_note',     description: 'Capture a note' },
      { name: 'set_reminder', description: 'Schedule a reminder' },
      { name: 'search',       description: 'Run a search' },
      { name: 'open_thing',   description: 'Open an app or document' },
      { name: 'send_message', description: 'Queue an outbound message' },
    ];
  }

  async invoke(name, args) {
    this.counter += 1;
    const id = 'mock-' + this.counter.toString().padStart(3, '0');
    const entry = { id, tool: name, args, at: new Date().toISOString() };
    this.log.push(entry);

    switch (name) {
      case 'log_note':
        return { id, status: 'logged' };
      case 'set_reminder':
        return { id, status: 'set', when: 'tomorrow morning' };
      case 'search':
        return { id, status: 'returned', count: 1, top: '(mock result)' };
      case 'open_thing':
        return { id, status: 'opened', target: args.target ?? 'thing' };
      case 'send_message':
        return { id, status: 'queued', to: args.to ?? 'inbox' };
      default:
        return { id, status: 'unknown_tool' };
    }
  }

  recent(n = 5) {
    return this.log.slice(-n);
  }
}

// --- HttpTransport: connect to a local MCP-bridge HTTP server --------

export class HttpTransport {
  constructor(endpoint, { headers = {}, fetchImpl = fetch } = {}) {
    this.endpoint = endpoint.replace(/\/+$/, '');
    this.headers = { 'Content-Type': 'application/json', ...headers };
    this.fetch = fetchImpl;
  }

  async listTools() {
    const res = await this.fetch(this.endpoint + '/tools', {
      headers: this.headers,
    });
    if (!res.ok) throw new Error('listTools: ' + res.status);
    return res.json();
  }

  async invoke(name, args) {
    const res = await this.fetch(this.endpoint + '/invoke', {
      method: 'POST',
      headers: this.headers,
      body: JSON.stringify({ tool: name, args }),
    });
    if (!res.ok) throw new Error('invoke: ' + res.status);
    return res.json();
  }
}

// --- NoOpTransport: silent fallback for maps without actions ---------

export class NoOpTransport {
  async listTools() { return []; }
  async invoke()    { return { status: 'noop' }; }
}

// --- C2D2Transport: substrate-worker decorator -----------------------
//
// Wraps any underlying transport and gives it geometric perception via
// walkie.js. C2D2's job here is *not* to do the action -- that's the
// underlying transport. C2D2 is the lightweight pre-MCP layer that:
//
//   1. Encodes text-bearing args (text, body, query, target) through
//      the walkie encoder so the tool receives VRGB-aware metadata.
//   2. Enriches every tool result with `c2d2: { basin, phase, topic,
//      polarity, affect, hedging, intensity, speech_act }` so the
//      conversation can route on geometric primitives downstream.
//   3. Exposes c2d2_locate and c2d2_compare as first-class tools for
//      pure-perception calls (no underlying action needed).
//
// This is the substrate-worker pattern at the transport layer: cheap,
// deterministic, structural. Caps off MCP paths that don't need a model.
// Drop in HttpTransport (or any future real-MCP transport) underneath
// to keep the C2D2 enrichment while reaching real tools.

import { encode } from './walkie.js';

const TEXT_ARG_KEYS = ['text', 'body', 'query', 'target', 'message', 'note'];

function pickText(args) {
  if (!args) return '';
  for (const k of TEXT_ARG_KEYS) {
    if (typeof args[k] === 'string' && args[k].trim()) return args[k];
  }
  return '';
}

async function locatePrimitives(text) {
  if (!text) return null;
  const record = await encode(text);
  const sf = record.structural_fields ?? {};
  const prim = record.primitives ?? {};
  return {
    basin: prim.basin?.centroid_hex ?? '',
    phase: Math.round(prim.phase_deg ?? 0),
    coherence: Number((prim.coherence ?? 0).toFixed(2)),
    topic: sf.topic_band ?? '',
    polarity: Number((sf.polarity ?? 0).toFixed(2)),
    affect: sf.affect ?? '',
    hedging: Number((sf.hedging ?? 0).toFixed(2)),
    intensity: Number((sf.intensity ?? 0).toFixed(2)),
    speech_act: sf.speech_act ?? '',
  };
}

function hexToHue(hex) {
  if (!hex || hex.length < 7) return 0;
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

export class C2D2Transport {
  constructor(underlying = new NoOpTransport()) {
    this.underlying = underlying;
  }

  async listTools() {
    const base = await this.underlying.listTools();
    return [
      ...base,
      { name: 'c2d2_locate',  description: 'Encode an utterance into VRGB primitives.' },
      { name: 'c2d2_compare', description: 'Geometric distance between two utterances.' },
    ];
  }

  async invoke(name, args) {
    // Pure perception tools: handled here, no underlying call.
    if (name === 'c2d2_locate') {
      const c2d2 = await locatePrimitives(args?.text ?? '');
      return c2d2 ?? { basin: '', topic: '', polarity: 0 };
    }
    if (name === 'c2d2_compare') {
      const [a, b] = await Promise.all([
        locatePrimitives(args?.a ?? ''),
        locatePrimitives(args?.b ?? ''),
      ]);
      if (!a || !b) return { ok: false, error: 'missing_text' };
      const hueDist = Math.round(
        hueDistance(hexToHue(a.basin), hexToHue(b.basin))
      );
      return {
        a, b,
        hue_distance: hueDist,
        topic_match: Boolean(a.topic && a.topic === b.topic),
        polarity_diff: Number((a.polarity - b.polarity).toFixed(2)),
        alignment: hueDist < 30 ? 'close' : hueDist < 90 ? 'related' : 'distant',
      };
    }

    // Action tools: dispatch underlying, then enrich result with c2d2.
    const result = await this.underlying.invoke(name, args);
    const text = pickText(args);
    if (text) {
      const c2d2 = await locatePrimitives(text);
      if (c2d2) result.c2d2 = c2d2;
    }
    return result;
  }
}
