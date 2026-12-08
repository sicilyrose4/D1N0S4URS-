# Numbers

Running tally. Update every week.

**Goals:** 100 people reached (minimum) · 5+ people in one live interaction

## Current totals

| | Count | Goal | Progress |
|---|---|---|---|
| People reached | 108 | 100 | Done (108%) |
| Most people in one live session | 6 (Nov 26) | 5+ | Done |
| People tested or interviewed in person | 36 | | |

How the 108 adds up: 5 interviews + 7 people from the two early prototype tests + 59 unique users the github.io counter has logged since Nov 22 + 18 people from the final round of user testing + 19 visits to the Clique web app logged by Vercel on Dec 7 and 8. The 59 includes the 6 people from the Nov 26 live session and the ~49 from the Instagram posts.

## Session log

| Date | Who ran it | What | People | How we reached them | Evidence |
|---|---|---|---|---|---|
| 2026-11-03 | Sicily | Concept interviews (shaped the project concept) | 3 | In person | `interviews/` |
| 2026-11-03 to 11-04 | Quin | Interviews: Tate (phone), Braedon | 2 | Phone / in person | `interviews/` |
| 2026-11-10 | Sicily | Prototype test, team alarm v1 | 4 | Classmates, live on their own phones | (add link) |
| 2026-11-16 | Sicily | Prototype test, initial prototype | 3 | In person | (add link) |
| 2026-11-22 | | Analytics counter added to the live app | | | `analytics/` |
| 2026-11-23 to 11-27 | Team | Link shared around before the live session | 11 | Shared link | `analytics/latest.md` |
| 2026-11-26 | Sicily | Live multiplayer session, all at the same time | 6 | In class, live on their own phones | (add photos/video) |
| 2026-11-29 | 3 teammates | Instagram posts with the app link | 22 | Instagram | Screenshots of the posts |
| 2026-11-30 | (same posts) | Visits from the same Instagram posts | 27 | Instagram | `analytics/latest.md` |
| 2026-12-07 | Quin, Nathan, Sicily | Final round of user testing: 6 groups used the Clique web app together on their own phones (groups of 2, 3, 4, 4, 2 and 3) | 18 | In person | [`User testing/Final round of user testing/`](User%20testing/Final%20round%20of%20user%20testing) (17 photos, 9 videos) |

## Notes on the counts

- The counter only counts visits on the live github.io link (not `?team=` test links) and keeps no names, so the Instagram numbers are visitors per day. Someone who opened the link on both the 29th and the 30th counts on both days, so the 22 + 27 could include some repeats.
- The 6 people from Nov 26 showed up in the counter on Nov 29 and were moved back to Nov 26 by hand.
- The Nov 10 and Nov 16 tests happened before the counter existed, so those 7 people aren't in the 59.
- The team's own phones are included in the counter.
- The final round used the Clique web app (clique-clock.vercel.app), which the github.io counter doesn't track, so those 18 people aren't in the 59. The biggest group was 4, so the Nov 26 session (6) is still the largest live session.
- Added up day by day the counter shows 67 visitors (including 1 on Dec 1); the unique total is 59 because people who came back on another day count once in the total.

## Links we've tested with

We've tested on several different links, and the analytics counter only tracks one of them. That's why the counter's numbers are lower than the people we've actually reached. Counts for the other links come from our own session notes (people in the room) instead.

| Link | What it is | Used for | Counted by analytics? |
|---|---|---|---|
| sicilyrose4.github.io/team-alarm-tasks | Team Alarm web prototype | Nov 26 live session, Instagram posts (Nov 24–30) | Yes, since Nov 22 (the 59 unique users) |
| github.io links with `?team=` | Test links that put people straight into one team | Our own testing | No, the counter skips them on purpose |
| Claude artifact (first team alarm) | Sicily's first prototype | Round 1 (Nov 8–9) | No, before the counter existed |
| Figma prototype (Ask / Answer) | Quin's Round 1 concept | Round 1 (Nov 8–9) | No |
| Clique Clock iPhone app (TestFlight) | Nathan's iPhone app | Round 2 (Nov 16) | No |
| clique-clock.vercel.app (plus the A and B test links) | Clique web app | Round 4 (Dec 6), final round (Dec 7) | Yes, since Dec 7 (Vercel Web Analytics). Round 4 and the final round came before it, so they aren't in it |

## Clique web app analytics (Vercel)

Vercel Web Analytics on clique-clock.vercel.app, from Dec 7 (when it was turned on) through Dec 8. Pulled Dec 8. Days are in UTC.

| Day | Visitors | Page views |
|---|---|---|
| 2026-12-07 | 7 | 17 |
| 2026-12-08 | 12 | 18 |
| **Total** | **19** | **35** |

- **Devices:** 13 on phones, 6 on computers (12 iPhone, 1 Android, 5 Mac, 1 Windows).
- **Taps:** every button tap is logged with no names. 273 taps from 13 visitors.
- **What people did** (visitors who did it at least once): opened Schedule 9, typed their name 9, joined a team 6, created a team 5, made a new alarm 6, tried a ringtone 3, edited an alarm 3, rang an alarm 1.
- Vercel resets its visitor count each day, so someone who came back on Dec 8 counts on both days. The 19 is a count of daily visits, not 19 different people.
- The team's own phones and laptops are included.
- These 19 are added to "People reached". Because of the daily reset and the team's own devices, some of them may be repeats.

## What counts

- **Reached:** someone who saw, responded to, or engaged with the project (survey, post, conversation, test).
- **Live interaction:** a real-time test or conversation (in person or video). The goal is 5+ people in one session at the same time. Each session gets notes in `interviews/` or a testing folder.
