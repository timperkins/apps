// Tic Tac Toe: play the bot (easy, medium or hard) or a friend on the same device.
// Wins against the bot are counted through src/stats.ts, so accounts can pick them up.
import './style.css';
import type { GameModule } from '../types';
import { KEEP, botMove, isFull, other, vanishBot, vanishPlay, winner, type Board, type Level, type Mark, type Order } from './game';
import { getStats, recordResult } from '../../stats';
import { together } from '../../net/together';
import { bigGame, type BigWorld } from './big';
import { gameFinished, gameStarted } from '../../lab';

type Mode = { kind: 'bot'; level: Level } | { kind: 'friend' };

const LEVEL_NAME: Record<Level, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const X_SVG = `<svg viewBox="0 0 100 100"><path class="tt-x" d="M22 22L78 78M78 22L22 78"/></svg>`;
const O_SVG = `<svg viewBox="0 0 100 100"><circle class="tt-o" cx="50" cy="50" r="29"/></svg>`;

const VANISH_KEY = 'tic-tac-toe-vanish';

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Tic Tac Toe';
    root.innerHTML = `<div class="tt"></div>`;
    const el = root.querySelector<HTMLDivElement>('.tt')!;

    let mode: Mode | null = null;
    let board: Board = Array(9).fill(null);
    let turn: Mark = 'X';
    let starter: Mark = 'X';
    /** Vanishing marks: only each side's 3 newest marks stay, so somebody always wins. */
    let vanish = localStorage.getItem(VANISH_KEY) === '1';
    let order: Order = { X: [], O: [] };
    let over = false;
    let botTimer = 0;
    let last = -1; // the square just played, so only it animates
    // Score for this sitting: X, O and draws.
    let score = { X: 0, O: 0, draw: 0 };

    // the big board for 4 (./big.ts), on this device or with friends on theirs
    let big: ReturnType<typeof bigGame> | null = null, bigOnline = false;
    const friends = together<object>(root, {
      game: 'tic-tac-toe', unit: ' 🏆', compact: true, busy: () => !!mode || !!big,
      onChange: () => big?.people(),
      onWorld: (w) => { if (!w) { if (bigOnline && !friends.isHost) menu(); return; } if (!big && !mode) openBig(true); big?.world(w as BigWorld); },
    });
    // a friend wants the big board: the host's device runs it, so open it there too (unless it's in another game)
    friends.listen('tt-open', () => { if (friends.isHost && !mode && !big) openBig(true); });
    function openBig(online: boolean) {
      clearTimeout(botTimer);
      mode = null;
      big?.close();
      bigOnline = online;
      big = bigGame(el, friends, online, menu);
    }

    const you: Mark = 'X'; // vs bot you are always X
    const botMark: Mark = 'O';

    function nameOf(m: Mark) {
      if (mode?.kind === 'bot') return m === you ? 'You' : 'Bot';
      return m === 'X' ? 'Player 1' : 'Player 2';
    }

    function menu() {
      clearTimeout(botTimer);
      mode = null;
      big?.close();
      big = null;
      bigOnline = false;
      const wins = (l: Level) => getStats('tic-tac-toe', `bot-${l}`).wins;
      el.innerHTML = `
        <button class="tt-exit" data-b="exit" title="Back to games">✕</button>
        <div class="tt-menu">
          <div class="tt-logo">${X_SVG}${O_SVG}${X_SVG}</div>
          <h1>Tic Tac Toe</h1>
          <p class="tt-sub">Get three in a row to win!</p>
          <button class="tt-vanish ${vanish ? 'on' : ''}" data-b="vanish" aria-pressed="${vanish}">✨ Vanishing marks: <b>${vanish ? 'On' : 'Off'}</b><small>${vanish ? 'Your 4th mark makes your oldest one disappear. No ties!' : 'Turn on for games that never end in a tie'}</small></button>
          <h2>🤖 Play the bot</h2>
          <div class="tt-levels">
            ${(['easy', 'medium', 'hard'] as Level[]).map((l) => `
              <button class="tt-btn tt-${l}" data-level="${l}">${LEVEL_NAME[l]}<small>${wins(l)} win${wins(l) === 1 ? '' : 's'}</small></button>`).join('')}
          </div>
          <h2>👥 Big board for 4</h2>
          <div class="tt-levels two">
            <button class="tt-btn tt-friend" data-b="big">Play online<small>bots fill the empty spots</small></button>
            <button class="tt-btn tt-friend" data-b="big-here">On this device<small>4 players take turns</small></button>
          </div>
          <h2>🧑‍🤝‍🧑 Play a friend</h2>
          <button class="tt-btn tt-friend" data-b="friend">Take turns on this device</button>
          <p class="tt-total">Total wins vs the bot: <b>${getStats('tic-tac-toe').wins}</b></p>
        </div>`;
    }

    function start(m: Mode) {
      mode = m;
      score = { X: 0, O: 0, draw: 0 };
      starter = 'X';
      newRound();
    }

    function newRound() {
      clearTimeout(botTimer);
      board = Array(9).fill(null);
      order = { X: [], O: [] };
      last = -1;
      turn = starter;
      over = false;
      gameStarted();
      draw();
      maybeBot();
    }

    function draw(line?: number[]) {
      if (!mode) return;
      const w = winner(board);
      let status: string;
      if (w) status = mode.kind === 'bot' ? (w.mark === you ? '🎉 You win!' : '🤖 The bot wins!') : `🎉 ${nameOf(w.mark)} wins!`;
      else if (isFull(board)) status = "🤝 It's a tie!";
      else if (mode.kind === 'bot' && turn === botMark) status = '🤖 Bot is thinking…';
      else status = mode.kind === 'bot' ? 'Your turn' : `${nameOf(turn)}'s turn`;
      const fading = vanish && !over && order[turn].length === KEEP ? order[turn][0] : -1; // the next one to go
      const title = mode.kind === 'bot' ? `vs Bot · ${LEVEL_NAME[mode.level]}` : 'vs Friend';
      el.innerHTML = `
        <button class="tt-exit" data-b="exit" title="Back to games">✕</button>
        <div class="tt-play">
          <div class="tt-title">${title}</div>
          <div class="tt-score">
            <div class="tt-side x ${!over && turn === 'X' ? 'on' : ''}"><span class="tt-mini">${X_SVG}</span>${nameOf('X')}<b>${score.X}</b></div>
            <div class="tt-side d">${vanish ? '✨' : `Ties<b>${score.draw}</b>`}</div>
            <div class="tt-side o ${!over && turn === 'O' ? 'on' : ''}"><span class="tt-mini">${O_SVG}</span>${nameOf('O')}<b>${score.O}</b></div>
          </div>
          <div class="tt-status">${status}</div>
          <div class="tt-board ${over ? 'done' : ''}">
            ${board.map((c, i) => `<button class="tt-cell ${line?.includes(i) ? 'win' : ''} ${i === last ? 'new' : ''} ${i === fading ? 'fading' : ''}" data-i="${i}" aria-label="Square ${i + 1}" ${c || over ? 'disabled' : ''}>${c === 'X' ? X_SVG : c === 'O' ? O_SVG : ''}</button>`).join('')}
          </div>
          <div class="tt-actions">
            <button class="tt-btn ${over ? 'tt-go' : ''}" data-b="again">${over ? 'Play again' : 'Restart'}</button>
            <button class="tt-btn alt" data-b="menu">Menu</button>
          </div>
        </div>`;
    }

    function play(i: number) {
      if (over || board[i] || !mode) return;
      if (vanish) vanishPlay(board, order, turn, i); else board[i] = turn;
      last = i;
      const w = winner(board);
      if (w || isFull(board)) {
        over = true;
        if (w) score[w.mark]++; else score.draw++;
        starter = other(starter); // take turns going first
        if (mode.kind === 'bot') {
          recordResult({
            game: 'tic-tac-toe',
            mode: `bot-${mode.level}`,
            outcome: !w ? 'draw' : w.mark === you ? 'win' : 'loss',
          });
        } else {
          gameFinished(); // two players on one device: no side is this player's (a bot game's result is a finish too)
        }
        draw(w?.line);
        return;
      }
      turn = other(turn);
      draw();
      maybeBot();
    }

    function maybeBot() {
      if (mode?.kind !== 'bot' || over || turn !== botMark) return;
      const level = mode.level;
      botTimer = window.setTimeout(() => play(vanish ? vanishBot(board, order, botMark, level) : botMove(board, botMark, level)), 450 + Math.random() * 300);
    }

    function humanCanMove() {
      return !!mode && !over && !(mode.kind === 'bot' && turn === botMark);
    }

    el.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!t) return;
      if (big && t.dataset.b !== 'exit') return big.click(t);
      if (t.dataset.i !== undefined) { if (humanCanMove()) play(Number(t.dataset.i)); return; }
      if (t.dataset.level) return start({ kind: 'bot', level: t.dataset.level as Level });
      switch (t.dataset.b) {
        case 'exit': return onExit();
        case 'big': return openBig(true);
        case 'big-here': return openBig(false);
        case 'vanish': vanish = !vanish; try { localStorage.setItem(VANISH_KEY, vanish ? '1' : '0'); } catch { /* full */ } return menu();
        case 'friend': return start({ kind: 'friend' });
        case 'again': return newRound();
        case 'menu': return menu();
      }
    });

    // Number keys 1-9 pick a square (laid out like a phone keypad), Escape goes back.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return mode || big ? menu() : onExit();
      const n = Number(e.key);
      if (n >= 1 && n <= 9 && humanCanMove()) play(n - 1);
      if ((e.key === 'Enter' || e.key === ' ') && over) { e.preventDefault(); newRound(); }
    };
    window.addEventListener('keydown', onKey);

    menu();
    return () => {
      clearTimeout(botTimer);
      window.removeEventListener('keydown', onKey);
      big?.close();
      friends.close();
      root.innerHTML = '';
    };
  },
};

export default game;
