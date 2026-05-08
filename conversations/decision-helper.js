// decision-helper.js -- "what are you trying to decide" loop.
//
// Showcases hedging + specificity + polarity routing. Tone is clarifying,
// not prescriptive. The agent tracks the user's leaning across turns and
// reflects it back rather than recommending.

export default {
  id: 'decision-helper',
  title: 'Decision helper',
  description: 'Talk through a fork without being told what to do.',
  start: 'opener',

  vocabulary: {
    LEAN: ['leaning', 'lean', 'tilted', 'inclined'],
    BALANCED: ['both', 'either', 'fifty-fifty', '50/50', 'tied'],
    GUT: ['gut', 'instinct', 'feeling'],
    HEAD: ['head', 'logic', 'reason', 'rational'],
    URGENT: ['urgent', 'right away', 'today', 'now', 'immediately'],
    SLOW: ['no rush', 'eventually', 'someday', 'later'],
    FLIP: ['flip a coin', 'coin flip', 'toss-up'],
  },

  nodes: {
    opener: {
      ask: "What are you trying to decide?",
      branches: [
        {
          when: { specificity: '>0.15', length_class: ['measured', 'verbose'] },
          next: 'leaning',
          say: "Got it.",
        },
        {
          when: { length_class: 'terse' },
          next: 'sharpen',
          say: "Tell me a bit more about it.",
        },
        {
          when: { hedging: '>0.5' },
          next: 'sharpen',
          say: "It's okay to not have it cleanly framed yet.",
        },
        {
          when: { is_question: true },
          next: 'opener',
          say: "I'll help you think -- but you go first.",
        },
        {
          when: { speech_act: 'wonder' },
          next: 'sharpen',
          say: "Take a beat. The rough shape is fine.",
        },
      ],
      fallback: {
        say: "Whatever it is.",
        next: 'leaning',
      },
    },

    sharpen: {
      ask: "Just rough strokes -- option A versus option B?",
      branches: [
        {
          when: { specificity: '>0.15' },
          next: 'leaning',
          say: "Okay, that gives me something.",
        },
        {
          when: { length_class: 'verbose' },
          next: 'leaning',
          say: "Lots in there. Let's sit with it.",
        },
        {
          when: { hedging: '>0.5' },
          next: 'leaning',
          say: "Even fuzzy is fine.",
        },
      ],
      fallback: {
        say: "Either way. Let's keep going.",
        next: 'leaning',
      },
    },

    leaning: {
      ask: "Are you leaning one way already?",
      branches: [
        {
          when: { token: 'YES', polarity: '>0.3' },
          next: 'pull',
          say: "Yeah -- you've got an answer brewing.",
        },
        {
          when: { token: 'YES' },
          next: 'pull',
          say: "Okay -- so there's a side.",
        },
        {
          when: { token: ['NO', 'BALANCED'] },
          next: 'tip',
          say: "Genuinely 50-50 is its own data.",
        },
        {
          when: { hedging: '>0.5' },
          next: 'tip',
          say: "Sounds close to even.",
        },
        {
          when: { token: 'LEAN' },
          next: 'pull',
          say: "There it is.",
        },
        {
          when: { token: 'GUT' },
          next: 'pull',
          say: "Gut counts.",
        },
      ],
      fallback: {
        say: "Either way.",
        next: 'tip',
      },
    },

    pull: {
      ask: "What's pulling you that direction?",
      branches: [
        {
          when: { topic: 'build' },
          next: 'closer',
          say: "Work-shaped pull. Worth naming clearly.",
        },
        {
          when: { person: 'second' },
          next: 'closer',
          say: "Sounds like other people are part of it.",
        },
        {
          when: { token: 'GUT' },
          next: 'closer',
          say: "If gut's pulling, gut usually knew first.",
        },
        {
          when: { token: 'HEAD' },
          next: 'closer',
          say: "Logic-led. Worth checking the gut hasn't been overruled.",
        },
        {
          when: { length_class: 'verbose' },
          next: 'closer',
          say: "Lots of reasons. Do they point the same way?",
        },
        {
          when: { hedging: '>0.4' },
          next: 'closer',
          say: "Even soft pulls count.",
        },
      ],
      fallback: {
        say: "Hold that thread -- it's your tiebreaker.",
        next: 'closer',
      },
    },

    tip: {
      ask: "What would tip it for you?",
      branches: [
        {
          when: { token: 'URGENT' },
          next: 'closer',
          say: "Time pressure is its own answer sometimes.",
        },
        {
          when: { token: 'SLOW' },
          next: 'closer',
          say: "If there's no rush, give it another day.",
        },
        {
          when: { token: 'FLIP' },
          next: 'flip',
          say: "Okay -- if you flipped a coin, what would you root for?",
        },
        {
          when: { topic: 'client' },
          next: 'closer',
          say: "Money/scope considerations are real, not noise.",
        },
        {
          when: { person: 'second' },
          next: 'closer',
          say: "Talking to them might be the tipper.",
        },
        {
          when: { hedging: '>0.5' },
          next: 'closer',
          say: "If nothing's tipping it, that's also signal.",
        },
      ],
      fallback: {
        say: "Whatever it is, it'll show up by tomorrow.",
        next: 'closer',
      },
    },

    flip: {
      ask: "If the coin landed, which result would you be hoping for?",
      branches: [
        {
          when: { polarity: '>0.3' },
          next: 'closer',
          say: "There's your answer -- you already wanted it.",
        },
        {
          when: { polarity: '<-0.3' },
          next: 'closer',
          say: "And you'd be relieved at the other side -- worth noting.",
        },
        {
          when: { hedging: '>0.4' },
          next: 'closer',
          say: "Honest -- maybe the coin really is the call.",
        },
      ],
      fallback: {
        say: "That reaction is the tell.",
        next: 'closer',
      },
    },

    closer: {
      ask: "You'll know more in a day either way. Want to talk it through again?",
      branches: [
        { when: { token: 'YES' }, next: 'opener', say: "Okay." },
        { when: { token: 'NO' }, next: 'closer', say: "Trust the read." },
      ],
      fallback: {
        say: "Either way -- the noticing is the work.",
        next: 'opener',
      },
    },
  },
};
