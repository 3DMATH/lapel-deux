// mood-checkin.js -- empathic check-in flow.
//
// Showcases polarity + affect + hedging routing. Tone is acknowledgment,
// not advice. The agent does not try to fix; it tracks what was said
// and stays with it. Repair branches when the user is hesitant.

export default {
  id: 'mood-checkin',
  title: 'Mood check-in',
  description: 'Quick, low-stakes "how are you really" loop.',
  start: 'opener',

  vocabulary: {
    EXHAUSTED: ['exhausted', 'wiped', 'fried', 'drained', 'spent', 'cooked'],
    ANXIOUS: ['anxious', 'worried', 'on edge', 'nervous', 'tense'],
    LONELY: ['lonely', 'isolated', 'alone'],
    GRATEFUL: ['grateful', 'thankful', 'blessed'],
    OVERWHELMED: ['overwhelmed', 'too much', 'a lot', 'swamped'],
    CALM: ['calm', 'centered', 'steady', 'grounded'],
  },

  nodes: {
    opener: {
      ask: "How's your head today, really?",
      branches: [
        {
          when: { token: 'GREAT', intensity: '>0.4' },
          next: 'peak_followup',
          say: "Glad to hear that.",
        },
        {
          when: { token: ['GREAT', 'GOOD'] },
          next: 'peak_followup',
          say: "Nice.",
        },
        {
          when: { token: 'OK', polarity: '>0' },
          next: 'steady_followup',
          say: "Steady's good.",
        },
        {
          when: { token: 'OK' },
          next: 'steady_followup',
          say: "Okay.",
        },
        {
          when: { token: ['ROUGH', 'EXHAUSTED'], polarity: '<-0.3' },
          next: 'rough_followup',
          say: "Sorry to hear it's heavy.",
        },
        {
          when: { token: ['ROUGH', 'EXHAUSTED', 'OVERWHELMED', 'ANXIOUS', 'LONELY'] },
          next: 'rough_followup',
          say: "Yeah.",
        },
        {
          when: { affect: 'sadness' },
          next: 'rough_followup',
          say: "I hear that.",
        },
        {
          when: { affect: 'joy' },
          next: 'peak_followup',
          say: "That's nice to land on.",
        },
        {
          when: { speech_act: 'wonder', hedging: '>0.3' },
          next: 'opener',
          say: "No rush -- whatever comes up first.",
        },
        {
          when: { is_question: true },
          next: 'opener',
          say: "I'm just a loop, but doing fine. So -- you?",
        },
        {
          when: { length_class: 'verbose' },
          next: 'rough_followup',
          say: "That's a lot. Want to keep going?",
        },
      ],
      fallback: {
        say: "However it lands -- one word is fine.",
        next: 'opener',
      },
    },

    peak_followup: {
      ask: "What's making it good?",
      branches: [
        {
          when: { tense: 'past' },
          next: 'closer',
          say: "Worth letting that one carry.",
        },
        {
          when: { person: 'first', polarity: '>0.3' },
          next: 'closer',
          say: "Yeah -- those are the days to bookmark.",
        },
        {
          when: { affect: 'joy' },
          next: 'closer',
          say: "That's the good stuff.",
        },
        {
          when: { specificity: '>0.2' },
          next: 'closer',
          say: "That's a real one. Hold onto it.",
        },
        {
          when: { length_class: 'terse' },
          next: 'closer',
          say: "Got it.",
        },
      ],
      fallback: {
        say: "Whatever it is, stay with it a minute.",
        next: 'closer',
      },
    },

    steady_followup: {
      ask: "Anything pulling on you, or just steady?",
      branches: [
        {
          when: { token: 'NO', polarity: '>=0' },
          next: 'closer',
          say: "Steady is enough some days.",
        },
        {
          when: { token: 'YES' },
          next: 'rough_followup',
          say: "What's the pull?",
        },
        {
          when: { hedging: '>0.4' },
          next: 'rough_followup',
          say: "Yeah, sometimes it's hard to name.",
        },
        {
          when: { affect: ['fear', 'anger', 'sadness'] },
          next: 'rough_followup',
          say: "Sounds like there's something in there.",
        },
      ],
      fallback: {
        say: "Steady's a fine place to be.",
        next: 'closer',
      },
    },

    rough_followup: {
      ask: "What's making it heavy?",
      branches: [
        {
          when: { topic: 'build' },
          next: 'closer',
          say: "Work stuff has its own gravity.",
        },
        {
          when: { person: 'second' },
          next: 'closer',
          say: "Other people can take up a lot of space.",
        },
        {
          when: { affect: 'sadness' },
          next: 'closer',
          say: "I'm sorry.",
        },
        {
          when: { affect: 'anger' },
          next: 'closer',
          say: "That's allowed too.",
        },
        {
          when: { affect: 'fear' },
          next: 'closer',
          say: "Sitting with it is okay.",
        },
        {
          when: { hedging: '>0.5' },
          next: 'closer',
          say: "Hard to say. That counts as an answer.",
        },
        {
          when: { length_class: 'terse' },
          next: 'closer',
          say: "Got it. You don't owe me more.",
        },
      ],
      fallback: {
        say: "Whatever it is, it makes sense.",
        next: 'closer',
      },
    },

    closer: {
      ask: "Want to go around again?",
      branches: [
        { when: { token: 'YES' }, next: 'opener', say: "Okay." },
        { when: { token: 'NO' }, next: 'closer', say: "Take care of yourself." },
        {
          when: { speech_act: 'wonder' },
          next: 'closer',
          say: "No pressure.",
        },
      ],
      fallback: {
        say: "Either way, glad we did this one.",
        next: 'opener',
      },
    },
  },
};
