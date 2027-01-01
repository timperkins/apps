// Big Little Life's story: the stages of a life, everything that can happen in it (each with 3 or 4 choices), the
// townspeople, the little things to try around town and the titles a life can end with. No DOM in here.
//
// Effects are written short: "h+8 s+3 m-10" is happy +8, smart +3, coins -10. b is brave and k is kind.
import type { Character } from '../../hub/character';

export type Stat = 'h' | 's' | 'b' | 'k';
export const STATS: Record<Stat, { icon: string; name: string }> = {
  h: { icon: '😊', name: 'Happy' }, s: { icon: '🧠', name: 'Smart' }, b: { icon: '🦁', name: 'Brave' }, k: { icon: '💛', name: 'Kind' },
};

export interface Stage { name: string; icon: string; from: number; to: number; beats: number; scale: number; speed: number; season: 'spring' | 'summer' | 'autumn' | 'winter'; intro: string }
export const STAGES: Stage[] = [
  { name: 'Baby', icon: '🍼', from: 0, to: 4, beats: 4, scale: 0.62, speed: 3.4, season: 'spring', intro: 'Brand new! Everything is huge, and most of it goes in the mouth.' },
  { name: 'Kid', icon: '🎒', from: 5, to: 12, beats: 7, scale: 0.86, speed: 5.4, season: 'summer', intro: 'Big enough for school, puddles and terrible ideas.' },
  { name: 'Teenager', icon: '🎧', from: 13, to: 19, beats: 6, scale: 1.08, speed: 6, season: 'summer', intro: 'Taller, louder, and always hungry.' },
  { name: 'Young grown-up', icon: '🚀', from: 20, to: 34, beats: 7, scale: 1.2, speed: 6.2, season: 'spring', intro: 'Nobody says when bedtime is any more. Time to find out who to be.' },
  { name: 'Grown-up', icon: '☕', from: 35, to: 59, beats: 6, scale: 1.22, speed: 5.8, season: 'autumn', intro: 'Back noises have started. So have the really big dreams.' },
  { name: 'Wise one', icon: '🌟', from: 60, to: 90, beats: 5, scale: 1.12, speed: 4.6, season: 'winter', intro: 'Silver hair, a thousand stories, and still up for one more adventure.' },
];

// ---------- choices ----------

export interface Out { e: string; out: string; fx: string }
export interface Opt extends Out {
  t: string;
  /** Flags this choice sets. Some change the town (see EXTRAS in render.ts), some make other things happen later. */
  f?: string;
  /** Needs this much of something, like "s40" or "m50" for coins. */
  need?: string;
  /** Might go wrong. How likely it goes well depends on `stat`. */
  risk?: { stat: Stat; hard: number } & { lose: Out & { f?: string } };
  /** Special things: pet:dog, ride:bike, job:chef, partner:robin, kids:2, hat:crown, pals:pip+2. Space between them. */
  do?: string;
}
export interface Ev {
  id: string; stage: number; at: string; who?: string; title: string; text: string; opts: Opt[];
  /** Always happens in its stage. */
  must?: boolean;
  /** Only when these flags are all set ("!flag" for not set). Things that follow from an earlier choice come up first. */
  if?: string;
  night?: boolean;
}
const o = (t: string, e: string, out: string, fx: string, x: Partial<Opt> = {}): Opt => ({ t, e, out, fx, ...x });

export const EVENTS: Ev[] = [
  // ---------- baby ----------
  { id: 'word', stage: 0, at: 'living', who: 'mom', must: true, title: 'First word', text: 'Everybody is staring. {n} opens their mouth. This is it, the very first word...', opts: [
    o('“Mama!”', 'h+6 k+6', 'Mom cries for two hours. Happy tears. Mostly.', 'cheer 💖💕'),
    o('“Banana.”', 'h+8 s+2', 'Not even a banana in the room. Grandma writes it in the family book anyway.', 'cheer 🍌🍌', { f: 'banana' }),
    o('“Actually...”', 's+12', 'A baby who says “actually”. Everyone is a little bit scared.', 'think 🧠❗', { f: 'actually' }),
    o('A HUGE burp', 'h+10 b+3', 'It rattles the windows. Dad claps like it is a concert.', 'boom 💨😂'),
  ] },
  { id: 'steps', stage: 0, at: 'yard', who: 'dad', title: 'First steps', text: 'Dad holds out his arms on the grass. {n} wobbles. Which way?', opts: [
    o('Walk to Dad', 'k+6 h+5', 'Three steps and a hug. Dad tells everyone it was ten.', 'cheer 👣💖'),
    o('Run the other way!', 'b+10 h+4', '{n} is gone. Dad has not run this fast since school.', 'dash 💨👣'),
    o('Chase the butterfly', 'h+8 s+3', 'The butterfly wins. But walking has been invented.', 'spin 🦋🦋'),
    o('Sit back down. Not today.', 's+5 h+3', 'Why walk when people carry you? Genius, honestly.', 'sit 😌'),
  ] },
  { id: 'toy', stage: 0, at: 'bed', must: true, title: 'The favorite toy', text: 'Four toys on the rug, only one mouth. Which one will {n} never let go of?', opts: [
    o('A wooden rocket', 's+5 b+5', '{n} chews the pointy end and looks at the ceiling. Dreaming already.', 'cheer 🚀✨', { f: 'loverocket' }),
    o('A floppy dinosaur', 'b+5 h+5', 'ROAR. That was the baby, not the dinosaur.', 'cheer 🦖🦕', { f: 'lovedino' }),
    o('A tiny drum', 'h+8', 'BONK BONK BONK BONK. The grown-ups buy earplugs.', 'dance 🥁🎵', { f: 'lovemusic' }),
    o('A whisk. From the kitchen.', 'k+5 s+5', 'Not a toy. Try telling {n} that.', 'spin 🍳🥄', { f: 'lovecook' }),
  ] },
  { id: 'peas', stage: 0, at: 'kitchen', who: 'dad', title: 'The peas', text: 'Here comes the spoon airplane, full of mushy green peas. NYEEEOWM...', opts: [
    o('Eat them all', 's+4 k+4', 'Dad checks under the chair. No peas. He is amazed.', 'cheer 🟢💚'),
    o('Launch them at the ceiling', 'h+10 b+3', 'One pea is still up there. It will always be up there.', 'boom 🟢🟢💥', { f: 'peaceiling' }),
    o('Feed them to the plant', 's+6', 'The plant has never looked better. Nobody works it out.', 'think 🌱🤫'),
  ] },
  { id: 'crayon', stage: 0, at: 'living', title: 'The big white wall', text: 'One purple crayon. One clean, white, empty wall. Nobody looking.', opts: [
    o('Draw a masterpiece', 'h+10 s+3', 'It is either a horse or Grandma. Mom puts a frame around it.', 'spin 🖍️🎨', { f: 'artist' }),
    o('Eat the crayon', 'b+5', 'Purple for two whole days.', 'flop 🖍️🤢'),
    o('Give the crayon to Mom', 'k+8', 'Mom cannot believe how good this baby is. (It was the last crayon.)', 'cheer 💛🖍️'),
  ] },
  { id: 'duckbaby', stage: 0, at: 'pond', who: 'gran', title: 'Duck!', text: 'Grandma Dot brings {n} to the pond. A very round duck walks right up and stares.', opts: [
    o('Share your cracker', 'k+10 h+3', 'The duck tells its friends. {n} is now famous with ducks.', 'cheer 🦆🦆🍞', { f: 'duckfriend' }),
    o('Quack at it', 'h+8', 'The duck quacks back. They talk for ten minutes. Grandma films it all.', 'cheer 🦆💬'),
    o('Try to ride it', 'b+10', 'It works for one whole second.', 'splash 🦆💦'),
  ] },
  { id: 'nap', stage: 0, at: 'park', who: 'mom', title: 'Nap time (it says here)', text: 'Mom says nap. The park says party. What does {n} say?', opts: [
    o('Nap like a rock', 's+4 h+4', 'Out cold in four seconds. A new record.', 'sleep 💤💤'),
    o('Scream like a kettle', 'b+6', 'Birds leave. A dog three streets away joins in.', 'boom 📢😭'),
    o('Pretend to sleep, then crawl off', 's+8 b+3', 'Found an hour later, asleep for real, in the flowers.', 'dash 🌸🤫'),
  ] },

  // ---------- kid ----------
  { id: 'pet', stage: 1, at: 'shop', who: 'penny', must: true, title: 'You can pick ONE', text: 'Mr. Penny has a box with air holes. “They all need a home,” he says. “But your mom said one.”', opts: [
    o('The scruffy dog', 'h+10 k+5', 'He licks {n} so hard that a shoe comes off. Best friends forever.', 'cheer 🐶💖', { f: 'pet', do: 'pet:dog' }),
    o('The grumpy cat', 'h+6 s+6', 'The cat allows it. The cat is now in charge of the house.', 'cheer 🐱💖', { f: 'pet', do: 'pet:cat' }),
    o('The big frog', 'h+8 b+6', 'He is called Sir Hops-a-Lot and he is very wet.', 'cheer 🐸💚', { f: 'pet', do: 'pet:frog' }),
    o('“What’s in the OTHER box?”', 'b+8 h+6', 'It is a chicken. In sunglasses. No more questions.', 'spin 🐔😎', { f: 'pet', do: 'pet:chicken' }),
  ] },
  { id: 'school1', stage: 1, at: 'school', who: 'quill', must: true, title: 'First day of school', text: 'So many kids. Ms. Quill smiles. There is one empty seat next to each of these people. Where does {n} sit?', opts: [
    o('Next to Pip, who is building a robot out of pencils', 's+8 h+4', 'It already has legs. Pip needed someone to hold the glue.', 'cheer ✏️🤖', { f: 'bfpip', do: 'pals:pip+3' }),
    o('Next to Zuzu, who is standing on the chair', 'b+8 h+4', 'Zuzu is the captain. {n} is now first mate. The chair is a ship.', 'cheer 🏴‍☠️⚓', { f: 'bfzuzu', do: 'pals:zuzu+3' }),
    o('Next to Rex, who is all alone', 'k+12', 'Rex says nothing all day. Then he hands over half a cookie.', 'cheer 🍪💛', { f: 'bfrex', do: 'pals:rex+3' }),
    o('In Ms. Quill’s big chair', 'b+6 h+6 s-2', '{n} teaches the class about lizards. It goes really well.', 'dance 👑🦎', { do: 'pals:quill+2' }),
  ] },
  { id: 'sapling', stage: 1, at: 'yard', who: 'gran', title: 'A tiny seed', text: 'Grandma Dot has one seed. “Plant it now,” she says, “and it grows as old as you do.”', opts: [
    o('An apple tree', 'k+6 h+5', 'It is only a stick. Grandma says to give it time.', 'plant 🌱🍎', { f: 'sapling' }),
    o('Plant a gumdrop instead', 'h+8 s-1', '“That’s not how it works,” says Grandma. It is exactly how it works.', 'plant 🍬🌱', { f: 'sapling candytree' }),
    o('Eat the seed', 'b+5 h+4', 'A whole night of waiting for branches to grow out of both ears.', 'flop 😱🌳'),
  ] },
  { id: 'treehouse', stage: 1, at: 'yard', who: 'dad', title: 'Dad found some wood', text: 'A big pile of wood, one hammer, a free Saturday and no plan at all.', opts: [
    o('Build a treehouse!', 'h+10 b+4', 'It leans a bit. It is perfect.', 'build 🔨🪵', { f: 'treehouse' }),
    o('Build a trampoline!', 'h+9 b+5', 'How? With wood? Nobody knows. But boy, does it bounce.', 'float 🔨🎈', { f: 'trampoline' }),
    o('Build a lemonade stand', 's+6 m+30', 'Open for five minutes, sold out in six.', 'cheer 🍋🪙', { f: 'lemonade' }),
    o('Build a wooden dinosaur', 's+5 h+7', 'The neighbors have questions.', 'build 🦖🔨', { f: 'wooddino' }),
  ] },
  { id: 'raccoon', stage: 1, at: 'camp', night: true, title: 'Eyes in the bushes', text: 'Camping night! Something rustles. Two shiny eyes. It is a raccoon, and it wants the sandwich.', opts: [
    o('Share the sandwich', 'k+10', 'It bows. A real bow! You feel like this will matter later.', 'cheer 🦝🥪', { f: 'raccoon' }),
    o('Have a staring contest', 'b+10', '{n} wins after nine minutes. The raccoon respects that.', 'think 👀🦝'),
    o('Tell it a joke', 'h+9', '“Why did the raccoon cross the road? To raid the other bin.” It laughs. Probably.', 'cheer 🦝😂'),
    o('RUN', 'h+3 b-2', 'The sandwich is gone. So is one sock. Nobody knows how.', 'dash 🧦💨'),
  ] },
  { id: 'bully', stage: 1, at: 'playground', who: 'rex', title: 'King of the slide', text: 'Rex sits at the top of the slide with his arms crossed. “MY slide,” he says. The little ones look sad.', opts: [
    o('Ask Rex if he wants to play', 'k+12', 'He goes pink. “Nobody ever asked,” he says. Best game of tag all year.', 'cheer 💛🛝', { f: 'rexnice', do: 'pals:rex+2' }),
    o('Go up the slide the wrong way', 'b+10 h+3', 'Squeaky shoes, huge crowd, total victory.', 'dash 🛝👟', { do: 'pals:zuzu+1' }),
    o('“It’s closed. For slide washing.”', 's+10', 'Rex helps wash it. Then everyone slides. It is very, very fast now.', 'splash 🧼🛝'),
    o('Make a better slide out of a box', 'h+8 s+4', 'Down the hill in a cardboard box! Rex asks for a turn.', 'dash 📦💨', { do: 'pals:rex+1' }),
  ] },
  { id: 'spell', stage: 1, at: 'school', who: 'quill', title: 'The spelling contest', text: 'Final round. Lights. Silence. “Your word is... RHINOCEROS.”', opts: [
    o('Spell it, nice and slow', 's+12 h+5', 'R-H-I-N-O-C-E-R-O-S. The whole room stands up.', 'cheer 🏆🦏', { f: 'speller', risk: { stat: 's', hard: 24, lose: { e: 's+4 h-2', out: 'R-Y-N-O. So close. A real rhinoceros would have been proud.', fx: 'flop 🦏💧' } } }),
    o('Act out a rhinoceros', 'h+10 b+5', 'Wrong answer. Best answer. Even the judge claps.', 'dash 🦏💥'),
    o('Whisper it to scared Pip', 'k+12', 'Pip wins, then breaks the medal in two and gives {n} half.', 'cheer 🏅💛', { do: 'pals:pip+2' }),
  ] },
  { id: 'snowday', stage: 1, at: 'hill', who: 'zuzu', title: 'The biggest hill', text: 'Zuzu found a bathtub. An actual bathtub. At the top of the actual hill.', opts: [
    o('Get in the bathtub', 'b+12 h+6', 'It goes SO fast that the shampoo catches up later.', 'dash 🛁💨', { f: 'bathtub', do: 'pals:zuzu+2', risk: { stat: 'b', hard: 20, lose: { e: 'b+6 h+2', out: 'The bathtub goes left. {n} goes right. Zuzu gives it ten out of ten.', fx: 'boom 🛁💥' } } }),
    o('Count to three and push Zuzu', 'h+7 b+3', '“THREE!” Zuzu screams all the way down, and then all the way back up for another go.', 'cheer 🛁😆', { do: 'pals:zuzu+2' }),
    o('Work out the speed first', 's+10', '{n} draws a chart. The chart says “very”.', 'think 📐🛁'),
    o('Fill it with bubbles', 'h+9 k+3', 'Bath time with a view. The best bath ever taken.', 'spin 🫧🫧', { do: 'pals:zuzu+1' }),
  ] },
  { id: 'ghost', stage: 1, at: 'bed', night: true, title: 'You can see me, can’t you?', text: '{n} sits up in bed and looks right at the little floating star. Right at YOU. “Are you my friend?”', opts: [
    o('Twinkle: yes', 'h+10 k+4', '“I knew it.” {n} waves goodnight to you every night after that.', 'float ⭐✨', { f: 'seesstar' }),
    o('Do a silly loop', 'h+12', '{n} laughs so loud that Dad comes to check.', 'spin ⭐🌀', { f: 'seesstar' }),
    o('Point at the homework', 's+10', '“You’re worse than Mom.” But the homework gets done.', 'think 📚⭐', { f: 'seesstar' }),
    o('Hide behind the lamp', 'b+5 s+3', '{n} will look for you for the rest of their life.', 'think 👀💡'),
  ] },
  { id: 'cookie', stage: 1, at: 'kitchen', who: 'mom', title: 'Who took the last cookie?', text: 'Mom is holding an empty jar. {n} is covered in crumbs. This does not look good.', opts: [
    o('Tell the truth', 'k+8 b+4', '“Thank you for telling me.” Then she takes one out of the SECRET jar.', 'cheer 🍪💛'),
    o('Blame the pet', 'h+4 k-4', '{pet} looks at {n}. {pet} will remember this.', 'think 🍪🐾', { f: 'petgrudge' }),
    o('“What cookie?” (eat the crumbs)', 'h+6 b+3', 'The evidence is gone. Mom is laughing too hard to be cross.', 'cheer 🍪😋'),
    o('Bake new ones together', 'k+6 s+5 h+4', 'A bit burnt, a lot of chocolate. They make them every Sunday from now on.', 'cheer 🍪🔥', { f: 'baker' }),
  ] },
  { id: 'dig', stage: 1, at: 'beach', who: 'zuzu', title: 'X marks the spot', text: 'A soggy map washed up on the beach. There is an X. Zuzu already has two shovels.', opts: [
    o('Dig all day', 'b+6 m+60 h+6', 'CLONK. A chest full of real old coins! Zuzu faints for a second.', 'build 🏴‍☠️🪙', { f: 'treasure', do: 'pals:zuzu+1' }),
    o('Build a giant sandcastle on it', 'h+10', 'Four towers and a moat. A crab moves in and pays no rent.', 'build 🏰🦀', { f: 'sandcastle' }),
    o('Give the map to Rex', 'k+10', 'Rex finds it and shares it with the whole class. Pizza for everyone!', 'cheer 🗺️🍕', { do: 'pals:rex+2' }),
  ] },
  { id: 'cow', stage: 1, at: 'farm', who: 'hay', title: 'Moo-ving day', text: 'Farmer Hay’s cow Beatrice will not move. She is standing on the farmer’s hat.', opts: [
    o('Sing to Beatrice', 'h+8 k+5', 'She sways. She hums. She steps off. She wants another song.', 'dance 🐄🎵'),
    o('Push!', 'b+6', 'Nothing. Then Beatrice sits down. On {n}.', 'flop 🐄💥'),
    o('Offer a better hat', 's+8 k+3', 'Beatrice now wears the new hat. She looks amazing.', 'cheer 🐄🎩', { f: 'cowhat' }),
  ] },

  // ---------- teen ----------
  { id: 'wheels', stage: 2, at: 'workshop', who: 'nova', must: true, title: 'Wheels!', text: 'Nova wipes her hands on a rag. “You helped me sweep for a month. Pick anything on that wall.”', opts: [
    o('The skateboard', 'b+8 h+5', 'First ride: four meters and a bush. Second ride: legend.', 'dash 🛹🔥', { do: 'ride:board' }),
    o('The red bike', 'h+8', 'Freedom has a bell. DING DING.', 'dash 🚲🔔', { do: 'ride:bike' }),
    o('The rocket scooter', 'b+6 s+5', '“It’s only a LITTLE rocket,” says Nova, taking three steps back.', 'dash 🚀💨', { do: 'ride:rocket' }),
    o('“Can we build one together?”', 's+12 k+3', 'It takes six weeks. It has a cup holder. It goes like the wind.', 'build 🔧🏎️', { do: 'ride:kart pals:nova+3', f: 'builder' }),
  ] },
  { id: 'hobby', stage: 2, at: 'plaza', who: 'crumb', must: true, title: 'What’s your thing?', text: 'Everyone seems to have a thing now. Club day in the plaza, four tables, one name badge.', opts: [
    o('🎸 The band', 'h+8 b+5', 'They are called The Wet Socks. They are loud, and they are ALMOST good.', 'dance 🎸🎶', { f: 'band', do: 'pals:crumb+2' }),
    o('🔬 Science club', 's+12', 'Only two things blow up, and one of them was meant to.', 'boom 🧪💥', { f: 'science', do: 'pals:pip+2' }),
    o('⚽ The team', 'b+8 h+5', 'Goalie on day one. Star player by day fifty.', 'cheer ⚽🏆', { f: 'sport', do: 'pals:rex+1' }),
    o('🎨 Paint club', 'h+6 k+4 s+3', 'The paint goes everywhere. That turns out to be a style.', 'spin 🎨🖌️', { f: 'artist' }),
  ] },
  { id: 'gig', stage: 2, at: 'stage', who: 'crumb', if: 'band', night: true, title: 'The Wet Socks, live!', text: 'The first real show. Two hundred people. The lights go up... and the guitar has no strings.', opts: [
    o('Sing with no music at all', 'b+14 h+6', 'It is so quiet you can hear people get goosebumps. Then: the roar.', 'dance 🎤🎶', { f: 'star' }),
    o('Play the bin lids', 'h+12 s+4', 'CLANG. BASH. Everybody dances. They never buy strings again.', 'dance 🥁🗑️', { f: 'star' }),
    o('Get the crowd to be the band', 'k+10 h+6', 'Left side claps, right side stomps, Grandma does the solo.', 'cheer 👏🎶', { f: 'star' }),
  ] },
  { id: 'lab', stage: 2, at: 'school', who: 'pip', if: 'science', title: 'The thing in the jar', text: 'Pip’s science project is glowing. And bubbling. And it just said “hello”.', opts: [
    o('Say hello back', 'k+8 h+6', 'It is called Gloop. It is very polite. It lives in the pond now.', 'cheer 🟢👋', { f: 'pinkpond gloop' }),
    o('Add more stuff', 'b+8 s+6', 'FWOOMP. No eyebrows until May.', 'boom 🧪🔥'),
    o('Write everything down', 's+14', 'Eleven pages. A real scientist writes back and says “WHAT.”', 'think 📓🧠', { f: 'genius' }),
  ] },
  { id: 'match', stage: 2, at: 'field', who: 'rex', if: 'sport', title: 'The last kick', text: 'One minute left. Tied. The ball rolls to {n}. The whole town stops breathing.', opts: [
    o('Shoot!', 'b+10 h+12', 'Top corner! They carry {n} home. Well, to the pizza place.', 'cheer ⚽🎉', { f: 'champion', risk: { stat: 'b', hard: 30, lose: { e: 'b+8 k+2', out: 'It hits a pigeon. The pigeon is fine. The pigeon is now the team mascot.', fx: 'flop ⚽🐦' } } }),
    o('Pass to Rex', 'k+12 h+6', 'Rex scores! He points at {n} and yells “THAT’S MY FRIEND!”', 'cheer ⚽💛', { f: 'champion', do: 'pals:rex+3' }),
    o('Balance it on your nose', 'h+10', 'Time runs out. Nobody minds. It is still up there.', 'spin ⚽👃'),
  ] },
  { id: 'dance', stage: 2, at: 'school', who: 'quill', night: true, title: 'The school dance', text: 'Shiny lights. Everyone stands by the wall. Someone has to go first.', opts: [
    o('Do the Sprinkler', 'h+12 b+6', 'By the end of the song it is the only dance anyone does.', 'dance 🕺💃'),
    o('Ask the kid who is all alone', 'k+12 h+4', 'They are a FANTASTIC dancer. Who knew?', 'dance 💛🎶'),
    o('Be the DJ', 's+6 h+8', 'Polka, then rap, then whale sounds. It works. It all works.', 'dance 🎧🐋', { do: 'pals:crumb+1' }),
    o('Guard the snack table', 'h+6', 'Eleven mini pizzas. Worth it.', 'cheer 🍕🍕'),
  ] },
  { id: 'exam', stage: 2, at: 'library', who: 'quill', must: true, title: 'The Big Exam', text: 'Tomorrow is the test that everybody talks about. Tonight there are books, and there is a party next door.', opts: [
    o('Study all night', 's+14 h-3', '{n} knows everything. {n} also puts their shoes on the wrong feet.', 'think 📚☕', { f: 'topgrade' }),
    o('Party! It’ll be fine!', 'h+12 b+4', 'Best night ever. The test asks about trees. {n} draws a nice one.', 'dance 🎉🎈', { risk: { stat: 's', hard: 40, lose: { e: 'h+6 s-3', out: 'Best night ever, worst morning ever. {n} spells their own name wrong.', fx: 'flop 😵📄' } } }),
    o('Study WITH everyone', 's+8 k+8', 'Forty kids, nine pizzas, one library. Everybody passes.', 'cheer 📚🍕', { f: 'topgrade', do: 'pals:pip+1 pals:zuzu+1 pals:rex+1' }),
    o('Sleep. Just sleep.', 's+6 h+5', 'Turns out a brain works much better switched on.', 'sleep 💤🧠'),
  ] },
  { id: 'hair', stage: 2, at: 'bath', title: 'The haircut', text: 'Scissors. A mirror. A video that says “it’s easy!” It is eleven at night.', opts: [
    o('Go spiky', 'b+7 h+5', 'It could pop a balloon. It HAS popped a balloon.', 'spin ✂️⚡', { do: 'hair:spiky' }),
    o('Dye it bright pink', 'h+9 b+4', 'And the sink. And the towel. And a bit of {pet}.', 'spin 💗🎨', { do: 'haircolor:#ff7eb6' }),
    o('Grow it really big', 'h+7 k+2', 'A bird looks at it, thinking about moving in.', 'spin 🐦🌀', { do: 'hair:afro' }),
    o('Put the scissors DOWN', 's+8', 'The smartest thing {n} has ever done at eleven at night.', 'think ✂️🚫'),
  ] },
  { id: 'jobteen', stage: 2, at: 'cafe', who: 'olio', title: 'Help wanted', text: 'Chef Olio needs a hand on Saturdays. “You drop it, you eat it,” he says.', opts: [
    o('Ice cream scooper', 'h+8 m+60', 'One for the customer, one for {n}. That’s just math.', 'cheer 🍦🍦', { do: 'pals:olio+2' }),
    o('Invent a new sandwich', 's+6 m+40 h+4', 'The Banana Thunder. People cross the town for it.', 'cheer 🥪⚡', { f: 'cook', do: 'pals:olio+2' }),
    o('Singing waiter', 'b+8 m+70', '“HEEERE’S YOUR SOOOUP.” Tips are huge.', 'dance 🎵🍜', { do: 'pals:olio+1' }),
  ] },
  { id: 'mural', stage: 2, at: 'shop', who: 'penny', if: 'artist', title: 'A very boring wall', text: 'The side of the shop is gray. Mr. Penny sighs at it every morning. {n} has forty cans of paint.', opts: [
    o('Paint a giant rainbow whale', 'h+12 b+4', 'People come from other towns just to stand next to it.', 'spin 🐋🌈', { f: 'mural' }),
    o('Paint everybody in town', 'k+12 h+5', 'Even the ducks. Mr. Penny finds himself and has to sit down.', 'cheer 🖌️💛', { f: 'mural', do: 'pals:penny+3' }),
    o('Paint a door that isn’t there', 's+8 h+7', 'Three people have walked into it. So far.', 'think 🚪😵', { f: 'mural' }),
  ] },
  { id: 'dare', stage: 2, at: 'pier', who: 'zuzu', title: 'The high jump', text: '“Bet you won’t jump off the end,” says Zuzu, already wearing goggles.', opts: [
    o('CANNONBALL', 'b+12 h+6', 'The splash gets a seagull.', 'splash 💦💥', { do: 'pals:zuzu+2' }),
    o('Hold hands and jump together', 'k+8 h+8', 'On three. They go on two. They always go on two.', 'splash 💛💦', { do: 'pals:zuzu+3' }),
    o('“No thanks.” And mean it', 's+6 b+6', '“Respect,” says Zuzu. Saying no is brave too.', 'cheer 🙅✨', { do: 'pals:zuzu+1' }),
  ] },
  { id: 'racback', stage: 2, at: 'park', if: 'raccoon', title: 'The raccoon remembers', text: 'Fourteen raccoons walk out of the bushes in a line. The one in front bows. You know that bow.', opts: [
    o('Bow back', 'k+8 h+8', 'They give {n} a tiny crown made of bottle caps. An honor.', 'cheer 🦝👑', { f: 'raccoonking', do: 'hat:crown' }),
    o('Ask them to clean up the park', 'k+10 s+5', 'By morning the park SPARKLES. The mayor blames elves.', 'spin 🦝✨', { f: 'raccoongang' }),
    o('Teach them to dance', 'h+14', 'Fourteen raccoons. One conga line. No proof.', 'dance 🦝🎶', { f: 'raccoongang' }),
  ] },
  { id: 'stars', stage: 2, at: 'hill', night: true, title: 'So many stars', text: 'On top of the hill at midnight, {n} looks up and says it out loud for the first time: “When I grow up, I want to...”', opts: [
    o('“...go up there.”', 'b+8 s+6', 'One star blinks. (That was you.)', 'float 🚀⭐', { f: 'dreamspace' }),
    o('“...make people happy.”', 'k+10 h+5', 'That one is hard to do. It is also the best one.', 'cheer 💛⭐', { f: 'dreamkind' }),
    o('“...be really, REALLY famous.”', 'b+6 h+8', '{n} practices signing a leaf.', 'dance 🌟📸', { f: 'dreamfame' }),
    o('“...have no idea, and that’s fine.”', 'h+10 s+3', 'The stars don’t know what they’re doing either.', 'sit ⭐😌'),
  ] },

  // ---------- young grown-up ----------
  { id: 'job', stage: 3, at: 'townhall', who: 'plum', must: true, title: 'What do you want to be?', text: 'Mayor Plum has a whole board of jobs. “Pick one! You can always change it later. I used to be a clown.”', opts: [
    o('🚀 Astronaut', 'b+10 m+80', 'The suit is a bit big. The dream isn’t.', 'float 🚀🌙', { need: 's40', do: 'job:astronaut' }),
    o('🍳 Chef', 'h+6 k+5 m+60', 'Chef Olio cries into the soup. The soup is better for it.', 'cheer 🍳🍝', { do: 'job:chef' }),
    o('🩺 Animal doctor', 'k+12 m+60', 'First patient: a goose with opinions.', 'cheer 🐾💊', { do: 'job:vet' }),
    o('❓ Show me the other board', 's+3 h+3', '“Ah,” says the mayor, turning it round. “The FUN board.”', 'think 🔄❗', { f: 'board2' }),
  ] },
  { id: 'job2', stage: 3, at: 'townhall', who: 'plum', if: 'board2', must: true, title: 'The FUN board', text: '“Nobody ever asks for this side,” says Mayor Plum. She looks delighted.', opts: [
    o('🎸 Rock star', 'h+10 b+6 m+90', 'Day one: a tour bus. Day two: the bus is lost.', 'dance 🎸🔥', { do: 'job:rockstar' }),
    o('🔧 Inventor', 's+12 m+50', 'First invention: toast that butters itself. Nobody sleeps that night.', 'boom 🔧💡', { do: 'job:inventor' }),
    o('🕵️ Detective', 's+8 b+6 m+60', 'The case of the missing left shoes. It was the raccoons.', 'think 🔍👟', { do: 'job:detective' }),
    o('🐝 Bee keeper', 'k+8 h+8 m+40', 'Forty thousand new coworkers. They all brought honey.', 'spin 🐝🍯', { do: 'job:bees' }),
  ] },
  { id: 'house', stage: 3, at: 'yard', must: true, title: 'A place of your own', text: 'Mom and Dad are moving to the beach. “The house is yours now,” says Mom. “Do whatever you like with it.”', opts: [
    o('Paint it sunny yellow', 'h+8', 'It looks like the inside of a lemon. A happy lemon.', 'spin 💛🖌️', { f: 'house-yellow' }),
    o('Paint it rainbow. All of it.', 'h+10 b+4', 'Planes use it to find their way.', 'spin 🌈🌈', { f: 'house-rainbow' }),
    o('Turn it into a castle', 'b+8 m-20', 'Flags, towers, and a very, very small moat.', 'build 🏰🚩', { f: 'house-castle' }),
    o('Cover it in flowers', 'k+8 h+5', 'The bees hold a meeting about it. They approve.', 'plant 🌸🐝', { f: 'house-garden' }),
  ] },
  { id: 'love', stage: 3, at: 'cafe', who: 'robin', must: true, title: 'Oops, wrong cup', text: 'Somebody just grabbed {n}’s hot chocolate by mistake. It is Robin, the kite maker, with foam on their nose.', opts: [
    o('“Keep it. Nice nose.”', 'h+10 k+4', 'They laugh. They talk until the cafe closes. Then they talk outside.', 'cheer ☕💕', { f: 'date', do: 'pals:robin+3' }),
    o('Put foam on your own nose', 'h+12 b+4', 'Two foam noses. Chef Olio takes a photo and hangs it up.', 'cheer ☕😆', { f: 'date', do: 'pals:robin+3' }),
    o('Make a new friend', 'k+8 h+5', 'Robin teaches {n} to fly kites. A forever friend, and that is plenty.', 'float 🪁💛', { f: 'single', do: 'pals:robin+3' }),
    o('Grab THEIR cup and run', 'b+8 h+4', 'It was cold tea. A terrible crime with a terrible prize.', 'dash ☕💨', { f: 'single' }),
  ] },
  { id: 'propose', stage: 3, at: 'hill', who: 'robin', if: 'date', night: true, title: 'The question', text: 'The hill. The sunset is gone, the stars are out. {n} and Robin share a blanket, and there is something in {n}’s pocket.', opts: [
    o('Ask with a kite: MARRY ME?', 'h+14 b+5', 'The kite says MARRY MEAT. Robin says yes anyway.', 'float 🪁💍', { f: 'married', do: 'partner:robin' }),
    o('Just ask. Heart going boom.', 'b+10 h+10', '“I was about to ask YOU,” says Robin, holding up another ring.', 'cheer 💍💖', { f: 'married', do: 'partner:robin' }),
    o('Hide the ring in a cupcake', 'h+8', 'Robin eats it. Two days later: yes!', 'flop 🧁💍', { f: 'married', do: 'partner:robin' }),
    o('It’s not a ring. It’s a snack.', 'h+8 k+3', 'Best friends, snacks and stars. No wedding needed.', 'cheer 🥨⭐', { f: 'single' }),
  ] },
  { id: 'moon', stage: 3, at: 'rocket', who: 'nova', if: 'job-astronaut', title: 'Ten, nine, eight...', text: 'The real rocket. The real countdown. Nova’s voice in the helmet: “One seat left for luggage. What are you bringing?”', opts: [
    o('{pet}, in a tiny helmet', 'h+12 k+6', 'First {petkind} on the moon! One small hop.', 'float 🚀🌙', { f: 'moonflag' }),
    o('A flag with your town on it', 'b+12', 'If you squint at the moon, you can see it. Everyone squints.', 'float 🚩🌙', { f: 'moonflag' }),
    o('A sandwich', 's+4 h+8', 'It floats away. Somewhere out there is a very lucky alien.', 'float 🥪👽', { f: 'moonflag aliensandwich' }),
  ] },
  { id: 'bigshow', stage: 3, at: 'stage', who: 'crumb', if: 'job-rockstar', night: true, title: 'Sold out!', text: 'Ten thousand people are shouting {n}’s name. DJ Crumb points at a big red button. “Special effects. What kind?”', opts: [
    o('Fireworks', 'h+12 b+5', 'You can see it from the next country.', 'fireworks 🎆🎸', { f: 'star' }),
    o('Ten thousand bouncy balls', 'h+14', 'They are still finding them. In trees. In soup.', 'boom 🔴🔵🟡', { f: 'star' }),
    o('Turn it all off and sing', 'k+10 b+6', 'Ten thousand phones light up like stars.', 'dance 🎤✨', { f: 'star' }),
  ] },
  { id: 'restaurant', stage: 3, at: 'cafe', who: 'olio', if: 'job-chef', title: 'The food critic', text: 'She has never smiled. Not once. She is at table four, and the oven just stopped working.', opts: [
    o('Serve the Sunday cookies', 'k+8 h+12', 'One bite. Her mouth goes up at the corners. Doctors are called.', 'cheer 🍪😄', { f: 'famouschef' }),
    o('Cook it on the campfire', 'b+12 h+4', 'Smoky! Bold! There is a leaf in it! Five stars!', 'boom 🔥⭐', { f: 'famouschef', risk: { stat: 'b', hard: 40, lose: { e: 'b+6 h+2', out: 'It’s charcoal. She asks for the recipe to draw with.', fx: 'boom 🔥💨' } } }),
    o('Tell her a joke instead', 'h+10', '“What cheese isn’t yours? Nacho cheese.” She laughs so hard she forgets to eat.', 'cheer 😂🧀', { f: 'famouschef' }),
  ] },
  { id: 'vetcase', stage: 3, at: 'farm', who: 'hay', if: 'job-vet', title: 'Beatrice is glowing', text: '“She ate something in the field,” says Farmer Hay. The cow is bright green, and floating a little.', opts: [
    o('Tie a string to her', 's+8 h+8', 'World’s first cow balloon. The kids line up around the barn.', 'float 🐄🎈', { f: 'cropcircle' }),
    o('Feed her ginger tea', 'k+10 s+4', 'One giant burp, and she comes gently down.', 'boom 🐄💨'),
    o('Ask Beatrice what happened', 'k+8 b+4', '“Moo,” she says, and looks up at the sky. Hmm. HMM.', 'think 🐄👽', { f: 'cropcircle' }),
  ] },
  { id: 'invent', stage: 3, at: 'workshop', who: 'nova', if: 'job-inventor', title: 'It’s ALIVE', text: 'Six months, nine explosions, and there it stands: a robot. It blinks. “WHAT IS MY PURPOSE?”', opts: [
    o('“To be my friend.”', 'k+12 h+6', '“OH,” it says. “THAT IS A GOOD ONE.” It follows {n} everywhere now.', 'cheer 🤖💛', { f: 'robot' }),
    o('“To make pancakes.”', 'h+10', 'Nine hundred pancakes later, {n} finds the off switch.', 'spin 🥞🥞', { f: 'robot' }),
    o('“Good question. What’s MINE?”', 's+12', 'They talk until sunrise. The robot decides to be a poet.', 'think 🤖💭', { f: 'robot' }),
  ] },
  { id: 'case', stage: 3, at: 'library', who: 'plum', if: 'job-detective', night: true, title: 'The midnight library', text: 'Every night, one book moves by itself. Tonight {n} hides behind the shelf with a flashlight...', opts: [
    o('Switch the light on', 'b+10 s+5', 'It’s Mayor Plum! She can’t sleep without a bedtime story.', 'think 🔦📖', { do: 'pals:plum+3' }),
    o('Follow the footprints', 's+12', 'Tiny feet. Jam on them. It is a hedgehog, and it is on chapter nine.', 'think 👣🦔'),
    o('Read out loud and wait', 'k+12', 'By page three, two hedgehogs, one mayor and a duck are listening.', 'cheer 📖💛', { do: 'pals:plum+2' }),
  ] },
  { id: 'swarm', stage: 3, at: 'park', who: 'plum', if: 'job-bees', title: 'The Queen has moved', text: 'Forty thousand bees have moved out of the hive... and onto Mayor Plum’s hat. “Don’t panic,” whispers the mayor.', opts: [
    o('Do the bee waggle dance', 'h+12 b+6', 'The bees get it at once: “This way! Snacks!”', 'dance 🐝🍯', { do: 'pals:plum+2' }),
    o('Offer them a nicer hat', 's+10 h+4', 'It’s a flowerpot. They love it. So does the mayor.', 'spin 🐝🎩', { do: 'pals:plum+2' }),
    o('Wear them as a beard', 'b+14', 'The bravest photo ever taken.', 'spin 🐝😎'),
  ] },
  { id: 'race', stage: 3, at: 'hill', who: 'zuzu', title: 'The Cheese Race', text: 'Once a year a huge wheel of cheese rolls down the hill, and everybody chases it. Nobody remembers why.', opts: [
    o('Chase that cheese!', 'b+10 h+8', 'Caught it! {n} gets a trophy. It is also cheese.', 'dash 🧀🏆', { f: 'cheese', risk: { stat: 'b', hard: 42, lose: { e: 'b+6 h+4', out: 'Fell over twice, rolled the rest. Technically faster than the cheese.', fx: 'boom 🧀💫' } } }),
    o('Wait at the bottom with crackers', 's+12 h+6', 'The cheese arrives right on time. Lunch is served.', 'cheer 🧀😋', { f: 'cheese' }),
    o('Help up everyone who falls', 'k+14', 'Twenty-six people, nine wigs and a dog. All fine.', 'cheer 💛🩹'),
  ] },
  { id: 'storm', stage: 3, at: 'pier', who: 'sandy', night: true, title: 'A light in the storm', text: 'Big waves. A little boat, far out, blinking a light. Sandy the lifeguard only has one other paddle.', opts: [
    o('Grab the paddle', 'b+14 k+6', 'An hour of waves taller than houses. Everybody gets home. Everybody.', 'splash 🌊🚣', { f: 'hero', need: 'b35' }),
    o('Light every lamp in town', 's+8 k+8', 'House after house blinks on. The boat steers home by it.', 'cheer 💡🏠', { f: 'hero lighthouse' }),
    o('Sing to guide them in', 'h+6 k+8', 'The sailors say they heard the worst singing ever, and rowed straight to it.', 'cheer 🎵🌊', { f: 'hero' }),
  ] },

  // ---------- grown-up ----------
  { id: 'family', stage: 4, at: 'living', must: true, title: 'A quiet house', text: 'The house is very quiet. Almost too quiet. {n} looks at the empty room upstairs, which doesn’t exist, and thinks.', opts: [
    o('One kid', 'h+10 k+6', 'Tiny hands, giant voice. They look right at your star and wave.', 'cheer 👶💖', { do: 'kids:1', f: 'kids' }),
    o('Two kids', 'h+10 k+8', 'Twins! One is asleep. It is never the same one.', 'cheer 👶👶', { do: 'kids:2', f: 'kids' }),
    o('THREE kids', 'h+8 k+10 b+5', 'The house will never be quiet again. Ever. EVER.', 'boom 👶👶👶', { do: 'kids:3', f: 'kids' }),
    o('Fill it with animals', 'h+12 k+5', 'Four cats, a goat, and an owl that knows too much.', 'cheer 🐱🐐🦉', { f: 'animals' }),
  ] },
  { id: 'dream', stage: 4, at: 'plaza', who: 'plum', must: true, title: 'One big wish for the town', text: 'Mayor Plum is retiring. “You’ve done so much for this place,” she says. “Pick one thing. Anything. We’ll build it.”', opts: [
    o('A fountain of hot chocolate', 'h+12', 'The line goes round the plaza twice. Bring your own cup.', 'fireworks 🍫☕', { f: 'chocofountain' }),
    o('A slide from the town hall roof', 'h+10 b+6', 'Meetings now end with “WHEEEEE”.', 'dash 🛝🎉', { f: 'hallslide' }),
    o('A light for lost boats', 'k+14', 'Nobody has been lost at sea since.', 'fireworks 💡🌊', { f: 'lighthouse' }),
    o('A statue of... Beatrice the cow', 'h+10 k+5', 'The mayor blinks. “Honestly? Yes.”', 'fireworks 🐄🗿', { f: 'cowstatue' }),
  ] },
  { id: 'pumpkin', stage: 4, at: 'farm', who: 'hay', title: 'The Giant Pumpkin Contest', text: 'The contest is on Sunday. {n}’s pumpkin is the size of a pea.', opts: [
    o('Read to it every night', 'k+8 h+6', 'It turns out pumpkins love pirate stories. It is now the size of a van.', 'grow 🎃📖', { f: 'pumpkin' }),
    o('Use Nova’s Mystery Juice', 's+6 b+6', 'They need a crane. And a bigger field. And a new contest.', 'grow 🎃💥', { f: 'pumpkin' }),
    o('Paint a basketball orange', 'h+10', 'The judge bounces it. The judge says nothing. Second place!', 'spin 🏀🎃'),
  ] },
  { id: 'ufo', stage: 4, at: 'farm', who: 'hay', if: 'cropcircle', night: true, title: 'They’re back for Beatrice', text: 'A spinning light over the field. A door opens. A small green someone points at the cow, then at {n}.', opts: [
    o('“You can’t have her. Want a cookie?”', 'k+12 b+8', 'They take the cookies, and leave a cow-sized crown.', 'ufo 👽🍪', { f: 'alienpals' }),
    o('Go for a ride', 'b+14 h+6', 'Back before breakfast. Saturn is “a bit much”.', 'ufo 🛸🪐', { f: 'alienpals' }),
    o('Moo at them', 'h+12', 'There is a long silence. Then the alien moos back. Peace in our time.', 'ufo 👽🐄', { f: 'alienpals' }),
  ] },
  { id: 'sandwichback', stage: 4, at: 'rocket', who: 'nova', if: 'aliensandwich', night: true, title: 'A letter from space', text: 'Something lands on the rocket pad, smoking. It is the wrapper from {n}’s moon sandwich, with one word on it: MORE.', opts: [
    o('Send a hundred sandwiches', 'k+10 h+8', 'The sky lights up green. That is alien for “yum”.', 'fireworks 🥪👽', { f: 'alienpals' }),
    o('Send the recipe', 's+12', 'They send one back. It needs three moons and a lemon.', 'think 📜👽', { f: 'alienpals' }),
    o('Open a space snack bar', 's+6 m+300 h+4', 'Best customers ever. They tip in tiny stars.', 'fireworks 🪙🛸', { f: 'alienpals rich' }),
  ] },
  { id: 'kidfirst', stage: 4, at: 'school', who: 'quill', if: 'kids', title: 'Now YOU’RE the grown-up', text: 'First day of school again. This time a small hand is holding on to {n}’s finger, and it will not let go.', opts: [
    o('“I was scared too. Look.”', 'k+12 h+5', '{n} shows the tooth mark still on the desk. The little hand lets go.', 'cheer 💛🎒'),
    o('Do a silly walk to the door', 'h+12', 'The whole playground does it now. Ms. Quill does it too.', 'dance 🤪🎒', { do: 'pals:quill+2' }),
    o('Hide in the bushes all day, just in case', 'b+4 h+6', 'Three other parents are already in there.', 'think 🌳👀'),
  ] },
  { id: 'rexhelp', stage: 4, at: 'workshop', who: 'rex', title: 'Rex needs help', text: 'Rex is standing outside with a broken truck and a birthday cake for his little girl, melting.', opts: [
    o('Drive the cake there. FAST.', 'b+8 k+8', 'Three corners on two wheels. Not one candle out of place.', 'dash 🎂💨', { do: 'pals:rex+3' }),
    o('Fix the truck', 's+10 k+5', 'It was a sock in the engine. It’s always a sock.', 'build 🔧🧦', { do: 'pals:rex+2' }),
    o('Bring the party HERE', 'h+12 k+6', 'Forty kids in a garage. The cake is soup. Best birthday ever.', 'dance 🎂🎈', { do: 'pals:rex+3' }),
  ] },
  { id: 'lost', stage: 4, at: 'forest', night: true, title: 'Lost in the woods', text: 'The path is gone. An owl looks at {n}. Then there is a little light between the trees.', opts: [
    o('Follow the light', 'b+10 h+6', 'It’s you! Your star! You lead them all the way home.', 'float ⭐🌲', { f: 'seesstar' }),
    o('Ask the owl', 's+8 h+4', '“Who?” says the owl. “Me,” says {n}. “Who?” This goes on a while.', 'think 🦉❓'),
    o('Stay and sleep under the leaves', 'h+8 b+4', 'Best sleep in twenty years. A deer borrowed the hat.', 'sleep 🍂💤'),
  ] },
  { id: 'dino', stage: 4, at: 'forest', who: 'pip', title: 'Pip found a bone', text: '“It’s big,” says Pip. They dig. “It’s REALLY big.” They dig more. It has teeth.', opts: [
    o('Give it to the library', 'k+10 s+6', 'A whole dinosaur in the reading corner! It’s called Kevin.', 'build 🦖🦴', { f: 'dino', do: 'pals:pip+2' }),
    o('Try to make it dance', 'h+12 s+3', 'Pip’s wires, {n}’s moves. For one minute, Kevin boogies.', 'dance 🦖🎶', { f: 'dino', do: 'pals:pip+2' }),
    o('Bury it again for someone else', 'k+8 h+6', 'With a note: “You’re welcome. P.S. His name is Kevin.”', 'plant 🦴💌', { do: 'pals:pip+1' }),
  ] },
  { id: 'rich', stage: 4, at: 'shop', who: 'penny', title: 'The golden ticket', text: 'Mr. Penny is retiring from the shop. “One ticket left,” he says. “Might be nothing. Might be everything.”', opts: [
    o('Scratch it!', 'h+8 m+500 b+3', 'BELLS! LIGHTS! Mr. Penny throws the whole candy shelf in the air!', 'fireworks 🪙🍬', { f: 'rich', risk: { stat: 'h', hard: 60, lose: { e: 'h+4', out: 'It says “Nice try!” with a smiley face. {n} frames it.', fx: 'flop 🎫😅' } } }),
    o('Give it to the next person', 'k+14', 'It wins. She builds a playground with it, and names the swing after {n}.', 'cheer 🎫💛', { f: 'generous' }),
    o('Buy the whole shop', 's+6 h+6 m-150', '{n} now owns nine hundred lollipops and has no regrets.', 'cheer 🍭🏪', { need: 'm150', f: 'shopowner' }),
  ] },
  { id: 'sing', stage: 4, at: 'stage', who: 'crumb', if: '!band', night: true, title: 'Open mic', text: 'DJ Crumb holds out the microphone. {n} has never, ever done this. The spotlight waits.', opts: [
    o('Sing your heart out', 'b+12 h+8', 'A bit flat, and totally wonderful.', 'dance 🎤💖'),
    o('Tell the story of the ceiling pea', 'h+12', 'People cry laughing. {n} tells it every year from now on.', 'cheer 😂🟢'),
    o('Pull Zuzu up too', 'k+8 h+8', 'It’s a duet! It’s a disaster! It’s the best night of the year!', 'dance 🎤🎤', { do: 'pals:zuzu+2' }),
  ] },

  // ---------- wise one ----------
  { id: 'retire', stage: 5, at: 'townhall', who: 'plum', must: true, title: 'No more Mondays', text: 'A cake, a clock and a big card everybody signed. {n} is done with work! Now what?', opts: [
    o('Learn to surf', 'b+12 h+6', 'Seventy years old, standing up, screaming with joy.', 'splash 🏄🌊', { f: 'surfer' }),
    o('Open a story corner for kids', 'k+14 h+4', 'Same rug, same time, every Tuesday. It’s always full.', 'cheer 📖💛', { f: 'storyteller' }),
    o('Go back to school', 's+14', '“Is this seat taken?” The other students are eight.', 'think 🎒📚', { do: 'pals:quill+2' }),
    o('Do absolutely nothing, beautifully', 'h+14', 'World champion of sitting. Look at that form.', 'sit 😌🏆'),
  ] },
  { id: 'tree', stage: 5, at: 'yard', who: 'gran', if: 'sapling', must: true, title: 'As old as you', text: 'The tiny seed is a giant now. {n} puts a hand on the trunk. It’s just as wrinkly.', opts: [
    o('Hang a swing on it', 'h+10 k+6', 'It’s for the kids. {n} goes first. And second.', 'cheer 🌳💛', { f: 'treeswing' }),
    o('Plant one of its seeds', 'k+12', 'A tiny stick. Give it time.', 'plant 🌱🌳', { f: 'secondtree' }),
    o('Climb it', 'b+14', 'The fire truck is very nice about it.', 'float 🌳🚒'),
  ] },
  { id: 'petold', stage: 5, at: 'park', who: 'rex', title: 'Slow walks', text: 'Rex is feeding the ducks. He’s got a cane now. So does {n}. They both see the slide at the same time.', opts: [
    o('Race you to the slide', 'h+12 b+6', 'The slowest race in history. A tie. They want a rematch.', 'dash 🛝👴', { do: 'pals:rex+3' }),
    o('Sit and laugh about school', 'k+8 h+10', '“MY slide,” says Rex, and they laugh until the ducks leave.', 'sit 🦆😂', { do: 'pals:rex+3' }),
    o('Race the canes on wheels', 's+6 b+8', 'Nova put motors on them. She really shouldn’t have.', 'dash 🔥💨', { do: 'pals:rex+2' }),
  ] },
  { id: 'letter', stage: 5, at: 'mailbox', title: 'Dear me', text: '{n} finds a letter in the mailbox, in wobbly crayon. “TO ME WHEN I AM OLD. DID WE DO IT?”', opts: [
    o('“Yes. All of it.”', 'h+12', 'Somewhere, a six-year-old does a little dance.', 'dance 💌🖍️'),
    o('“Better. We did other things.”', 's+8 h+8', 'The plan was wrong. The life was great.', 'cheer 💌✨'),
    o('“Not yet. Get your shoes.”', 'b+14', 'Where are they going? You’d better follow.', 'dash 👟💨'),
  ] },
  { id: 'recipe', stage: 5, at: 'kitchen', title: 'The secret recipe', text: 'The whole town wants to know what’s in the Sunday cookies. It has been a secret for eighty years.', opts: [
    o('Tell everybody', 'k+14', 'Now every kitchen in town smells like Sunday.', 'cheer 🍪💛'),
    o('Tell ONE person', 's+6 k+6', 'A whisper, a wink, a promise. It’s safe.', 'think 🍪🤫'),
    o('“It’s bananas.”', 'h+12', 'It was always bananas. Right from the first word.', 'cheer 🍌😂'),
  ] },
  { id: 'danceold', stage: 5, at: 'stage', who: 'crumb', night: true, title: 'One more song', text: 'DJ Crumb is as old as the hills, and he still has the bin lids. “One more?” he says.', opts: [
    o('Dance like nobody’s watching', 'h+14 b+4', 'Everybody’s watching. They all join in.', 'dance 🎶💃'),
    o('Teach the kids the Sprinkler', 'k+8 h+10', 'It lives on. It cannot be stopped.', 'dance 🕺💦'),
    o('Crowd surf', 'b+16', 'Very slowly. Very carefully. All the way to the back and home.', 'float 🙌🎸'),
  ] },
  { id: 'grudge', stage: 5, at: 'kitchen', if: 'petgrudge', title: 'The cookie case, reopened', text: 'Eighty years later there’s a paw print on the cookie jar. {pet}’s great-great-grandchild is looking at {n}. It KNOWS.', opts: [
    o('Say sorry, finally', 'k+14 h+6', 'It thinks about it. It accepts. One cookie each.', 'cheer 🍪🐾'),
    o('“You can’t prove anything.”', 'b+8 h+6', 'It holds up a tiny photo.', 'boom 📸😱'),
  ] },
  { id: 'starbye', stage: 5, at: 'hill', night: true, if: 'seesstar', title: 'You’re still here', text: '{n} looks up from the bench, straight at you. “I always knew you were real. Did you have fun, watching me?”', opts: [
    o('Twinkle as hard as you can', 'h+16 k+6', '{n} laughs that same laugh from when they were six.', 'fireworks ⭐💛'),
    o('Do the silly loop', 'h+16', '“Still got it,” says {n}. So do you.', 'spin ⭐🌀'),
    o('Land on their shoulder', 'k+14 h+8', 'You both watch the stars for a very long time.', 'sit ⭐💛'),
  ] },
  { id: 'rocketold', stage: 5, at: 'rocket', who: 'nova', title: 'Seat 1A', text: 'Nova’s got one last rocket, and her hair is all white. “It’s got a heated seat,” she says. “Coming?”', opts: [
    o('Obviously', 'b+16 h+8', 'The oldest person in space! They wave at the whole Earth, just in case.', 'float 🚀🌍', { f: 'oldestspace' }),
    o('“Take my hat instead.”', 'h+10', 'Best-traveled hat in history. It sends a postcard.', 'float 🎩🚀'),
    o('Push the launch button', 'h+10 s+5', '{n} has wanted to push that button for SIXTY YEARS.', 'fireworks 🔴🚀'),
  ] },
];

// ---------- the townspeople ----------

export interface Person { id: string; name: string; what: string; look: Partial<Character>; peer?: boolean; haunts: string[]; lines: string[]; scale?: number }
export const PEOPLE: Person[] = [
  { id: 'mom', name: 'Mom', what: 'your mom', look: { hair: 'wavy', hairColor: '#5a3618', shirt: 'tee', shirtColor: '#e0443c', pantsColor: '#2c3e66' }, haunts: ['kitchen', 'yard', 'living', 'shop', 'park'], lines: ['Did you eat? You look like you didn’t eat.', 'I still have your first shoe. It’s SO small.', 'Wear a jacket. I don’t care that it’s sunny.'] },
  { id: 'dad', name: 'Dad', what: 'your dad', look: { hair: 'short', hairColor: '#2a1a10', shirt: 'stripes', shirtColor: '#3cb85a', pants: 'shorts', pantsColor: '#8a5a2b', glasses: 'round' }, haunts: ['living', 'yard', 'workshop', 'mailbox', 'field'], lines: ['Hi Hungry, I’m Dad.', 'I can fix that. I can fix it WORSE, too.', 'What do you call a fish with no eyes? Fsh.'] },
  { id: 'gran', name: 'Grandma Dot', what: 'your grandma', look: { hair: 'curly', hairColor: '#d8d8d8', shirt: 'tee', shirtColor: '#9a5ae0', pants: 'skirt', pantsColor: '#ff7eb6', glasses: 'round', necklace: 'pearls' }, haunts: ['pond', 'yard', 'plaza', 'cafe'], lines: ['I’m a hundred and four. Or forty. I stopped counting.', 'When I was small we had ONE cloud, and we shared it.', 'Pockets are for snacks. That’s all the wisdom I’ve got.'] },
  { id: 'pip', name: 'Pip', what: 'builds robots', peer: true, look: { hair: 'afro', hairColor: '#2a1a10', skin: '#9a6440', shirt: 'overalls', shirtColor: '#f0c43a', pants: 'overalls', pantsColor: '#3c7be0', glasses: 'round' }, haunts: ['library', 'workshop', 'school', 'park'], lines: ['If it beeps, that’s good. If it hums, run.', 'I’ve got a spare battery if you need a snack.', 'Fact: ducks are just boats that bite.'] },
  { id: 'zuzu', name: 'Zuzu', what: 'never says no', peer: true, look: { hair: 'ponytail', hairColor: '#e0443c', skin: '#e0a878', shirt: 'tank', shirtColor: '#2fbfb0', pants: 'shorts', pantsColor: '#3a3f4a', cape: 'cape', capeColor: '#f08a3a' }, haunts: ['skate', 'hill', 'pier', 'playground'], lines: ['Race you! Too late, I won.', 'I have a plan. It’s mostly running.', 'I’m only a LITTLE bit stuck.'] },
  { id: 'rex', name: 'Rex', what: 'softer than he looks', peer: true, look: { hair: 'spiky', hairColor: '#e8c66a', shirt: 'hoodie', shirtColor: '#3a3f4a', pantsColor: '#5a3618' }, haunts: ['playground', 'field', 'skate', 'cafe'], lines: ['What are YOU looking at? ...Hi.', 'I baked a cake. Tell nobody.', 'That’s my slide. You can use it, though.'] },
  { id: 'robin', name: 'Robin', what: 'makes kites', peer: true, look: { hair: 'long', hairColor: '#a86b2d', skin: '#c68a5a', shirt: 'jacket', shirtColor: '#3c7be0', pantsColor: '#f4e3c8', necklace: 'scarf' }, haunts: ['cafe', 'hill', 'beach', 'plaza'], lines: ['The wind smells like pancakes today.', 'I named a kite after you. It got away.', 'Look up more. It’s good up there.'] },
  { id: 'quill', name: 'Ms. Quill', what: 'the teacher', look: { hair: 'ponytail', hairColor: '#2a1a10', skin: '#e0a878', shirt: 'suit', shirtColor: '#2fbfb0', pants: 'skirt', pantsColor: '#2c3e66', glasses: 'round' }, haunts: ['school', 'library', 'plaza'], lines: ['There are no silly questions. Except that one.', 'I live at the school. Everyone thinks so, anyway.', 'Gold star for you. And one for me.'] },
  { id: 'plum', name: 'Mayor Plum', what: 'the mayor', look: { hair: 'curly', hairColor: '#9a5ae0', skin: '#6b4428', shirt: 'suit', shirtColor: '#9a5ae0', hat: 'top', hatColor: '#f0c43a', necklace: 'medal' }, haunts: ['townhall', 'plaza', 'cafe', 'park'], lines: ['I declare today... Tuesday!', 'I cut nine ribbons this week. I LOVE ribbons.', 'Vote for me! There’s nobody else.'] },
  { id: 'bean', name: 'Dr. Bean', what: 'the doctor', look: { hair: 'none', skin: '#c68a5a', shirt: 'jacket', shirtColor: '#ffffff', pantsColor: '#3c7be0', glasses: 'round' }, haunts: ['hospital', 'cafe', 'park'], lines: ['An apple a day keeps me away. How rude.', 'Say aaah! Louder! I just like it.', 'You’ve got a bad case of being great.'] },
  { id: 'olio', name: 'Chef Olio', what: 'the chef', look: { hair: 'short', hairColor: '#2a1a10', shirt: 'suit', shirtColor: '#ffffff', pantsColor: '#1a1a1a', necklace: 'scarf', hat: 'beanie', hatColor: '#ffffff' }, haunts: ['cafe', 'shop', 'farm'], lines: ['Soup is just hot juice. Think about it.', 'Taste this! No? More for me.', 'I put love in the food. And a LOT of butter.'] },
  { id: 'hay', name: 'Farmer Hay', what: 'the farmer', look: { hair: 'short', hairColor: '#e8c66a', shirt: 'tee', shirtColor: '#e0443c', pants: 'overalls', pantsColor: '#2c3e66', hat: 'cowboy', hatColor: '#e8c66a' }, haunts: ['farm', 'shop'], lines: ['Beatrice says hi. She’s the cow.', 'The chickens are planning something.', 'Up at four. Every day. Whose idea was that?'] },
  { id: 'penny', name: 'Mr. Penny', what: 'runs the shop', look: { hair: 'wavy', hairColor: '#d8d8d8', shirt: 'stripes', shirtColor: '#f08a3a', pantsColor: '#8a5a2b', necklace: 'bowtie' }, haunts: ['shop', 'plaza'], lines: ['Buy one, get one! That’s how buying works.', 'I sell everything. Except the cat.', 'That’ll be one smile, please.'] },
  { id: 'nova', name: 'Nova', what: 'the inventor', look: { hair: 'spiky', hairColor: '#3c7be0', skin: '#f2c9a0', shirt: 'jacket', shirtColor: '#f08a3a', pantsColor: '#3a3f4a', glasses: 'sun' }, haunts: ['workshop', 'rocket', 'hill'], lines: ['Don’t press that. Or do! Science!', 'It’s not on fire. It’s WARM.', 'I sleep standing up. Saves time.'] },
  { id: 'sandy', name: 'Sandy', what: 'the lifeguard', look: { hair: 'long', hairColor: '#e8c66a', skin: '#e0a878', shirt: 'tank', shirtColor: '#e0443c', pants: 'shorts', pantsColor: '#f0c43a', hat: 'cap', hatColor: '#e0443c' }, haunts: ['beach', 'pier'], lines: ['No running! ...Okay, a little running.', 'The crabs and I have an understanding.', 'The water’s lovely. It’s mostly wet.'] },
  { id: 'crumb', name: 'DJ Crumb', what: 'plays the music', look: { hair: 'afro', hairColor: '#ff7eb6', skin: '#6b4428', shirt: 'hoodie', shirtColor: '#f0c43a', pantsColor: '#9a5ae0', glasses: 'sun', necklace: 'gold' }, haunts: ['stage', 'plaza', 'skate'], lines: ['Untz untz untz. That’s hello.', 'I once scratched a pancake. Great sound.', 'Every day’s a B-side, baby.'] },
];

/** What you can say to anyone, and how much they like it. */
export const CHATS = [
  { t: '👋 Say hi', plus: 1, fx: 'wave 👋', back: '' },
  { t: '😂 Tell a joke', plus: 1, fx: 'cheer 😂', back: 'HA! That is terrible. Tell me another one.' },
  { t: '🤪 Pull a silly face', plus: 1, fx: 'spin 🤪', back: 'Stop it! My cheeks hurt!' },
  { t: '🤗 Big hug', plus: 2, fx: 'cheer 💛', back: 'Oh! I needed that.' },
];

// ---------- little things to try ----------

/** Props with an E on them. `ask` ones give a quick choice. Each new one goes in the "little things" collection. */
export interface Fun { id: string; at: string; name: string; icon: string; use?: string; e?: string; out?: string[]; fx?: string; ask?: { text: string; opts: Opt[] } }
export const FUNS: Fun[] = [
  { id: 'couch', at: 'f-couch', name: 'Sofa', icon: '🛋️', use: 'Flop on the sofa', e: 'h+2', out: ['Ahhh. The sofa eats you a little.', 'Found: one coin and an old raisin.'], fx: 'sit 😌' },
  { id: 'bed', at: 'f-bed', name: 'Bed', icon: '🛏️', use: 'Take a nap', e: 'h+2', out: ['Zzz... dreamed about a flying cow.', 'Zzz... five more minutes.'], fx: 'sleep 💤' },
  { id: 'fridge', at: 'f-fridge', name: 'Fridge', icon: '🧊', ask: { text: 'The fridge hums. It glows. What’ll it be?', opts: [o('Leftover pizza', 'h+3', 'Cold pizza. Undefeated.', 'cheer 🍕'), o('Something green', 's+2 h-1', 'It might be a vegetable. It might be a sponge.', 'flop 🥦'), o('Everything, in one bowl', 'b+3', 'Pickles, custard and a sausage. Brave.', 'boom 🥣')] } },
  { id: 'tub', at: 'f-tub', name: 'Bath', icon: '🛁', use: 'Get in the bath', e: 'h+2', out: ['Bubble beard!', 'The rubber duck is judging.'], fx: 'splash 🫧' },
  { id: 'toilet', at: 'f-toilet', name: 'Toilet', icon: '🚽', use: 'You know what to do', e: 'h+1', out: ['FLUSH. A hero washes their hands.', 'Nobody saw. Except you. Awkward.'], fx: 'sit 🧻' },
  { id: 'tv', at: 'f-tv', name: 'TV', icon: '📺', ask: { text: 'Four channels. One remote.', opts: [o('Cartoons', 'h+3', 'The duck wins again.', 'sit 📺'), o('A show about snails', 's+3', 'It’s a slow start. And middle.', 'sit 🐌'), o('Spooky movie', 'b+3', 'Watched through a pillow.', 'boom 👻')] } },
  { id: 'mirror', at: 'f-mirror', name: 'Wardrobe', icon: '👕', ask: { text: 'What’s today’s look?', opts: [o('Something bright', 'h+2', 'You can hear this shirt.', 'spin 👕', { do: 'outfit:bright' }), o('Something fancy', 'h+1 b+1', 'Very smart. Is it a wedding?', 'spin 🎩', { do: 'outfit:fancy' }), o('A silly hat', 'h+3', 'Now THAT is a hat.', 'spin 🎉', { do: 'outfit:hat' }), o('A cape. Obviously.', 'b+3', 'Whoosh.', 'dash 🦸', { do: 'outfit:cape' })] } },
  { id: 'fountain', at: 'f-fountain', name: 'Wishing fountain', icon: '⛲', ask: { text: 'Plop! A coin goes in. Make a wish.', opts: [o('To be really brave', 'b+3', 'The water sparkles a bit.', 'cheer ✨'), o('For everyone to be okay', 'k+3', 'The best wishes are quiet ones.', 'cheer 💛'), o('A HUNDRED more wishes', 's+3', 'Nice try, says the fountain.', 'splash 💦'), o('Jump in', 'h+4', 'That’s not how wishes work!', 'splash 🤿')] } },
  { id: 'swing', at: 'f-swing', name: 'Swing', icon: '🎠', use: 'Swing!', e: 'h+3', out: ['Higher! HIGHER!', 'Shoes touch the clouds. Nearly.'], fx: 'float 🎵' },
  { id: 'slide', at: 'f-slide', name: 'Slide', icon: '🛝', use: 'Wheeee', e: 'h+3', out: ['Static hair. Worth it.', 'Again! Again!'], fx: 'dash 🛝' },
  { id: 'ducks', at: 'f-ducks', name: 'Ducks', icon: '🦆', use: 'Feed the ducks', e: 'k+3', out: ['They form a line. Good manners.', 'One duck says thanks. Probably.'], fx: 'cheer 🦆🍞' },
  { id: 'scope', at: 'f-scope', name: 'Telescope', icon: '🔭', use: 'Look at space', e: 's+3', out: ['Saturn! It’s wearing a hat!', 'Something waved back.'], fx: 'think 🪐' },
  { id: 'cart', at: 'f-cart', name: 'Ice cream cart', icon: '🍦', ask: { text: 'The cart plays a wobbly song. Which flavor?', opts: [o('Chocolate lava', 'h+3 m-3', 'It’s on everything. Everything.', 'cheer 🍫🍦'), o('Bubblegum storm', 'h+3 m-3', 'Blue tongue for a week.', 'spin 🍦🫧'), o('Mystery (it’s pickle)', 'b+4 m-3', 'WHY. Actually... one more lick.', 'flop 🥒🍦')] } },
  { id: 'cow', at: 'f-cow', name: 'Beatrice the cow', icon: '🐄', use: 'Pat Beatrice', e: 'k+3', out: ['Moo, she says. She means it.', 'She licks your whole face.'], fx: 'cheer 🐄💛' },
  { id: 'tractor', at: 'f-tractor', name: 'Tractor', icon: '🚜', use: 'Honk the tractor', e: 'h+2', out: ['HOOOONK. Chickens everywhere.', 'It coughs. So does the tractor.'], fx: 'boom 📢' },
  { id: 'mic', at: 'f-mic', name: 'Microphone', icon: '🎤', use: 'Sing something', e: 'b+3', out: ['LAAAAA! A window opens. A window closes.', 'The birds take notes.'], fx: 'dance 🎤🎶' },
  { id: 'fire', at: 'f-fire', name: 'Campfire', icon: '🔥', ask: { text: 'Crackle, pop. The fire is perfect.', opts: [o('Toast a marshmallow', 'h+3', 'Golden. Perfect. A work of art.', 'cheer 🍡'), o('Set the marshmallow on FIRE', 'b+3', 'A torch! A tasty torch!', 'boom 🔥'), o('Tell a scary story', 'h+2 s+2', '“...and the toilet paper was EMPTY.”', 'think 👻')] } },
  { id: 'ramp', at: 'f-ramp', name: 'Skate ramp', icon: '🛹', use: 'Do a trick', e: 'b+3', out: ['The Upside-Down Pancake! Nailed it.', 'The Flying Noodle! Ouch. But yes.'], fx: 'float 🛹' },
  { id: 'fish', at: 'f-fish', name: 'Fishing rod', icon: '🎣', use: 'Go fishing', e: 'h+2 s+1', out: ['Caught a boot. It fits!', 'A fish! It looks cross. Back you go.', 'Caught a message in a bottle: “Send snacks.”'], fx: 'splash 🐟' },
  { id: 'arcade', at: 'f-arcade', name: 'Jukebox', icon: '🎵', use: 'Play a song', e: 'h+3', out: ['The whole cafe wiggles.', 'It only plays polka. Nobody minds.'], fx: 'dance 🎵🎶' },
  { id: 'books', at: 'f-books', name: 'Giant book', icon: '📖', ask: { text: 'Three books are poking out of the shelf.', opts: [o('How To Talk To Worms', 's+3 k+1', 'Chapter one: “Lie down.”', 'think 🪱'), o('Pirate Pigs in Space', 'h+3 s+1', 'Oink, matey.', 'think 🐷🚀'), o('The one that’s locked', 'b+3', 'It growls. Back on the shelf it goes.', 'boom 📕')] } },
  { id: 'globe', at: 'f-globe', name: 'School bell', icon: '🔔', use: 'Ring the bell', e: 'b+2', out: ['DING DING! It’s Sunday. Whoops.', 'Everyone runs outside. Early lunch!'], fx: 'spin 🔔' },
  { id: 'mail', at: 'f-mail', name: 'Mailbox', icon: '📬', use: 'Check the mail', e: 'h+2', out: ['A postcard from Grandma. She’s next door.', 'A bill. For the moon. Hmm.', 'A coupon for one free hug.'], fx: 'cheer 💌' },
  { id: 'check', at: 'f-check', name: 'Check-up', icon: '🩺', use: 'Get a check-up', e: 'h+2 s+1', out: ['“Very healthy. Slightly sticky.”', 'You get a sticker AND a lollipop.'], fx: 'cheer 🩹🍭' },
];

export const PET_NAMES: Record<string, string> = { dog: 'Biscuit', cat: 'Lady Whiskers', frog: 'Sir Hops-a-Lot', chicken: 'Gary' };
export const JOBS: Record<string, { name: string; icon: string; look: Partial<Character> }> = {
  astronaut: { name: 'Astronaut', icon: '🚀', look: { shirt: 'jacket', shirtColor: '#ffffff', pants: 'pants', pantsColor: '#ffffff', shoes: '#9aa3ad', necklace: 'medal' } },
  chef: { name: 'Chef', icon: '🍳', look: { shirt: 'suit', shirtColor: '#ffffff', pants: 'pants', pantsColor: '#3a3f4a', hat: 'beanie', hatColor: '#ffffff', necklace: 'scarf' } },
  vet: { name: 'Animal doctor', icon: '🩺', look: { shirt: 'jacket', shirtColor: '#2fbfb0', pants: 'pants', pantsColor: '#ffffff' } },
  rockstar: { name: 'Rock star', icon: '🎸', look: { shirt: 'jacket', shirtColor: '#9a5ae0', pants: 'pants', pantsColor: '#1a1a1a', glasses: 'sun', necklace: 'gold' } },
  inventor: { name: 'Inventor', icon: '🔧', look: { shirt: 'tee', shirtColor: '#f08a3a', pants: 'overalls', pantsColor: '#2c3e66', glasses: 'round' } },
  detective: { name: 'Detective', icon: '🕵️', look: { shirt: 'jacket', shirtColor: '#8a5a2b', pants: 'pants', pantsColor: '#3a3f4a', hat: 'cowboy', hatColor: '#8a5a2b' } },
  bees: { name: 'Bee keeper', icon: '🐝', look: { shirt: 'stripes', shirtColor: '#f0c43a', pants: 'pants', pantsColor: '#1a1a1a' } },
};

// ---------- how a life ends up ----------

export interface EndIn { flags: Record<string, 1>; st: Record<Stat, number>; money: number; job: string; kids: number; pals: number; funs: number }
export interface Ending { id: string; icon: string; name: string; text: string; hint: string; when: (l: EndIn) => boolean }
/** The first one that fits is the one you get, so the rare ones go first. */
export const ENDINGS: Ending[] = [
  { id: 'spacefamous', icon: '🪐', name: 'Friend of the Stars', text: 'Aliens send birthday cards. Real ones. They glow.', hint: 'Make friends from very far away', when: (l) => !!l.flags.alienpals },
  { id: 'raccoon', icon: '🦝', name: 'The Raccoon King', text: 'Fourteen raccoons stand in a line and bow. They always will.', hint: 'Bow back', when: (l) => !!l.flags.raccoonking },
  { id: 'everyone', icon: '🎪', name: 'Everybody’s Favorite', text: 'The whole town came to the party. So did two ducks.', hint: 'Be good friends with ten people', when: (l) => l.pals >= 10 },
  { id: 'explorer', icon: '🧭', name: 'Tried Absolutely Everything', text: 'If it could be sat on, eaten or honked, it was.', hint: 'Try every little thing in town', when: (l) => l.funs >= FUNS.length },
  { id: 'oldspace', icon: '👩‍🚀', name: 'Oldest Rocket Rider', text: 'Went to space at eighty, for the view and the snacks.', hint: 'Never say no to Seat 1A', when: (l) => !!l.flags.oldestspace },
  { id: 'moon', icon: '🌙', name: 'Moon Walker', text: 'There are footprints up there, and one of them is wobbly.', hint: 'Get to the moon', when: (l) => l.job === 'astronaut' },
  { id: 'legend', icon: '🎸', name: 'Rock Legend', text: 'The songs are still on the radio. The bouncy balls are still in the trees.', hint: 'Play for ten thousand people', when: (l) => l.job === 'rockstar' },
  { id: 'hero', icon: '🦸', name: 'Hero of the Storm', text: 'Every boat that comes home rings its bell once. They know why.', hint: 'Help on a stormy night', when: (l) => !!l.flags.hero && l.st.b >= 50 },
  { id: 'robotpal', icon: '🤖', name: 'Best Friend of a Robot', text: 'The robot wrote a poem about it. It rhymes “friend” with “no end”.', hint: 'Answer a robot’s big question', when: (l) => !!l.flags.robot },
  { id: 'chef', icon: '👨‍🍳', name: 'Maker of the Best Soup', text: 'The critic still smiles. She can’t make it stop.', hint: 'Make a grumpy lady smile', when: (l) => l.job === 'chef' },
  { id: 'cowart', icon: '🐄', name: 'Protector of Beatrice', text: 'There’s a cow made of stone in the plaza, and she looks proud.', hint: 'One big wish, one big cow', when: (l) => !!l.flags.cowstatue },
  { id: 'bee', icon: '🐝', name: 'Honey Royalty', text: 'Forty thousand bees hum the same happy tune.', hint: 'Get forty thousand coworkers', when: (l) => l.job === 'bees' },
  { id: 'sleuth', icon: '🔍', name: 'Never Missed a Clue', text: 'Case closed. All of them. Even the sock one.', hint: 'Look on the FUN board', when: (l) => l.job === 'detective' },
  { id: 'animals', icon: '🐾', name: 'Friend of All Animals', text: 'The goose came. The GOOSE. It never goes to parties.', hint: 'Look after the animals', when: (l) => l.job === 'vet' || !!l.flags.animals },
  { id: 'inventor', icon: '💡', name: 'Had One More Idea', text: 'The toast still butters itself.', hint: 'Invent something', when: (l) => l.job === 'inventor' },
  { id: 'family', icon: '🏡', name: 'The Loudest House in Town', text: 'Three kids, one bathroom, zero regrets.', hint: 'Never have a quiet house again', when: (l) => l.kids >= 3 },
  { id: 'rich', icon: '🪙', name: 'Swimming in Coins', text: 'It’s pointy. It’s cold. It’s not even good swimming. But still!', hint: 'Get very, very lucky', when: (l) => l.money >= 500 },
  { id: 'kind', icon: '💛', name: 'The Kindest One', text: 'Nobody can remember one mean thing. They tried.', hint: 'Be very kind', when: (l) => l.st.k >= 70 },
  { id: 'brave', icon: '🦁', name: 'Scared of Nothing', text: 'Except the pea on the ceiling. It’s been watching.', hint: 'Be very brave', when: (l) => l.st.b >= 65 },
  { id: 'smart', icon: '🧠', name: 'Knew Nearly Everything', text: '“Actually...” was right all along.', hint: 'Be very smart', when: (l) => l.st.s >= 65 },
  { id: 'happy', icon: '😊', name: 'A Really Good Life', text: 'Not perfect. Better than that.', hint: 'Just live', when: () => true },
];

export const NAMES = ['Milo', 'Poppy', 'Otto', 'Juno', 'Teddy', 'Mabel', 'Ziggy', 'Olive', 'Gus', 'Coco', 'Arlo', 'Wren', 'Bo', 'Hazel', 'Finn', 'Tilly', 'Ravi', 'Mina', 'Kai', 'Noor'];
export const KID_NAMES = ['Bean', 'Pixie', 'Louie', 'Nell', 'Max', 'Dot', 'Sunny', 'Ike', 'Fern', 'Ozzy'];
