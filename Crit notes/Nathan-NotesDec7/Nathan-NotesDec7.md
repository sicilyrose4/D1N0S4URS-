# Nathan's notes, Dec 7 2026

Feedback on the round 6 build of Clique (live at https://clique-clock.vercel.app, `?r=9`).
Nothing is built yet. This page holds the notes, what the app does now, the plan for each note, and a picture of the change.

Pictures are the real app on a 390 x 844 phone screen. The "New" pictures apply the change in the preview browser only, so the app code is untouched.

## All notes at a glance

| # | Note | Area | Size | Picture |
|---|---|---|---|---|
| 1 | Alarm numbers should count down the screen, not up | Set alarm, time | Small | [01](01-time-dial.png), [video](dial.mp4) |
| 2 | AM / PM pick should tint its side of the gradient | Set alarm, time | Small | [01](01-time-dial.png) |
| 3 | Dials need real velocity and less friction so a fast flick glides | Set alarm, time | Medium | [video](dial.mp4) |
| 4 | No default day. Start at "Pick a day" with nothing chosen | Set alarm, day | Small | [02](02-pick-a-day.png) |
| 5 | Silent becomes a tile. Sounds go in 3 x 3 pages with dots. Page 1 ends with Silent and Your own | Set alarm, sound | Medium | [03](03-sound-pages.png) |
| 6 | Edit is a drawer of rows with chevrons: Alarm, Sound, Date, Name, Location, Rings for | Edit alarm | Large | [04](04-edit-drawer.png) |
| 7 | Location suggests places as you type, with no API key | Set and edit alarm | Medium | [05](05-location.png) |
| 8 | Holding a card in the Schedule list gives Edit, Pause, Delete | Schedule | Small | [06](06-hold-menu.png) |
| 9 | Join / Create team dropdown pushes the page down instead of covering it. Smoother lime and blue | Team switcher | Small | [07](07-team-dropdown.png), [video](switch.mp4) |
| 10 | With one alarm, home always has a green plus page to swipe to, to chain another alarm | Home | Small | [08](08-home-plus.png) |
| 11 | A green "success" animation when a team photo is locked in. Maybe reused in other places | Create team | Small | [video](lockin.mp4) |
| 12 | Find a free set of animated icons to use instead of drawing our own | Whole app | Research done | below |
| 13 | Opening the link plays one beep of the alarm sound | Sound | Small | below |

---

## 1. Numbers count down the screen

**Now:** the time wheels put bigger numbers above the centre (`makeWheel` in `editor.js`, "Higher values sit above the centre").
**Plan:** flip the direction so 06, 07, 08 run top to bottom, and drag, tap and the mouse wheel follow. This is one sign change in the wheel plus the drag math.

![Time dial](01-time-dial.png)

## 2. AM / PM tints its side

**Now:** the grainy band at the bottom is the same green-to-blue for AM and PM. Only the white pill moves.
**Plan:** the picked side glows strong and the other side fades: AM makes the left (green) side bright, PM makes the right (blue) side bright. The color slides across in about half a second. The word that isn't picked dims a little.

## 3. Dial glide (velocity and friction)

**Now:** on release the wheel jumps ahead by a fixed guess from the last finger move, then eases in. Fast flicks stop short and feel sticky.
**Plan:**
- Measure the flick speed from the last 80 ms of the finger, not one sample.
- Keep the wheel moving at that speed and slow it with friction, close to the iPhone's own scroll feel (0.997 per ms).
- When it gets slow, settle softly on the nearest number with a haptic tick per number.

The video shows the same two flicks on the current wheel (left, "NOW") and the new one (right, "NEW").

[dial.mp4](dial.mp4)

## 4. No default day

**Now:** a new alarm opens with tomorrow already picked (`dates: [tomorrow]`), and step 2 says "Tomorrow, Dec 8".
**Plan:** start with no day. Step 2 reads "Pick a day" and Next shows "Pick a day first" until one is tapped (this check already exists). Opening the editor from a day in Schedule still picks that day.

![Pick a day](02-pick-a-day.png)

## 5. Sound pages

**Now:** 8 sounds and Your own in one 3 x 3 grid, and Silent as a wide row under it.
**Plan:**
- Sounds sit in swipeable 3 x 3 pages with dots under them.
- Page 1: Classic Bell, Marimba, Radar Ping, Buzzer, Stadium Horn, Air Horn, Wind Chimes, then **Silent** and **Your own** in the bottom right.
- Page 2: Sunrise plus new sounds. The faded names in the picture are placeholders.
- Silent's "a reminder, no ring" note moves to the sound label above the grid when Silent is picked.

![Sound pages](03-sound-pages.png)

## 6. Edit drawer

**Now:** tapping an alarm opens one long sheet with small wheels, LED AM / PM, days and every field at once.
**Plan:** the edit sheet becomes a list of rows, each with its current value and a chevron:
- Alarm (5:30 AM)
- Sound (Classic Bell)
- Date (Weekdays)
- Name
- Location
- Rings for

Tapping a row opens only that thing, reusing the new pieces from Set alarm: the long time path, the day picker, the sound pages, the Rings for list. Delete stays at the bottom. This also settles the round 6 question about bringing the new time screen into quick edit.

![Edit drawer](04-edit-drawer.png)

## 7. Location suggestions

**Now:** Location is a plain text box.
**Plan:** as you type (after 3 letters, 0.3 s pause), show up to 4 places under the field. Tapping a place fills it in; you can still type anything.
- Source: **Photon** (photon.komoot.io), a free OpenStreetMap search. It needs no key and works from the browser. Tested: a search for "crossfit gym" returned real gyms.
- Results are worldwide unless we pass a nearby point. Options: ask for the phone's location once, or use the team's past locations.
- If Photon is slow or down, the box still works as plain text.
- Not Nominatim: its rules don't allow type-as-you-go search.

The results in the picture are sample results.

![Location](05-location.png)

## 8. Hold menu in the Schedule list

**Now:** the hold menu (Edit, Pause this day, Delete) only exists inside the day view. The list cards under the week only open the day.
**Plan:** holding a list card does the same thing as in the day view: the card lifts, the rest blurs, and the menu grows from it. The menu code is reused. Hold works by timer, since iPhone Safari doesn't send a "hold" event.

![Hold menu](06-hold-menu.png)

## 9. Team dropdown pushes the page

**Now:** the team list drops over the home screen. The lime (Join) and blue (Create) glows have visible edges.
**Plan:** home slides down under the list, like opening a section, and slides back up on close. The glows keep both colors with a softer, longer fade.

![Team dropdown](07-team-dropdown.png)

[switch.mp4](switch.mp4) (left is now, right is new)

## 10. Green plus page on home

**Now:** with one alarm, home is a single page.
**Plan:** home always ends with one more page: a big green plus, "Add another alarm". It shows when there is one alarm (as asked), and probably after the last alarm too. Tapping it opens Set alarm. Members who can't edit don't see it.

![Home plus](08-home-plus.png)

## 11. "Locked in" success animation

**Now:** after Choose on the photo crop, the screen just returns to the form.
**Three options** (see the video, all three loop side by side):
- **A. Ring + check:** a lime ring draws around the photo, and a check badge pops in. Calm.
- **B. Bulb burst:** the Clique loader dots burst out of the photo and settle in a ring. Most on-brand.
- **C. Glow + stamp:** the photo glows lime and a "LOCKED IN" sticker stamps down. Loudest.

Other places that could reuse it: alarm set, joined a team, sound saved, "I'm up".

[lockin.mp4](lockin.mp4)

## 12. Animated icons

| Set | Size | Works in our app (plain JS) | License |
|---|---|---|---|
| **Lordicon** | about 9,700 free animated icons | Yes, with its `<lord-icon>` tag + lottie-web | Free with a visible credit ("Animated icons by Lordicon.com"). Paid plan removes the credit |
| Lucide Animated | about 350 to 470 | No, React only | MIT, no credit |
| useAnimations | small set | Only by pulling raw files | Check before use |

**Plan:** use Lordicon. It is the only large set that works in our app as is. Download the icon files into the app (no outside calls at runtime), and put the credit line in Settings. Draw our own only for icons it doesn't have. If the credit line is a problem, use the plain Lucide set and animate it ourselves with CSS.

## 13. One beep when opening the link

**Likely cause:** the first tap in the app "unlocks" sound by playing the real alarm sound (`ring.wav`) muted and pausing it right away (`unlockAudio` in `app.js`). On iPhone the unmute can land before the pause takes hold, so a sliver of the bell plays.
**Plan:** unlock with a short silent clip instead of the alarm sound. The alarm sound is only ever loaded when it should ring. Confirm on a phone before and after.

---

## Game plan

Build order, smallest and safest first. Each step is checked in the phone preview, then deployed, then synced here.

1. **Quick fixes:** no default day (4), numbers count down (1), AM / PM tint (2), beep fix (13).
2. **Dial glide** (3).
3. **Sound pages** with Silent and Your own as tiles (5).
4. **Team dropdown** push and smoother glows (9), **green plus page** (10), **hold menu** in the list (8).
5. **Edit drawer** (6) with **location suggestions** (7). Biggest step; may need its own session.
6. **Success animation** (11), once one option is picked.
7. **Icons** (12): swap icons screen by screen. Good candidate for a later update.

---

## Round 2 review (Dec 7, later the same day)

### Decisions

| Item | Decision |
|---|---|
| New AM / PM tint (2) | Approved |
| No default day (4) | Approved |
| Dial glide (3) | Approved |
| Team dropdown push (9) | Approved, with the page behind dimmed |
| Success animation (11) | **B, bulb burst**, with no words |
| Sound tiles (5) | Not yet. Page 2 needs its own icons with small animations and its own gradients. Silent was the wrong height. Also try a 3 across x 2 down grid with 3 pages |
| Edit drawer (6) | Not yet. Use 2 boxes (Alarm, Date / Name, Location, Rings for), then the sound tiles as a 3 x 2 grid that shows the picked sound |
| Location (7) | Not yet. Open a drawer that slides up (like Rings for), with room for the iPhone keyboard |
| Hold menu (8) | Works, but the background is too blurry. Show 4 new list card styles, with the time as the biggest thing. Add swipe left to delete (3 options) |
| Add alarm page (10) | Not yet. After your last alarm, always have an "Add Alarm" page to swipe to, with the bulb ring like every alarm. 3 options |

### Round 2 pictures and videos

All in [round2/](round2). They use the real app on a 390 x 844 phone screen, with fake data and the changes applied in the preview only.

- **Sound tiles:** [3 x 3](round2/r2-01-sound-3x3.png), [3 x 2](round2/r2-02-sound-3x2.png), [video of both, left 3 x 3, right 3 x 2](round2/tiles.mp4). Silent is now the same size as every tile. 8 new sounds (Rooster, Drumline, Whistle, Gong, Trumpet, Coach Call, Lo-fi, Birdsong), each with its own gradient and an icon that moves when its page opens and when it's tapped.
- **Edit alarm:** [screens](round2/r2-03-edit.png), [video from home: tap edit, change time, date, name, location, rings for and sound, then save](round2/edit.mp4).
- **Location drawer:** [screens](round2/r2-04-location.png), [video](round2/location.mp4). The field is on top, suggestions in the middle, and the dashed area at the bottom is where the iPhone keyboard goes (336 pt). The keyboard itself isn't mocked.
- **List cards:** [4 styles](round2/r2-05-cards.png): A big time, B sound color, C timeline, D LED. [Hold menu with less blur](round2/r2-06-hold.png) (blur 12 to 3).
- **Swipe to delete:** [video, left to right](round2/swipe.mp4): 1 reveal a Delete button and tap it (like iPhone Mail), 2 full swipe, the trash grows and turns red past halfway, 3 swipe away and an Undo row stays for a moment.
- **Add Alarm page:** [3 looks](round2/r2-07-add-alarm.png), [video of all 3](round2/add-alarm.mp4): 1 lime button, 2 glass face with a lime sweep and an "Add Alarm" pill, 3 a plus in the clock's dot font. In the video you swipe from your only alarm to the Add Alarm page and tap it. Built into the real home swiper, so the swipe, dots and peek are real.
- **Team dropdown, dimmed:** [screen](round2/r2-08-dropdown-photo.png), [video](round2/switch-dim.mp4).
- **Team photo burst:** [video in Settings: Team logo, choose a photo, move and zoom, Choose, then the burst](round2/photo-burst.mp4). The existing "Logo updated" toast is hidden here to keep it wordless.

### Analytics (done Dec 7)

- Vercel Web Analytics and Speed Insights now load on the live app (`index.html`). The project was already switched on in Vercel (Pro plan); the page just wasn't loading the script.
- Every tap on an app button sends a custom event named after the action (for example `newAlarm`, `tab:schedule`, `sound:bell`, `menu:delete`) with the screen it happened on. No names, titles or ids are sent.
- Checked on the live link: a page view and a tap event both reached Vercel. See them under Analytics, Events in the Vercel dashboard.

## Final picks (Dec 7) and the plan for the next version (r10)

Nathan approved everything in round 2, with these picks:
- Schedule list cards: **B, sound color**. Hold menu with the lighter blur: approved.
- Swipe to delete: **option 3**, swipe away and an Undo row appears.
- Add Alarm page: **option 2**, glass face with a lime sweep, "Next in the chain", "Add Alarm" pill.
- Team dropdown: approved (push down + dim).
- Sound tiles: approved. Set alarm uses 3 x 3 (2 pages), edit uses 3 x 2 (3 pages).
- Edit page and location drawer: approved.
- Team photo burst: liked, but the dots cover the words under the logo. **On hold** for now.

**r10 build order** (each one checked in the phone preview first):
1. Dial counts down, glide, AM / PM tint, no default day, beep fix.
2. Sound pages with Silent as a tile, and the 8 new sounds (gradients, moving icons, and audio still to make).
3. Team dropdown push + dim, Add Alarm page (option 2), schedule cards (B) with hold menu and swipe-to-delete (3).
4. Edit page (2 boxes + 3 x 2 tiles) with the Alarm, Date and Location drawers, and place suggestions from Photon.
5. Nathan reviews the preview, then deploy as `?r=10`, sync to GitHub, and check on a real phone.

Code to start from: `Clique Clock drafts/clique-web/mockups-dec7/`.

## Open questions

1. Burst (B) is picked, but on hold. Which other places should use it (alarm set, joined a team, "I'm up")?
2. Sound tiles: 3 x 3 or 3 x 2? Are the 8 new sound names right?
7. List cards: A, B, C or D?
8. Swipe to delete: 1, 2 or 3?
9. Add Alarm page: 1, 2 or 3?
3. Icons: is a small "Animated icons by Lordicon.com" line in Settings OK?
4. Location: OK to ask for the phone's location once, so suggestions are nearby?
5. Beep: does it happen as soon as the page opens, or on the first tap?
6. Edit drawer: should a row open in place (expanding under it) or slide to its own page?
