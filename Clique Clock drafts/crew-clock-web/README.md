# Crew Clock web prototype

Phone-sized web version of the Figma flow ("Crew Clock — App flow", node 222:8592), plus an iOS Lock Screen alarm with slide to stop. No install needed.

## Run

```bash
python3 clique-clock-web/server.py
```

It prints two URLs. Phones on the same Wi-Fi open the "Phones" one (for example `http://10.106.150.179:5190`). The IP can change when the Mac changes networks.

## Demo

1. Coach phone: Create account, Coach, name, Set up team, Send to team.
2. Player phone: Create account, Player, name, code `WSB482`, Yes, join team.
3. Either phone: tap "Ring the team now (demo)" on home. Players get the Lock Screen alarm, slide to stop, and land on "You're up". The coach watches people wake up live.

Tap anywhere once before ringing so the phone can play sound. In Safari, Share, Add to Home Screen makes it open full screen.

## Reset

- One phone: open `/?reset`, or tap your initial (top right on home).
- Everyone: restart the server. Demo state lives in memory only.

## Files

- `server.py` serves the app and syncs phones (Python standard library only).
- `index.html`, `styles.css`, `app.js` are the app. All screens are in `app.js` under `screens`.
- `assets/` holds the logo and team mark from Figma, and the home screen icon.
