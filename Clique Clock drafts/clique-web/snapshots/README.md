# Snapshot v1 (2026-12-02)

Saved before the group feedback round. Nothing was changed after this point when it was taken.

- Website files: v1-2026-12-02-web/
- Database setup at that point: v1-2026-12-02-migrations/
- Vercel deployment of this exact version: https://clique-clock-didjgdv6w-nathanwituks-projects.vercel.app
  (Vercel keeps every deployment. If it asks you to log in, open it while signed in to Vercel.)
- To bring it back: copy v1-2026-12-02-web/* into web/ and run `vercel deploy --prod --yes` from web/.

# Snapshot r10 (2026-12-07)

Saved after Nathan's Dec 7 notes and a phone test of the preview. **Live** at https://clique-clock.vercel.app since Dec 7 (migration 11 applied first).

- Website files: r10-2026-12-07-web/
- Database setup: r10-2026-12-07-migrations/ (includes `20261207000011_remove_day.sql`, applied to Supabase Dec 7)
- What changed: time dial counts down the screen and glides; AM / PM glow fades; new alarms start on "Pick a day"; silent sound unlock (no beep); sound pages (3 x 3 new alarm, 3 x 2 edit) with 8 new synth sounds; edit page with Alarm, Date and Location drawers; place suggestions (Photon); schedule cards in each alarm's sound colours with hold menu and swipe to delete (with Undo); deleting or changing the sound from a list card changes only that day; team list pushes home down and dims; Add Alarm page after the last alarm.
- Try it with fake data: serve r10-2026-12-07-web/ and open options/build.html#home.
- To ship it: push the migration to Supabase first, then copy r10-2026-12-07-web/* into web/ and run `vercel deploy --prod --yes` from web/.
