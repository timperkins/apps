// Name your new hire, then survive Doreen's job interview. She hires everyone.
import { useState, type FormEvent } from 'react';
import { unlockAudio } from '../audio/sound';
import { INTERVIEW, INTERVIEW_END, MANAGER } from '../game/content';
import { loadProfile, saveProfile, type Profile } from '../profile';

type Step = { kind: 'name' } | { kind: 'q'; i: number; reply?: string } | { kind: 'hired' };

export default function Onboarding({ onDone }: { onDone: (p: Profile) => void }) {
  const saved = loadProfile();
  const [name, setName] = useState(saved?.name ?? '');
  const [step, setStep] = useState<Step>({ kind: 'name' });
  const [answers, setAnswers] = useState<string[]>([]);
  const [ending] = useState(() => INTERVIEW_END[Math.floor(Math.random() * INTERVIEW_END.length)]);

  const submitName = (e: FormEvent) => {
    e.preventDefault();
    unlockAudio();
    if (name.trim()) setStep({ kind: 'q', i: 0 });
  };

  const finish = (all: string[]) => {
    // One of their answers follows them into the lobby as a "reference".
    const quote = all.length ? `"${all[Math.floor(Math.random() * all.length)]}"` : (saved?.interview ?? '');
    const profile = { name: name.trim().slice(0, 14), interview: quote };
    saveProfile(profile);
    onDone(profile);
  };

  if (step.kind === 'name') {
    return (
      <main className="screen onboarding">
        <h1 className="logo">
          Daycare
          <br />
          Simulator
        </h1>
        <p className="dim">Day one at Tiny Tots Daycare. Everything is behind. Everything is sticky.</p>
        <form className="stack" onSubmit={submitName}>
          <label className="dim small" htmlFor="name">
            Name your new hire
          </label>
          <input
            id="name"
            value={name}
            maxLength={14}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            autoComplete="off"
            autoFocus
          />
          <button type="submit" className="big-btn" disabled={!name.trim()}>
            Go to the job interview
          </button>
        </form>
        {saved && (
          <button className="link" onClick={() => finish([])} disabled={!name.trim()}>
            Skip the interview (I already work here)
          </button>
        )}
      </main>
    );
  }

  if (step.kind === 'hired') {
    return (
      <main className="screen onboarding">
        <div className="manager">👩‍💼☕</div>
        <div className="speech">{ending}</div>
        <div className="badge">
          <div className="dim small">TINY TOTS DAYCARE · STAFF</div>
          <div className="badge-name">{name}</div>
          <div className="dim small">Position: whatever needs doing</div>
        </div>
        <button className="big-btn" onClick={() => finish(answers)}>
          Clock in
        </button>
      </main>
    );
  }

  const q = INTERVIEW[step.i];
  const next = () => {
    if (step.i + 1 < INTERVIEW.length) setStep({ kind: 'q', i: step.i + 1 });
    else setStep({ kind: 'hired' });
  };
  return (
    <main className="screen onboarding">
      <div className="dim small">
        Job interview with {MANAGER}, the manager · {step.i + 1}/{INTERVIEW.length}
      </div>
      <div className="manager">{step.reply ? '👩‍💼' : '😩'}</div>
      <div className="speech">{step.reply ?? q.q}</div>
      {step.reply ? (
        <button className="big-btn" onClick={next}>
          {step.i + 1 < INTERVIEW.length ? 'Uh… okay' : '…Did I get the job?'}
        </button>
      ) : (
        <div className="stack">
          {q.answers.map((a) => (
            <button
              key={a.text}
              className="reply"
              onClick={() => {
                setAnswers((x) => [...x, a.text]);
                setStep({ kind: 'q', i: step.i, reply: a.reply });
              }}
            >
              {a.text}
            </button>
          ))}
        </div>
      )}
    </main>
  );
}
