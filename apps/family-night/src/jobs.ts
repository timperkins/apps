export const PEOPLE = ['Tim', 'Penny', 'Owen', 'Roger', 'Calvin'] as const;

export interface Job {
  name: string;
  color: string;
}

export const JOBS: readonly Job[] = [
  { name: 'Conducting', color: '#ff7043' },
  { name: 'Lesson', color: '#a5d6a7' },
  { name: 'Game', color: '#ffab40' },
  { name: 'Treat', color: '#009688' },
  { name: '?Mystery?', color: '#ffc107' },
];
export const MYSTERY = 4;

/** Order matters: the saved state refers to these by index, so only ever add to the end. */
export const MYSTERY_JOBS: readonly (readonly [title: string, duty: string])[] = [
  ['Chief Silence Enforcement Officer', 'Shushes anyone who talks out of turn.'],
  ['Director of Hype and Enthusiasm', 'Dramatically hypes up each upcoming segment of FHE.'],
  ['Personal Museum Curator', 'Brings something from their bedroom for show and tell.'],
  ['Horizontal Operations Specialist', 'Lies on the floor for the entirety of FHE.'],
  ['Commissioner of Air Circulation', 'Fans family members to ensure their comfort.'],
  ['Executive Director of Applause', 'Initiates applause after every segment.'],
  ['Supreme Comfort Coordinator', 'Distributes pillows and blankets to family members.'],
  ['Chief Timekeeping Officer', 'Announces how long each segment took.'],
  ['Secretary of Sound Effects', 'Provides appropriate sound effects throughout the evening.'],
  ['Director of Dramatic Entrances', 'Introduces each participant as if they were a celebrity.'],
  ['Official Family Historian', 'Takes a picture to document the evening.'],
  ['Commissioner of Hydration', 'Makes sure everyone has sufficient drinking water.'],
  ['Chief Compliment Officer', 'Gives every family member a unique compliment.'],
  ['Executive Facial Expression Analyst', 'Reacts dramatically to everything being said.'],
  ['Director of Ceremonial Drumrolls', 'Provides drumrolls before important announcements.'],
  ['Senior Stuffed Animal Ambassador', 'Brings a stuffed animal and represents its interests.'],
  ['Minister of Morale', 'Encourages anyone who appears bored or tired.'],
  ['Chief Seating Strategist', 'Assigns everyone their official seating location.'],
  ['Director of Ambient Lighting', 'Adjusts the lights to match the mood of each segment.'],
  ['Commissioner of Formal Attire', 'Wears something excessively fancy to FHE.'],
  ['Executive Snack Quality Inspector', 'Samples the treat to ensure it meets family standards.'],
  ['Chief Weather Correspondent', 'Delivers an official indoor weather report.'],
  ['Director of Unnecessary Announcements', 'Announces obvious things happening in the room.'],
  ['Senior Fact Verification Specialist', 'Shares one completely random but interesting fact.'],
  ['Official Family Night Mascot', 'Dresses up or acts as the family’s mascot.'],
  ['Director of Standing Ovations', 'Determines which moments deserve a standing ovation.'],
  ['Chief Punctuation Officer', 'Occasionally announces “exclamation point” after an exciting statement.'],
  ['Commissioner of Physical Fitness', 'Leads everyone in a 30-second exercise break.'],
  ['Executive Director of Jokes', 'Tells one carefully selected joke.'],
  ['Department Head of Lost and Found', 'Presents a random misplaced household item for identification.'],
  ['Chief High-Five Administrator', 'Distributes high-fives for excellent participation.'],
  ['Director of Musical Transitions', 'Hums transition music between FHE segments.'],
  ['Senior Posture Consultant', 'Reminds everyone to sit up straight while maintaining questionable posture themselves.'],
  ['Official Family Night Correspondent', 'Interviews a family member about their FHE experience.'],
  ['Commissioner of Sock Affairs', 'Inspects everyone’s socks and announces the most impressive pair.'],
  ['Chief Celebration Officer', 'Celebrates even the smallest accomplishments.'],
  ['Director of Spiritual Highlights', 'Shares a favorite scripture or gospel thought.'],
  ['Executive Door Operations Manager', 'Opens and closes the door for anyone entering or leaving.'],
  ['Senior Countdown Specialist', 'Counts down dramatically before each new segment.'],
  ['Commissioner of Invisible Responsibilities', 'Pretends to perform extremely important invisible tasks.'],
  ['Chief Gratitude Administrator', 'Announces three things the family can be grateful for.'],
  ['Director of Ceremonial Bowing', 'Bows respectfully to each person completing their assignment.'],
  ['Executive Temperature Analyst', 'Periodically reports whether the room is too hot, too cold, or satisfactory.'],
  ['Senior Dictionary Consultant', 'Selects an unusual word of the evening and explains its meaning.'],
  ['Chief Echo Officer', 'Quietly repeats selected important words for dramatic emphasis.'],
  ['Commissioner of Royal Affairs', 'Wears a crown and presides silently over the proceedings.'],
  ['Director of Imaginary Security', 'Guards the FHE area against imaginary intruders.'],
  ['Executive Motionlessness Specialist', 'Attempts to remain completely still throughout the lesson.'],
  ['Chief Kindness Investigator', 'Identifies and recognizes acts of kindness throughout the evening.'],
  ['Supreme Administrator of Absolutely Nothing', 'Holds an extremely prestigious position with no actual responsibilities whatsoever.'],
];
