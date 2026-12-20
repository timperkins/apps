import type { ReplyOption } from './types';

export const DAYCARE = 'Tiny Tots Daycare & Screaming Center';
export const RIVAL = 'Little Angels Elite Academy';
export const MANAGER = 'Doreen';

export interface InterviewQuestion {
  q: string;
  answers: { text: string; reply: string }[];
}

// Doreen hires everyone. The answers only change what she mutters back.
export const INTERVIEW: InterviewQuestion[] = [
  {
    q: '*sips cold coffee* So. Why do you want to work at a daycare?',
    answers: [
      { text: 'I have a deep passion for early childhood development.', reply: 'Mm-hm. That goes away around 9:15.' },
      { text: 'I need money and this was the first door I saw.', reply: 'Honest. Disturbing, but honest.' },
      { text: "Wait, this isn't the DMV?", reply: "It's worse. Moving on." },
    ],
  },
  {
    q: 'How many babies can you hold at once?',
    answers: [
      { text: 'One. Safely. With both hands.', reply: 'Cute. You will hold four. Wrong answer, but noted.' },
      { text: 'As many as you stack on me.', reply: "That's the spirit nobody here has." },
      { text: 'Do they come with handles?', reply: 'Some of them have handles. Most of them are sticky.' },
    ],
  },
  {
    q: 'A baby is crying, the phone is ringing, and a parent is yelling. What do you do?',
    answers: [
      { text: 'Calmly prioritize and delegate.', reply: "Nobody to delegate to, sweetheart. You're the delegate." },
      { text: 'Cry too. Solidarity.', reply: 'Good. Get it out now, there is no time later.' },
      { text: 'Answer the phone and say "New phone, who dis."', reply: "I've heard worse. I've SAID worse." },
    ],
  },
  {
    q: 'Do you have any experience, references, or certifications?',
    answers: [
      {
        text: 'CPR, First Aid, and an early childhood degree.',
        reply: "Overqualified. Don't tell anyone, they'll ask for a raise.",
      },
      { text: 'I babysat a hamster once. It lived.', reply: 'Better track record than the last guy.' },
      { text: 'Does a library card count?', reply: 'Here? Yes. Laminate it.' },
    ],
  },
  {
    q: 'Last question. Any questions for me?',
    answers: [
      { text: 'What does the job pay?', reply: "Exposure. To germs. You're hired." },
      { text: 'Is it always this loud?', reply: "This is the quiet part. You're hired." },
      { text: 'Can I leave now?', reply: "No. You're hired. You started ten minutes ago." },
    ],
  },
];

export const INTERVIEW_END = [
  "Whatever. You're hired. Badge is on the floor, it's sticky, don't ask.",
  "Congratulations, you're our new employee of the month. You're also our only employee of the month.",
  "You're hired. The last one ran out the back door screaming. Please use the front door if you do that.",
];

export const BABY_NAMES = [
  'Mia',
  'Liam',
  'Ava',
  'Noah',
  'Zoe',
  'Leo',
  'Ivy',
  'Milo',
  'Nova',
  'Ezra',
  'Luna',
  'Kai',
  'Jaxon',
  'Brynleigh',
  'Paisley',
  'Bodhi',
  'Kinsley',
  'Atlas',
  'Everleigh',
  'Maverick',
  'Oaklynn',
  'Ryker',
  'Saylor',
  'Bentley',
];

export const PARENT_EMOJI = ['👩', '👨', '👩‍🦰', '👨‍🦱', '👩‍🦳', '👨‍🦲', '🧔', '👱‍♀️', '👩‍💼', '👨‍💼', '🧑‍🦱', '👵'];

interface Complaint {
  says: string;
  replies: [string, string, string];
}

// replies are [smooth, meh, makes-it-worse]. {baby} is replaced by the baby's name.
export const DROP_COMPLAINTS: Complaint[] = [
  {
    says: "I've been standing out here for AGES. Is anyone even working?",
    replies: ["So sorry for the wait! I've got {baby} right now.", 'We are... technically working.', 'Define "working."'],
  },
  {
    says: '{baby} only eats organic, free-range, gluten-free puffs. I assume you know that.',
    replies: ["Noted in big red letters. We'll be careful.", 'We have... puffs.', "They'll eat what the floor provides."],
  },
  {
    says: "Last week {baby} came home with someone else's sock. ON HIS HEAD.",
    replies: ["That should never happen. I'll keep an eye on it personally.", 'Was it at least a clean sock?', 'Free hat!'],
  },
  {
    says: "The place next door has a waitlist. You people don't. Think about that.",
    replies: ["We're lucky to have {baby} here. We'll earn it.", 'Yeah, we think about it a lot.', 'So go next door, Brenda.'],
  },
  {
    says: "Here's {baby}'s 14-page care binder. Read it before lunch.",
    replies: ['Thank you, this is really helpful. I will.', 'Is there an audiobook?', '*drops it in the trash*'],
  },
  {
    says: 'Why does it smell like that in there? Like, specifically like THAT?',
    replies: ["We're on it, a deep clean is scheduled today.", "It's the smell of love. And diapers.", "That's just Kevin."],
  },
  {
    says: "I'm going to be on a very important call all day. Do NOT call me unless he's on fire.",
    replies: ['Understood. Only real emergencies, we promise.', 'What about smoldering?', 'Define fire.'],
  },
  {
    says: 'Make sure {baby} naps at exactly 12:47. Not 12:46. Not 12:48.',
    replies: ["12:47. Got it, I'll set a reminder.", "We'll aim for the general noon zone.", 'Naps are a social construct.'],
  },
  {
    says: 'Are you new? You look new. You look scared.',
    replies: ['First day! But {baby} is in great hands.', 'I am both of those things.', 'YOU look scared.'],
  },
  {
    says: 'My influencer friend says your Yowl page is "a cry for help."',
    replies: [
      "We're turning it around this week, starting with {baby}.",
      "At least they're reading it.",
      'Your friend is a cry for help.',
    ],
  },
];

export const PICK_COMPLAINTS: Complaint[] = [
  {
    says: "Where is {baby}? I've been waiting FOUR MINUTES. That's like a year in parent time.",
    replies: ['Coming right up, thanks for your patience!', 'Four minutes is not a year.', 'Maybe ask the next-door people.'],
  },
  {
    says: 'Why is there a sticker on my car that says "I ❤ Tiny Tots"?',
    replies: [
      "Oh no, the kids got creative. We'll peel it off.",
      'Because we love you?',
      "It's on all the cars. It's mandatory.",
    ],
  },
  {
    says: "I've been honking. Did you not hear me honking? I was honking.",
    replies: ["So sorry, it's loud in there. Getting {baby} now.", 'We heard. Everyone heard.', 'We thought it was a goose.'],
  },
  {
    says: 'Did {baby} eat? Nap? Poop? I need a full report. Bullet points.',
    replies: ["Great day overall! I'll write it up on the sheet.", 'Yes. Probably. Some of those.', "I don't do bullet points."],
  },
  {
    says: 'The other daycare sends a photo every 15 minutes. Where are MY photos?',
    replies: [
      "Great idea, we'll start sending updates.",
      'Our camera is a baby now. Long story.',
      "Here's a photo of the ceiling.",
    ],
  },
  {
    says: 'Why is {baby} wearing a different outfit than this morning?',
    replies: ['Little blowout earlier, all cleaned up and fresh now!', 'Fashion is about change.', 'Is that not your baby?'],
  },
  {
    says: "I'm only 40 minutes late. I assume there's no late fee.",
    replies: ["No worries, we're just glad you made it safely.", "There is a fee. It's emotional.", 'Late fee is $400. Cash.'],
  },
  {
    says: "My mother-in-law is in the car and she's judging all of us.",
    replies: [
      "We'll get {baby} out fast and looking great.",
      "She's judging from a car. Impressive.",
      'Tell her to come do it then.',
    ],
  },
];

export const PICKUP_PROBLEMS = {
  crying: ['Why is {baby} SCREAMING?', 'What did you DO to {baby}?!', '{baby} has never cried before. Ever.'],
  dirty: [
    'Why does {baby} smell like a dumpster fire?',
    'Did ANYONE change {baby} today?',
    'I can SEE the diaper situation from here.',
  ],
  hungry: [
    '{baby} is STARVING. Did you feed him at all?',
    '{baby} just tried to eat my car keys.',
    'Why is {baby} gnawing on my purse?',
  ],
  tired: [
    '{baby} looks like she pulled an all-nighter.',
    'Did {baby} even nap? Those eye bags!',
    '{baby} is going to be a nightmare tonight. Thanks.',
  ],
};

export const HAPPY_PICKUP = ['Oh! {baby} looks... fine, actually.', 'Huh. No new stains. Weird.', 'Okay. Okay. Acceptable.'];

export const STORM_OFF = [
  "FORGET IT. I'm taking {baby} next door to {rival}!",
  'This is ridiculous. {baby} deserves better. GOODBYE.',
  "I'm leaving you a ONE star review. Come on, {baby}.",
];

export const IMPATIENT = [
  '*HONK HONK*',
  'Hello?! HELLO?!',
  '*aggressive sigh*',
  '*taps watch*',
  'Unbelievable.',
  'Is this a joke?',
  '*records video*',
];

export const CALLERS = [
  'Do you have openings for my sextuplets? They bite.',
  "Hi, is my son's tooth there? He lost it at nap.",
  'This is the health inspector. Just... checking in. *ominous*',
  "Hi, I'm calling from the rival daycare. We just wanted to hear you panic.",
  'Is your refrigerator running? ...No really, ours broke, can we borrow some milk?',
  'This is your car insurance calling about your extended warranty.',
  "Hi, it's Doreen. I'm in the break room. Bring me a coffee. Bye.",
  'Is this the pizza place? No? Can you make a pizza anyway?',
  "I saw your Yowl reviews. I'm calling just to laugh. HA. Okay bye.",
  "Hi, I'm thinking of enrolling. Is it normal to hear screaming on the phone?",
];

export const VOICEMAILS = [
  'New voicemail: "I CALLED SEVEN TIMES." ★☆☆☆☆',
  'New voicemail: "Nobody answers here, I\'m telling EVERYONE."',
  'New voicemail: "Just heavy breathing and a baby crying. Was that you?"',
  'New voicemail: "This is the inspector. I\'ll be stopping by. Unannounced."',
];

export const TAUNTS = [
  'Our babies come pre-napped. 💅',
  'Aww, is that one on fire? No? Just the smell? 😂',
  'We just got our 4,000th five-star review! What number are you on? Two?',
  "Our parents bring US coffee. Isn't that funny? Anyway.",
  "Love your look today! Very... 'running from a diaper.' ✨",
  'We played Mozart for the babies. They clapped. On beat.',
  'Psst! Your phone is ringing. Again. Still. Forever.',
  'Our nap room has a waterfall. And a harpist. Named Gerald.',
  "Oh no, honey, you're holding that baby upside down. Kidding! ...Unless?",
  "We don't have diapers. Our babies just choose not to.",
  'Sad! Do you guys need a GoFundMe or a hug or just a fire hose?',
  'Our line moves so fast parents sometimes miss it and have to come back.',
  "I can smell your daycare from here. And I'm wearing a nose candle.",
  "Hey new kid! Quit while you're... wait, you were never ahead.",
];

export const CONTEXT_TAUNTS: Record<string, string[]> = {
  burnt: ['Smells like scorched formula! Gourmet! 🔥', 'Wow, a bottle crème brûlée. Bold choice.'],
  woken: ['Ooh, so close! Babies can SMELL fear, you know.', 'That scream registered on our seismograph. 📈'],
  stormed: ['Hi new friend! Welcome to the GOOD daycare! 👋', 'Another one for us! Do you want a punch card?'],
  missed: ['Want our number? We actually answer it. ☎️'],
};

export const DAY_INTROS = [
  'Day 1. Everything is already behind. The last shift "went to get napkins" three hours ago.',
  'Day 2. Your stolen goods are hidden in the supply closet. Doreen pretends not to notice.',
  'Day 3. A parent has started a group chat about you. It has 41 members.',
  'Day 4. The rival daycare installed a second waterfall. Just to be petty.',
  'Day 5. You are starting to be able to hear the phone in your dreams.',
  'Day 6. Doreen came out of her office today. Briefly. She said "hm."',
  'Day 7. Last chance. Hit 10 stars today or the doors close forever. No pressure.',
];

export const HEIST_LINES = [
  "Midnight. You squeeze through the rival's doggie door. It's heated. Of course it's heated.",
  'You belly-crawl past their motion sensors. One of them plays a lullaby at you. Rude.',
  'Their supply closet is alphabetized and smells like lavender. You could cry. No time.',
  "A security guard in a cashmere sweater is asleep at the desk. He's sleeping peacefully. You hate him.",
  'You climb in through the skylight. There is a second, smaller, nicer skylight inside.',
  'Their break room has a massage chair AND a nap pod. You take nothing from it. Your spirit takes everything.',
];

export const RIVAL_REVIEWS = [
  "Came here by mistake looking for the nice daycare next door. Left in tears. Mine, not the baby's.",
  'Walked my baby in. A different, worse baby came out. Unclear.',
  'Got the wrong address. Little Angels next door has a smoothie bar for toddlers. This place has a smell.',
];

export function fill(text: string, baby: string): string {
  return text.replaceAll('{baby}', baby).replaceAll('{rival}', RIVAL);
}

export function replyOptions(c: Complaint, baby: string): ReplyOption[] {
  return c.replies.map((text, i) => ({ text: fill(text, baby), q: 2 - i }));
}

export type { Complaint };
