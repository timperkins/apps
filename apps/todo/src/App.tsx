import { onAuthStateChanged, type User } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { BoardView } from './BoardView';
import { isAllowed } from './config';
import { auth, logOut, redirectError, signIn } from './firebase';

export function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => onAuthStateChanged(auth, setUser), []);
  useEffect(() => {
    redirectError().then((message) => message && setError(message));
  }, []);

  return (
    <div className="app">
      <header className="top">
        <h1>TODO Tim and Penny</h1>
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
  );
}
