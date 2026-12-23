import { realize, surfaces } from './icons';
import './style.css';
import QRCode from 'qrcode';
import { sfx, unlockAudio } from './audio';
import { gameFinished, gameStarted } from './lab';
import { CHALLENGES, LEAGUES, boosted, leagueAt, type Tally } from './leagues';
import type { Mood } from './levels';
import { cleanCode, joinRoom, openRoom, type Link, type Room } from './net';
import { draw, resetCamera, toField, type View } from './render';
import {
  DEF_PLAYS,
  FG_RANGE,
  NO_INPUT,
  OFF_PLAYS,
  W,
  callPlays,
  cpuCall,
  cpuDefense,
  dirOf,
  downText,
  fgOdds,
  formation,
  assignControl,
  hike,
  kickDistance,
  kickFieldGoal,
  newMatch,
  punt,
  step,
  yardLineText,
  type DefPlay,
  type Event,
  type Input,
  type Lineup,
  type Match,
  type OffPlay,
  type Side,
  type Vec,
} from './sim';
import { TEAMS, fullName, rating, teamById, type Stats, type Team } from './teams';
import {
  POS_NAMES,
  YEARS,
  cpuRoster,
  graduate,
  kickerStars,
  lineupOf,
  recruitCost,
  rollRecruits,
  starText,
  starterRoster,
  type Athlete,
} from './roster';

// Football Battle: own a team, pick which one you are, and beat the other
// teams. Solo against the computer, or up to 8 people on their own devices.

// ---------- Saved progress ----------

type UpKey = 'arm' | 'qbSpeed' | 'tackle' | 'slide' | 'speed' | 'power';
const UPGRADES: { key: UpKey; name: string; emoji: string; blurb: string }[] = [
  { key: 'arm', name: 'Better quarterback', emoji: '🎯', blurb: 'Throws go farther and straighter.' },
  { key: 'qbSpeed', name: 'Faster quarterback', emoji: '👟', blurb: 'Your QB runs faster.' },
  { key: 'tackle', name: 'Better tackling', emoji: '💥', blurb: 'Tackles stick and defenders cover better.' },
  { key: 'slide', name: 'Slide farther', emoji: '🛝', blurb: 'Dashes and tackle dives go farther.' },
  { key: 'speed', name: 'Faster team', emoji: '⚡', blurb: 'Everyone on your team runs faster.' },
  { key: 'power', name: 'Stronger blockers', emoji: '🛡️', blurb: 'Block longer and break more tackles.' },
];
const MAX_UP = 10;
/** The first 4 levels count fully, the ones after that a bit less. */
const upWorth = (level: number) => (level <= 4 ? level : 4 + (level - 4) * 0.6);
const upCost = (level: number) => 40 + level * 40 + Math.max(0, level - 3) ** 2 * 20;
const WIN_MONEY = 50;

interface Save {
  teamId: string | null;
  money: number;
  fans: number;
  wins: number;
  losses: number;
  beaten: string[];
  /** The two teams you can play next. */
  choices: string[];
  up: Record<UpKey, number>;
  name: string;
  target: number;
  /** Your star players. */
  roster: Athlete[];
  /** Recruits who want to join (sign them in the Recruit screen). */
  recruits: Athlete[];
  season: Season;
  /** Championships won. */
  titles: number;
  /** The league you're in, from 0. */
  league: number;
  /** Games finished, which picks the next challenge. */
  games: number;
  /** The computer plays your defense, so you only play your drives. */
  quick: boolean;
}

interface Season {
  num: number;
  /** Regular season game number, 1..SEASON_GAMES. */
  week: number;
  wins: number;
  losses: number;
  stage: 'regular' | 'semi' | 'final' | 'over';
  /** Who you meet in the playoffs. */
  playoffOpp: string;
  champion: boolean;
  madePlayoffs: boolean;
}

const SEASON_GAMES = 8;
const PLAYOFF_WINS = 5;

function newSeason(num: number): Season {
  return { num, week: 1, wins: 0, losses: 0, stage: 'regular', playoffOpp: '', champion: false, madePlayoffs: false };
}

const SAVE_KEY = 'football-battle-v1';

function loadSave(): Save {
  const base: Save = {
    teamId: null,
    money: 0,
    fans: 20,
    wins: 0,
    losses: 0,
    beaten: [],
    choices: [],
    up: { arm: 0, qbSpeed: 0, tackle: 0, slide: 0, speed: 0, power: 0 },
    name: '',
    target: 21,
    roster: [],
    recruits: [],
    season: newSeason(1),
    titles: 0,
    league: 0,
    games: 0,
    quick: false,
  };
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as Partial<Save> | null;
    if (s) {
      const out = { ...base, ...s, up: { ...base.up, ...(s.up ?? {}) }, season: { ...base.season, ...(s.season ?? {}) } };
      if (!out.roster.length) out.roster = starterRoster();
      return out;
    }
  } catch {
    /* start fresh */
  }
  return base;
}

const save = loadSave();
if (!save.roster.length) save.roster = starterRoster();
if (!save.recruits.length) save.recruits = rollRecruits(save.fans);
const persist = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save));

function myTeam(): Team {
  return teamById(save.teamId ?? TEAMS[0].id);
}

/** Your team's stats with the shop upgrades added. */
function myStats(): Stats {
  const s = myTeam().stats;
  return {
    speed: s.speed + upWorth(save.up.speed),
    power: s.power + upWorth(save.up.power),
    passing: s.passing + upWorth(save.up.arm),
    defense: s.defense + upWorth(save.up.tackle),
    qbSpeed: upWorth(save.up.qbSpeed),
    slide: upWorth(save.up.slide),
  };
}

/** Pick two teams to play next: ones you haven't beaten, close to your level. */
function rollChoices(): void {
  const mine = save.teamId;
  let pool = TEAMS.filter((t) => t.id !== mine && !save.beaten.includes(t.id));
  if (pool.length < 2) pool = TEAMS.filter((t) => t.id !== mine);
  // Easier teams first while you're new; any team later.
  pool.sort((a, b) => rating(a) - rating(b) + (Math.random() - 0.5) * (4 + save.wins));
  const a = pool[0];
  const b = pool.find((t) => t !== a && Math.abs(rating(t) - rating(a)) >= 1) ?? pool[1];
  save.choices = [a.id, b.id];
  persist();
}

// ---------- Screens ----------

const ui = document.querySelector<HTMLDivElement>('#ui')!;
const canvas = document.querySelector<HTMLCanvasElement>('#field')!;
const ctx = canvas.getContext('2d')!;
const hud = document.querySelector<HTMLDivElement>('#hud')!;
const controls = document.querySelector<HTMLDivElement>('#controls')!;
const banner = document.querySelector<HTMLDivElement>('#banner')!;
const callBox = document.querySelector<HTMLDivElement>('#call')!;

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function teamBadge(t: Team, big = false): string {
  return `<span class="badge${big ? ' big' : ''}" style="--main:${t.main};--trim:${t.trim}">${t.emoji}</span>`;
}

function statBars(s: Stats): string {
  const row = (name: string, v: number) =>
    `<div class="stat"><span>${name}</span><span class="bar"><i style="width:${Math.min(100, (v / 9) * 100)}%"></i></span></div>`;
  return row('Speed', s.speed) + row('Power', s.power) + row('Passing', s.passing) + row('Defense', s.defense);
}

function show(html: string): void {
  ui.innerHTML = html;
  ui.hidden = false;
  ui.scrollTop = 0;
}

function hideUi(): void {
  ui.hidden = true;
  ui.innerHTML = '';
}

function nameBox(): string {
  return `<label class="name">Your name <input id="name" maxlength="12" placeholder="Player" value="${esc(save.name)}"></label>`;
}

function hookName(): void {
  const el = document.querySelector<HTMLInputElement>('#name');
  el?.addEventListener('input', () => {
    save.name = el.value.trim().slice(0, 12);
    persist();
  });
}

function playerName(): string {
  return save.name || 'Player';
}

function pickTeamScreen(): void {
  show(`
    <h1 class="logo">FOOTBALL<span>BATTLE</span></h1>
    <p class="sub">Pick the team you own. You can change later.</p>
    <div class="teams">${TEAMS.map(
      (t) => `<button class="team" data-team="${t.id}" style="--main:${t.main};--trim:${t.trim}">
        ${teamBadge(t)}<b>${esc(t.city)}</b><small>${esc(t.name)}</small></button>`,
    ).join('')}</div>`);
  ui.querySelectorAll<HTMLButtonElement>('[data-team]').forEach((b) =>
    b.addEventListener('click', () => {
      unlockAudio();
      sfx.tap();
      const changed = save.teamId !== b.dataset.team;
      save.teamId = b.dataset.team!;
      if (changed) {
        save.beaten = [];
        rollChoices();
      }
      persist();
      homeScreen();
    }),
  );
}

function seasonLine(): string {
  const se = save.season;
  if (se.stage === 'semi') return `Season ${se.num} · PLAYOFFS: semifinal · ${se.wins}-${se.losses}`;
  if (se.stage === 'final') return `Season ${se.num} · CHAMPIONSHIP GAME · ${se.wins}-${se.losses}`;
  if (se.stage === 'over') return `Season ${se.num} is over · ${se.wins}-${se.losses}`;
  return `Season ${se.num} · Game ${se.week} of ${SEASON_GAMES} · ${se.wins}-${se.losses}`;
}

function homeScreen(): void {
  stopMatch();
  if (!save.teamId) return pickTeamScreen();
  if (save.choices.length < 2) rollChoices();
  if (save.season.stage === 'over') return seasonEndScreen();
  const t = myTeam();
  const best = [...save.roster].sort((x, y) => y.stars - x.stars).slice(0, 3);
  show(`
    <h1 class="logo">FOOTBALL<span>BATTLE</span></h1>
    <div class="card mine" style="--main:${t.main};--trim:${t.trim}">
      ${teamBadge(t, true)}
      <div>
        <div class="owner">Owner: ${esc(playerName())}</div>
        <h2>${esc(fullName(t))}</h2>
        <div class="money">💵 $${save.money} · 🙋 ${save.fans} fans</div>
        <div class="trophies">${leagueAt(save.league).emoji} ${leagueAt(save.league).name} · level ${Math.min(save.league, LEAGUES.length - 1) + 1} of ${LEAGUES.length}</div>
        <div class="trophies">${esc(seasonLine())}${save.titles ? ` · 🏆×${save.titles}` : ''}</div>
      </div>
    </div>
    <div class="stars-mini">${best.map((a) => `<span><b>${esc(a.name)}</b> ${a.pos.replace(/\d/, '')} <i>${starText(a.stars)}</i></span>`).join('')}</div>
    <div class="buttons">
      <button class="big go" id="solo">▶ ${save.season.stage === 'regular' ? 'Play the next game' : save.season.stage === 'semi' ? 'Play the semifinal!' : 'Play the CHAMPIONSHIP!'}</button>
      <div class="two">
        <button id="team">⭐ My players</button>
        <button id="recruit">📝 Recruit${save.recruits.length ? ` (${save.recruits.length})` : ''}</button>
      </div>
      <div class="two">
        <button id="shop">🛒 Upgrade shop</button>
        <button id="friends">👥 Friends (up to 8)</button>
      </div>
      <label class="toggle"><input type="checkbox" id="quick" ${save.quick ? 'checked' : ''}> Quick games: the computer plays my defense</label>
      <button id="change" class="small">🔁 Change team</button>
    </div>
    ${nameBox()}
    <p class="tip">Drag your finger or mouse to throw. Hold to run. 💨 Dash and 💥 Tackle buttons. Get close and kick a field goal! Win ${PLAYOFF_WINS} of ${SEASON_GAMES} games to make the playoffs.</p>`);
  hookName();
  const on = (sel: string, fn: () => void) =>
    document.querySelector(sel)!.addEventListener('click', () => {
      unlockAudio();
      sfx.tap();
      fn();
    });
  on('#solo', nextScreen);
  on('#friends', friendsScreen);
  on('#shop', shopScreen);
  on('#team', rosterScreen);
  on('#recruit', recruitScreen);
  on('#change', pickTeamScreen);
  document.querySelector<HTMLInputElement>('#quick')!.addEventListener('change', (e) => {
    save.quick = (e.target as HTMLInputElement).checked;
    persist();
  });
}

function athleteRow(a: Athlete, right = ''): string {
  return `<div class="item player">
    <span class="num">${a.num}</span>
    <span class="what"><b>${esc(a.name)}</b><small>${POS_NAMES[a.pos]} · ${YEARS[a.year - 1]}</small></span>
    <span class="stars">${starText(a.stars)}</span>${right}
  </div>`;
}

function rosterScreen(): void {
  show(`
    <h2 class="title">⭐ My players</h2>
    <p class="sub">More stars = faster, stronger, better hands (and a steadier kick). FR, SO, JR, SR is their school year. Seniors (SR) graduate when the season ends; everyone else can get better.</p>
    <div class="shop">${save.roster.map((a) => athleteRow(a)).join('')}</div>
    <button id="back">◀ Back</button>`);
  document.querySelector('#back')!.addEventListener('click', homeScreen);
}

function recruitScreen(): void {
  show(`
    <h2 class="title">📝 Recruiting</h2>
    <div class="money center">💵 $${save.money} · 🙋 ${save.fans} fans</div>
    <p class="sub">These players want to join. Signing one takes the spot of your player at that position. More fans bring better recruits, and new ones come after every game.</p>
    <div class="shop">${
      save.recruits
        .map((r, i) => {
          const now = save.roster.find((a) => a.pos === r.pos);
          const cost = recruitCost(r.stars);
          return `<div class="recruit">${athleteRow(r, `<button data-sign="${i}" ${save.money < cost ? 'disabled' : ''}>$${cost}</button>`)}
            ${now ? `<small class="replaces">Replaces ${esc(now.name)} ${starText(now.stars)}</small>` : ''}</div>`;
        })
        .join('') || '<p class="sub">No recruits right now. Play a game and more will come.</p>'
    }</div>
    <button id="back">◀ Back</button>`);
  ui.querySelectorAll<HTMLButtonElement>('[data-sign]').forEach((b) =>
    b.addEventListener('click', () => {
      const i = Number(b.dataset.sign);
      const r = save.recruits[i];
      if (!r || save.money < recruitCost(r.stars)) return;
      save.money -= recruitCost(r.stars);
      save.roster = save.roster.map((a) => (a.pos === r.pos ? r : a));
      save.recruits.splice(i, 1);
      persist();
      sfx.coin();
      recruitScreen();
    }),
  );
  document.querySelector('#back')!.addEventListener('click', homeScreen);
}

/** The strongest teams you haven't met in these playoffs. */
function pickPlayoffOpp(): string {
  const pool = TEAMS.filter((t) => t.id !== save.teamId && t.id !== save.season.playoffOpp).sort((a, b) => rating(b) - rating(a));
  return pool[Math.floor(Math.random() * Math.min(8, pool.length))].id;
}

function nextScreen(): void {
  const se = save.season;
  if (se.stage === 'semi' || se.stage === 'final') {
    if (!se.playoffOpp) {
      se.playoffOpp = pickPlayoffOpp();
      persist();
    }
    const t = teamById(se.playoffOpp);
    show(`
      <h2 class="title big">${se.stage === 'semi' ? '🔥 PLAYOFFS: Semifinal' : '🏆 CHAMPIONSHIP GAME'}</h2>
      <p class="sub">${se.stage === 'semi' ? 'Win and you play for the championship!' : 'Win this one and you are the champions!'}</p>
      <div class="vs-list"><button class="team wide" data-opp="${t.id}" style="--main:${t.main};--trim:${t.trim}">
        ${teamBadge(t, true)}<span><b>${esc(fullName(t))}</b>${statBars(boosted(t.stats, leagueAt(save.league)))}</span></button></div>
      ${challengeRow()}
      ${targetRow()}
      <button id="back">◀ Back</button>`);
  } else {
    if (save.choices.length < 2) rollChoices();
    const opts = save.choices.map(teamById);
    show(`
      <h2 class="title">Game ${se.week} of ${SEASON_GAMES}: who do you want to play?</h2>
      <div class="vs-list">${opts
        .map(
          (t) => `<button class="team wide" data-opp="${t.id}" style="--main:${t.main};--trim:${t.trim}">
          ${teamBadge(t, true)}<span><b>${esc(fullName(t))}</b>${statBars(boosted(t.stats, leagueAt(save.league)))}</span></button>`,
        )
        .join('')}</div>
      ${challengeRow()}
      ${targetRow()}
      <button id="back">◀ Back</button>`);
  }
  ui.querySelectorAll<HTMLButtonElement>('[data-target]').forEach((b) =>
    b.addEventListener('click', () => {
      save.target = Number(b.dataset.target);
      persist();
      nextScreen();
    }),
  );
  ui.querySelectorAll<HTMLButtonElement>('[data-opp]').forEach((b) =>
    b.addEventListener('click', () => {
      sfx.tap();
      startSolo(teamById(b.dataset.opp!));
    }),
  );
  document.querySelector('#back')!.addEventListener('click', homeScreen);
}

const challenge = () => CHALLENGES[save.games % CHALLENGES.length];
const challengePay = () => Math.round(challenge().pay * leagueAt(save.league).pay);
function challengeRow(): string {
  return `<p class="sub">🎯 Challenge: <b>${esc(challenge().text)}</b> for 💵 $${challengePay()}</p>`;
}

function targetRow(): string {
  return `<div class="row">Points to win:
    ${[14, 21, 28, 35, 42].map((n) => `<button class="pill${save.target === n ? ' on' : ''}" data-target="${n}">${n}</button>`).join('')}
  </div>`;
}

/** Count a finished solo game toward the season. */
function countGame(won: boolean): void {
  const se = save.season;
  if (se.stage === 'regular') {
    if (won) se.wins++;
    else se.losses++;
    se.week++;
    if (se.week > SEASON_GAMES) {
      se.madePlayoffs = se.wins >= PLAYOFF_WINS;
      se.stage = se.madePlayoffs ? 'semi' : 'over';
      se.playoffOpp = '';
    }
  } else if (se.stage === 'semi') {
    if (won) {
      se.wins++;
      se.stage = 'final';
      se.playoffOpp = pickPlayoffOpp();
    } else {
      se.losses++;
      se.stage = 'over';
    }
  } else if (se.stage === 'final') {
    if (won) {
      se.wins++;
      se.champion = true;
      save.titles++;
      save.league++;
    } else se.losses++;
    se.stage = 'over';
  }
}

function seasonEndScreen(): void {
  const se = save.season;
  const why = se.champion
    ? '🏆 CHAMPIONS! You won it all!'
    : se.madePlayoffs
      ? 'Knocked out in the playoffs. So close!'
      : `You needed ${PLAYOFF_WINS} wins to make the playoffs.`;
  // The bonus is paid by the league the season was played in, before moving up.
  const played = leagueAt(se.champion ? save.league - 1 : save.league);
  const bonus = Math.round((se.champion ? 300 : se.madePlayoffs ? 100 : 0) * played.pay);
  const up = se.champion && save.league < LEAGUES.length ? leagueAt(save.league) : null;
  show(`
    <h2 class="title big">Season ${se.num} is over</h2>
    <div class="reward">
      <div><b>${esc(why)}</b></div>
      <div>Record: <b>${se.wins}-${se.losses}</b></div>
      ${up ? `<div>🎉 You move up to the ${up.emoji} <b>${up.name}</b>! Tougher teams, bigger prizes.</div>` : ''}
      ${bonus ? `<div>💵 Season bonus: <b>$${bonus}</b></div>` : ''}
    </div>
    <button class="big go" id="nextSeason">▶ Start season ${se.num + 1}</button>`);
  document.querySelector('#nextSeason')!.addEventListener('click', () => {
    sfx.tap();
    save.money += bonus;
    const g = graduate(save.roster);
    save.roster = g.roster;
    save.season = newSeason(se.num + 1);
    save.recruits = rollRecruits(save.fans, 4);
    rollChoices();
    persist();
    show(`
      <h2 class="title">🎓 New season!</h2>
      ${g.left.length ? `<p class="sub">Graduated: ${g.left.map((a) => `${esc(a.name)} (${a.pos.replace(/\d/, '')})`).join(', ')}. Walk-on freshmen took their spots.</p>` : '<p class="sub">Nobody graduated this year.</p>'}
      ${g.improved.length ? `<p class="sub">Got better: ${g.improved.map((a) => `${esc(a.name)} ${starText(a.stars)}`).join(', ')}</p>` : ''}
      <p class="sub">New recruits are waiting!</p>
      <button class="big go" id="ok">OK</button>`);
    document.querySelector('#ok')!.addEventListener('click', homeScreen);
  });
}

function shopScreen(): void {
  show(`
    <h2 class="title">🛒 Upgrade shop</h2>
    <div class="money center">💵 $${save.money}</div>
    <div class="shop">${UPGRADES.map((u) => {
      const lvl = save.up[u.key];
      const maxed = lvl >= MAX_UP;
      const cost = upCost(lvl);
      return `<div class="item">
        <span class="emoji">${u.emoji}</span>
        <span class="what"><b>${u.name}</b><small>${u.blurb}</small>
          <span class="dots">${'●'.repeat(lvl)}${'○'.repeat(MAX_UP - lvl)}</span></span>
        <button data-up="${u.key}" ${maxed || save.money < cost ? 'disabled' : ''}>${maxed ? 'MAX' : `$${cost}`}</button>
      </div>`;
    }).join('')}</div>
    <p class="tip">Win games for $${Math.round(WIN_MONEY * leagueAt(save.league).pay)}. Your fans pay to watch every game, and more fans come when you win.</p>
    <button id="back">◀ Back</button>`);
  ui.querySelectorAll<HTMLButtonElement>('[data-up]').forEach((b) =>
    b.addEventListener('click', () => {
      const k = b.dataset.up as UpKey;
      const cost = upCost(save.up[k]);
      if (save.money < cost || save.up[k] >= MAX_UP) return;
      save.money -= cost;
      save.up[k]++;
      persist();
      sfx.coin();
      shopScreen();
    }),
  );
  document.querySelector('#back')!.addEventListener('click', homeScreen);
}

// ---------- Playing with friends ----------

interface LobbyPlayer {
  id: string;
  name: string;
  side: Side;
}

interface LobbyState {
  players: LobbyPlayer[];
  home: string;
  away: string;
  target: number;
}

let room: Room | null = null;
let hostLink: Link | null = null;
const links = new Map<string, Link>();
let lobby: LobbyState | null = null;
let myId = 'me';
let isHost = true;
let online = false;

function friendsScreen(err = ''): void {
  show(`
    <h2 class="title">👥 Play with friends</h2>
    <p class="sub">Up to 8 people, each on their own phone, tablet or computer. Pick a team side; the computer plays everyone else.</p>
    ${nameBox()}
    <div class="buttons">
      <button class="big go" id="host">🏟️ Make a game</button>
    </div>
    <div class="row join">
      <input id="code" placeholder="CODE" maxlength="8" autocapitalize="characters">
      <button id="join">Join</button>
    </div>
    ${err ? `<p class="err">${esc(err)}</p>` : ''}
    <button id="back">◀ Back</button>`);
  hookName();
  document.querySelector('#host')!.addEventListener('click', hostGame);
  document.querySelector('#join')!.addEventListener('click', () => {
    const code = cleanCode(document.querySelector<HTMLInputElement>('#code')!.value);
    if (code) joinGame(code);
  });
  document.querySelector('#back')!.addEventListener('click', () => {
    leaveOnline();
    homeScreen();
  });
}

function leaveOnline(): void {
  room?.close();
  room = null;
  hostLink?.close();
  hostLink = null;
  for (const l of links.values()) l.close();
  links.clear();
  lobby = null;
  online = false;
  isHost = true;
  myId = 'me';
}

async function hostGame(): Promise<void> {
  unlockAudio();
  show(`<h2 class="title">Making a game…</h2>`);
  try {
    room = await openRoom();
  } catch (e) {
    friendsScreen((e as Error).message || 'Could not make a game.');
    return;
  }
  online = true;
  isHost = true;
  myId = 'host';
  const t = myTeam();
  const other = TEAMS.find((x) => x.id === save.choices[0]) ?? TEAMS.find((x) => x.id !== t.id)!;
  lobby = { players: [{ id: myId, name: playerName(), side: 0 }], home: t.id, away: other.id, target: save.target };
  let next = 1;
  room.onLink((l) => {
    const id = `p${next++}`;
    l.onMessage((msg) => fromFriend(id, l, msg as ToHost));
    l.onClose(() => {
      links.delete(id);
      if (lobby) lobby.players = lobby.players.filter((p) => p.id !== id);
      if (game) game.m.humans = game.m.humans.filter((h) => h.id !== id);
      sendLobby();
    });
  });
  lobbyScreen();
}

type ToHost =
  | { t: 'hello'; name: string }
  | { t: 'side'; side: Side }
  | { t: 'in'; moveTo: Vec | null; dir: Vec | null }
  | { t: 'act'; a: 'dash' | 'tackle' | 'switch' | 'hike'; x?: number; y?: number }
  | { t: 'throw'; x: number; y: number }
  | { t: 'call'; play: string }
  | { t: 'kick'; good: boolean };

type ToFriend =
  | { t: 'welcome'; id: string }
  | { t: 'full' }
  | { t: 'lobby'; lobby: LobbyState }
  | { t: 'start'; lobby: LobbyState }
  | { t: 's'; s: Snap }
  | { t: 'end' };

function fromFriend(id: string, l: Link, msg: ToHost): void {
  if (!lobby) return;
  if (msg.t === 'hello') {
    if (lobby.players.length >= 8) {
      l.send({ t: 'full' } satisfies ToFriend);
      setTimeout(() => l.close(), 500);
      return;
    }
    links.set(id, l);
    // Join the side with fewer people.
    const n0 = lobby.players.filter((p) => p.side === 0).length;
    const n1 = lobby.players.length - n0;
    const side: Side = n1 < n0 ? 1 : 0;
    lobby.players.push({ id, name: String(msg.name).slice(0, 12) || 'Player', side });
    l.send({ t: 'welcome', id } satisfies ToFriend);
    if (game) {
      // Joining mid-game: take over a bot on your side.
      game.m.humans.push({ id, name: lobby.players.at(-1)!.name, side, ctl: -1, burst: 0, burstCool: 0, dive: 0, diveCool: 0 });
      l.send({ t: 'start', lobby } satisfies ToFriend);
    }
    sendLobby();
    return;
  }
  if (msg.t === 'side') {
    const p = lobby.players.find((x) => x.id === id);
    if (p && !game && (msg.side === 0 || msg.side === 1)) p.side = msg.side;
    sendLobby();
    return;
  }
  if (game) game.fromPerson(id, msg);
}

function sendLobby(): void {
  if (!lobby || !isHost) return;
  for (const l of links.values()) l.send({ t: 'lobby', lobby } satisfies ToFriend);
  if (!game && document.querySelector('#lobby')) lobbyScreen();
}

async function joinGame(code: string): Promise<void> {
  unlockAudio();
  show(`<h2 class="title">Joining ${esc(code)}…</h2>`);
  try {
    hostLink = await joinRoom(code);
  } catch (e) {
    friendsScreen((e as Error).message || 'Could not join.');
    return;
  }
  online = true;
  isHost = false;
  hostLink.onMessage((msg) => fromHost(msg as ToFriend));
  hostLink.onClose(() => {
    if (!hostLink) return;
    leaveOnline();
    stopMatch();
    friendsScreen('The game ended (the host left).');
  });
  hostLink.send({ t: 'hello', name: playerName() } satisfies ToHost);
}

function fromHost(msg: ToFriend): void {
  if (msg.t === 'welcome') myId = msg.id;
  else if (msg.t === 'full') {
    leaveOnline();
    friendsScreen('That game is full (8 people).');
  } else if (msg.t === 'lobby') {
    lobby = msg.lobby;
    if (!game) lobbyScreen();
  } else if (msg.t === 'start') {
    lobby = msg.lobby;
    startFriend(msg.lobby);
  } else if (msg.t === 's') {
    game?.applySnap(msg.s);
  } else if (msg.t === 'end') {
    stopMatch();
    lobbyScreen();
  }
}

async function lobbyScreen(): Promise<void> {
  if (!lobby) return;
  const L = lobby;
  const home = teamById(L.home);
  const away = teamById(L.away);
  const code = room?.code ?? '';
  const link = isHost ? `${location.origin}${location.pathname}?join=${code}` : '';
  const side = (s: Side, t: Team) => `
    <div class="side" style="--main:${t.main};--trim:${t.trim}">
      <div class="side-head">${teamBadge(t)}<b>${esc(fullName(t))}</b></div>
      ${
        isHost
          ? `<select data-pick="${s}">${TEAMS.map((x) => `<option value="${x.id}" ${x.id === t.id ? 'selected' : ''}>${esc(fullName(x))}</option>`).join('')}</select>`
          : ''
      }
      <ul>${L.players
        .filter((p) => p.side === s)
        .map((p) => `<li>${p.id === myId ? '⭐ ' : ''}${esc(p.name)}</li>`)
        .join('') || '<li class="bots">🤖 computer</li>'}</ul>
      <button data-side="${s}">Join this team</button>
    </div>`;
  show(`
    <div id="lobby">
      <h2 class="title">Game lobby</h2>
      ${
        isHost
          ? `<div class="code">Code: <b>${code}</b></div>
             <img id="qr" alt="QR code to join">
             <p class="sub">Friends scan this or type the code in Play with friends.</p>`
          : `<p class="sub">Waiting for the host to start…</p>`
      }
      <div class="sides">${side(0, home)}${side(1, away)}</div>
      ${
        isHost
          ? `<div class="row">Points to win:
              ${[14, 21, 28, 35, 42].map((n) => `<button class="pill${L.target === n ? ' on' : ''}" data-target="${n}">${n}</button>`).join('')}</div>
             <button class="big go" id="start">▶ Start game</button>`
          : `<div class="row">First to ${L.target} points</div>`
      }
      <button id="back">◀ Leave</button>
    </div>`);
  if (isHost && link) {
    QRCode.toDataURL(link, { margin: 1, width: 220 }).then((url) => {
      const img = document.querySelector<HTMLImageElement>('#qr');
      if (img) img.src = url;
    });
  }
  ui.querySelectorAll<HTMLButtonElement>('[data-side]').forEach((b) =>
    b.addEventListener('click', () => {
      const s = Number(b.dataset.side) as Side;
      sfx.tap();
      if (isHost) {
        const me = L.players.find((p) => p.id === myId);
        if (me) me.side = s;
        sendLobby();
        lobbyScreen();
      } else hostLink?.send({ t: 'side', side: s } satisfies ToHost);
    }),
  );
  ui.querySelectorAll<HTMLSelectElement>('[data-pick]').forEach((sel) =>
    sel.addEventListener('change', () => {
      if (sel.dataset.pick === '0') L.home = sel.value;
      else L.away = sel.value;
      sendLobby();
      lobbyScreen();
    }),
  );
  ui.querySelectorAll<HTMLButtonElement>('[data-target]').forEach((b) =>
    b.addEventListener('click', () => {
      L.target = Number(b.dataset.target);
      sendLobby();
      lobbyScreen();
    }),
  );
  document.querySelector('#start')?.addEventListener('click', () => {
    sfx.tap();
    for (const l of links.values()) l.send({ t: 'start', lobby: L } satisfies ToFriend);
    startHosted(L);
  });
  document.querySelector('#back')!.addEventListener('click', () => {
    leaveOnline();
    homeScreen();
  });
}

// ---------- The match ----------

/** What the host sends friends about ten times a second. */
interface Snap {
  ph: Match['phase'];
  poss: Side;
  los: number;
  togo: number;
  down: number;
  sc: [number, number];
  op: OffPlay;
  res: string;
  /** x, y, vx, vy, down, face for each player. */
  p: number[];
  /** Ball: state (0 held, 1 air, 2 dead), carrier, x, y, z, toX, toY. */
  b: number[];
  h: [string, number][];
  /** Play calls: offense picked, defense picked, who is kicking. */
  c: [boolean, boolean, string];
  ev: Event[];
  win: Side | null;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

interface Game {
  m: Match;
  teams: [Team, Team];
  solo: boolean;
  fromPerson(id: string, msg: ToHost): void;
  applySnap(s: Snap): void;
  /** Called every frame. */
  tick(dt: number): void;
  /** For the play-call screen. */
  calls: { off: string | null; def: DefPlay | null; kicker: string };
}

let game: Game | null = null;
let raf = 0;
let last = 0;

/** Your own controls this frame. */
const local = {
  moveTo: null as Vec | null,
  aim: null as Vec | null,
  keys: new Set<string>(),
  dash: false,
  tackle: false,
  switchPlayer: false,
  throwAt: null as Vec | null,
  hike: false,
};

function myHuman() {
  return game?.m.humans.find((h) => h.id === myId);
}

function mySide(): Side {
  return myHuman()?.side ?? 0;
}

function captain(m: Match, side: Side): string | null {
  return m.humans.find((h) => h.side === side)?.id ?? null;
}

function keyDir(): Vec | null {
  const k = local.keys;
  let x = 0;
  let y = 0;
  if (k.has('ArrowLeft') || k.has('a')) x -= 1;
  if (k.has('ArrowRight') || k.has('d')) x += 1;
  if (k.has('ArrowUp') || k.has('w')) y += 1;
  if (k.has('ArrowDown') || k.has('s')) y -= 1;
  if (!x && !y) return null;
  // Screen up is the way your team attacks.
  const f = mySide() === 1 ? -1 : 1;
  return { x: x * f, y: y * f };
}

function hexRgb(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** When both teams wear a similar color, the away team wears white, like real football. */
function uniforms(home: Team, away: Team): [Team, Team] {
  const [a, b] = [hexRgb(home.main), hexRgb(away.main)];
  const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  if (d > 120) return [home, away];
  return [home, { ...away, main: '#f4f4f4', trim: away.main }];
}

/** The host (or solo) side of a match: runs the rules. */
interface Extras {
  lineups?: [Lineup, Lineup];
  /** Kicker stars for each side. */
  kickers?: [number, number];
  /** The computer plays side 0's defense (quick games). */
  quick?: boolean;
}

function hostedGame(
  teams: [Team, Team],
  stats: [Stats, Stats],
  target: number,
  people: LobbyPlayer[],
  solo: boolean,
  extras: Extras = {},
): Game {
  teams = uniforms(teams[0], teams[1]);
  const m = newMatch(stats[0], stats[1], target, people, Math.random, extras.lineups);
  const kickers = extras.kickers ?? [3, 3];
  const inputs: Record<string, Input> = {};
  const pending: Record<string, Partial<Input> & { hike?: boolean }> = {};
  const calls = { off: null as string | null, def: null as DefPlay | null, kicker: '' };
  let callWait = 0;
  let snapT = 0;
  let sentEvents: Event[] = [];

  function decide(): void {
    // Each side's captain (the first person on it) picks; the computer picks for a side with nobody.
    callWait += 1 / 60;
    if (calls.kicker) return;
    const offCap = captain(m, m.poss);
    const defCap = captain(m, (1 - m.poss) as Side);
    if (!offCap && !calls.off && callWait > 0.9) calls.off = cpuCall(m);
    if (!defCap && !calls.def && callWait > 0.9) calls.def = cpuDefense(m);
    if (calls.off === 'punt') {
      punt(m);
      resetCalls();
      return;
    }
    if (calls.off === 'kick') {
      if (offCap) calls.kicker = offCap;
      else {
        kickFieldGoal(m, Math.random() < fgOdds(kickDistance(m)) + (kickers[m.poss] - 3) * 0.06);
        resetCalls();
      }
      return;
    }
    if (calls.off && calls.def) {
      callPlays(m, calls.off as OffPlay, calls.def);
      resetCalls();
    }
  }

  function resetCalls(): void {
    calls.off = null;
    calls.def = null;
    calls.kicker = '';
    callWait = 0;
  }

  /** Quick games: play the other team's whole drive in a blink, with bots on both sides. */
  function simDrive(): void {
    const people = m.humans;
    m.humans = [];
    const before = [...m.score];
    let plays = 0;
    let guard = 0;
    while (m.poss === 1 && m.phase !== 'over' && guard++ < 30 * 60 * 20) {
      if (m.phase === 'call') {
        const o = cpuCall(m);
        if (o === 'kick') kickFieldGoal(m, Math.random() < fgOdds(kickDistance(m)) + (kickers[1] - 3) * 0.06);
        else if (o === 'punt') punt(m);
        else {
          callPlays(m, o, cpuDefense(m));
          plays++;
        }
      }
      step(m, 1 / 30, {});
      // Skip the pause after each play.
      if (m.phase === 'dead') m.timer = 99;
    }
    m.events.length = 0;
    m.humans = people;
    assignControl(m);
    const pts = m.score[1] - before[1];
    const ours = m.score[0] - before[0];
    let text: string;
    if (pts >= 7) text = `Their drive: TOUCHDOWN (${plays} plays)`;
    else if (pts === 3) text = 'Their drive: field goal, +3';
    else if (ours > 0) text = 'Your defense scored!';
    else text = `Your defense stopped them! (${plays} plays)`;
    if (pts) sfx.boo();
    else sfx.cheer();
    flash(text);
    if (m.phase === 'over') onEvent({ kind: 'over', side: m.winner ?? 0 });
  }

  const g: Game = {
    m,
    teams,
    solo,
    calls,
    fromPerson(id, msg) {
      const h = m.humans.find((x) => x.id === id);
      if (!h) return;
      const p = (pending[id] ??= {});
      if (msg.t === 'in') {
        inputs[id] = { ...NO_INPUT, moveTo: msg.moveTo, dir: msg.dir };
      } else if (msg.t === 'act') {
        if (msg.a === 'dash') p.dash = true;
        if (msg.a === 'tackle') p.tackle = true;
        if (msg.a === 'switch') p.switchPlayer = true;
        if (msg.a === 'hike' && m.phase === 'pre' && h.side === m.poss) hike(m);
      } else if (msg.t === 'throw') {
        p.throwAt = { x: msg.x, y: msg.y };
      } else if (msg.t === 'call') {
        if (m.phase !== 'call') return;
        if (captain(m, m.poss) === id && !calls.off) {
          const ok = [...OFF_PLAYS.map((p) => p.id as string), 'punt', 'kick'];
          if (!ok.includes(msg.play)) return;
          if (msg.play === 'kick' && kickDistance(m) > FG_RANGE) return;
          if (msg.play === 'punt' && m.down !== 4) return;
          calls.off = msg.play;
        } else if (captain(m, (1 - m.poss) as Side) === id && !calls.def) {
          if (DEF_PLAYS.some((p) => p.id === msg.play)) calls.def = msg.play as DefPlay;
        }
      } else if (msg.t === 'kick') {
        if (calls.kicker === id && m.phase === 'call') {
          kickFieldGoal(m, !!msg.good);
          resetCalls();
        }
      }
    },
    applySnap() {
      /* the host makes snapshots, it doesn't get them */
    },
    tick(dt) {
      if (extras.quick && m.phase === 'call' && m.poss === 1) simDrive();
      if (m.phase === 'call') decide();
      // Your own input.
      const mine = pending[myId] ?? {};
      if (local.hike && m.phase === 'pre' && mySide() === m.poss) hike(m);
      inputs[myId] = {
        moveTo: local.moveTo,
        dir: keyDir(),
        throwAt: local.throwAt ?? mine.throwAt ?? null,
        dash: local.dash || !!mine.dash,
        tackle: local.tackle || !!mine.tackle,
        switchPlayer: local.switchPlayer || !!mine.switchPlayer,
      };
      pending[myId] = {};
      // Friends' one-time taps go in for one step.
      const all: Record<string, Input> = {};
      for (const h of m.humans) {
        const base = inputs[h.id] ?? NO_INPUT;
        const p = pending[h.id] ?? {};
        all[h.id] = {
          ...base,
          throwAt: p.throwAt ?? base.throwAt ?? null,
          dash: !!(p.dash || base.dash),
          tackle: !!(p.tackle || base.tackle),
          switchPlayer: !!(p.switchPlayer || base.switchPlayer),
        };
        if (h.id !== myId) pending[h.id] = {};
      }
      step(m, Math.min(dt, 0.05), all);
      inputs[myId] = NO_INPUT;
      const evs = m.events.splice(0);
      for (const e of evs) onEvent(e);
      sentEvents.push(...evs);
      snapT += dt;
      if (links.size && snapT > 0.08) {
        snapT = 0;
        const s = makeSnap(m, calls, sentEvents);
        sentEvents = [];
        for (const l of links.values()) l.send({ t: 's', s } satisfies ToFriend);
      }
    },
  };
  return g;
}

function makeSnap(m: Match, calls: Game['calls'], ev: Event[]): Snap {
  const p: number[] = [];
  for (const q of m.players) p.push(r2(q.x), r2(q.y), r2(q.vx), r2(q.vy), q.down > 0 ? 1 : 0, r2(q.face));
  const b = m.ball;
  return {
    ph: m.phase,
    poss: m.poss,
    los: r2(m.los),
    togo: r2(m.togo),
    down: m.down,
    sc: m.score,
    op: m.offPlay,
    res: m.result,
    p,
    b: [b.state === 'held' ? 0 : b.state === 'air' ? 1 : 2, b.carrier, r2(b.x), r2(b.y), r2(b.z), r2(b.toX), r2(b.toY)],
    h: m.humans.map((h) => [h.id, h.ctl]),
    c: [!!calls.off, !!calls.def, calls.kicker],
    ev,
    win: m.winner,
  };
}

/** A friend's side of a match: draws what the host sends and sends taps. */
function friendGame(L: LobbyState): Game {
  const teams = uniforms(teamById(L.home), teamById(L.away));
  const m = newMatch(teams[0].stats, teams[1].stats, L.target, L.players);
  const target: number[] = [];
  const calls = { off: null as string | null, def: null as DefPlay | null, kicker: '' };
  let sendT = 0;
  let got = false;
  const g: Game = {
    m,
    teams,
    solo: false,
    calls,
    fromPerson() {
      /* only the host hears from people */
    },
    applySnap(s) {
      m.phase = s.ph;
      m.poss = s.poss;
      m.los = s.los;
      m.togo = s.togo;
      m.down = s.down;
      m.score = s.sc;
      m.offPlay = s.op;
      m.result = s.res;
      m.winner = s.win;
      target.length = 0;
      target.push(...s.p);
      if (!got) {
        // First snapshot: jump straight there.
        for (let i = 0; i < m.players.length; i++) {
          m.players[i].x = s.p[i * 6];
          m.players[i].y = s.p[i * 6 + 1];
        }
        got = true;
      }
      for (let i = 0; i < m.players.length; i++) {
        const q = m.players[i];
        q.vx = s.p[i * 6 + 2];
        q.vy = s.p[i * 6 + 3];
        q.down = s.p[i * 6 + 4];
        q.face = s.p[i * 6 + 5];
      }
      const b = m.ball;
      b.state = s.b[0] === 0 ? 'held' : s.b[0] === 1 ? 'air' : 'dead';
      b.carrier = s.b[1];
      b.x = s.b[2];
      b.y = s.b[3];
      b.z = s.b[4];
      b.toX = s.b[5];
      b.toY = s.b[6];
      // People (someone may have joined or left).
      m.humans = s.h.map(([id, ctl]) => {
        const lp = lobby?.players.find((p) => p.id === id);
        return { id, name: lp?.name ?? '?', side: lp?.side ?? 0, ctl, burst: 0, burstCool: 0, dive: 0, diveCool: 0 };
      });
      calls.off = s.c[0] ? 'x' : null;
      calls.def = s.c[1] ? 'man' : null;
      calls.kicker = s.c[2];
      for (const e of s.ev) onEvent(e);
    },
    tick(dt) {
      // Slide players toward where the host says they are.
      const k = Math.min(1, dt * 12);
      for (let i = 0; i < m.players.length && target.length; i++) {
        const q = m.players[i];
        q.x += (target[i * 6] + q.vx * 0.05 - q.x) * k;
        q.y += (target[i * 6 + 1] + q.vy * 0.05 - q.y) * k;
        const sp = Math.hypot(q.vx, q.vy);
        q.step += sp * dt;
      }
      if (m.ball.state === 'held' && m.players[m.ball.carrier]) {
        m.ball.x = m.players[m.ball.carrier].x;
        m.ball.y = m.players[m.ball.carrier].y;
      }
      if (local.hike) hostLink?.send({ t: 'act', a: 'hike' } satisfies ToHost);
      if (local.dash) hostLink?.send({ t: 'act', a: 'dash' } satisfies ToHost);
      if (local.tackle) hostLink?.send({ t: 'act', a: 'tackle' } satisfies ToHost);
      if (local.switchPlayer) hostLink?.send({ t: 'act', a: 'switch' } satisfies ToHost);
      if (local.throwAt) hostLink?.send({ t: 'throw', x: r2(local.throwAt.x), y: r2(local.throwAt.y) } satisfies ToHost);
      sendT += dt;
      if (sendT > 0.06) {
        sendT = 0;
        const mt = local.moveTo;
        hostLink?.send({ t: 'in', moveTo: mt ? { x: r2(mt.x), y: r2(mt.y) } : null, dir: keyDir() } satisfies ToHost);
      }
    },
  };
  return g;
}

function onEvent(e: Event): void {
  if (!game) return;
  if (e.side === mySide() || e.side === undefined) {
    if (e.kind === 'fg-good') tally.kicks++;
    if (e.kind === 'pick') tally.picks++;
    if (e.kind === 'punt') tally.punts++;
  }
  const mine = e.side === mySide();
  switch (e.kind) {
    case 'hike':
      sfx.hike();
      break;
    case 'throw':
      sfx.throw();
      break;
    case 'catch':
      sfx.catch();
      break;
    case 'incomplete':
      sfx.drop();
      sfx.whistle();
      break;
    case 'pick':
      if (mine) sfx.cheer();
      else sfx.boo();
      break;
    case 'tackle':
      sfx.tackle();
      sfx.whistle();
      break;
    case 'broke':
    case 'juke':
    case 'dive':
      sfx.juke();
      break;
    case 'td':
    case 'safety':
    case 'fg-good':
      if (mine) sfx.cheer();
      else sfx.boo();
      break;
    case 'fg-miss':
      sfx.drop();
      break;
    case 'punt':
      sfx.kick();
      break;
    case 'over':
      endMatch();
      break;
    default:
      break;
  }
}

/** Counted for the challenge. */
let tally: Tally = { kicks: 0, picks: 0, punts: 0 };
let mood: Mood | undefined;

function startSolo(opp: Team): void {
  hideUi();
  const me: LobbyPlayer = { id: 'me', name: playerName(), side: 0 };
  myId = 'me';
  isHost = true;
  const se = save.season;
  const league = leagueAt(save.league);
  const bump = (se.stage === 'final' ? 1 : se.stage === 'semi' ? 0.6 : 0) + league.stars;
  tally = { kicks: 0, picks: 0, punts: 0 };
  mood = league.weather[save.games % league.weather.length];
  const them = cpuRoster(opp, bump);
  game = hostedGame([myTeam(), opp], [myStats(), boosted(opp.stats, league)], save.target, [me], true, {
    lineups: [lineupOf(save.roster), lineupOf(them)],
    kickers: [kickerStars(save.roster), kickerStars(them)],
    quick: save.quick,
  });
  beginMatch();
}

function startHosted(L: LobbyState): void {
  hideUi();
  const teams: [Team, Team] = [teamById(L.home), teamById(L.away)];
  game = hostedGame(teams, [teams[0].stats, teams[1].stats], L.target, L.players, false);
  beginMatch();
}

function startFriend(L: LobbyState): void {
  hideUi();
  game = friendGame(L);
  beginMatch();
}

function beginMatch(): void {
  if (!game?.solo) mood = undefined;
  resetCamera();
  document.body.classList.add('playing');
  gameStarted();
  sfx.whistle();
  last = performance.now();
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(frame);
}

function stopMatch(): void {
  cancelAnimationFrame(raf);
  game = null;
  document.body.classList.remove('playing');
  callBox.hidden = true;
  kickBox.hidden = true;
  banner.hidden = true;
}

let shownResult = '';
let bannerT = 0;
let lastCallKey = '';

function frame(now: number): void {
  if (!game) return;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  game.tick(dt);
  local.dash = local.tackle = local.switchPlayer = local.hike = false;
  local.throwAt = null;
  const m = game.m;

  // Canvas size.
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const view = makeView();
  draw(ctx, w, h, m, view, dt);

  updateHud(m);
  // Result banner.
  if (m.phase === 'dead' && m.result && m.result !== shownResult) {
    shownResult = m.result;
    flash(m.result);
  }
  if (m.phase !== 'dead') shownResult = '';
  bannerT -= dt;
  if (bannerT <= 0) banner.hidden = true;
  updateCall(m);
  updateKick(dt);
  raf = requestAnimationFrame(frame);
}

function makeView(): View {
  const m = game!.m;
  const names = new Map<number, string>();
  for (const h of m.humans) if (h.ctl >= 0) names.set(h.ctl, game!.solo ? 'You' : h.name);
  return {
    flip: mySide() === 1,
    me: myHuman()?.ctl ?? -1,
    names,
    aim: local.aim,
    mood,
    teams: game!.teams,
  };
}

function flash(text: string): void {
  banner.textContent = text;
  banner.hidden = false;
  banner.classList.remove('pop');
  void banner.offsetWidth;
  banner.classList.add('pop');
  bannerT = 2;
}

function updateHud(m: Match): void {
  const [a, b] = game!.teams;
  const ball = m.phase === 'over' ? '' : `${downText(m)} · ${yardLineText(mySide(), m.los)}`;
  const poss = m.poss;
  const html = `
    <div class="sb-team${poss === 0 ? ' has' : ''}" style="--main:${a.main};--trim:${a.trim}">${a.emoji}<b>${m.score[0]}</b></div>
    <div class="sb-mid">${esc(ball)}<small>First to ${m.target}</small></div>
    <div class="sb-team${poss === 1 ? ' has' : ''}" style="--main:${b.main};--trim:${b.trim}"><b>${m.score[1]}</b>${b.emoji}</div>`;
  if (hud.dataset.html !== html) {
    hud.innerHTML = html;
    hud.dataset.html = html;
  }
  // Buttons that fit the moment.
  const me = myHuman();
  const live = m.phase === 'live';
  const defending = live && m.ball.state !== 'dead' && me != null && (m.ball.state === 'air' ? m.poss !== me.side : m.players[m.ball.carrier]?.side !== me.side);
  const hikeable = m.phase === 'pre' && me != null && me.side === m.poss && captain(m, m.poss) === myId;
  const qb = me != null && live && m.ball.state === 'held' && m.ball.carrier === me.ctl && m.players[me.ctl]?.role === 'QB' && m.offPlay !== 'run';
  const state = `${hikeable}|${defending}|${live}|${qb}`;
  if (controls.dataset.state !== state) {
    controls.dataset.state = state;
    controls.innerHTML = `
      ${hikeable ? '<button class="hike" data-c="hike">HIKE!</button>' : ''}
      ${qb ? '<div class="hint">Drag to aim, let go to throw!</div>' : ''}
      ${live ? '<button class="act dash" data-c="dash">💨<small>Dash</small></button>' : ''}
      ${defending ? '<button class="act tackle" data-c="tackle">💥<small>Tackle</small></button>' : ''}
      ${defending ? '<button class="act switch" data-c="switch">🔄<small>Switch</small></button>' : ''}`;
  }
}

controls.addEventListener('pointerdown', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-c]');
  if (!b) return;
  e.preventDefault();
  e.stopPropagation();
  const c = b.dataset.c;
  if (c === 'hike') local.hike = true;
  if (c === 'dash') local.dash = true;
  if (c === 'tackle') local.tackle = true;
  if (c === 'switch') local.switchPlayer = true;
});

// ---------- Play calling ----------

function updateCall(m: Match): void {
  const g = game!;
  if (m.phase !== 'call' || g.calls.kicker) {
    if (!callBox.hidden) callBox.hidden = true;
    lastCallKey = '';
    return;
  }
  const me = myHuman();
  const onOffense = me?.side === m.poss;
  const isCap = me != null && captain(m, me.side) === myId;
  const done = onOffense ? g.calls.off : g.calls.def;
  const key = `${m.poss}|${m.down}|${m.los}|${isCap}|${!!done}|${onOffense}`;
  if (key === lastCallKey) return;
  lastCallKey = key;
  callBox.hidden = false;
  const capName = me ? m.humans.find((h) => h.id === captain(m, me.side))?.name ?? '' : '';
  const head = `<div class="call-head">${esc(downText(m))} · ball on ${esc(yardLineText(mySide(), m.los))}</div>`;
  if (!isCap || done) {
    callBox.innerHTML = `${head}<div class="waiting">${done ? 'Play picked! Waiting for the other team…' : `${esc(capName)} is picking the play…`}</div>`;
    return;
  }
  if (onOffense) {
    const fd = kickDistance(m);
    const extra = `
      ${fd <= FG_RANGE ? `<button class="play fg" data-play="kick"><span>🥅</span><b>Field Goal</b><small>${fd} yard kick for 3 points</small></button>` : ''}
      ${m.down === 4 ? `<button class="play" data-play="punt"><span>🦶</span><b>Punt</b><small>Kick it far away</small></button>` : ''}`;
    callBox.innerHTML = `${head}<div class="plays">${OFF_PLAYS.map(
      (p) => `<button class="play" data-play="${p.id}"><span>${p.emoji}</span><b>${p.name}</b><small>${p.blurb}</small></button>`,
    ).join('')}${extra}</div>`;
  } else {
    callBox.innerHTML = `${head}<div class="sub">You're on defense. Pick a plan:</div><div class="plays">${DEF_PLAYS.map(
      (p) => `<button class="play" data-play="${p.id}"><span>${p.emoji}</span><b>${p.name}</b><small>${p.blurb}</small></button>`,
    ).join('')}</div>`;
  }
}

callBox.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-play]');
  if (!b || !game) return;
  sfx.tap();
  const play = b.dataset.play!;
  if (isHost) game.fromPerson(myId, { t: 'call', play });
  else hostLink?.send({ t: 'call', play } satisfies ToHost);
  lastCallKey = '';
});

// ---------- Field goal: the swinging arrow ----------

const kickBox = document.querySelector<HTMLDivElement>('#kick')!;
let kick: { t: number; angle: number; dist: number; done: number; good: boolean } | null = null;

function updateKick(dt: number): void {
  const g = game!;
  const kicking = g.calls.kicker === myId && g.m.phase === 'call';
  if (!kicking) {
    if (!kickBox.hidden && (!kick || kick.done <= 0)) {
      kickBox.hidden = true;
      kick = null;
    }
    if (!kick) return;
  }
  if (!kick) {
    kick = { t: 0, angle: 0, dist: kickDistance(g.m), done: 0, good: false };
    kickBox.hidden = false;
    kickBox.innerHTML = `
      <div class="kick-title">FIELD GOAL · ${kick.dist} yards</div>
      <div class="posts">
        <div class="upright l"></div><div class="upright r"></div><div class="crossbar"></div><div class="post"></div>
        <div class="kball"></div>
      </div>
      <div class="arrow-wrap"><div class="arrow"></div></div>
      <button class="big go" id="kickgo">KICK!</button>
      <div class="kick-tip">Tap when the arrow points straight up!</div>`;
    kickBox.querySelector('#kickgo')!.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      doKick();
    });
  }
  const k = kick;
  const arrow = kickBox.querySelector<HTMLDivElement>('.arrow')!;
  if (k.done === 0) {
    k.t += dt;
    const speed = 2 + (k.dist - 18) * 0.045;
    k.angle = Math.sin(k.t * speed) * 60;
    arrow.style.transform = `rotate(${k.angle}deg)`;
  } else {
    k.done -= dt;
    if (k.done <= 0) {
      // Tell the host how it went.
      if (isHost) g.fromPerson(myId, { t: 'kick', good: k.good });
      else hostLink?.send({ t: 'kick', good: k.good } satisfies ToHost);
      kickBox.hidden = true;
      kick = null;
    }
  }
}

function kickWindow(dist: number): number {
  // How close to straight the arrow must be, in degrees: wide for short kicks.
  return Math.max(4, 20 - (dist - 18) * 0.42);
}

function doKick(): void {
  if (!kick || kick.done !== 0) return;
  sfx.kick();
  const kStars = game?.solo ? kickerStars(save.roster) : 3;
  kick.good = Math.abs(kick.angle) <= kickWindow(kick.dist) * (1 + (kStars - 3) * 0.18);
  kick.done = 1.4;
  const ball = kickBox.querySelector<HTMLDivElement>('.kball')!;
  const drift = Math.tan((kick.angle * Math.PI) / 180) * 120;
  ball.style.transform = `translate(${drift}px, -150px) scale(0.45)`;
  ball.classList.add('fly');
  const t = kickBox.querySelector<HTMLDivElement>('.kick-tip')!;
  setTimeout(() => {
    t.textContent = kick?.good ? 'IT\u2019S GOOD! +3' : 'No good!';
    t.classList.add(kick?.good ? 'good' : 'bad');
  }, 600);
}

// ---------- End of a game ----------

function endMatch(): void {
  const g = game;
  if (!g) return;
  const m = g.m;
  const side = mySide();
  const won = m.winner === side;
  gameFinished(won ? 'win' : 'loss', m.score[side]);
  setTimeout(() => {
    if (game !== g) return;
    stopMatch();
    const [a, b] = g.teams;
    let reward = '';
    if (g.solo) {
      const league = leagueAt(save.league);
      const tickets = Math.round(save.fans * league.pay);
      const prize = won ? Math.round(WIN_MONEY * league.pay) : 0;
      const task = challenge();
      const extra = task.done(m, side, tally) ? challengePay() : 0;
      save.money += tickets + prize + extra;
      save.games++;
      const newFans = won ? 15 + m.tds[0] * 3 : 3 + m.tds[0];
      save.fans += newFans;
      if (won) {
        save.wins++;
        if (!save.beaten.includes(b.id)) save.beaten.push(b.id);
      } else save.losses++;
      if (won) rollChoices();
      countGame(won);
      save.recruits = rollRecruits(save.fans);
      persist();
      reward = `
        <div class="reward">
          <div>🎟️ Fans paid to watch: <b>$${tickets}</b></div>
          ${won ? `<div>🏆 Win money: <b>$${prize}</b></div>` : ''}
          <div>🎯 ${esc(task.text)}: ${extra ? `<b>$${extra}</b>` : 'not this time'}</div>
          <div>🙋 New fans: <b>+${newFans}</b></div>
          <div class="money">💵 You have $${save.money}</div>
          <div>📝 New recruits want to join!</div>
          <div>${esc(seasonLine())}</div>
        </div>`;
      sfx.coin();
    }
    show(`
      <h2 class="title big">${won ? '🏆 YOU WIN!' : '😢 You lost'}</h2>
      <div class="final">
        <span>${teamBadge(a)} ${esc(fullName(a))}</span><b>${m.score[0]}</b>
        <span>${teamBadge(b)} ${esc(fullName(b))}</span><b>${m.score[1]}</b>
      </div>
      ${reward}
      <div class="buttons">
        ${
          g.solo
            ? `<button class="big go" id="home">▶ Continue</button>
               <div class="two"><button id="recruit">📝 Recruit</button><button id="shop">🛒 Upgrade shop</button></div>`
            : isHost
              ? `<button class="big go" id="lobbyBack">▶ Back to the lobby</button><button id="home">🏠 Leave</button>`
              : `<p class="sub">Waiting for the host…</p><button id="home">🏠 Leave</button>`
        }
      </div>`);
    document.querySelector('#shop')?.addEventListener('click', shopScreen);
    document.querySelector('#recruit')?.addEventListener('click', recruitScreen);
    document.querySelector('#home')?.addEventListener('click', () => {
      leaveOnline();
      homeScreen();
    });
    document.querySelector('#lobbyBack')?.addEventListener('click', () => {
      for (const l of links.values()) l.send({ t: 'end' } satisfies ToFriend);
      lobbyScreen();
    });
  }, 2200);
}

// ---------- Touch, mouse and keys ----------

let dragId = -1;

function fieldPoint(e: PointerEvent): Vec {
  const r = canvas.getBoundingClientRect();
  return toField(makeView(), canvas.clientWidth, canvas.clientHeight, e.clientX - r.left, e.clientY - r.top);
}

/** Can I throw right now (my QB has the ball behind the line on a pass play)? */
function canThrow(): boolean {
  if (!game) return false;
  const m = game.m;
  const me = myHuman();
  if (!me || m.phase !== 'live' || m.ball.state !== 'held' || m.ball.carrier !== me.ctl) return false;
  const p = m.players[me.ctl];
  return p.role === 'QB' && m.offPlay !== 'run' && (p.y - m.los) * dirOf(m.poss) < 0.5;
}

canvas.addEventListener('pointerdown', (e) => {
  if (!game) return;
  unlockAudio();
  e.preventDefault();
  canvas.setPointerCapture(e.pointerId);
  dragId = e.pointerId;
  const m = game.m;
  if (m.phase === 'pre' && mySide() === m.poss && captain(m, m.poss) === myId) {
    local.hike = true;
    return;
  }
  if (canThrow()) local.aim = fieldPoint(e);
  else local.moveTo = fieldPoint(e);
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== dragId || !game) return;
  if (local.aim) {
    if (canThrow()) local.aim = fieldPoint(e);
    else {
      local.aim = null;
      local.moveTo = fieldPoint(e);
    }
  } else local.moveTo = fieldPoint(e);
});
const release = (e: PointerEvent) => {
  if (e.pointerId !== dragId) return;
  dragId = -1;
  if (local.aim && canThrow() && game) {
    const qb = game.m.players[myHuman()!.ctl];
    if (Math.hypot(local.aim.x - qb.x, local.aim.y - qb.y) > 2.5) local.throwAt = local.aim;
  }
  local.aim = null;
  local.moveTo = null;
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

window.addEventListener('keydown', (e) => {
  if (!game || (e.target as HTMLElement).tagName === 'INPUT') return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (kick && (k === ' ' || k === 'Enter')) {
    e.preventDefault();
    doKick();
    return;
  }
  local.keys.add(k);
  if (k.startsWith('Arrow') || k === ' ') e.preventDefault();
  if (e.repeat) return;
  const m = game.m;
  if (k === ' ') {
    if (m.phase === 'pre') local.hike = true;
    else if (m.ball.state === 'held' && m.players[m.ball.carrier]?.side !== mySide()) local.tackle = true;
    else local.dash = true;
  }
  if (k === 'Shift' || k === 'e') local.dash = true;
  if (k === 'f') local.tackle = true;
  if (k === 'q') local.switchPlayer = true;
});
window.addEventListener('keyup', (e) => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  local.keys.delete(k);
});
window.addEventListener('blur', () => local.keys.clear());

// Test helpers: ?fbtest
if (new URLSearchParams(location.search).has('fbtest')) {
  (window as unknown as { __fb: unknown }).__fb = {
    get game() {
      return game;
    },
    money(n: number) {
      save.money = n;
      persist();
    },
    local,
    /** Give your team the ball at this yard line. */
    offense(y = 30) {
      const m = game!.m;
      m.poss = 0;
      m.los = y;
      m.togo = Math.min(100, y + 10);
      m.down = 1;
      m.phase = 'call';
      formation(m);
    },
  };
}

// ---------- Start ----------

void W;
const joinCode = cleanCode(new URLSearchParams(location.search).get('join') ?? '');
if (joinCode) {
  history.replaceState(null, '', location.pathname);
  if (!save.teamId) {
    save.teamId = TEAMS[0].id;
    persist();
  }
  joinGame(joinCode);
} else homeScreen();


surfaces({ turf: ['grass', '#b9d477'], steel: ['metal', '#9aa4ac'], board: ['metal', '#3a4048'], hide: ['leather', '#8a4a22'], cloth: ['cloth', '#8a8a8a'], stand: ['concrete', '#7a7c80'] });
realize();
