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
- Each bubble gets a little cartoon drawn by AI from its name (`src/art.ts`, Firebase AI Logic with
  the Gemini image model, billed to the Firebase project; needs AI Logic turned on in the Firebase
  console). It's shrunk to a 112px PNG and stored on the bubble. Until it's drawn, or if drawing
  fails, an emoji inferred from the name shows (`src/icons.ts`, using emojibase's keywords). Tap
  the picture in an opened bubble to describe what you want and redraw it, or pick any emoji.
- The `✓ To-dos` button opens a see-through sidebar with every open to-do from every bubble;
  checking one off sets off confetti.
- Drag a bubble to move it. A trail of circles always connects it back to the head.
- Tap **×** (or "Let go of this bubble") to delete one. Undo is offered for 5 seconds.

Data lives in Firestore database `bubbles` (`bubbles-preview` for branch previews and local dev),
under `users/{email}/bubbles/{id}` (`text`, `color`, `x`, `y`, `items[]`, `createdAt`).

The tails start on a head-sized ellipse below the mark, and new bubbles avoid a face-sized box
under it (`headParts` in `src/model.ts`, sized from a typical portrait photo).

```sh
npm run dev          # local, uses the preview database
npm test             # unit tests
npm run test:rules   # firestore.rules against the emulator (needs Java 25+)
npm run build        # typecheck + build
```
