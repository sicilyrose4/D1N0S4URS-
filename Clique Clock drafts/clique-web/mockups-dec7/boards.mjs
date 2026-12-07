const { chromium } = await import("/Users/nathanwituk/.npm/_npx/e41f203b7505f1fb/node_modules/playwright/index.mjs");
const fs = await import("node:fs");
const D = "/private/tmp/claude-502/s/675710368207/scratchpad/d7/r2";
fs.mkdirSync(D + "/boards", { recursive: true });
const B = [
  ["r2-01-sound-3x3", "Sound tiles, option 1: 3 x 3, two pages", [["tiles33-p1", "Page 1", "Silent is now the same size as every tile. Silent and Your own sit bottom right."], ["tiles33-p2", "Page 2", "Sunrise plus 8 new sounds, each with its own gradient and icon. Icons do a small move when the page opens and when tapped."]]],
  ["r2-02-sound-3x2", "Sound tiles, option 2: 3 across x 2 down, three pages", [["tiles32-p1", "Page 1", "4 sounds, then Silent and Your own."], ["tiles32-p2", "Page 2", "Stadium Horn, Air Horn, Wind Chimes, Sunrise, Rooster, Drumline."], ["tiles32-p3", "Page 3", "Whistle, Gong, Trumpet, Coach Call, Lo-fi, Birdsong."]]],
  ["r2-03-edit", "Edit alarm: two boxes, then the sound tiles", [["edit-main", "Edit", "Box 1: Alarm, Date. Box 2: Name, Location, Rings for. Then the 3 x 2 sound tiles with the picked one marked."], ["edit-alarm", "Alarm", "Tap Alarm: a drawer with the dials (numbers count down) and the tinted AM / PM band."], ["edit-date", "Date", "Tap Date: a drawer with Once / Repeat and the days."], ["edit-after", "After changes", "Rows show the new values. Sound page 2 here."]]],
  ["r2-04-location", "Location: a drawer that sits on the keyboard", [["loc-empty", "Open", "Like Rings for, it slides up. The field is at the top; the dashed area is where the iPhone keyboard goes."], ["loc-typed", "Typing", "After 3 letters, places show between the field and the keyboard. All three stay visible."]]],
  ["r2-05-cards", "Schedule list: 4 card styles (time is the biggest thing)", [["card-A", "A · Big time", "Large time, fine line texture, lime edge for alarms that ring (gray for reminders), bell chip."], ["card-B", "B · Sound color", "Each card wears its sound's gradient, faded to dark behind the time."], ["card-C", "C · Timeline", "Times in a column on a dotted line. The dot shows the time of day: sunrise, sun, sunset, moon."], ["card-D", "D · LED", "Time in the same dot font as the home clock, a countdown, and who it rings for."]]],
  ["r2-06-hold", "Hold a card: lighter blur", [["hold-light", "New", "Blur cut from 12 to 3 and a lighter dim, so the list still reads behind the menu."]]],
  ["r2-07-add-alarm", "Add Alarm page after your last alarm (3 looks)", [["add1-peek", "One alarm", "Swipe left from your last alarm..."], ["add1-page", "1 · Lime button", "A big lime button in the faded bulb ring."], ["add2-page", "2 · Glass + sweep", "Same glass face as alarms, a lime light sweeps around the ring, \"Add Alarm\" pill."], ["add3-page", "3 · LED plus", "A plus drawn in the clock's dot font; the ring breathes lime."]]],
  ["r2-08-dropdown-photo", "Team dropdown dims the page · Team photo burst", [["switch-dim", "Dropdown", "Home slides down and dims behind the team list."], ["photo-burst-mid", "Photo burst", "After Choose, lime dots burst out of the new photo..."], ["photo-burst-end", "Settled", "...and settle into a ring. No words."]]],
];
const b = await chromium.launch({ channel: "chrome" });
for (const [k, t, cols] of B) {
  const p = await b.newPage({ viewport: { width: cols.length * 330 + 40, height: 900 }, deviceScaleFactor: 2 });
  fs.writeFileSync(`${D}/boards/b.html`, `<html><head><link href="https://fonts.googleapis.com/css2?family=Fustat:wght@600;700;800&display=swap" rel="stylesheet"></head><body style="margin:0;background:#0b0b0b;color:#fff;font-family:Fustat,system-ui;padding:22px 20px">
    <h2 style="margin:0 0 16px;font-size:22px;font-weight:800">${t}</h2><div style="display:flex;gap:20px">${cols.map(([src, h, c]) => `<figure style="margin:0;width:310px">
    <p style="margin:0 0 8px;font-weight:800;font-size:15px;color:#d5f8a0">${h}</p>
    <img src="../png/${src}.png" style="width:310px;border-radius:22px;display:block;border:1px solid #2a2a2a">
    <figcaption style="margin-top:10px;font-size:14px;line-height:1.35;color:#cfcac0;font-weight:600">${c}</figcaption></figure>`).join("")}</div></body></html>`);
  await p.goto(`file://${D}/boards/b.html`); await p.waitForTimeout(500);
  const h = await p.evaluate(() => document.body.scrollHeight); await p.setViewportSize({ width: cols.length * 330 + 40, height: h });
  await p.screenshot({ path: `${D}/boards/${k}.png` }); await p.close(); console.log("ok", k);
}
await b.close();
