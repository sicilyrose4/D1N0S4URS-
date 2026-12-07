# Dec 7 mockup code

Playwright scripts that rendered Nathan's Dec 7 before/after pictures and videos (repo: `Crit notes/Nathan-NotesDec7/`).
They load the real app at `http://localhost:5191/options/build.html` (fake data) and patch it in the browser only.

Use them as the starting point when building the approved changes:
- `lib.mjs`: the dial patches (numbers count down, glide, no default day) as string replacements of `editor.js`.
- `inpage.js`: the 8 new sounds (names, icons, gradients, micro-animations) and the sound pages with dots.
- `edit-inpage.js`: the new edit page (2 boxes, Alarm / Date / Location drawers, keyboard space).
- `cards-inpage.js`: schedule card styles (B "sound color" was picked), hold menu blur, swipe-to-delete (style 3 with Undo was picked).
- `home.mjs`: the Add Alarm page after the last alarm (option 2 was picked) as patches of `app.js`.
- `misc.mjs`: team dropdown push + dim, and the photo burst (on hold).

Run: `node <script>.mjs` with the `clique-web` preview server on port 5191. Playwright path is set in `lib.mjs`.
