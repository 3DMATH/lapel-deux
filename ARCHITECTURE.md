# Architecture

A one-page tour. The full source is ~25KB across 11 files; this is the map
to read it without getting lost.

## A turn, end to end

```
       ┌──────────────────────────────────────────────────────────────┐
       │  USER SPEAKS                                                 │
       └──────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
       ┌──────────────────────────────────────────────────────────────┐
       │  speech.js  ── recognize() → transcript                      │
       │              (Web Speech API; pluggable backend contract)    │
       └──────────────────────────────────────────────────────────────┘
                                    │
                ┌───────────────────┼───────────────────┐
                ▼                                       ▼
   ┌──────────────────────┐               ┌──────────────────────────┐
   │  vocabulary.js       │               │  walkie.js + linguistics │
   │  match() → token     │               │  encode() → record       │
   │  (YES, MANGO, ...)   │               │  (basin, polarity, topic │
   │                      │               │   hedging, intensity, ...)│
   └──────────────────────┘               └──────────────────────────┘
                │                                       │
                └───────────────────┬───────────────────┘
                                    ▼
       ┌──────────────────────────────────────────────────────────────┐
       │  context.js  ── ContextWindow.ingest({transcript,token,record})│
       │              (running model: topics seen, mood drift, etc.)  │
       └──────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
       ┌──────────────────────────────────────────────────────────────┐
       │  fitness.js  ── pickBranch(node.branches, ctx)               │
       │              (most-specific-AND-match wins; predicates over  │
       │               token, topic, polarity, ctx_*, etc.)           │
       └──────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
       ┌──────────────────────────────────────────────────────────────┐
       │  if branch.action ── mcp-bridge.js                           │
       │     bridge.invoke(tool, args) → result                       │
       │     (default transport: MockTransport in-browser;            │
       │      HttpTransport for real tools; C2D2Transport wraps any)  │
       └──────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
       ┌──────────────────────────────────────────────────────────────┐
       │  slots.js  ── fillSlots(branch.say, {transcript, token,      │
       │                                       record, ctx, result})  │
       │              "{{token | lower}}" → "yes"                     │
       └──────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
       ┌──────────────────────────────────────────────────────────────┐
       │  speech.js  ── speak(rendered) → audio out                   │
       └──────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
                          (move to branch.next, loop)
```

## Files at a glance

| File | Role | Size |
|---|---|---|
| `index.html` | Page shell — robot, dot, two buttons, dropdown | <1KB |
| `app.js` | DOM wiring + entry point. Builds the bridge, instantiates Lapel | ~3.5KB |
| `engine.js` | The graph walker. State machine, tick loop, action dispatch | ~6KB |
| `speech.js` | `recognize()` / `speak()` over Web Speech API. Pluggable | ~3.5KB |
| `vocabulary.js` | Global token list + matcher. Maps can extend per-domain | ~3.5KB |
| `walkie.js` | Text → VRGB primitives (basin, phase, polarity, topic) | ~12KB |
| `linguistics.js` | Cheap dim extractors: hedging, intensity, tense, affect, etc. | ~5.5KB |
| `memory.js` | Flat per-turn history + helpers | ~2.5KB |
| `context.js` | Running model of the conversation (topics, mood, style, basins) | ~6KB |
| `fitness.js` | Branch scorer. Most-specific-AND-match wins | ~6KB |
| `slots.js` | `{{slot \| filter}}` template renderer | ~2KB |
| `mcp-bridge.js` | Tool dispatch: bridge + transports (Mock, Http, C2D2) | ~8KB |
| `conversations/` | The authored decision trees. Five sample maps. | varies |
| `styles.css` | UI styling (minimal) | ~2.5KB |

## Conversation map shape

```js
{
  id, title, description,
  start: 'opener',                    // node id to begin at
  vocabulary: { /* extends TOKENS */ },

  nodes: {
    opener: {
      ask: 'Hey, how are you?',       // spoken when entering this node
      branches: [
        {
          when: { token: 'YES', polarity: '>0.3' },
          action: { tool: 'log_note', args: { text: '{{transcript}}' } },
          next: 'closer',
          say: 'Nice -- {{result.id}} captured.',
        },
        // ... more branches, ordered most-specific-first
      ],
      fallback: { say: '...', next: 'opener' },
    },
    closer: { /* ... */ },
  },
}
```

A branch's `when` is an object of constraints. ALL must hold. Among
satisfied branches, the one with the most constraints wins. Ties resolve
by list order. If no branch is satisfied, `fallback` is used.

## Routing dimensions

A predicate can match on any of these (full list in `fitness.js`):

**Per-turn:**
`token`, `topic`, `regime`, `polarity`, `coherence`,
`hedging`, `intensity`, `is_question`, `speech_act`, `tense`, `person`,
`length_class`, `affect`, `specificity`, `negation`

**Context window (running state):**
`ctx_topic_seen`, `ctx_topic_count`, `ctx_recent_topic`, `ctx_first_topic`,
`ctx_revisit`, `ctx_mood`, `ctx_hedging`, `ctx_style`, `ctx_affect`,
`ctx_turn`

**Memory (flat history):**
`visited`, `visited_topic`

## Slot fillers

Templates use `{{slot.path | filter}}`:

**From the current turn:** `{{token}}`, `{{transcript}}`, `{{topic}}`,
`{{polarity}}`, `{{affect}}`, `{{speech_act}}`, ...

**From the context window:** `{{ctx.recent_topic}}`, `{{ctx.first_topic}}`,
`{{ctx.mention.outdoors}}`, `{{ctx.dominant_affect}}`, `{{ctx.turn}}`

**From a tool result:** `{{result.id}}`, `{{result.status}}`,
`{{result.c2d2.topic}}`, ...

**Filters:** `lower`, `upper`, `title`

## Bridge transport contract

To plug in a custom transport, implement two async methods:

```js
class YourTransport {
  async listTools() {
    return [{ name, description, schema? }, ...];
  }

  async invoke(name, args) {
    return { /* tool-specific shape */ };
  }
}
```

Pass it to the bridge:

```js
import { MCPBridge, C2D2Transport } from './mcp-bridge.js';
const bridge = new MCPBridge(new C2D2Transport(new YourTransport()));
```

`C2D2Transport` is optional — it wraps any underlying transport and adds
geometric perception (encodes text-bearing args, enriches results with
VRGB primitives, exposes `c2d2_locate` and `c2d2_compare` as first-class
tools). Skip it if you only want raw dispatch.

## State

Three layers of state, all in tab memory, none persisted:

- **Memory** (`memory.js`): flat list of turns. `[{node, transcript, token, record}, ...]`
- **Context Window** (`context.js`): running model. Topics seen, mood drift, dominant style.
- **Engine** (`engine.js`): current node id + pending acknowledgment for next tick.

`reset()` clears all three. So does a page reload. There is no disk write
anywhere in the runtime.

## What's intentionally absent

- No model inference. The "intelligence" is in the authored maps.
- No persistence. Sessions are ephemeral by design.
- No build step. Vanilla JS modules, served as-is.
- No framework. No React, no jQuery, no bundler.
- No vendored libraries beyond what `legacy/` preserves for provenance.

The thesis is: a small lightweight layer that handles cheap routing paths
deterministically, so when you reach for a model or a real tool, it's for
something the substrate can't already do.
