// voice-cuesheet.js -- intent classifier flow with MCP-bridge actions.
//
// Each capture node dispatches a real tool call via this.bridge before
// rendering its `say`. The default bridge transport is MockTransport
// (in-browser fake, no external dependency) so the public demo Just
// Works. To wire to actual tools, swap the transport in app.js:
//
//   import { HttpTransport } from './mcp-bridge.js';
//   bridge.setTransport(new HttpTransport('http://localhost:8765'));
//
// The HTTP server at that endpoint must speak:
//   GET  /tools                 -> [{ name, description, ... }]
//   POST /invoke { tool, args } -> { ...result }
//
// Substrate-worker doctrine still holds: branches are authored, slots
// fill from result, the engine never composes free-form text.

export default {
  id: 'voice-cuesheet',
  title: 'Voice cuesheet',
  description: 'Speak an intent, dispatch a tool call. Mock transport by default.',
  start: 'opener',

  vocabulary: {
    DONE: ['done', 'finished', 'complete', 'completed'],
    CANCEL: ['cancel', 'never mind', 'forget it', 'skip', 'scratch that'],
  },

  nodes: {
    opener: {
      ask: "What's up -- what do you want to do?",
      branches: [
        { when: { token: 'LOG' },    next: 'log_capture',    say: "Capture mode." },
        { when: { token: 'REMIND' }, next: 'remind_capture', say: "Reminder." },
        { when: { token: 'SEND' },   next: 'send_capture',   say: "Outbound message." },
        { when: { token: 'SEARCH' }, next: 'search_capture', say: "Search." },
        { when: { token: 'OPEN' },   next: 'open_capture',   say: "Open something." },
        {
          when: { speech_act: 'question' },
          next: 'opener',
          say: "I'm a router, not a search engine -- give me a verb.",
        },
        {
          when: { speech_act: 'wonder', hedging: '>0.4' },
          next: 'opener',
          say: "Take a sec. Verb first.",
        },
        {
          when: { token: 'CANCEL' },
          next: 'closer',
          say: "Okay, dropping it.",
        },
      ],
      fallback: {
        say: "I didn't catch a clear action. Try log, remind, send, search, or open.",
        next: 'opener',
      },
    },

    log_capture: {
      // Topic-aware acknowledgments. The predicate `topic: 'X'` reads
      // the C2D2-encoded perception of THIS turn's transcript, which
      // is the same value the action result's c2d2.topic will hold.
      // So routing + responding stay coherent without needing to gate
      // on result.c2d2.* directly.
      ask: "What should I log?",
      branches: [
        {
          when: { specificity: '>0.15', topic: 'design' },
          action: { tool: 'log_note', args: { text: '{{transcript}}' } },
          next: 'closer',
          say: "Logged as {{result.id}} -- design-shaped one.",
        },
        {
          when: { specificity: '>0.15', topic: 'build' },
          action: { tool: 'log_note', args: { text: '{{transcript}}' } },
          next: 'closer',
          say: "Logged as {{result.id}} -- work item.",
        },
        {
          when: { specificity: '>0.15', topic: 'outdoors' },
          action: { tool: 'log_note', args: { text: '{{transcript}}' } },
          next: 'closer',
          say: "Logged as {{result.id}} -- field-note vibe.",
        },
        {
          when: { specificity: '>0.15', intensity: '>0.5' },
          action: { tool: 'log_note', args: { text: '{{transcript}}' } },
          next: 'closer',
          say: "Hot one -- logged as {{result.id}}.",
        },
        {
          when: { specificity: '>0.15' },
          action: { tool: 'log_note', args: { text: '{{transcript}}' } },
          next: 'closer',
          say: "Logged as {{result.id}}. Anything else?",
        },
        {
          when: { length_class: 'verbose' },
          action: { tool: 'log_note', args: { text: '{{transcript}}' } },
          next: 'closer',
          say: "Long one -- logged as {{result.id}}.",
        },
        {
          when: { length_class: 'terse' },
          next: 'log_capture',
          say: "Need a bit more -- what specifically?",
        },
        {
          when: { token: 'CANCEL' },
          next: 'opener',
          say: "Dropped.",
        },
      ],
      fallback: {
        action: { tool: 'log_note', args: { text: '{{transcript}}' } },
        next: 'closer',
        say: "Logged as {{result.id}}.",
      },
    },

    remind_capture: {
      ask: "Remind you about what?",
      branches: [
        {
          when: { specificity: '>0.15' },
          action: { tool: 'set_reminder', args: { text: '{{transcript}}' } },
          next: 'closer',
          say: "Reminder set for {{result.when}} -- id {{result.id}}.",
        },
        {
          when: { token: 'CANCEL' },
          next: 'opener',
          say: "Dropped.",
        },
      ],
      fallback: {
        action: { tool: 'set_reminder', args: { text: '{{transcript}}' } },
        next: 'closer',
        say: "Reminder set -- id {{result.id}}.",
      },
    },

    send_capture: {
      ask: "Send what, to whom?",
      branches: [
        {
          when: { specificity: '>0.2' },
          action: { tool: 'send_message', args: { body: '{{transcript}}' } },
          next: 'closer',
          say: "Outbound queued to {{result.to}} -- id {{result.id}}.",
        },
        {
          when: { hedging: '>0.4' },
          next: 'send_capture',
          say: "Need recipient and rough content.",
        },
        {
          when: { token: 'CANCEL' },
          next: 'opener',
          say: "Dropped.",
        },
      ],
      fallback: {
        say: "Need a name and a message.",
        next: 'send_capture',
      },
    },

    search_capture: {
      ask: "Search for what?",
      branches: [
        {
          when: { specificity: '>0.1' },
          action: { tool: 'search', args: { query: '{{transcript}}' } },
          next: 'closer',
          say: "{{result.count}} hits. Top: {{result.top}}.",
        },
        {
          when: { token: 'CANCEL' },
          next: 'opener',
          say: "Dropped.",
        },
      ],
      fallback: {
        say: "Need a query.",
        next: 'search_capture',
      },
    },

    open_capture: {
      ask: "Open what?",
      branches: [
        {
          when: { specificity: '>0.1' },
          action: { tool: 'open_thing', args: { target: '{{transcript}}' } },
          next: 'closer',
          say: "Opening {{result.target}} -- id {{result.id}}.",
        },
        {
          when: { token: 'CANCEL' },
          next: 'opener',
          say: "Dropped.",
        },
      ],
      fallback: {
        say: "Need a name.",
        next: 'open_capture',
      },
    },

    closer: {
      ask: "Anything else?",
      branches: [
        { when: { token: 'YES' },    next: 'opener', say: "Okay -- go." },
        { when: { token: 'NO' },     next: 'closer', say: "Standing down." },
        { when: { token: 'DONE' },   next: 'closer', say: "Done." },
        { when: { token: 'CANCEL' }, next: 'closer', say: "Dropped." },
      ],
      fallback: {
        say: "Standing by.",
        next: 'opener',
      },
    },
  },
};
