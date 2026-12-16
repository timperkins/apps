# chosen (redirect)

chosen.trom.dev was the old home of the finger picker, which now lives in `apps/choozie` at https://choozie.trom.dev.

This app keeps the old Hosting site (`trom-chosen`) up only to send people there:

- Every path serves `index.html`, which redirects to https://choozie.trom.dev/.
- `sw.js` replaces the old app's service worker, so phones that installed the old PWA drop its cache and move to the new address instead of running the old version offline.
