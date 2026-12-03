# UI/UX review, round 5 (web)

Scope: PLAN-round5.md (incl. "Corrections from the plan review"), web/app.js, core.css, styles.css, editor.js/.css, schedule.js/.css, and the editor harness screenshots in the scratchpad `r5/` folder. Read-only review. Line numbers are as of this review.

## Nathan's 10 notes: met or not

| # | Note | Status | Evidence / gap |
|---|------|--------|----------------|
| 1 | Focus ring covers the whole field | Met | editor.css:12-13, r5-focus.png shows the full rounded field lit. |
| 2 | Noise on every gradient | Built, value pending | Tokens `--noise-op` / `--grain` (styles.css:15) feed `.noisy`, `.tf`, `.screen` (core.css:210-213). Still waiting on Nathan's Light/Medium/Strong pick, which also blocks the iOS PNG. No doubled grain: `.tf` and `.tfbg` are opaque over `.screen::after`. |
| 3 | Lines stay behind controls | Met | Solid `--surface` / `--surface-2` on `.grp`, `.seg`, `.calhd`, ghost buttons, day circles, settings `.group`. |
| 4 | Alarm / Reminder + Rings for faces + people drawer | Met, with fixes | r5-q2/q3. Words don't match the schedule tag (fix 5). "Everyone" has no mixed state (fix 9). |
| 5 | TikTok trim, Save in header, pinned buttons | Met, with polish | r5-s1..s5. Record shows two "0:02" timers (fix 10). Empty "Your file" has no lime primary (fix 13). |
| 6 | Repeat prompt only while still repeating | Logic met, copy short | editor.js:690-698. The message never names the day, and the Home pencil passes a date the user never picked (fix 4). |
| 7 | Settings / team button click-through | Met | `.toast` has `pointer-events:none; visibility:hidden` (styles.css:254). But core.css:200 breaks the exit (fix 7). |
| 8 | Sliver of the next dial | Met, too faint | Built as a parallax dial shift (`PEEK = 74`, app.js:345), not narrower pages. Works out to about a 20 px sliver at 50% opacity, against the plan's ~36 px. Off-screen pages use `aria-hidden` but still hold a focusable pencil (fix 8). |
| 9 | Quick edit drawer (Home pencil + Schedule tap) | Met, with fixes | app.js:945 and schedule.js:251-254 call `CQEditor.quick`. The sheet scrolls out of place (fix 2) and doesn't trap focus (fix 3). The plan's agenda pencil was not added (see the notes). |
| 10 | Top fill instead of gear + glass | Met, with fixes | app.js:270-272, core.css:215-236. The list fails contrast on the lime (fix 1). No Esc, no focus into the menu, no swipe up to close (fix 6). |

Microcopy: no em dashes in app.js, editor.js or schedule.js. One awkward line (fix 5).

## Top fixes, ranked by impact

### 1. Team list text fails contrast on the lime part of the top fill (WCAG 1.4.3)
`openh` puts the last row 18 px above the bottom, which is the brightest lime in the radial gradient. White 15-16 px bold on lime under an `rgba(18,18,18,.34)` row comes out around 3:1. The 12 px `small` at 72% white is around 2.3:1. Both need 4.5:1.
- core.css:230 `.topfill .switcher .item { background: rgba(18,18,18,.62); }`
- core.css:232 `.topfill .switcher .item small { color: rgba(255,255,255,.82); }`
- app.js:771 `+ 18` -> `+ 56`. This leaves a band of pure lime under the list, so the fill still "reveals the lime" (Nathan's note), but no text sits on it.

### 2. The quick sheet slides off its own header (screenshot r5-q4)
`.cqe` and `.qs` use `overflow: hidden`, which still scrolls from code. `scrollIntoView({block:"center"})` (editor.js:815) and focus scrolling can push the whole `.cqe` up. In r5-q4 the "Edit alarm" header is gone and the hidden Sound drawer shows at the bottom.
- editor.css:2 `overflow: hidden` -> `overflow: clip`
- editor.css:216 (`.qs`) `overflow: hidden` -> `overflow: clip`
- styles.css:24 (`#app`) `overflow: hidden` -> `overflow: clip`
- editor.js:815 `block: "center"` -> `block: "nearest"`

### 3. The quick sheet doesn't trap focus. Tab reaches the Home page behind it (WCAG 2.4.3, `aria-modal` is not enough)
- editor.js after :457 add
  `const behind = [...CQ.root.children].filter((n) => n !== L && !n.inert && !n.classList.contains("toast")); behind.forEach((n) => (n.inert = true));`
  Leave the toast out, or its live region goes silent.
- editor.js:740 inside the timeout, before `L.remove()`: `behind.forEach((n) => (n.inert = false));`
- editor.js:540 `showSheet` also add `$(quick ? ".qs" : ".scr", L).inert = on;`. While the people or sound drawer is open, the form under it leaves the tab order.

### 4. The "Change which ones?" prompt never says which day
From the Home pencil, app.js:945 passes the next occurrence as `date`. The coach gets asked about "this day" without ever having picked one.
- editor.js:692 message -> `` `This alarm repeats every week. Change only ${longDay(date)}, or every week?` ``
- Keep the buttons "Just this day" / "Every week" (correction 4).

### 5. One concept, three words: "Reminder" (editor), "Info only" / "Event" (Home and schedule tags)
The group decided on a "Rings / Info only" tag. The A editor now says "Reminder", and with x=2 the helper reads "An event. Shows on the schedule, no sound." One label per concept (consistency, recognition over recall).
- app.js:177 -> variant A: `x === "2" ? "Event" : "Reminder"`. Variant B: unchanged ("Event" / "Info only").
- editor.js:398 `["rem", "Reminder"]` -> `["rem", CQ.infoWord?.() || "Reminder"]`
- editor.js:399 -> `<p class="small help" data-remhelp>Shows on the schedule. No sound.</p>` (drop the "An event." fragment)
- schedule.js:60 needs no change once `infoWord` is fixed.

### 6. Top fill: no Esc, no focus into the menu, no swipe up to close (plan #10, ARIA menu button pattern)
- app.js:772 inside the rAF, add `sw.querySelector(".item")?.focus({ preventScroll: true });`
- app.js global keydown: `if (e.key === "Escape" && $("#switcher.show")) { closeOverlays(); $("#pill")?.focus(); }`
- app.js:270 give `.tfbg` `data-act="closeOverlays"`, so a tap on the open lime area closes it like the scrim does. Add a pointerdown/pointerup on `#topfill` that calls `closeOverlays()` when `dy < -30` (swipe up).

### 7. Toast exit is cut off, and toasts may not be announced
- core.css:200 delete the line. It overrides styles.css:254 and drops `visibility 0s .2s`, so the toast blinks out with no fade (Kowalski: exits should still ease out, only faster).
- app.js:1073 -> `requestAnimationFrame(() => { t.classList.add("show"); t.textContent = msg; });`. Text written into a `visibility:hidden` live region is often not read by VoiceOver.

### 8. Home pager: hidden pages keep a focusable pencil, and the sliver is too faint
- app.js:336 replace `'aria-hidden="true"'` with `"inert"`. app.js:374 replace `pg.toggleAttribute("aria-hidden", i !== t)` with `pg.inert = i !== t`. `aria-hidden` on focusable content is an ARIA violation.
- app.js:345 `PEEK = 74` -> `PEEK = 90`. This gives the ~36 px sliver the plan asked for. Today it is about 20 px of dim bulbs and easy to miss, so it doesn't work as a cue that there is more.

### 9. People drawer: "Everyone" shows empty when 7 of 8 are on (r5-q3)
An empty radio over a list of mostly ticked rows reads as "nobody". Use the standard tri-state (ARIA `mixed`).
- editor.js:568 for `"*"`: `const some = s.ringFor.size > 0; r.classList.toggle("mixed", !all && some); r.setAttribute("aria-checked", all ? "true" : some ? "mixed" : "false");`
- editor.css after :205: `.cqe .pr.mixed .rad { background: var(--lime); box-shadow: none; } .cqe .pr.mixed .rad svg { display: none; } .cqe .pr.mixed .rad::after { content: ""; width: 10px; height: 2.5px; border-radius: 2px; background: var(--lime-ink); }`
- Tapping a mixed "Everyone" already selects all (editor.js:576). Keep that.

### 10. Record tab shows two identical timers (r5-s5)
After recording, the big "0:02" and the player's "0:02" stack up, with a flat dashed meter above them. That's two focal points for one fact (visual hierarchy).
- editor.js:659 (`onstop`) add `$("[data-rtime]", L).hidden = $(".meter", L).hidden = true;`
- editor.js:665 (`r.start()`) add `$("[data-rtime]", L).hidden = $(".meter", L).hidden = false;`

### 11. Sheet exits use ease-in (Kowalski: ease-out both ways, exit faster)
`cubic-bezier(.4,0,.9,.6)` starts slow, so a dismiss feels laggy right after the tap.
- editor.css:4 -> `transition: transform .2s var(--out);`
- editor.css:218 -> `transition: transform .2s var(--out);`
- editor.css:248 -> `transition: transform .2s var(--out);`
- The sound and people drawers (:121) already do this. The entries keep their spring.

### 12. The waveform slider is missing required ARIA values
`role="slider"` needs `aria-valuenow`, `aria-valuemin` and `aria-valuemax`, or screen readers report nothing.
- editor.js:177 add `strip.setAttribute("aria-valuemin", 0); strip.setAttribute("aria-valuemax", Math.round(P.dur)); strip.setAttribute("aria-valuenow", Math.round(P.a));`
- editor.js:178 same for `hl` (`now = P.a`) and `hr` (`now = P.b`).

### 13. "Your file" empty state has no primary action (r5-s1)
With no file loaded, the only action is an outline button at the very bottom of a blank panel. The one thing to do should look like the main thing (hierarchy, and Fitts: big and obvious).
- editor.js:445 `class="btn ghost press"` -> `class="btn lime press"`
- editor.js:775 add `const pb = $('[data-act="pick"]', L), has = ok || !!FP.buf; pb.classList.toggle("lime", !has); pb.classList.toggle("ghost", has);`

### 14. Small text below the readability floor
- editor.css:252 `.as-t { color: var(--muted) }` -> `var(--sub)`. #8f8f8f on #2c2c2c is about 4.3:1. #a3a3a3 is about 5.5:1.
- editor.css:189 face stack initials `font-size: 10px` -> `11px` (HIG minimum).

### 15. Reduced motion: the quick sheet just pops in
`.cqe.quick { transition: none }` (editor.css:212) beats the reduced-motion fade at :260, so the sheet appears with no transition. The plan said "just fade".
- editor.css:260 add `.cqe.quick { transition: opacity .15s; }` inside the media block.

## Notes (not ranked)
- **Agenda pencil not built** (plan #9 said "day card and the agenda"). Each agenda group is already one `<button>` for the day, so a pencil inside it would nest interactive elements. Hick's law argues against a second target per row too. Recommendation: leave it out and tell Nathan. The day card pencil plus tap-to-edit covers it in 2 taps.
- Quick sheet wheels: `.lw` 200 px (editor.css:228) still takes the whole first screen. That's fine, since title and time are the most common edits. Make them smaller only if Nathan finds the scroll long.
- Action sheet colors: the editor's `choose()` uses lime buttons, while `CQ.confirmSheet` ("Discard changes?") uses iOS blue (#6fb5ff, core.css:187). Both show up in the quick sheet. Pick one: lime, since the brand uses minimal semantic color.

## Conflicts with the group's decisions (feedback-2026-12-02.md)
1. **Gear removed from the top bar.** The group's evening review said: "One container spans the whole top of the screen and holds the team dropdown AND the settings icon." Nathan's note #10 reverses this. It's defensible, since Settings is already a tab (Hick's law, no duplicate target), but tell the group it changed.
2. **"Reminder" vs the agreed "Rings / Info only" tag.** See fix 5. The wording test the group asked for ("alarm vs event") should use the same word in the editor and on the tag, or the test is confounded.
3. **Day card rows.** The group said rows show "only its title and time, plus the Rings / Info only tag", with tap to edit and hold for the menu. The new pencil (schedule.js:200) adds a 4th element and repeats what tap already does. That's acceptable as a discoverability cue Nathan asked for, but it's a change to their pick.
4. **Edit flow.** The group chose the 3-step Apple-like editor. Quick edit replaces it for existing alarms; new alarms keep 3 steps. That was Nathan's call, so mention it to the group.
5. **Green on the main screen.** The group said "keep the onboarding header gray". Later they picked the sunrise welcome, so lime is approved for onboarding only. The top fill's lime glow takes it into the main screen, which is new. Worth a check when the noise pick is shown.
