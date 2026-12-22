import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { unlockAudio } from '../audio/sound';
import { isValidCode, normalizeCode } from '../net/codes';
import { ensureUser } from '../net/firebase';
import { createRoom } from '../net/rooms';
import type { Profile } from '../profile';
import Onboarding from '../ui/Onboarding';
import { HowTo } from '../ui/overlays';
import { SOLO } from './Host';

export default function Home() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!profile) return <Onboarding onDone={setProfile} />;

  const create = async () => {
    unlockAudio();
    setBusy(true);
    setError('');
    try {
      const user = await ensureUser();
      const room = await createRoom(user.uid);
      navigate(`/host/${room}`, { state: { onboarded: true } });
    } catch (err) {
      console.error(err);
      setError('Could not open a game. Check your connection and try again.');
      setBusy(false);
    }
  };

  const join = (e: FormEvent) => {
    e.preventDefault();
    unlockAudio();
    if (isValidCode(code)) navigate(`/play/${code}`, { state: { onboarded: true } });
  };

  return (
    <main className="screen">
      <h1 className="logo small-logo">Daycare Simulator</h1>
      <p>
        Welcome aboard, <b>{profile.name}</b>.
      </p>
      <button className="big-btn" onClick={create} disabled={busy}>
        {busy ? 'Unlocking the doors…' : 'Open the daycare (host a game)'}
      </button>
      <p className="dim small">Your device runs the game. Up to 5 coworkers join with a code.</p>
      <button onClick={() => navigate(`/host/${SOLO}`, { state: { onboarded: true } })}>Practice alone</button>
      <form className="row" onSubmit={join}>
        <input
          className="code-input"
          value={code}
          onChange={(e) => setCode(normalizeCode(e.target.value))}
          placeholder="CODE"
          autoCapitalize="characters"
          autoComplete="off"
          aria-label="Room code"
        />
        <button type="submit" disabled={!isValidCode(code)}>
          Join
        </button>
      </form>
      {error && <p className="bad">{error}</p>}
      <button className="link" onClick={() => setProfile(null)}>
        Change name or redo the interview
      </button>
      <HowTo />
    </main>
  );
}
