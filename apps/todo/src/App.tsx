import { onAuthStateChanged, type User } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { Corkboard, SignInBoard } from './Corkboard';
import { PlainList } from './PlainList';
import { isAllowed } from './config';
import { auth, logOut, redirectError, signIn } from './firebase';

/** Today's date, re-rendered just after each local midnight. */
function useToday(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    const timer = setTimeout(() => setNow(new Date()), midnight.getTime() - Date.now() + 1000);
    const onVisible = () => document.visibilityState === 'visible' && setNow(new Date());
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [now]);
  return now;
}

/** Temporary switch between the corkboard and a plain HTML list, for testing iOS keyboard behaviour. */
function usePlainMode(): [boolean, () => void] {
  const [plain, setPlain] = useState(() => localStorage.getItem('todo-plain') === '1');
  const toggle = () => {
    localStorage.setItem('todo-plain', plain ? '0' : '1');
    setPlain(!plain);
  };
  return [plain, toggle];
}

function ModeToggle({ plain, onToggle }: { plain: boolean; onToggle: () => void }) {
  return (
    <button className="mode-toggle" onClick={onToggle}>
      {plain ? 'Show corkboard' : 'Show plain list'}
    </button>
  );
}

export function App() {
  const date = useToday();
  const [plain, togglePlain] = usePlainMode();
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => onAuthStateChanged(auth, setUser), []);
  useEffect(() => {
    redirectError().then((message) => message && setError(message));
  }, []);

  const DEMO = import.meta.env.DEV && new URLSearchParams(location.search).has('demo');
  if (DEMO || (user && isAllowed(user.email))) {
    return (
      <>
        <ModeToggle plain={plain} onToggle={togglePlain} />
        {plain ? <PlainList /> : <Corkboard date={date} />}
      </>
    );
  }

  // Still finding out who's signed in: show the bare cork until we know.
  if (user === undefined) return null;
  if (!user) {
    return (
      <SignInBoard
        date={date}
        label="Sign in with Google"
        message={error}
        onTap={() => {
          setError(null);
          signIn().catch((err) => setError(err.message));
        }}
      />
    );
  }
  return (
    <SignInBoard
      date={date}
      label="Use another account"
      message={`${user.email} doesn't have access to this list.`}
      onTap={() => void logOut()}
    />
  );
}
