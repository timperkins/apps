# Games served at `rog.trom.dev/<name>/`

Firebase allows 36 Hosting sites per project and `apps-97595` is full, so new ROG games live here
instead of getting their own `<name>.trom.dev` site.

To add a game:

1. Put it in `games/<name>/` (lowercase, dashes) as a self-contained Vite app: its own `package.json`,
   `package-lock.json`, `index.html`, `src/`, and a `build` script that typechecks and writes to `dist/`
   (for example `"build": "tsc --noEmit && vite build"`). Copying `apps/lava-escape` is a good start.
   Don't add `app.json` or `firebase.json`: the game deploys with the picker.
2. Keep `base: './'` in its `vite.config.ts` so it works under `/<name>/` and on preview channels.
   Use only relative links to its own files.
3. All games share the `rog.trom.dev` origin, so prefix `localStorage` keys and BroadcastChannel names
   with the game's name, and give PeerJS ids a game-specific prefix (like `trom-<name>-`).
4. Add a card to `GAMES` in `../src/main.ts` with `path: true`.

`npm run build` in `apps/rog` builds the picker, then every game into `dist/<name>/`
(`scripts/build-games.mjs`). To build one game: `node scripts/build-games.mjs <name>`.
For local work, run `npm install` and `npm run dev` inside the game's own folder.
