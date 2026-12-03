# TODO Tim and Penny

A shared checklist (titled with today's date) at [todo.trom.dev](https://todo.trom.dev). Google sign-in; only
`tjp503@gmail.com` and `penny.perkins19@gmail.com` can get in, enforced in `firestore.rules`
(and mirrored in `src/config.ts` for the UI). Both accounts share one board.

- Coloured sections with titles: tap a title or `⋯` to rename, recolour or delete.
- Drag items to reorder within a section (press and hold on a phone).
- Tap the checkbox to complete an item: it stays where it is, struck through, until midnight
  (local time on the device), then moves to the section's
  collapsed **Completed (n)** list. Untick it there to bring it back.
- Tap an item's text to edit it; clearing the text or tapping `×` deletes it.

Data lives in Firestore database `todo` (`todo-preview` for branch previews and local dev), as
two collections: `sections` and `items` (`sectionId`, `text`, `order`, `done`, `completedAt`,
`createdBy`, `completedBy`). The client listens to both in real time.

```sh
npm run dev         # local, uses the preview database
npm test            # unit tests
npm run test:rules  # security rules against the Firestore emulator (needs Java)
npm run build
```
