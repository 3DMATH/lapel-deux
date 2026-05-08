// camping.js -- first conversation map.
//
// Domain: outdoors + fruit + casual chitchat. Demonstrates branch-routing
// on multiple primitive dimensions (token + topic + polarity + tense +
// hedging + ...), slot-filled responses, and history-aware repair.
//
// Authoring guide:
//   - Each node has `ask` (the prompt) and `branches` (routes out).
//   - Each branch declares `when` (predicates) and either `next` (node id)
//     or `say` (response template). Most branches do both.
//   - The most specific matching branch wins. If none match, fallback fires.
//   - Slot syntax in templates: {{token | lower}}, {{prev_topic}}, {{transcript}}
//   - Vocabulary extension is optional; use it when the domain needs new
//     tokens beyond the global YES/NO/fruits.

export default {
  id: 'camping',
  title: 'Campfire chat',
  description: 'Camping, fruit, and what kind of day you\'re having.',
  start: 'opener',

  vocabulary: {
    YOSEMITE: ['yosemite'],
    APPALACHIAN: ['appalachian', 'appalachia'],
    DESERT: ['desert', 'mojave', 'sonoran', 'joshua tree'],
    TENT: ['tent', 'tenting'],
    CABIN: ['cabin', 'cabins'],
    RV: ['rv', 'camper', 'trailer'],
  },

  nodes: {
    opener: {
      ask: "Hey -- have you ever been camping?",
      branches: [
        {
          when: { token: 'YES', intensity: '>0.4' },
          next: 'camp_where',
          say: "Nice, sounds like it's your thing.",
        },
        {
          when: { token: 'YES' },
          next: 'camp_where',
          say: "Cool.",
        },
        {
          when: { token: 'NO', polarity: '<-0.2' },
          next: 'camp_pitch',
          say: "Yeah, it's not for everyone.",
        },
        {
          when: { token: 'NO' },
          next: 'camp_pitch',
          say: "Worth trying once.",
        },
        {
          when: { speech_act: 'wonder', hedging: '>0.3' },
          next: 'opener',
          say: "Take your time -- yes or no, whichever fits.",
        },
        {
          when: { is_question: true },
          next: 'opener',
          say: "I asked you first, but yeah -- I love a good campfire. So, you?",
        },
      ],
      fallback: {
        say: "I didn't quite catch that. Have you been camping, yes or no?",
      },
    },

    camp_where: {
      ask: "Where do you usually go?",
      branches: [
        {
          when: { token: 'YOSEMITE' },
          next: 'yosemite_followup',
          say: "Yosemite is a great call.",
        },
        {
          when: { token: 'APPALACHIAN' },
          next: 'transition_to_food',
          say: "The Appalachians have a different feel -- older trees, slower pace.",
        },
        {
          when: { token: 'DESERT' },
          next: 'transition_to_food',
          say: "Desert camping is its own thing -- the silence at night is wild.",
        },
        {
          when: { topic: 'outdoors' },
          next: 'transition_to_food',
          say: "Yeah, anywhere with good sky is the move.",
        },
        {
          when: { speech_act: 'wonder' },
          next: 'transition_to_food',
          say: "No worries -- somewhere outdoors is the point.",
        },
        {
          when: { length_class: 'terse' },
          next: 'transition_to_food',
          say: "Got it.",
        },
      ],
      fallback: {
        say: "Wherever -- the outdoors is the point.",
        next: 'transition_to_food',
      },
    },

    yosemite_followup: {
      ask: "Granite walls or alpine meadows -- which side pulls you?",
      branches: [
        {
          when: { token: ['GRANITE'], topic: 'outdoors' },
          next: 'transition_to_food',
          say: "El Cap at sunset is something else.",
        },
        {
          when: { intensity: '>0.4' },
          next: 'transition_to_food',
          say: "Yeah -- that part of Yosemite hits different.",
        },
        {
          when: { hedging: '>0.4' },
          next: 'transition_to_food',
          say: "Both work. The mix is why people go back.",
        },
      ],
      fallback: {
        say: "Either way, it's a good park.",
        next: 'transition_to_food',
      },
    },

    camp_pitch: {
      ask: "Even just one night out can shift things. You into the outdoors generally?",
      branches: [
        {
          when: { token: 'YES' },
          next: 'transition_to_food',
          say: "Yeah, that's the door in.",
        },
        {
          when: { token: 'NO' },
          next: 'transition_to_food',
          say: "Fair. Not everyone's an outdoor person.",
        },
        {
          when: { topic: 'outdoors' },
          next: 'transition_to_food',
          say: "Sounds like the outdoors does call you.",
        },
      ],
      fallback: {
        say: "Either way, no pressure.",
        next: 'transition_to_food',
      },
    },

    transition_to_food: {
      // Branches here mostly just route into fruit_followup. The first
      // branch is a context-window callback: if outdoors came up earlier
      // AND user's current answer is fruit-shaped + enthusiastic, the
      // agent references the prior topic instead of acting like it's
      // the first thing said.
      ask: "Switching gears -- what's your favorite fruit?",
      branches: [
        {
          when: { topic: 'fruit', intensity: '>0.4', ctx_topic_seen: 'outdoors' },
          next: 'fruit_followup',
          say: "From outdoors to {{token | lower}} -- I see how you eat.",
        },
        {
          when: { topic: 'fruit', intensity: '>0.4' },
          next: 'fruit_followup',
          say: "Mmm, {{token | lower}} -- you're sold on that one.",
        },
        {
          when: { topic: 'fruit' },
          next: 'fruit_followup',
          say: "{{token | title}}. Solid pick.",
        },
        {
          when: { speech_act: 'wonder' },
          next: 'transition_to_food',
          say: "Take a sec -- whatever comes to mind.",
        },
        {
          when: { is_question: true },
          next: 'transition_to_food',
          say: "Mango for me. What about you?",
        },
      ],
      fallback: {
        say: "Hmm, didn't catch a fruit there.",
        next: 'transition_to_food',
      },
    },

    fruit_followup: {
      ask: "Fresh, dried, or in something baked?",
      branches: [
        {
          when: { token: ['FRESH'] },
          next: 'closer',
          say: "Fresh is the way -- nothing else holds the same.",
        },
        {
          when: { token: ['DRIED'] },
          next: 'closer',
          say: "Dried is basically candy. I'm into it.",
        },
        {
          when: { token: ['BAKED'] },
          next: 'closer',
          say: "Yeah, baked is a different conversation -- but a good one.",
        },
        {
          when: { hedging: '>0.4' },
          next: 'closer',
          say: "All three have their place.",
        },
        {
          when: { intensity: '>0.5' },
          next: 'closer',
          say: "Strong feelings on fruit prep -- I respect it.",
        },
      ],
      fallback: {
        say: "Whichever -- it all counts.",
        next: 'closer',
      },
    },

    closer: {
      // The closer is where the context window earns its keep. After a
      // full lap, we recap by stitching slot fillers pulled from the
      // running window: {{ctx.first_topic}}, {{ctx.recent_topic}},
      // {{ctx.dominant_affect}}. These fire only when the data is there.
      ask: "Last one -- how's your day going so far?",
      branches: [
        {
          when: { token: 'GREAT', intensity: '>0.4', ctx_turn: '>=5' },
          next: 'opener',
          say: "Love that. We covered {{ctx.first_topic}} and {{ctx.recent_topic}} -- nice arc.",
        },
        {
          when: { token: 'GREAT', intensity: '>0.4' },
          next: 'opener',
          say: "Love that. Glad we're catching you on a good one.",
        },
        {
          when: { token: 'GREAT' },
          next: 'opener',
          say: "Nice.",
        },
        {
          when: { token: 'OK', polarity: '>0' },
          next: 'opener',
          say: "Steady is good. Not every day needs to be a peak.",
        },
        {
          when: { token: 'OK' },
          next: 'opener',
          say: "Fair enough.",
        },
        {
          when: { token: 'ROUGH', polarity: '<-0.3' },
          next: 'opener',
          say: "Sorry to hear it. Hope it eases up.",
        },
        {
          when: { token: 'ROUGH' },
          next: 'opener',
          say: "That happens -- tomorrow's another shot.",
        },
        {
          when: { affect: 'sadness', ctx_mood: '<-0.1' },
          next: 'opener',
          say: "Yeah. It's been heavier overall -- I noticed.",
        },
        {
          when: { affect: 'sadness' },
          next: 'opener',
          say: "Yeah. Just sitting with it is okay too.",
        },
        {
          when: { affect: 'joy' },
          next: 'opener',
          say: "That's the good stuff.",
        },
        {
          when: { is_question: true },
          next: 'opener',
          say: "I'm just a voice loop, but pretty good as those go. You?",
        },
        {
          when: { ctx_turn: '>=5' },
          next: 'opener',
          say: "We've covered ground -- {{ctx.first_topic}} through {{ctx.recent_topic}}.",
        },
      ],
      fallback: {
        say: "Got it. Anyway -- want to start over?",
        next: 'opener',
      },
    },
  },
};
