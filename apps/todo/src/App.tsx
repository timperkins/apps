import { onAuthStateChanged, type User } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { Corkboard, SignInBoard } from './Corkboard';
import { isAllowed } from './config';
import { auth, logOut, redirectError, signIn } from './firebase';

export function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => onAuthStateChanged(auth, setUser), []);
  useEffect(() => {
    redirectError().then((message) => message && setError(message));
  }, []);

  const DEMO = import.meta.env.DEV && new URLSearchParams(location.search).has('demo');
  if (DEMO || (user && isAllowed(user.email))) return <Corkboard />;

  // Still finding out who's signed in: show the bare cork until we know.
  if (user === undefined) return null;
  if (!user) {
    return (
      <SignInBoard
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
      label="Use another account"
      message={`${user.email} doesn't have access to this list.`}
      onTap={() => void logOut()}
    />
  );
}
