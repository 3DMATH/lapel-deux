// engine.js -- conversation graph walker.
//
// Loads a conversation map (id, start, nodes, vocabulary). Each tick:
//   1. Speak the current prompt (carried from prior branch's `say`,
//      combined with current node's `ask`).
//   2. Listen, encode the transcript via walkie.js, log to memory,
//      ingest into the running context window.
//   3. Score all branches of the current node via fitness.js (using
//      both per-turn primitives AND the context window snapshot).
//   4. Take the winning branch (or fallback). Move to its `next` node;
//      the branch's `say` becomes the acknowledgment spoken before the
//      next node's ask on the following tick.
//
// Substrate-worker doctrine: shapes are authored, engine just routes.
// No free-form generation. Slots fill from live record + context window.

import { recognize, speak, isSupported, cancelSpeech } from './speech.js';
import { match } from './vocabulary.js';
import { encode } from './walkie.js';
import { Memory } from './memory.js';
import { ContextWindow } from './context.js';
import { fillSlots, buildContext } from './slots.js';
import { pickBranch, makeContext } from './fitness.js';
import { MCPBridge } from './mcp-bridge.js';

export const STATES = Object.freeze({
  IDLE: 'idle',
  ASKING: 'asking',
  LISTENING: 'listening',
  HEARD: 'heard',
  RESPONDING: 'responding',
  ERROR: 'error',
});

const PAUSE_BETWEEN_LOOPS_MS = 600;
const ERROR_RECOVERY_MS = 1500;

export class Lapel {
  constructor(map, callbacks = {}, { bridge } = {}) {
    if (!map || !map.start || !map.nodes) {
      throw new Error('Lapel: a conversation map with start + nodes is required');
    }
    this.map = map;
    this.state = STATES.IDLE;
    this.running = false;
    this.memory = new Memory();
    this.context = new ContextWindow();
    this.bridge = bridge ?? new MCPBridge();
    this.currentNodeId = map.start;
    this.pendingSay = '';

    this.onState = callbacks.onState ?? (() => {});
    this.onError = callbacks.onError ?? ((err) => console.error(err));
  }

  setState(next) {
    this.state = next;
    this.onState(next);
  }

  reset() {
    this.memory.clear();
    this.context.reset();
    this.currentNodeId = this.map.start;
    this.pendingSay = '';
  }

  async start() {
    if (!isSupported()) {
      this.onError(new Error('Web Speech API not supported in this browser'));
      return;
    }
    if (this.running) return;
    this.running = true;

    while (this.running) {
      try {
        await this.tick();
      } catch (err) {
        this.onError(err);
        this.setState(STATES.ERROR);
        await sleep(ERROR_RECOVERY_MS);
        if (!this.running) break;
        this.setState(STATES.IDLE);
      }
    }
  }

  stop() {
    this.running = false;
    cancelSpeech();
    this.setState(STATES.IDLE);
  }

  async tick() {
    const node = this.map.nodes[this.currentNodeId];
    if (!node) {
      throw new Error('engine: no node with id ' + this.currentNodeId);
    }

    // SPEAK: pre-rendered pendingSay (from prior turn's branch.say) +
    // this node's ask. The ask uses prior slot context so any slots
    // like {{ctx.recent_topic}} resolve to pre-current-turn state.
    const priorSlotContext = buildContext({
      transcript: this.memory.prev()?.transcript ?? '',
      token: this.memory.prev()?.token ?? '',
      record: this.memory.prev()?.record ?? null,
      contextWindow: this.context,
    });
    const askText = fillSlots(node.ask ?? '', priorSlotContext);
    const prompt = [this.pendingSay, askText].filter(Boolean).join(' ').trim();

    this.setState(STATES.ASKING);
    if (prompt) await speak(prompt);
    if (!this.running) return;

    // LISTEN.
    this.setState(STATES.LISTENING);
    const transcript = await recognize();
    if (!this.running) return;

    // ENCODE.
    this.setState(STATES.HEARD);
    const token = match(transcript, this.map.vocabulary ?? {});
    const record = transcript ? await encode(transcript) : null;

    this.memory.push({
      node: this.currentNodeId,
      transcript,
      token,
      record,
    });
    this.context.ingest({ transcript, token, record });

    // ROUTE.
    const ctx = makeContext({
      transcript, token, record,
      memory: this.memory,
      contextWindow: this.context,
    });
    const branch = pickBranch(node.branches ?? [], ctx) ?? node.fallback ?? null;

    // ACTION: dispatch via MCP bridge if the branch declares one.
    // Args are slot-rendered before dispatch so {{transcript}}/{{token}}
    // can carry into tool calls. Result lands in `result` slot for `say`.
    let actionResult = null;
    if (branch?.action?.tool) {
      const argsContext = buildContext({
        transcript, token, record,
        contextWindow: this.context,
      });
      const args = renderArgs(branch.action.args ?? {}, argsContext);
      this.setState(STATES.RESPONDING);
      actionResult = await this.bridge.invoke(branch.action.tool, args);
    }

    // RENDER SAY: resolve branch.say with current slot context plus
    // the action result. Storing the rendered string (not template)
    // means slot resolution happens once, with fresh data.
    const sayContext = {
      ...buildContext({ transcript, token, record, contextWindow: this.context }),
      result: actionResult ?? {},
    };
    this.pendingSay = branch?.say ? fillSlots(branch.say, sayContext) : '';

    // MOVE.
    if (branch?.next) this.currentNodeId = branch.next;

    this.setState(STATES.IDLE);
    await sleep(PAUSE_BETWEEN_LOOPS_MS);
  }
}

function renderArgs(template, slotContext) {
  const out = {};
  for (const [k, v] of Object.entries(template ?? {})) {
    out[k] = typeof v === 'string' ? fillSlots(v, slotContext) : v;
  }
  return out;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
