# Thought Bubbles

A little productivity board at [bubbles.trom.dev](https://bubbles.trom.dev): the categories of
things you're responsible for float as thought bubbles above your head.

- Sign in with Google. Anyone can, and each person gets their own private bubbles, to-dos and
  photo under `users/{email}`; `firestore.rules` keeps everyone out of everyone else's.
- The first time, pick a photo of yourself and tap the top of your head in it. The photo is shrunk
  to a JPEG and stored in Firestore (`users/{email}/photo/background`, with the head mark), so it's
  never in this public repo or on the public site. Change either from the `⋯` menu.
- Tap **+** to add a bubble. It finds an open spot near the head and opens for naming.
- Tap a bubble to open it into a big cloud with its to-do list (the cursor starts in "Add a to-do"): add, tick, edit or delete items.
- Each bubble gets a little cartoon drawn by AI from its name. The browser (`src/board/art.ts`)
  asks the app's server route `/api/draw` (`src/server/draw.ts`), which checks the Firebase ID
  token, counts the drawing against a daily allowance of 30 per person (`drawQuota/{uid}`, server
  only) and calls Gemini's image model with the project's `GEMINI_API_KEY` secret. It's shrunk to a 112px PNG and stored on the bubble. Until it's drawn, or if drawing
  fails, an emoji inferred from the name shows (`src/board/icons.ts`, using emojibase's keywords). Tap
  the picture in an opened bubble to describe what you want and redraw it, or pick any emoji.
- The `✓ To-dos` button opens a see-through sidebar with every open to-do from every bubble;
  checking one off (there or in an opened bubble) throws a party (`src/board/party.ts`): a crowd of
  stick figures pops up to clap, jump for joy and wave tiny flags, confetti cannons fire and a
  cheer bounces across the screen, and a cartoon movie star (an original character, not a real
  actor) pops in to wink, give a thumbs up and cheer you on with a nod to a famous film. Check off
  more while they're up for a combo.
- **Tidy up** arranges the bubbles; tap again for another arrangement (fan, circle, rows, evenly
  spaced, spiral). Bubbles shrink only when the window gets smaller than they were arranged for.
- Ctrl+Z / ⌘Z (or the toast's Undo) undoes the last change: moving, tidying, adding, deleting,
  renaming, pictures and to-dos.
- Drag a bubble to move it. A trail of circles always connects it back to the head.
- Tap **×** (or "Let go of this bubble") to delete one. Undo is offered for 5 seconds.

It's a Next.js app on Firebase App Hosting (one backend, `bubbles`; there are no branch previews, so merging to `main` deploys straight to prod). The board
itself is plain DOM code in `src/board/`, started by `src/app/page.tsx` in the browser.

Data lives in Firestore database `bubbles` (`bubbles-preview` for local dev),
under `users/{email}/bubbles/{id}` (`text`, `color`, `x`, `y`, `items[]`, `createdAt`).

The tails start on a head-sized ellipse below the mark, and new bubbles avoid a face-sized box
under it (`headParts` in `src/board/model.ts`, sized from a typical portrait photo).

```sh
npm run dev          # local, uses the bubbles-preview database
npm test             # unit tests
npm run test:rules   # firestore.rules against the emulator (needs Java 25+)
npm run typecheck    # TypeScript
npm run build        # Next.js build
```
