# Thought Bubbles

A little productivity board at [bubbles.trom.dev](https://bubbles.trom.dev): the categories of
things Tim is responsible for float as thought bubbles above his head.

- Sign in with Google. Only `tjp503@gmail.com` can get in, enforced in `firestore.rules` (and
  mirrored in `src/config.ts` for the UI).
- The first time, pick the background photo. It's shrunk to a JPEG and stored in Firestore
  (`users/{email}/photo/background`), so it's never in this public repo or on the public site.
  Change it later from the `⋯` menu.
- Tap **+** to add a bubble. It finds an open spot near the head and opens for naming.
- Tap a bubble to open it into a big cloud with its to-do list: add, tick, edit or delete items.
- Drag a bubble to move it. A trail of circles always connects it back to the head.
- Tap **×** (or "Let go of this bubble") to delete one. Undo is offered for 5 seconds.

Data lives in Firestore database `bubbles` (`bubbles-preview` for branch previews and local dev),
under `users/{email}/bubbles/{id}` (`text`, `color`, `x`, `y`, `items[]`, `createdAt`).

The head position (used for the tails and for keeping new bubbles off the face) is set in
`src/model.ts` as fractions of the photo, measured on Tim's photo.

```sh
npm run dev          # local, uses the preview database
npm test             # unit tests
npm run test:rules   # firestore.rules against the emulator (needs Java 25+)
npm run build        # typecheck + build
```
