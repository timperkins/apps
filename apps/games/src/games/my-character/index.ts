// My Character (Tim's page): dress up your blocky person. Saved by src/hub/character.ts, used by the games.
import './style.css';
import type { GameModule } from '../types';
import {
  BG_COLORS, COLORS, DEFAULT_CHARACTER, HAIR_COLORS, OPTIONS, SKINS, characterSvg, getCharacter, randomCharacter, saveCharacter,
  type Character,
} from '../../hub/character';

type Key = keyof Character;
const SECTIONS: { title: string; opt?: keyof typeof OPTIONS; color?: Key; colors?: string[] }[] = [
  { title: '🎨 Background', color: 'bg', colors: BG_COLORS },
  { title: '🙂 Skin', color: 'skin', colors: SKINS },
  { title: '😎 Face', opt: 'face' },
  { title: '💇 Hair', opt: 'hair', color: 'hairColor', colors: HAIR_COLORS },
  { title: '👕 Shirt', opt: 'shirt', color: 'shirtColor', colors: COLORS },
  { title: '👖 Pants', opt: 'pants', color: 'pantsColor', colors: COLORS },
  { title: '👟 Shoes', color: 'shoes', colors: COLORS },
  { title: '🎩 Hat', opt: 'hat', color: 'hatColor', colors: COLORS },
  { title: '📿 Necklace', opt: 'necklace' },
  { title: '🦸 Cape', opt: 'cape', color: 'capeColor', colors: COLORS },
  { title: '👓 Glasses', opt: 'glasses' },
];

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'My Character';
    let c: Character = getCharacter();
    root.innerHTML = `<div class="mc">
      <div class="mc-left"><button class="mc-back" data-a="exit">← Games</button><div class="mc-me"></div>
        <p>This is <b>you</b> in the games! Changes save by themselves.</p>
        <div class="mc-row"><button data-a="random">🎲 Random</button><button data-a="reset">↺ Start over</button></div></div>
      <div class="mc-right"></div></div>`;
    const me = root.querySelector<HTMLElement>('.mc-me')!, right = root.querySelector<HTMLElement>('.mc-right')!;
    const draw = () => {
      me.innerHTML = characterSvg(c);
      right.innerHTML = SECTIONS.map((s) => `<section><h3>${s.title}</h3>
        ${s.opt ? `<div class="mc-opts">${OPTIONS[s.opt].map(([id, name]) => `<button data-k="${s.opt}" data-v="${id}" class="${c[s.opt!] === id ? 'on' : ''}">${name}</button>`).join('')}</div>` : ''}
        ${s.color && (!s.opt || c[s.opt] !== 'none') ? `<div class="mc-colors">${s.colors!.map((col) => `<button data-k="${s.color}" data-v="${col}" class="${c[s.color!] === col ? 'on' : ''}" style="background:${col}" aria-label="${col}"></button>`).join('')}<label class="mc-any" title="Any color"><input type="color" data-k="${s.color}" value="${c[s.color]}"></label></div>` : ''}
      </section>`).join('');
    };
    const set = (k: Key, v: string) => { c = { ...c, [k]: v }; saveCharacter(c); draw(); };
    root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      if (b.dataset.k) set(b.dataset.k as Key, b.dataset.v!);
      else if (b.dataset.a === 'random') { c = randomCharacter(); saveCharacter(c); draw(); }
      else if (b.dataset.a === 'reset') {
        // a second tap, so one wrong tap can't wipe the person you made
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = '↺ Sure? Tap again'; setTimeout(() => { delete b.dataset.sure; b.textContent = '↺ Start over'; }, 3000); return; }
        c = { ...DEFAULT_CHARACTER }; saveCharacter(c); draw(); }
      else if (b.dataset.a === 'exit') onExit();
    });
    root.addEventListener('change', (e) => {
      const i = e.target as HTMLInputElement;
      if (i.dataset.k) set(i.dataset.k as Key, i.value);
    });
    draw();
    return () => { root.innerHTML = ''; };
  },
};
export default game;
