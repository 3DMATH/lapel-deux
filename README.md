# Lapel

A small JavaScript voice front-end for a decision tree, with hooks to wrap
open model and tool interactions. Voice in, voice out. The "tree" is a
conversation map — authored, deterministic, easy to read. The "hooks" are
a tiny bridge layer for dispatching to real tools (or a mock for the demo).

No build step. No vendored libraries. No server (other than a static one).
Runs in any modern browser via the Web Speech API.

---

## A note on what this actually is

I started this project in 2015 because I was in my car using the all-voice
Bluetooth interface to make a phone call, and I got hung up on how it
*felt*. Not the recognition accuracy — the cadence. The way you spoke,
waited, heard the system speak back, and the loop just *carried* you
forward. I thought: this is the interface. Not auxiliary, not an
accessibility add-on, not a novelty for hands-free driving. *This is the
shape of the thing.* And I want to be able to build it from scratch in
the browser with open-source libraries and a few hundred lines of code.

The original Lapel was that attempt. It was a stitch-job of two demos —
`pocketsphinx.js` for recognition and `meSpeak` for synthesis — running
on a Ruby webrick server, Chrome only, localhost only, with about 9MB of
vendored JavaScript to ask one question. The state machine was a global
integer: `timeLineNumber = 100`, `200`, `300`, `400`. The audio
initializer had a bug fix that was literally a comment that read "need
to learn more about audio initializer." It was held together with
setTimeout chains and good intentions.

It also worked. You could click Start and it would ask you "have you
ever been camping," and if you said "yes," it would say "that's great,
I like Yosemite." The loop was real. And under all that scaffolding
was a file split that turned out to be load-bearing: an `ENGINE`, an
`INTERFACE`, and a `VOCABULARY`. I didn't know at the time that this
was the right shape — I just knew that mashing them together made the
code worse, so I separated them, and stopped.

## Why it half-worked

The instinct was right. The substrate wasn't.

Voice in 2015 needed a 6MB phoneme dictionary because browsers didn't
ship a recognition engine. Synthesis needed 2.4MB of vendored eSpeak
because the OS-level voices weren't exposed to the page. State machines
were brittle because async/await wasn't standard yet. And the
"intelligence" had nowhere to escape to — the conversation tree was the
only thing the system could do, so when you said something the tree
didn't know about, it just got confused.

The pattern I was reaching for was something like: *let a small,
deterministic layer handle the routing, and let something more powerful
fill in where the routing falls short.* I didn't have a name for that
in 2015 because the something-more-powerful didn't exist yet at the
right level of abstraction. Models were either too small (n-gram
statistical) or too remote (cloud STT services that you couldn't
shape). There was no "model in the loop" because there were no models
in the loops we knew how to build.

So you ended up with two bad options:
- Make the tree huge and inflexible, and try to cover every input it
  might see (the early Alexa skill experience).
- Make the tree small and let it fail honestly, and accept that voice
  was a toy until the substrate caught up (the Lapel experience).

I picked the second one.

## What changed

Three things, all underneath, and all roughly between 2018 and 2024:

**The browser shipped a voice stack.** `SpeechRecognition` and
`SpeechSynthesis` are now baseline — Chrome, Edge, Safari, all of it.
You don't vendor anything. You don't run a server. The 9MB of pocketsphinx
+ meSpeak in the original Lapel collapses to zero bytes, because the
recognition engine and the voices both live in the OS now.

**Async/await replaced state-machine duct tape.** A turn used to be a
chain of nested setTimeouts gated on a global integer. Now it's six
lines of straightforward async code. The state is explicit. The flow is
readable. You can step through a conversation in a debugger and it
actually makes sense.

**Models showed up at the right level.** Claude, GPT, and the rest live
behind tool-call APIs that you can hit from anywhere. They're not stuck
in someone else's product anymore. You can have them as a *backstop* —
something the routing layer can defer to when its branches don't fit.

The combination is the move. Cheap, deterministic, structural work at
the edge — close to the user, in the browser, no model required. Real
inference held in reserve, only invoked when the cheap layer actually
can't handle the input. **Compute in the right places.**

## What this repo demonstrates

Lapel-deux is the same shape as the 2015 original — same `ENGINE` /
`INTERFACE` / `VOCABULARY` split, same voice-in-voice-out loop, same
"have you ever been camping" demo if you ask it nicely — but built on
the substrate that finally exists.

About 25KB of source. Zero dependencies. Zero vendored libraries. Runs
on any static host. Five sample conversations included.

What's there that wasn't there before:

- **A perception layer** (`walkie.js`). Every utterance is encoded into
  a small JSON record of primitives — basin, phase, polarity, topic,
  hedging, intensity, affect. The tree branches can route on those
  primitives, not just keyword matches. So instead of `if user said
  "yes"`, you can write `if user said yes with high intensity AND we
  already talked about outdoors`. The branch language gets richer.
- **A context window** (`context.js`). A running model of the
  conversation: which topics came up, how the mood is drifting,
  whether the user is circling back. Branches and templates can read
  this. So the agent doesn't just react to the latest turn — it tracks.
- **A tool bridge** (`mcp-bridge.js`). Branches can declare an
  `action: { tool, args }`. The engine dispatches via a pluggable
  transport. Default is an in-browser mock, but pointing it at any
  HTTP endpoint that speaks `GET /tools` + `POST /invoke` lets you
  reach real tools. This is where the "model in the loop" can attach
  — anything the cheap layer hands off.

Together they make the original instinct land. The tree is small,
deterministic, and authored by you. It handles the cheap paths
beautifully. When something actually needs a model, the tree hands it
off, gets a structured result back, and the conversation continues.

That's the meta-claim this repo is trying to demonstrate. Not "look,
voice works now" — voice has worked for years. The claim is that the
compute is finally laid out the right way:

- **Cheap routing → local, deterministic, no model required.**
- **Real inference → reserved for what actually needs it.**
- **The interface → voice, in the browser, lightweight, composable.**

The 2015 version couldn't have been wired this way because none of
those layers existed cleanly. The 2026 version is the same shape with
the layers in place — same instinct, finally with somewhere to put it.

## What we've been wanting to do

Said plainly: this is the thing we've been wanting to do.

**Managed intelligence at the edge.** The edge meaning here — in your
browser, on your device, in the loop with your voice. Managed meaning
shaped: authored maps, slot-filled responses, deterministic predicates.
Not a black box. Not a free-form generator. Not a service call to
somewhere else for every utterance you produce.

The intelligence is shaped at the edge, *and* it knows how to ask for
help. When the edge layer hits something it can't handle, it dispatches
to **downstream compute** — a model, a tool, a real MCP server — and
brings back a structured result the local layer can carry forward. The
expensive compute is reserved for the work that actually needs it.
Everything else stays cheap, local, and yours.

The inversion matters. In the cloud-first era, the edge was a thin
client to the model — the model was the substrate, the browser was the
view. In this framing, the edge *is* the substrate, and the model is
downstream — on call, not in charge. The work is laid out around what
the user is doing, not around where the inference happens.

That's what 2015 couldn't reach. Not because the loop was wrong — the
loop was right. The architecture only had one place to put intelligence,
and it wasn't here. Now there are layers, and the layering can run in
the direction that serves the user instead of the data center.

Lapel-deux is one example of that, sized for a single project, in 25KB.
The shape generalizes.

---

## Run it

```
git clone https://github.com/3DMATH/lapel-deux.git
cd lapel-deux
python3 -m http.server 8000
```

Open `http://localhost:8000`, click Start, grant the mic, and talk to it.

The Web Speech API needs HTTPS or localhost — opening `index.html`
directly via `file://` will not work.

## Try a few things

The repo ships with five sample conversations. Pick one from the dropdown
at the bottom of the page:

- **Campfire chat** — outdoor + fruit + casual chitchat. Demos topic
  threading and a "we covered ground" recap on the second lap.
- **Mood check-in** — empathic, no advice. Routes on polarity + affect.
- **Decision helper** — clarifying questions for a fork you're stuck on.
  Routes on hedging + specificity.
- **Field guide** — "what did you notice today" prompt. Routes on
  concreteness + tense + sensory tokens.
- **Voice cuesheet** — intent classifier with real tool dispatch. Say
  "log a note" and it'll actually call `log_note(text)` through the
  bridge.

## Author your own map

Drop a file in `conversations/`:

```js
// conversations/your-map.js
export default {
  id: 'your-map',
  title: 'Your map',
  description: 'One-line description.',
  start: 'opener',

  vocabulary: {
    // Optional: extend the global token list with domain-specific words.
    HUNGRY: ['hungry', 'starving', 'need food'],
  },

  nodes: {
    opener: {
      ask: 'Hey -- what's up?',
      branches: [
        { when: { token: 'YES', polarity: '>0.3' },
          next: 'opener',
          say: 'Nice -- glad to hear it.' },
        { when: { affect: 'sadness' },
          next: 'opener',
          say: 'Sorry to hear that.' },
        { when: { is_question: true },
          next: 'opener',
          say: 'I asked first, but yeah -- I'm doing fine.' },
      ],
      fallback: { say: 'Got it.', next: 'opener' },
    },
  },
};
```

Then register it in `conversations/index.js`. That's it.

## Wire to real tools

The default tool transport is a mock that runs in the browser. To dispatch
to actual tools, point Lapel at any HTTP endpoint that speaks:

```
GET  /tools                 → JSON [{ name, description, ... }]
POST /invoke { tool, args } → JSON { ...result }
```

Two ways to swap the transport:

```
# URL param (no code change)
http://localhost:8000/?bridge=http://localhost:8765
```

```js
// app.js
import { HttpTransport, C2D2Transport } from './mcp-bridge.js';
bridge.setTransport(new C2D2Transport(new HttpTransport('http://localhost:8765')));
```

A small Node or Python wrapper around real MCP servers can implement that
two-endpoint protocol in ~50 lines. Lapel doesn't ship the wrapper — that
lives wherever you run your tool fabric.

## Honest scope

This is a **domain agent**, not a chatbot. It handles a defined
conversational domain well — within scope it threads, references prior
turns, matches mood. Outside scope it redirects honestly. To go
open-ended you'd need a model — and the bridge is built precisely so you
can attach one when the routing layer needs help.

The point isn't that this replaces the model. The point is that most of
what a voice interface does *isn't* model-shaped, and you shouldn't pay
model latency / cost / risk for the parts that aren't.

## Privacy

Nothing the user says is persisted. The context window is a JS class
instance in tab memory, cleared on reload, on Stop, and on map switch.
No `localStorage`, no fetch-to-store, no cookies. Transcripts live and
die with the tab.

The mock transport's call log is also in-memory only.

## What's intentionally absent

- No model inference in the repo. The intelligence is in the authored
  maps and the bridge contract that lets you attach a model later.
- No persistence. Sessions are ephemeral by design.
- No build step. Vanilla JS modules, served as-is.
- No framework. No React, no jQuery, no bundler.

## Origin (for the record)

The 2015 build is preserved in `legacy/` for provenance. Same conceptual
split, very different substrate.

| | 2015 | 2026 |
|---|---|---|
| Recognition | pocketsphinx.js (~6MB) | Web Speech API |
| Synthesis | meSpeak (~2.4MB) | Web Speech API |
| DOM | jQuery 1.10 | Vanilla JS modules |
| State | Integer globals | Explicit FSM + context window |
| Server | Ruby webrick | Any static host |
| Compat | Chrome only, localhost only | Chrome / Edge / Safari, any HTTPS |

## Architecture

See [ARCHITECTURE.md](ARCHITECTURE.md) for a one-page tour of the layers
and how a turn flows through them.

## Related

- [walkie-talkie](https://github.com/nickcottrell/walkie-talkie) — the
  text-to-VRGB encoder ported to vanilla JS in `walkie.js`.

## License

MIT.
