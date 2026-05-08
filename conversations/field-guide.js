// field-guide.js -- "what did you notice today" loop.
//
// Showcases specificity + tense + person + sensory routing. Tone is
// reflective, naturalist. The agent rewards concrete observation
// without praising it -- like a good editor on a field journal.

export default {
  id: 'field-guide',
  title: 'Field guide',
  description: 'Notice something today and let it land for a minute.',
  start: 'opener',

  vocabulary: {
    BIRD: ['bird', 'birds', 'sparrow', 'crow', 'hawk', 'jay'],
    TREE: ['tree', 'trees', 'oak', 'pine', 'maple', 'leaves'],
    LIGHT: ['light', 'sun', 'shadow', 'shadows', 'gold', 'golden'],
    WATER: ['water', 'rain', 'puddle', 'creek', 'river', 'pond'],
    SKY: ['sky', 'cloud', 'clouds', 'overcast', 'clear'],
    PERSON: ['person', 'someone', 'stranger', 'kid', 'kids'],
  },

  nodes: {
    opener: {
      ask: "What did you notice today -- something small.",
      branches: [
        {
          when: { specificity: '>0.2', tense: 'past' },
          next: 'pull',
          say: "Good one -- I can see it.",
        },
        {
          when: { specificity: '>0.15' },
          next: 'pull',
          say: "Yeah -- that's a real one.",
        },
        {
          when: { topic: 'outdoors' },
          next: 'pull',
          say: "Outdoors counts. What was it?",
        },
        {
          when: { length_class: 'terse' },
          next: 'sensory_prompt',
          say: "Tell me a little more about it.",
        },
        {
          when: { speech_act: 'wonder', hedging: '>0.4' },
          next: 'sensory_prompt',
          say: "It's okay if nothing comes -- I'll help.",
        },
        {
          when: { is_question: true },
          next: 'opener',
          say: "I'm always noticing. Your turn.",
        },
      ],
      fallback: {
        say: "Whatever it was.",
        next: 'pull',
      },
    },

    sensory_prompt: {
      ask: "Was it visual? A sound? A smell? Something physical?",
      branches: [
        {
          when: { token: 'VISUAL' },
          next: 'pull',
          say: "Okay -- visual.",
        },
        {
          when: { token: 'SOUND' },
          next: 'pull',
          say: "Sound -- those slip away faster.",
        },
        {
          when: { token: 'SMELL' },
          next: 'pull',
          say: "Smell -- those land deepest.",
        },
        {
          when: { token: 'TASTE' },
          next: 'pull',
          say: "Taste counts.",
        },
        {
          when: { token: 'TEXTURE' },
          next: 'pull',
          say: "Texture is underrated.",
        },
        {
          when: { token: ['BIRD', 'TREE', 'LIGHT', 'WATER', 'SKY'] },
          next: 'pull',
          say: "Outdoors-shaped. Got it.",
        },
      ],
      fallback: {
        say: "Whichever sense it was.",
        next: 'pull',
      },
    },

    pull: {
      ask: "What pulled you to it?",
      branches: [
        {
          when: { affect: 'joy' },
          next: 'closer',
          say: "Yeah -- that kind of attention is the gift.",
        },
        {
          when: { affect: 'surprise' },
          next: 'closer',
          say: "Surprise is good. It means you weren't running on rails.",
        },
        {
          when: { affect: 'sadness' },
          next: 'closer',
          say: "Some things land that way. Doesn't mean don't notice.",
        },
        {
          when: { person: 'first' },
          next: 'closer',
          say: "It was for you. Worth marking down.",
        },
        {
          when: { hedging: '>0.4' },
          next: 'closer',
          say: "You don't have to know why. Noticing is the work.",
        },
        {
          when: { length_class: 'verbose' },
          next: 'closer',
          say: "Lots of layers -- write it down rough.",
        },
      ],
      fallback: {
        say: "Whatever it was, it pulled you for a reason.",
        next: 'closer',
      },
    },

    closer: {
      ask: "Worth jotting down. Want to log another?",
      branches: [
        { when: { token: 'YES' }, next: 'opener', say: "Yeah, let's." },
        { when: { token: 'NO' }, next: 'closer', say: "One a day adds up." },
        {
          when: { hedging: '>0.4' },
          next: 'closer',
          say: "Either way -- this counts as today's.",
        },
      ],
      fallback: {
        say: "Today's is in the journal either way.",
        next: 'opener',
      },
    },
  },
};
