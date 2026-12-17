// The only account that can use the app. firestore.rules has the same list; keep them in sync.
export const ALLOWED_EMAILS = ['tjp503@gmail.com'];

export function isAllowed(email: string | null | undefined): boolean {
  return !!email && ALLOWED_EMAILS.includes(email.toLowerCase());
}
