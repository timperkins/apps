// Tic Tac Toe for 4: a 6 x 6 board with four marks, and three in a row still wins. With friends, the host's
// device keeps the board (net/together.ts) and bots play the empty spots; on one device, four people take turns.
import { PEOPLE } from '../../hub/people';
import type { Together } from '../../net/together';

const N = 6;
export const SEATS = 4;
const SVG = [
  '<svg viewBox="0 0 100 100"><path class="tt-x" d="M22 22L78 78M78 22L22 78"/></svg>',
  '<svg viewBox="0 0 100 100"><circle class="tt-o" cx="50" cy="50" r="29"/></svg>',
  '<svg viewBox="0 0 100 100"><path class="tt-tri" d="M50 20L82 78L18 78Z"/></svg>',
  '<svg viewBox="0 0 100 100"><rect class="tt-sq" x="23" y="23" width="54" height="54" rx="4"/></svg>',
];

export interface BigWorld {
  /** Seat number (0 to 3) in each square, -1 when it's empty. */
  board: number[];
  turn: number;
  starter: number;
  /** Who sits where: a player's id, or -1 for a bot. */
  seats: number[];
  score: number[];
  line: number[] | null;
  over: boolean;
  last: number;
}

export const bigLines = (() => {
  const out: number[][] = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const r2 = r + dr * 2, c2 = c + dc * 2;
    if (r2 < N && c2 >= 0 && c2 < N) out.push([0, 1, 2].map((k) => (r + dr * k) * N + c + dc * k));
  }
  return out;
})();

export function bigBot(board: number[], me: number): number {
  const open = board.flatMap((v, i) => (v < 0 ? [i] : []));
  const finish = (who: number) => open.find((i) => bigLines.some((l) => l.includes(i) && l.every((j) => j === i || board[j] === who)));
  const win = finish(me);
  if (win !== undefined) return win;
  // block whoever is up next first; now and then a bot misses one, so people can win
  for (let k = 1; k < SEATS; k++) { const b = finish((me + k) % SEATS); if (b !== undefined && Math.random() < 0.8) return b; }
  let best = -1, pick = open[0];
  for (const i of open) {
    let s = Math.random() * 1.5;
    for (const l of bigLines) if (l.includes(i) && l.every((j) => board[j] < 0 || board[j] === me)) s += l.some((j) => board[j] === me) ? 3 : 1;
    if (s > best) { best = s; pick = i; }
  }
  return pick;
}

export function bigGame(el: HTMLElement, net: Together<object>, online: boolean, menu: () => void) {
  let timer = 0, closed = false;
  let w: BigWorld = fresh(0, [0, 0, 0, 0]);
  const host = () => !online || net.isHost;
  const mySeat = () => (online ? w.seats.indexOf(net.me) : w.turn);

  function fresh(starter: number, score: number[]): BigWorld {
    return { board: Array(N * N).fill(-1), turn: starter, starter, seats: online ? [net.me, -1, -1, -1] : [0, 0, 0, 0], score, line: null, over: false, last: -1 };
  }
  /** Host: everyone here gets a spot while there is one, and spots of people who left go to bots. */
  function seat() {
    if (!online || !net.isHost) return;
    const here = [net.me, ...net.others().map((o) => o.id)];
    w.seats = w.seats.map((id) => (here.includes(id) ? id : -1));
    for (const id of here) if (!w.seats.includes(id)) { const s = w.seats.indexOf(-1); if (s >= 0) { w.seats[s] = id; w.score[s] = 0; } }
  }
  function sync() {
    if (online && net.isHost) net.setWorld(structuredClone(w));
    draw();
    clearTimeout(timer);
    if (host() && online && !w.over && w.seats[w.turn] < 0) timer = window.setTimeout(() => place(bigBot(w.board, w.turn)), 700 + Math.random() * 500);
  }
  function place(i: number) {
    if (closed || w.over || w.board[i] !== -1) return;
    w.board[i] = w.turn;
    w.last = i;
    const line = bigLines.find((l) => l.every((j) => w.board[j] === w.turn));
    if (line) { w.line = line; w.over = true; w.score[w.turn]++; }
    else if (w.board.every((v) => v >= 0)) w.over = true;
    else w.turn = (w.turn + 1) % SEATS;
    sync();
  }
  function again() {
    const starter = (w.starter + 1) % SEATS;
    w = { ...fresh(starter, w.score), seats: w.seats };
    seat();
    sync();
  }
  const seatName = (s: number) => {
    if (!online) return `Player ${s + 1}`;
    const id = w.seats[s];
    if (id === net.me) return 'You';
    return net.others().find((o) => o.id === id)?.name ?? PEOPLE[(s * 17 + 5) % PEOPLE.length];
  };

  function draw() {
    if (closed) return;
    const mine = mySeat();
    const win = w.line ? w.board[w.line[0]] : -1;
    if (online && mine >= 0) net.score(w.score[mine]);
    const status = waiting ? 'Waiting for the host to open the board…' : w.over ? (win < 0 ? "🤝 It's a tie!" : `🎉 ${seatName(win)} ${seatName(win) === 'You' ? 'win' : 'wins'}!`)
      : online && w.turn === mine ? 'Your turn' : `${seatName(w.turn)}'s turn`;
    el.innerHTML = `
      <button class="tt-exit" data-b="exit" title="Back to games">✕</button>
      <div class="tt-play">
        <div class="tt-title">Big board · three in a row wins${mine < 0 ? ' · you are watching' : ''}</div>
        <div class="tt-four">${SVG.map((s, i) => `<div class="tt-seat ${!w.over && w.turn === i ? 'on' : ''}">${s}<span data-seat="${i}"></span><b>${w.score[i]}</b></div>`).join('')}</div>
        <div class="tt-status"></div>
        <div class="tt-board big ${w.over ? 'done' : ''}">
          ${w.board.map((v, i) => `<button class="tt-cell ${w.line?.includes(i) ? 'win' : ''} ${i === w.last ? 'new' : ''}" data-i="${i}" aria-label="Square ${i + 1}" ${v >= 0 || w.over ? 'disabled' : ''}>${v >= 0 ? SVG[v] : ''}</button>`).join('')}
        </div>
        <div class="tt-actions">
          <button class="tt-btn ${w.over ? 'tt-go' : ''}" data-b="again">${w.over ? 'Play again' : 'Restart'}</button>
          ${online ? '<button class="tt-btn tt-friend" data-b="invite">👥 Invite</button>' : ''}
          <button class="tt-btn alt" data-b="menu">Menu</button>
        </div>
      </div>`;
    // names other people typed go in as text
    el.querySelector('.tt-status')!.textContent = status;
    el.querySelectorAll<HTMLElement>('[data-seat]').forEach((n) => { n.textContent = seatName(Number(n.dataset.seat)); });
  }

  if (online) {
    net.playing(true);
    net.listen<number>('tt-move', (from, i) => { if (!closed && net.isHost && w.seats[w.turn] === from.id && Number.isInteger(i) && i >= 0 && i < N * N) place(i); });
    net.listen('tt-again', () => { if (!closed && net.isHost && w.over) again(); });
  }
  /** A friend on the board before the host is. */
  let waiting = online && !net.isHost && !net.world;
  if (online && !net.isHost && net.world) w = net.world as BigWorld;
  if (waiting) net.send('tt-open');
  seat();
  sync();

  return {
    click(t: HTMLElement) {
      if (t.dataset.i !== undefined) {
        const i = Number(t.dataset.i);
        if (waiting || w.over || w.board[i] !== -1 || (online && w.turn !== mySeat())) return;
        if (host()) place(i); else net.send('tt-move', i);
      } else if (t.dataset.b === 'again') { if (host()) again(); else if (w.over) net.send('tt-again'); }
      else if (t.dataset.b === 'invite') net.open();
      else if (t.dataset.b === 'menu') menu();
    },
    /** Someone came or left (or you became the host). */
    people() { if (net.isHost) waiting = false; seat(); sync(); },
    world(v: BigWorld) { if (online && !net.isHost && Array.isArray(v.board)) { waiting = false; w = v; draw(); } },
    close() {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      if (online) { if (net.isHost) net.setWorld(null); net.playing(false); }
    },
  };
}
