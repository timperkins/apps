// Solfeggietto in C minor (H. 220) by C. P. E. Bach, one bar per line. It is nearly all a single
// running line; where the score has several notes at once, this keeps the highest.
const SCORE = `
  Eb3 C3 Eb3 G3 C4 Eb4 D4 C4 B3 G3 B3 D4 G4 F4 Eb4 D4
  Eb4 C4 Eb4 G4 C5 Eb5 D5 C5 D5 C5 B4 A4 G4 F4 Eb4 D4
  Eb4 C4 Eb4 G4 C5 Eb5 D5 C5 B4 G4 B4 D5 G5 F5 Eb5 D5
  Eb5 C5 Eb5 G5 C6 Eb6 D6 C6 D6 C6 B5 A5 G5 F5 Eb5 D5
  Eb5 C5 G4 Eb4 C4 C6 G5 Eb5 Ab5 F3 Ab3 C4 F4 Ab4 C5 Eb5
  D5 Bb4 F4 D4 Bb3 Bb5 F5 D5 G5 Eb3 G3 Bb3 Eb4 G4 Bb4 D5
  C5 A4 Ab4 A4 C5 A4 Ab4 A4 Eb5 C5 G4 A4 Eb5 C5 G4 A4
  D5 C5 F#4 A4 A5 C5 F#4 A4 F#5 C5 D4 A4 C5 A4 F#4 D4
  Bb4 G2 Bb2 D3 G3 Bb3 A3 G3 F#3 D3 F#3 A3 D4 C4 Bb3 A3
  Bb3 G3 Bb3 D4 G4 Bb4 A4 G4 A4 G4 F#4 E4 D4 C4 Bb3 A3
  Bb3 G3 Bb3 D4 G4 Bb4 A4 G4 F#4 D4 F#4 A4 D5 C5 Bb4 A4
  Bb4 G4 Bb4 D5 G5 Bb5 A5 G5 A5 G5 F#5 E5 D5 C5 Bb4 A4
  Bb4 G4 Bb4 D5 G5 D5 Bb4 G4 F3 G5 D5 B4 G4 B4 D5 G5
  C5 G4 G5 G4 C5 G4 G5 G4 B4 G4 F5 G4 B4 G4 F5 G4
  Eb5 C5 Eb5 G5 C6 G5 Eb5 C5 Bb3 C6 G5 E5 C5 E5 G5 C6
  F5 C5 C6 C5 F5 C5 C6 C5 E5 C5 Bb5 C5 E5 C5 Bb5 C5
  Ab5 F2 Ab2 C3 F3 Ab3 G3 F3 E3 C3 E3 G3 C4 Bb3 Ab3 G3
  Ab3 F3 Ab3 C4 F4 Ab4 G4 F4 G4 F4 E4 D4 C4 Bb3 Ab3 G3
  Ab3 F3 Ab3 C4 F4 Ab4 G4 F4 E4 C4 E4 G4 C5 Bb4 Ab4 G4
  Ab4 F4 Ab4 C5 F5 Ab5 G5 F5 G5 F5 E5 D5 C5 Bb4 Ab4 G4
  Ab4 F5 C5 Ab4 F4 C5 Ab4 F4 C4 Ab4 F4 C4 Ab3 F4 C4 Ab3
  C#3 Ab5 F5 E5 F5 G5 F5 E5 F5
  C3 Ab4 F4 E4 F4 G4 F4 E4 F4
  B2 D6 F5 G5 Ab5 G5 F5 Eb5 D5
  Eb5 G5 C6 G5 Bb5 Ab5 G5 F5 Eb5 D5
  C5 G4 G5 G4 C5 G4 G5 G4 B4 G4 F5 G4 B4 G4 F5 G4
  Bb4 G4 E5 G4 Bb4 G4 E5 G4 A4 Eb5 C6 Eb5 A4 Eb5 C6 Eb5
  Ab4 F4 D5 F4 Ab4 F4 D5 F4 G4 C#5 Bb5 C#5 G4 C#5 Bb5 C#5
  F#4 Eb4 C5 Eb4 F#4 Eb4 C5 Eb4 Eb4 C5 C6 C5 Eb4 C5 C6 C5
  Eb4 C5 Eb5 G5 C6 G5 Eb5 C5 G5 Eb5 C5 G4 F5 D5 B4 F4
  Eb4 C3 Eb3 G3 C4 Eb4 D4 C4 B3 G3 B3 D4 G4 F4 Eb4 D4
  Eb4 C4 Eb4 G4 C5 Eb5 D5 C5 D5 C5 B4 A4 G4 F4 Eb4 D4
  Eb4 C4 Eb4 G4 C5 Eb5 D5 C5 B4 G4 B4 D5 G5 F5 Eb5 D5
  Eb5 C5 Eb5 G5 C6 Eb6 D6 B5 C6 G5 Eb5 D5 C5 G4 Eb4 D4
  C4
`;

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** The melody as MIDI note numbers, where 60 is middle C. */
export const SOLFEGGIETTO: number[] = SCORE.trim()
  .split(/\s+/)
  .map((name) => {
    const accidental = name.includes('#') ? 1 : name.includes('b') ? -1 : 0;
    return STEPS[name[0]] + accidental + (Number(name.at(-1)) + 1) * 12;
  });
