// Full-screen panels between the action: lobby, day intro, the nightly reviews, the heist
// and the two endings.
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { COLORS, DAY_NAMES, DAYS } from '../game/constants';
import { DAY_INTROS, RIVAL } from '../game/content';
import { ITEMS, level, type ItemId } from '../game/items';
import type { GameState } from '../game/types';

export function Stars({ value, size = 22 }: { value: number; size?: number }) {
  return (
    <span className="stars" style={{ fontSize: size }}>
      {Array.from({ length: 10 }, (_, i) => {
        const fill = Math.max(0, Math.min(1, value - i));
        return (
          <span key={i} className="star">
            <span className="star-bg">★</span>
            <span className="star-fg" style={{ width: `${fill * 100}%` }}>
              ★
            </span>
          </span>
        );
      })}
    </span>
  );
}

function PlayerList({ s }: { s: GameState }) {
  return (
    <ul className="players">
      {Object.values(s.players).map((p) => (
        <li key={p.id}>
          <span className="dot" style={{ background: COLORS[p.color % COLORS.length] }} />
          <b>{p.name}</b>
          {p.interview && <span className="dim small"> · {p.interview}</span>}
        </li>
      ))}
    </ul>
  );
}

export function Lobby({ s, code, isHost, onStart }: { s: GameState; code: string; isHost: boolean; onStart: () => void }) {
  const [qr, setQr] = useState('');
  const url = `${location.origin}/play/${code}`;
  useEffect(() => {
    QRCode.toDataURL(url, { margin: 1, width: 220 }).then(setQr, () => setQr(''));
  }, [url]);
  const n = Object.keys(s.players).length;
  return (
    <div className="panel lobby">
      <h1>Tiny Tots Daycare</h1>
      <p className="dim">Up to 6 new hires. Everyone plays on their own phone or computer.</p>
      {code !== 'solo' && (
        <div className="join">
          {qr && <img src={qr} alt="QR code to join" width={150} height={150} />}
          <div>
            <div className="dim small">Room code</div>
            <div className="code">{code}</div>
            <div className="dim small">{url.replace(/^https?:\/\//, '')}</div>
          </div>
        </div>
      )}
      <h3>New hires ({n}/6)</h3>
      <PlayerList s={s} />
      <HowTo />
      {isHost ? (
        <button className="big-btn" onClick={onStart} disabled={n < 1}>
          Start Day 1 😬
        </button>
      ) : (
        <p className="dim">Waiting for the host to open the doors…</p>
      )}
    </div>
  );
}

export function HowTo() {
  return (
    <div className="howto">
      <p>
        <b>Move</b> WASD / arrows or drag the left side of the screen. <b>Grab</b> (E) picks up and puts down babies, toys and
        bottles. <b>Use</b> (hold Space) does the chore in front of you.
      </p>
      <ul>
        <li>🍼 Hungry: make a bottle at the stove, carry it over, hold Use. Too hot and it burns.</li>
        <li>💩 Dirty: put the baby on a changing table and hold Use. 💥 Blowouts need two people.</li>
        <li>🥱 Tired: carry the baby and hold Use to rock, then Grab at a crib and lower them gently.</li>
        <li>☎️ Phone, 🧽 messes, 🧸 toys (into the bin), 📦 deliveries (two people).</li>
        <li>❗ Parents at the front desk: press Use to talk, and hand over the right baby at pickup.</li>
      </ul>
      <p>Reach 10 stars on Yowl by day 7, or Tiny Tots closes forever.</p>
    </div>
  );
}

export function Intro({ s }: { s: GameState }) {
  const items = Object.entries(s.items) as [ItemId, number][];
  return (
    <div className="panel intro">
      <div className="dim">
        Day {s.day} of {DAYS}
      </div>
      <h1>{DAY_NAMES[s.day - 1]}</h1>
      <p className="lede">{DAY_INTROS[s.day - 1]}</p>
      {s.day === 1 && (
        <p className="rival-note">
          Next door: <b>{RIVAL}</b>. ★ 10.0. Hot staff. Perfect babies. They will be watching. And laughing.
        </p>
      )}
      {items.length > 0 && (
        <div className="loot">
          <div className="dim small">Stolen goods in play</div>
          {items.map(([id, lvl]) => (
            <span key={id} className="chip">
              {ITEMS[id].emoji} {ITEMS[id].name}
              {lvl > 1 ? ` ×${lvl}` : ''}
            </span>
          ))}
        </div>
      )}
      <div className="countdown">Doors open in {Math.ceil(s.timer)}…</div>
    </div>
  );
}

export function ReviewPanel({ s, me, onReady }: { s: GameState; me: string; onReady: () => void }) {
  const r = s.results[s.results.length - 1];
  if (!r) return null;
  const meP = s.players[me];
  const best = Math.max(...s.results.map((x) => x.stars));
  const last = s.day >= DAYS;
  return (
    <div className="panel review">
      <div className="yowl">
        <span className="yowl-logo">yowl</span> <span className="dim small">reviews for</span> <b>Tiny Tots Daycare</b>
      </div>
      <h2>
        Day {r.day}: {r.stars} / 10
      </h2>
      <Stars value={r.stars} size={26} />
      <div className="compare dim small">
        {RIVAL}: <span className="gold">★ 10.0</span> (4,812 reviews) · Your best: {best}
      </div>
      <div className="breakdown">
        {r.breakdown.map((b) => (
          <div key={b.label} className="bar-row">
            <span>{b.label}</span>
            <div className="bar">
              <div
                style={{
                  width: `${b.score * 100}%`,
                  background: b.score > 0.75 ? '#43a047' : b.score > 0.45 ? '#ffb300' : '#e53935',
                }}
              />
            </div>
          </div>
        ))}
      </div>
      <div className="reviews">
        {r.reviews.map((rv, i) => (
          <div key={i} className="rv">
            <div>
              <b>{rv.who}</b> <Stars value={rv.stars} size={11} />
            </div>
            <div>{rv.text}</div>
          </div>
        ))}
      </div>
      <div className="dim small">
        {r.stats.feeds} feeds · {r.stats.changes} diapers · {r.stats.naps} naps · {r.stats.cleaned} messes cleaned ·{' '}
        {r.stats.answered}/{r.stats.calls} calls · {r.stats.stormed} parents stormed off
      </div>
      <p className="next-note">
        {r.stars >= 10
          ? 'TEN STARS. Is this... real?'
          : last
            ? 'That was day 7…'
            : 'Tonight, you all sneak into the rival daycare. Each of you steals one thing.'}
      </p>
      <button className="big-btn" onClick={onReady} disabled={meP?.ready}>
        {meP?.ready ? 'Waiting for the others…' : r.stars >= 10 || last ? 'See what happens' : 'Sneak next door 🥷'}
      </button>
      <div className="dim small">
        Ready: {Object.values(s.players).filter((p) => p.ready).length}/{Object.keys(s.players).length}
      </div>
    </div>
  );
}

export function HeistPanel({ s, me, onSteal }: { s: GameState; me: string; onSteal: (id: ItemId) => void }) {
  const p = s.players[me];
  return (
    <div className="panel heist">
      <h1>🥷 Night heist</h1>
      <p className="lede">{s.heistText}</p>
      <p>Grab ONE thing before the motion lights come on ({Math.ceil(s.timer)}s).</p>
      <div className="cards">
        {p?.stealOptions.map((id) => {
          const item = ITEMS[id];
          const lvl = level(s.items, id);
          return (
            <button
              key={id}
              className={`card ${p.stole === id ? 'picked' : ''}`}
              disabled={!!p.stole}
              onClick={() => onSteal(id)}
            >
              <div className="card-emoji">{item.emoji}</div>
              <b>
                {item.name}
                {lvl > 0 ? ` (have ×${lvl})` : ''}
              </b>
              <span className="small">{item.desc}</span>
            </button>
          );
        })}
      </div>
      <ul className="players">
        {Object.values(s.players).map((x) => (
          <li key={x.id}>
            <span className="dot" style={{ background: COLORS[x.color % COLORS.length] }} />
            {x.name}: {x.stole ? `${ITEMS[x.stole].emoji} ${ITEMS[x.stole].name}` : 'sneaking…'}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Ending({ s, isHost, onAgain }: { s: GameState; isHost: boolean; onAgain: () => void }) {
  const won = s.phase === 'won';
  return (
    <div className={`panel ending ${won ? 'won' : 'lost'}`}>
      {won ? (
        <>
          <h1>⭐ TEN STARS ⭐</h1>
          <p className="lede">
            Tiny Tots Daycare hit a perfect 10 on day {s.day}. Doreen cried a single tear into her cold coffee. Next door, {RIVAL}{' '}
            is quietly updating their résumés.
          </p>
        </>
      ) : (
        <>
          <h1>CLOSED FOREVER</h1>
          <p className="lede">
            Seven days. Best rating: {Math.max(...s.results.map((r) => r.stars))} stars. The landlord is changing the locks. The
            rival staff are watching from their window, eating artisanal popcorn and slow clapping.
          </p>
          <p className="rival-note">“Come work for us! Just kidding. You couldn't handle it.” 💅</p>
        </>
      )}
      <div className="history">
        {s.results.map((r) => (
          <div key={r.day}>
            {DAY_NAMES[r.day - 1]}: <Stars value={r.stars} size={12} /> {r.stars}
          </div>
        ))}
      </div>
      {isHost ? (
        <button className="big-btn" onClick={onAgain}>
          Try again
        </button>
      ) : (
        <p className="dim">The host can start a new week.</p>
      )}
    </div>
  );
}
