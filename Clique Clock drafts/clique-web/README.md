# Clique (web app)

The live Clique app: https://clique-clock.vercel.app

A team's owner and editors set alarms. When one rings, everyone slides to stop and the team sees who's up live. No logins: each phone gets its own device id.

## What's here

- `web/`: the app (plain HTML, CSS and JavaScript, no build step).
  - `web/options/`: the design review pages the group picks from, live at https://clique-clock.vercel.app/options/. Each page has working phones side by side.
    - Round 1 (12-02): `home.html`, `ringing.html`, `schedule.html`, `editor.html`, `onboarding.html`, `logo.html`
    - Round 2 (12-02): `day-overlay.html` (5 options), `editor2.html` (3 options)
    - Round 3 (12-02): `editor-r3.html` (LED dot time wheels), `day-overlay-r3.html` (option 5 refined)
  - `switcher-options.html`, `week-options.html`: earlier explorations.
- `supabase/migrations/`: the database and server functions, applied in order.
- `test_flow.py`: an end-to-end check against the server. Run `python3 test_flow.py`.
- `snapshots/`: V1 exactly as the group tested it on 12-02, saved before the feedback round.
- `feedback-2026-12-02.md`: the group's feedback, decisions, and picks from every review round. This is the spec for the next build.

## Run it

```bash
cd web
python3 -m http.server 5191
```

Then open http://localhost:5191. It talks to the real server.

## How it's built

- Server: Supabase (Postgres). Tables have row level security on, and phones only call `cc_*` server functions.
- Hosting: Vercel.
- Style C "Scoreboard": LED dot digits, Fustat and SF Pro, lime and gold, dark texture, glass containers.

Designs are also in Figma, "Bring People Together", page Claude.
