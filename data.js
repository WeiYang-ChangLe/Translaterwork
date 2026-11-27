/* WordChoice — rule bank and candidate sets.
   Every entry is hand-written: patterns are matched on the learner's sentence,
   alternatives carry a register tag so the card can compare them. */

const RULES = [
  {
    id: "very-like",
    pattern: /\bvery\s+(like|love|enjoy|want|need|hope|hate)\b/gi,
    type: "collocation",
    title: "very + verb",
    why: "“very” only modifies an adjective or adverb. Before a verb, use really or much.",
    alternatives: [
      { word: "really like", register: "neutral", note: "The safe replacement in speech and writing.", example: "I really like this film." },
      { word: "enjoy", register: "warmer", note: "Slightly stronger; common in writing about experiences.", example: "I enjoyed the film a lot." },
      { word: "be fond of", register: "dated", note: "Warm but a little old-fashioned; fine in speech, odd in an essay.", example: "I'm fond of old films." }
    ]
  },
  {
    id: "learn-knowledge",
    pattern: /\b(learn|learned|learnt|learning)\s+(a lot of\s+|much\s+|more\s+)?knowledge\b/gi,
    type: "collocation",
    title: "learn knowledge",
    why: "English does not pair “learn” with “knowledge”. You acquire, gain or build knowledge.",
    alternatives: [
      { word: "acquire knowledge", register: "formal", note: "Neutral and academic; the safest in an essay.", example: "Students acquire knowledge through practice." },
      { word: "gain knowledge", register: "neutral", note: "Common in both speech and writing.", example: "You gain knowledge by reading." },
      { word: "learn a lot", register: "plain", note: "Simplest and most natural in speech.", example: "I learned a lot from the project." }
    ]
  },
  {
    id: "discuss-about",
    pattern: /\bdiscuss(ed|ing)?\s+about\b/gi,
    type: "collocation",
    title: "discuss about",
    why: "“Discuss” already contains the idea of “about”. Adding it is a translation from 讨论关于.",
    alternatives: [
      { word: "discuss", register: "neutral", note: "Direct object, no preposition.", example: "We discussed the plan." },
      { word: "talk about", register: "spoken", note: "Use when the conversation is informal.", example: "We talked about the plan." }
    ]
  },
  {
    id: "advice-countable",
    pattern: /\b(an?\s+|some\s+|many\s+|several\s+)?advices\b|\b(an|a)\s+advice\b/gi,
    type: "countability",
    title: "advice is uncountable",
    why: "“Advice” has no plural and takes no article. Count it with “a piece of”.",
    alternatives: [
      { word: "some advice", register: "neutral", note: "The normal form.", example: "She gave me some advice." },
      { word: "a piece of advice", register: "neutral", note: "Use when you mean one item.", example: "That was a useful piece of advice." },
      { word: "suggest", register: "verbal", note: "Turn the noun into a verb when the sentence allows it.", example: "She suggested that I start earlier." }
    ]
  },
  {
    id: "touched-adj",
    pattern: /\b(was|were|is|are|felt)\s+(quite\s+|very\s+|so\s+)?touched\b(?!\s+by)/gi,
    type: "word-class",
    title: "touched / touching",
    why: "A film is touching; a person is touched. The -ed form describes the feeler, the -ing form the cause.",
    alternatives: [
      { word: "touching", register: "neutral", note: "Use for the thing that moves you.", example: "The ending was touching." },
      { word: "moving", register: "neutral", note: "Stronger, slightly more formal.", example: "It was a moving story." },
      { word: "I was touched", register: "personal", note: "Keep “touched” only when a person is the subject.", example: "I was touched by the ending." }
    ]
  },
  {
    id: "open-light",
    pattern: /\b(open|turn on|close|turn off)\s+the\s+(light|lights|computer|air conditioner)\b/gi,
    type: "collocation",
    title: "open / turn on",
    why: "In English you turn a device on and off; you open a door or a book.",
    alternatives: [
      { word: "turn on the light", register: "neutral", note: "For anything electric.", example: "Turn on the light, please." },
      { word: "switch on the light", register: "neutral", note: "Same meaning, slightly more British.", example: "Switch on the light." }
    ]
  },
  {
    id: "how-to-say",
    pattern: /\bhow\s+to\s+say\b/gi,
    type: "phrase",
    title: "how to say",
    why: "Used alone it is a Chinese-shaped question. English asks “how do you say …?”.",
    alternatives: [
      { word: "how do you say …?", register: "spoken", note: "The natural question form.", example: "How do you say this in English?" },
      { word: "what is the English for …?", register: "neutral", note: "Slightly more formal; good in class.", example: "What is the English for 火锅?" }
    ]
  },
  {
    id: "too-much-adj",
    pattern: /\btoo\s+much\s+(happy|sad|tired|excited|angry|busy)\b/gi,
    type: "collocation",
    title: "too much + adjective",
    why: "“Much” does not modify adjectives. Use “very” or “really”.",
    alternatives: [
      { word: "very happy", register: "neutral", note: "The default.", example: "I'm very happy today." },
      { word: "really happy", register: "spoken", note: "Warmer and more conversational.", example: "I'm really happy about it." },
      { word: "so happy", register: "spoken", note: "Emphatic; good in speech, avoid in formal writing.", example: "I'm so happy for you." }
    ]
  },
  {
    id: "suggest-me",
    pattern: /\bsuggest(ed)?\s+(me|us)\b/gi,
    type: "grammar-meaning",
    title: "suggest me",
    why: "“Suggest” does not take a person as its object. You suggest something to someone.",
    alternatives: [
      { word: "suggest something to me", register: "neutral", note: "Keeps the verb but adds “to”.", example: "She suggested a book to me." },
      { word: "recommend me", register: "neutral", note: "“Recommend” does take a person; often the simplest fix.", example: "Can you recommend me a book?" },
      { word: "give me a suggestion", register: "plain", note: "Longer but always correct.", example: "Give me a suggestion." }
    ]
  },
  {
    id: "in-the-internet",
    pattern: /\b(in|on)\s+the\s+internet\b/gi,
    type: "preposition",
    title: "on the internet",
    why: "English puts things on the internet, not in it.",
    alternatives: [
      { word: "on the internet", register: "neutral", note: "The standard form.", example: "I found it on the internet." },
      { word: "online", register: "neutral", note: "Shorter; works in most sentences.", example: "I found it online." }
    ]
  },
  {
    id: "very-interesting-thing",
    pattern: /\bvery\s+interesting\s+thing\b/gi,
    type: "collocation",
    title: "very interesting thing",
    why: "Grammatical but vague. English prefers a specific noun or “something interesting”.",
    alternatives: [
      { word: "something interesting", register: "neutral", note: "Natural when you do not name the thing.", example: "I read something interesting yesterday." },
      { word: "a striking detail", register: "formal", note: "Use when you can name it precisely.", example: "A striking detail is the ending." }
    ]
  }
];

/* Chinese idea -> English candidates. Each set is ordered by how safe it is. */
const CANDIDATES = [
  {
    zh: "喜欢",
    pinyin: "xǐ huan",
    note: "Four common translations; the choice depends on strength and register.",
    options: [
      { word: "like", register: "neutral", note: "Plain and safe. The default for most sentences.", example: "I like this book." },
      { word: "love", register: "strong", note: "Much stronger feeling; also fine for things you do often.", example: "I love this book." },
      { word: "enjoy", register: "neutral", note: "Needs a noun or -ing form; slightly more formal than like.", example: "I enjoy reading." },
      { word: "be into", register: "spoken", note: "Informal, common among younger speakers; not for essays.", example: "I'm really into this band." }
    ]
  },
  {
    zh: "重要",
    pinyin: "zhòng yào",
    note: "“Important” is the default, but English often prefers a stronger or narrower word.",
    options: [
      { word: "important", register: "neutral", note: "The default; can feel flat if overused.", example: "This is an important point." },
      { word: "crucial", register: "strong", note: "Something the result depends on.", example: "Sleep is crucial for memory." },
      { word: "essential", register: "strong", note: "Absolutely necessary; stronger than important.", example: "Water is essential for life." },
      { word: "significant", register: "formal", note: "For results and changes, not for everyday things.", example: "There was a significant improvement." }
    ]
  },
  {
    zh: "建议",
    pinyin: "jiàn yì",
    note: "Noun or verb, and the grammar changes with the choice.",
    options: [
      { word: "suggest", register: "neutral", note: "Verb; do not put a person straight after it.", example: "I suggest starting early." },
      { word: "recommend", register: "neutral", note: "Verb; can take a person: recommend me a book.", example: "I recommend this app." },
      { word: "advice", register: "neutral", note: "Noun and uncountable: some advice, a piece of advice.", example: "She gave me some advice." },
      { word: "tip", register: "spoken", note: "Short practical advice; countable.", example: "Here's a tip for the exam." }
    ]
  },
  {
    zh: "提高",
    pinyin: "tí gāo",
    note: "Raises differ by object: skills, levels and quality take different verbs.",
    options: [
      { word: "improve", register: "neutral", note: "The general verb for quality and ability.", example: "I want to improve my writing." },
      { word: "raise", register: "neutral", note: "For levels, standards, prices and awareness.", example: "They raised the standard." },
      { word: "increase", register: "formal", note: "For numbers and amounts, not for skills.", example: "Sales increased by 10%." },
      { word: "boost", register: "informal", note: "A quick push upwards; common in news and speech.", example: "It boosted my confidence." }
    ]
  },
  {
    zh: "认为",
    pinyin: "rèn wéi",
    note: "Certainty and formality decide between these.",
    options: [
      { word: "think", register: "neutral", note: "The everyday choice.", example: "I think it works." },
      { word: "believe", register: "neutral", note: "Stronger; suggests conviction.", example: "I believe it works." },
      { word: "argue", register: "formal", note: "For essays: to put forward a case.", example: "The author argues that it works." },
      { word: "reckon", register: "spoken", note: "Informal, British; avoid in writing.", example: "I reckon it works." }
    ]
  },
  {
    zh: "参加",
    pinyin: "cān jiā",
    note: "English splits this by whether you attend, join or take part.",
    options: [
      { word: "take part in", register: "neutral", note: "You do something active in the event.", example: "I took part in the debate." },
      { word: "attend", register: "formal", note: "You are present; no active role implied.", example: "I attended the meeting." },
      { word: "join", register: "neutral", note: "You become a member, or enter a group activity.", example: "I joined the club." },
      { word: "go to", register: "plain", note: "The simplest and most spoken.", example: "I went to the workshop." }
    ]
  },
  {
    zh: "影响",
    pinyin: "yǐng xiǎng",
    note: "Noun or verb, and positive or negative matters.",
    options: [
      { word: "affect", register: "neutral", note: "Verb; usually neutral or negative.", example: "Noise affects concentration." },
      { word: "influence", register: "neutral", note: "Verb or noun; often about people and decisions.", example: "Teachers influence how we read." },
      { word: "impact", register: "formal", note: "Strong effect; a noun, and increasingly a verb in business writing.", example: "The change had a big impact." },
      { word: "effect", register: "formal", note: "Noun only. Do not confuse with affect.", example: "It had a positive effect." }
    ]
  }
];
