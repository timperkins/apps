import { onAuthStateChanged, type User } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { BoardView } from './BoardView';
import { isAllowed } from './config';
import { auth, logOut, redirectError, signIn } from './firebase';

/** Today's date, e.g. "Thursday, December 3", re-rendered just after each local midnight. */
function useToday(): string {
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
  return now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

export function App() {
  const today = useToday();
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => onAuthStateChanged(auth, setUser), []);
  useEffect(() => {
    redirectError().then((message) => message && setError(message));
  }, []);

  return (
    <>
      <div className="status-bar-strip" aria-hidden="true" />
      <div className="scroller">
        <div className="app">
          <header className="top">
            <h1>{today}</h1>
            {user && (
              <button className="link" onClick={() => logOut()} title={user.email ?? ''}>
                {user.photoURL ? <img className="avatar" src={user.photoURL} alt="" referrerPolicy="no-referrer" /> : null}
                Sign out
              </button>
            )}
          </header>
          {user === undefined ? null : !user ? (
            <div className="gate">
              <button
                className="primary"
                onClick={() => {
                  setError(null);
                  signIn().catch((err) => setError(err.message));
                }}
              >
                Sign in with Google
              </button>
              {error && <p className="error">{error}</p>}
            </div>
          ) : !isAllowed(user.email) ? (
            <div className="gate">
              <p>{user.email} doesn't have access to this list.</p>
              <button className="primary" onClick={() => logOut()}>
                Use another account
              </button>
            </div>
          ) : (
            <BoardView />
          )}
        </div>
      </div>
    </>
  );
}
