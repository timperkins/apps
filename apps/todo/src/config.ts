// The only accounts that can use the app. firestore.rules has the same list; keep them in sync.
export const ALLOWED_EMAILS = ['tjp503@gmail.com', 'penny.perkins19@gmail.com'];

export function isAllowed(email: string | null | undefined): boolean {
  return !!email && ALLOWED_EMAILS.includes(email.toLowerCase());
}

// How long a completed item stays on the board before it moves to the section's completed list.
export const COMPLETED_STAYS_MS = 24 * 60 * 60 * 1000;

export const SECTION_COLORS = [
  '#e4572e', // red
  '#f29e4c', // orange
  '#e9c46a', // yellow
  '#2a9d8f', // teal
  '#4f8a3c', // green
  '#3a86ff', // blue
  '#7b5ea7', // purple
  '#d6619b', // pink
  '#5c6770', // slate
];
