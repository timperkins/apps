// Checks which comments count as having a real word (src/hub/comments/realwords.ts). Run: npm run comments-check
import { readFileSync } from 'node:fs';
import { hasRealWord, makeWords } from '../src/hub/comments/realwords';

const words = makeWords(readFileSync('src/hub/comments/words.txt', 'utf8'), ['Factori-owen', 'Survivle']);
const keep = ['this game is awesome', 'fun', 'FUN!!!', 'soooo coooool', 'noooo', 'asdf good jkl', "don't stop", 'survivle rocks', 'lol', 'hi', 'I love it 😀', 'gg'];
const drop = ['asdfghjkl', 'qwerty zxcv', 'a s d f', 'jfkdls fjdksl', 'aaaaaaa', '12345', '😀😀', '!!!', 'x', 'hhhhh gggg', 'sdkfjh wert'];
let bad = 0;
for (const [list, want] of [[keep, true], [drop, false]] as const)
  for (const t of list) if (hasRealWord(t, words) !== want) { bad++; console.error(`wrong: "${t}" should be ${want ? 'kept' : 'deleted'}`); }
// letters mashed on a keyboard should nearly never have a word by luck
let lucky = 0;
const N = 20000;
for (let i = 0; i < N; i++) {
  let s = '';
  for (let k = 0; k < 8; k++) s += 'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)];
  if (hasRealWord(s, words)) lucky++;
}
if (lucky > N * 0.005) { bad++; console.error(`${lucky} of ${N} random mashes were kept`); }
console.log(bad ? `${bad} problems` : `ok: ${keep.length + drop.length} comments, ${lucky} of ${N} random mashes kept`);
if (bad) process.exit(1);
