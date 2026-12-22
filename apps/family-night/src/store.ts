import { START, type WheelState } from './state';

/** `out`: nobody is signed in. `denied`: this account isn't on the family's list. */
export type Access = { status: 'in' | 'out' } | { status: 'denied'; email: string };

export interface Store {
  /** Calls back with the current state, and again whenever any device changes it. */
  watch(onState: (s: WheelState) => void, onAccess: (a: Access) => void, onError: (e: unknown) => void): void;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  /** Applies `change` only if the wheel is still at `from`, so two pushes at once count once. */
  update(from: WheelState, change: (s: WheelState) => WheelState): Promise<void>;
}

export const sameWeek = (a: WheelState, b: WheelState) => a.turns === b.turns && a.mystery === b.mystery;

const KEY = 'family-night-v1';

/** This browser only, with no sign-in: used for local development. */
function localStore(): Store {
  const read = (): WheelState => {
    try {
      return { ...START, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
    } catch {
      return START;
    }
  };
  let notify: (s: WheelState) => void = () => {};
  return {
    async signIn() {},
    async signOut() {},
    watch(onState, onAccess) {
      notify = onState;
      onAccess({ status: 'in' });
      onState(read());
      addEventListener('storage', (e) => e.key === KEY && onState(read()));
    },
    async update(from, change) {
      const s = read();
      if (!sameWeek(s, from)) return;
      const next = change(s);
      localStorage.setItem(KEY, JSON.stringify(next));
      notify(next);
    },
  };
}

export async function openStore(): Promise<Store> {
  const database = import.meta.env.VITE_FIRESTORE_DATABASE_ID;
  return database ? (await import('./firestore')).firestoreStore(database) : localStore();
}
