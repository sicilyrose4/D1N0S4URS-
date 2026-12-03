# Round 5 plan: Nathan's 10 notes (Dec 3)

Status: plan only. Nothing built yet. Every change goes to the website (`clique-clock-app/web/`) AND the iPhone app (`ios-app/TeamAlarm/`), then build 7.

## Nathan's answers this plan is built on
- Ringing choice: keep the A/B. **B keeps the two switches** ("Rings" and "Ring me too"). **A gets the new idea**: an Alarm / Reminder toggle, and under Alarm a "Rings for" field with faces that opens a people drawer. (Read of "keep two switches, update rings for with this new idea". Confirm in one line before building.)
- Quick edit drawer: opens from the pencil on Home AND from tapping an alarm on Schedule. New alarms keep the 3 steps.
- Top fill: a noisy gradient that reveals more of the onboarding lime gradient as it drops down.
- Trim: TikTok style. The 30 s window stays put, the waveform scrolls under it, handles still shorten it.
- Noise: a small options page with 3 strengths; Nathan picks before anything ships.
- Everything also goes into the iPhone app (build 7).

## Order of work
1. Noise options page (needs Nathan's pick; nothing else waits on it except the final value).
2. Bugs first (small, safe): #7 clicks, #1 focus, toasts, #6 repeat prompt.
3. Server: migration 10 (per-person "Rings for").
4. Web features: #10 top fill, #8 peek, #4 Rings for, #9 quick edit, #5 sound trim, #3 lines.
5. Code reviewer + UI/UX reviewer on the diff, fix.
6. Deploy web, check 200s, sync repo, commit, push.
7. iPhone app: same 10 changes, sim click-through, archive build 7 (+ the C clock face icon), Nathan uploads from Organizer.

---

## 1. Focus ring doesn't cover the whole field
Cause: `.cqe :focus-visible` (editor.css:10) outlines the `<input>` itself, which is smaller than its rounded `.grp` container.
- editor.css:10 add `.cqe .frow input:focus-visible { outline: none; }`
- editor.css:40 add `.cqe .grp:focus-within { box-shadow: inset 0 0 0 2px rgba(213,248,160,.7); }` (whole rounded field lights up, matches the radius).
- core.css:5 global ring is buttons/labels only already; also add `.field:focus-within` no change (onboarding uses the underline, which is fine).
- Quick edit drawer (new) reuses `.grp`, so it inherits this.
- iOS: SwiftUI fields in EditorView already have no ring; add `@FocusState` and a 2 pt lime stroke on the field's rounded container while focused (EditorView title + location fields).

## 2. Noise on every gradient (3 options first)
Gradients today: `.tf` header gradient (styles.css:267-269, used by onboarding headers and the editor header), `.tf.sunrise` (core.css), schedule day card gradient (schedule.css), the new top fill (#10).
- New `web/options/noise.html`: 3 phones side by side (Light, Medium, Strong) each showing the sunrise welcome, the editor header and the top fill open. Noise = one shared SVG `feTurbulence` tile as a `::after` overlay with `mix-blend-mode: overlay`; the 3 options differ in opacity (.25 / .45 / .7) and grain size (baseFrequency .9 / .8 / .65).
- After the pick: one token in core.css `--noise-op` and `--noise-img`, applied via a shared `.noisy::after` rule. Add `noisy` to: `.tf` (styles.css:271 already has a noise `::after` at opacity .5; replace its values with the tokens), the day card (schedule.js card root), the top fill (#10).
- iOS: generate the same grain as a 160 px tileable PNG in Assets (one-time Python script writes it), overlay with `.blendMode(.overlay).opacity(noise)` on `Sunrise` (Theme.swift:241), the editor header, the top fill, the day sheet header.
- Deploy waits for Nathan's pick.

## 3. Lines stay in the background, fields and buttons sit above them
Cause: fields and buttons use see-through fills (`rgba(255,255,255,.06)`), so the scanlines show through.
- Make these fills solid, same look: editor.css:40 `.grp` `#1e1e1e`; editor.css:16 `.seg` `#222`; editor.css:94 `.calhd button` `#1e1e1e`; styles.css `.btn.ghost` add `background: var(--bg)`; core.css `.cells.clean .cell` `#1e1e1e`; schedule.css agenda rows and seg (same values); settings `.group` (styles.css) `#1c1c1c`.
- `.glass` keeps its blur (backdrop blur already hides lines under it).
- Check every screen in the preview at 2x zoom for lines showing through a control.
- iOS: no scanlines exist today. Add them once as a background modifier (`Scanlines()` Canvas, 1 px every 6 px, white 2.2%) on the root `Theme.bg` layers, with controls on solid fills, so both apps look the same.

## 4. Alarm / Reminder + "Rings for" people (variant A)
Server, migration 10 `20261203000010_ring_for.sql`:
- `cc_save_alarm` gets `p_ring_for text[] default null` (person keys). When not null: `muted` = every device on the team whose person key is NOT in the list. Null keeps `muted` (and `p_ring_me` still works for variant B). Owner/editor only, as now. New people who join later ring by default (they aren't in `muted`).
- Drop and recreate the function with the new signature, re-grant to anon, keep everything else identical. Add to test_flow.py: save with `p_ring_for=[owner key]` → member's devices are in `muted`; null keeps it; a member can't call it.
Web, editor.js (variant A only; B unchanged):
- Replace lines 345-347 (`Rings for` segmented row) with: a segmented `Alarm | Reminder` (Reminder = info only, helper "Shows on the schedule, no sound."), then when Alarm: a "Rings for" row: label left, right side a face stack (3 overlapping initials avatars + "+8" chip, or "Everyone"), chevron.
- New state `s.ringFor` = set of person keys, default all members (from `CQ.members()`); for an existing alarm, everyone whose devices aren't all in `muted`.
- Tapping the row opens a people drawer (reuse the sound drawer shell: `.snd` sheet markup, grab handle, drag to close, Done). List: one row per person, radio on the LEFT, filled when they ring; avatar, name, role tag (Owner / Editor). Top row "Everyone" toggles all. Coaches and editors are in the list.
- Save: variant A sends `p_ring_for: [...s.ringFor]`, `p_rings: s.kind === "alarm"`; `p_ring_me` sent as null. sync() (line 419) renders the face stack.
- `snap()` (line 334) includes ringFor and kind so "Discard changes?" still works.
- app.js `ringsForMe`/`ringInfo` need no change (they read `muted`).
iOS: same in EditorView.swift (line ~285 `Rings for` Picker becomes the Alarm/Reminder segmented + a row with stacked `Avatar`s opening a `.sheet` with a `List` of people and left radio images); Store.swift:334 `saveAlarm` adds `p_ring_for`.

## 5. Sound "Your file" trim
editor.js makePlayer (122-229) + editor.css:153-172 + markup 376-387:
- **TikTok style:** the visible strip shows the clip window (30 s, or the whole file if shorter) at ~70% of the width, centred, with a fixed lime frame. The waveform scrolls horizontally under it (drag left/right with momentum; wheel/trackpad horizontal scroll on desktop). The handles sit on the frame and can only make the clip shorter (min 1 s); dragging the waveform moves the start time. Fades at both strip edges show there's more.
- Time readout below: big "0:30" clip length, and small "Starts at 1:12 · song 3:45". Playhead runs inside the frame.
- Taller: `.cqp-wave` 64px → 112px; bars 3 px wide, rounded.
- Panel layout: `[data-spn="file"]` becomes a flex column: file name + waveform at top, then a spacer, then pinned to the bottom: "Choose audio or video" (outline) ABOVE "Use this sound" (lime). Same for Record: mic + meter, player, then "Use this recording" pinned at bottom.
- Header "Done" (line 373) becomes **"Save"**: if the open tab has an unsaved clip loaded, it runs the same `useClip` as "Use this sound"; otherwise it just closes.
- Re-picking a file shows "Choose a different file" on the outline button.
- iOS: SoundSheet (EditorView.swift:397) has no file trim today. Build the same: `fileImporter` for audio/video → `AVAsset` export of the selected range to m4a → base64 → `cc_add_sound`. Waveform via `AVAssetReader` peaks, `ScrollView(.horizontal)` under a fixed frame overlay, two drag handles. Save button in the toolbar. (Largest iOS item.)

## Toasts (from #5, applies everywhere)
styles.css:248: `.toast` is `white-space: nowrap`, so long text runs off screen. Change to `max-width: calc(100% - 32px); white-space: normal; text-align: center; line-height: 1.3; padding: 11px 16px;` and `pointer-events: none` when hidden (also fixes #7). Same for `.undotoast` (core.css: keep the Undo button, let the text wrap to 2 lines). Check: "Sound set to “ScreenRecording_12-02-2026 19-13-52_1”" fits in 2 lines; long names get truncated in the toast with an ellipsis after 40 chars.
iOS: CliqueApp.swift:112 toast `Text` gets `.multilineTextAlignment(.center).lineLimit(2).fixedSize(horizontal: false, vertical: true)` and horizontal padding 24.

## 6. "This alarm repeats" asked for a one-date alarm
What it does: shows when you edit a weekly alarm from a specific day. "This one only" changes just that day (the original skips it and a one-time copy is made). "All future ones" changes the alarm every week.
Bug: editor.js:558 checks the alarm's OLD days, so it still asks after you switch it to Once on the calendar.
- editor.js:558 add `s.mode === "rep"` to the condition.
- Copy: title "Change which ones?", message "This alarm repeats every week. Change only {Thu, Dec 4}, or every week from now on?", buttons "Only {Thu, Dec 4}" / "Every week".
- The quick edit drawer (#9) uses the same rule.
- iOS: EditorView.swift:125 add `!once` to the condition, same copy at line 46-49.

## 7. Settings and team dropdown don't always work on desktop
Cause: the hidden toast (styles.css:248, z-index 60, opacity 0) still takes clicks and sits over the top bar (`.toast.low` top 76 px, translated up 120%), right on the team button and the gear.
- styles.css:248 add `pointer-events: none` to `.toast` (it never needs clicks).
- Also audit other invisible layers for the same issue: `.undotoast` (has it), `.switcher` (has it), `.scrim` (has it), `.asheetwrap` (removed when closed), editor `.snd` (inert when closed).
- Re-test on desktop width in the preview: 20 rapid clicks on the team button and the gear (until #10 removes it).
- iOS: not affected.

## 8. Home: show a sliver of the next alarm's dial
app.js mountHome (~line 350-420) + core.css `.hpg` / `.vp`:
- Pages become narrower than the screen: page width = viewport width - 56 px, track starts with 20 px left inset; so ~36 px of the next page's dial shows on the right edge, faded (opacity .5) and scaled .94, coming to full as it centres.
- `W()` in mountHome returns the page width (not the viewport width), `renderP` uses it, and each page gets opacity/scale from its distance to the current position (only transform/opacity).
- Last page: no sliver. One alarm: unchanged.
- iOS HomeView.swift:143-151: `.containerRelativeFrame(.horizontal) { w, _ in w - 56 }`, `.contentMargins(.horizontal, 20)`, `.scrollTargetBehavior(.viewAligned)`, and `.scrollTransition { c, p in c.opacity(p.isIdentity ? 1 : 0.5).scaleEffect(p.isIdentity ? 1 : 0.94) }`.

## 9. Quick edit drawer for coaches
New `CQEditor.quick({alarm, date})` in editor.js; the 3-step `open()` stays for new alarms.
- Bottom sheet (~92% height) that slides up (spring), grab handle, drag down to close, and a **circular X button** top right inside the sheet header. Title "Edit alarm".
- One scrolling page, top to bottom: Title field, time (compact wheels + AM PM), Day (Once/Repeat + calendar or weekday circles), Location, ringing (variant A Alarm/Reminder + Rings for; variant B the two switches), Sound row, then "Save" (lime, pinned at the bottom) and "Delete alarm" (red text) under the content.
- Reuses the existing PAGES markup, wheels, setErr/valid, finish() (incl. the #6 repeat prompt), del(), cancel() ("Discard changes?").
- Entry points: app.js `editAlarm` (pencil on Home) calls `CQEditor.quick`; schedule.js:253 tap on an alarm calls `CQEditor.quick({alarm, date})`; the schedule hold menu "Edit" also calls quick. "Add" and the lime + keep `open()`.
- Add the pencil affordance to each alarm row in the schedule day card and the agenda (small pencil icon right side, editors only), schedule.js row markup.
- iOS: new `QuickEditSheet` in EditorView.swift presented as `.sheet` with `.presentationDetents([.large])`, toolbar X in a circle (`.glassEffect` circle), same sections in a `ScrollView`; `EditorRoute` gets `quick: Bool`; HomeView.swift:226 and ScheduleView.swift:124 open quick; NavBar + and "Add" keep full editor.

## 10. Top bar: no settings icon, a full-width gradient fill with the team dropdown
app.js main screen markup (the `topbar2` block), core.css `.topbar2`/`.teambtn`, styles.css `.switcher`:
- Remove the gear button and the glass container. Settings stays in the tab bar.
- New `.topfill`: full width, from the very top (under the status bar) to just below the team name (~96 px). Background = the onboarding sunrise gradient but mostly dark at rest (lime only as a faint glow at the bottom edge), plus noise (#2). Holds the team name button (badge + name + chevron), left aligned.
- Tapping it: the fill grows down (height via `transform: scaleY` on a separate background layer, or clip-path inset animation, so only transform/clip animate) and reveals more lime gradient as it expands; the team list (current `.switcher` items) fades/slides in inside the fill; the page behind dims (existing scrim). Tap outside, the chevron, or swipe up closes it (faster exit).
- Ringing screen and editor are unaffected.
- iOS: TeamBar (HomeView.swift:84-116) drops the gear button and the glass capsule; becomes a full-width `ZStack` with the noisy sunrise gradient that expands (`.frame(height:)` animated with Theme.spring, mask reveal) to show the team list inline instead of the system `Menu`.

---

## Corrections from the plan review (these override the sections above)
1. **Migration 10 grants.** Drop the old 14-arg `cc_save_alarm(uuid,text,uuid,uuid,text,int,int,int[],date[],text,boolean,boolean,text,text)` (no overloads, or named RPC calls get ambiguous), create the 15-arg one with `p_ring_for text[] default null` last, then `revoke execute ... from public, anon, authenticated` and `grant execute ... to anon` on the exact new signature. Old clients (live web, iOS build 6) still resolve because the new arg defaults to null. Apply with the supabase CLI BEFORE any web deploy. Update V2-CONTRACT.md:14 and test_flow.py.
2. **ring_for mapping, exactly:** `muted := array(device ids of team members whose cc_person_key <> all(p_ring_for))`, replacing (not merging) the old list. Reject nulls in the array, cap length at 200. Keep `cc_require_editor` first. Same-name devices are one person already (keys = `m.id` in team state). Known edge: a muted person's NEW device rings until an editor un-ticks them again; accepted.
3. **Reminder mode** sends `p_rings: false, p_ring_for: null` so flipping to Reminder and back keeps the people choice.
4. **#6 prompt.** Ask "Only Thu, Dec 4 / Every week" only while it still repeats. If a weekly alarm is switched to Once, ask instead "Stop repeating? It becomes a one-time alarm on Thu, Dec 4." (Make one-time / Cancel), so a series is never wiped silently. Buttons: "Just this day" / "Every week" (short enough for a phone).
5. **#1 focus.** Use `.cqe .grp:has(input:focus-visible)` (not `:focus-within`, which also fires on mouse clicks and toggles). `outline: none` only on `.frow input`. Quick drawer and people drawer live inside `.cqe` so they inherit it. (Ignore the garbled `.field:focus-within` line above.)
6. **#7.** `.toast` gets `pointer-events: none; visibility: hidden` until `.show` (visibility transitions with it, for screen readers).
7. **#10 stacking.** Top fill z 20: above the page and the scrim (z 15) while open, below toasts (60). Re-derive `.toast.low` top for the ~96 px fill. The team list lives inside the fill, so the old `.switcher` top/transform-origin rules are deleted. Fill extends under `--top`. Noise sits on a non-animating layer; the expand animates clip-path only. Reduced motion: no expand, just fade.
8. **#9 call sites.** app.js `editAlarm` and schedule.js `openEditor` (used by row tap and the hold menu "Edit") switch to `CQEditor.quick`; `newAlarm` and "Add" keep `open`. Add `quick` to V2-CONTRACT.md, honour `onClose`. Drag to close starts only from the header or when the content is scrolled to the top.
9. **#5 trim math.** len = min(30, dur); start clamped to [0, dur - len]; fixed scale = frame width / 30 s; the waveform scrolls with momentum (cancelled on pointerdown); right handle shortens from the end, left handle shortens from the start (end stays put, start moves); min 1 s; playhead at (t - start). "Save" in the header uploads whatever clip is loaded on the open tab (file or recording), same as "Use this sound".
10. **#5 iOS export.** `AVAssetExportPresetAppleM4A`, cap 30 s, `data:audio/mp4;base64,` (check it plays on web Chrome and Safari), check size < 1.6M chars before upload with a friendly error, handle videos with no audio track, `startAccessingSecurityScopedResource` on picked files, waveform peaks off the main thread at a coarse count.
11. **#3 tokens.** Solid fills use a new `--surface: #1e1e1e` / `--surface-2: #232323` token in styles.css :root, not raw hex.
12. **#2 noise.** `.screen::after` (styles.css:28) is a second global grain layer; the picked value applies to both it and `.tf::after` so grain doesn't double up. The pick also blocks the iOS noise PNG.
13. **#8 peek.** Track offset = 20 px inset + index × page width; the last page gets the same centring; remove the `opacity .3s` transition on `.hpg` so it doesn't fight the per-frame opacity.
14. **iOS.** iOS follows variant A (the new Alarm/Reminder + Rings for). `saveAlarm` sends `p_ring_me` as `NSNull()` and `p_ring_for` as the key list. Toast view is the struct at CliqueApp.swift:97.
15. **Toast truncation** of long sound names is done in JS (names over 40 chars get "…"), plus CSS `-webkit-line-clamp: 2`.

## Checks before shipping
- `python3 clique-clock-app/test_flow.py` passes with the new ring_for checks (incl. a same-name two-device person, and Reminder keeping the people choice).
- Both variants with one muted and one unmuted member: ringing screen counts, Home "X of Y up", schedule history all agree.
- Web preview: walk both variants (`?v=a&x=1`, `?v=b&x=2`), desktop width and phone width: create alarm, quick edit from Home and Schedule, Rings for drawer, sound trim with a long file, long toast, team dropdown, settings via tab bar, peek on Home with 2+ alarms. Console clean.
- Code reviewer + UI/UX reviewer agents on the diff; fix what they find.
- iOS: sim click-through of the same; archive build 7 with the new icon; Nathan uploads from Xcode Organizer.
- Brain notes: new "Review 5 - Dec 3 notes" note, update Alarm editor, Sound drawer, Home screen, Navigation, Schedule tab, Versions timeline, Next steps.
