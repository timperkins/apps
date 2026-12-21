# Family Night

A big job wheel at [family-night.trom.dev](https://family-night.trom.dev). Five jobs (Conducting, Lesson, Game,
Treat, ?Mystery?) for five people (Tim, Penny, Owen, Roger, Calvin). Once a week, push the button: Archie the stick
figure hauls the wheel round by one job, so everyone gets a new one, then the mystery job is revealed.

- **Jobs and names** are in `src/jobs.ts`. Saved weeks refer to mystery jobs by position, so add new ones at the end.
- **Mystery jobs** don't repeat until all fifty have been used (`src/state.ts`).
- **Shared**: the week is one Firestore document, `wheel/current`. Every open device plays the turn when any one of them
  pushes the button, and two pushes at once turn it once. Anyone with the link can turn it.
- **Accidents**: turning again within 3 days asks first, and "Undo last turn" goes back one week.
- **Archie** (`src/archie.ts`) is plain math: `wheelAt(t)` and `archieAt(t)` give the wheel angle and pose at a time,
  and the hands follow the peg being pulled.
- Sounds are made in the browser (`src/sound.ts`). With reduced motion on, the wheel goes straight to the result.

```sh
npm run dev        # local, saves in this browser only
npm test
npm run typecheck
npm run build
```

To run against the Firebase emulators, set `VITE_USE_EMULATORS=true` and `VITE_FIRESTORE_DATABASE_ID=family-night-preview`.
