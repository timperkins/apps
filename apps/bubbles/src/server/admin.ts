import 'server-only';
import { getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

// On Firebase App Hosting the backend's default credentials are used.
function adminApp(): App {
  return getApps()[0] ?? initializeApp({ projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? 'apps-97595' });
}

let db: Firestore | undefined;

export function adminDb(): Firestore {
  db ??= getFirestore(adminApp(), process.env.NEXT_PUBLIC_FIRESTORE_DATABASE_ID || 'bubbles-preview');
  return db;
}

/** The signed-in Google user behind an `Authorization: Bearer <Firebase ID token>` header, or null. */
export async function verifyRequest(request: Request): Promise<{ uid: string } | null> {
  const header = request.headers.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return null;
  try {
    const decoded = await getAuth(adminApp()).verifyIdToken(token);
    if (decoded.firebase.sign_in_provider !== 'google.com' || !decoded.email_verified) return null;
    return { uid: decoded.uid };
  } catch {
    return null;
  }
}
