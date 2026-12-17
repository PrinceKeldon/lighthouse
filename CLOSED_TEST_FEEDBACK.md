# Lighthouse — Closed Test Feedback (Google, 6 Aug 2026)

Source: `workspace/user/files/lighthouse-closed-test-report.pdf`
App: tech.keldon.lighthouse · 12 opted-in testers · 3 submissions
Testers: SYNTEXAPPS (Samsung Galaxy S10 Plus, UK), thedragen99 (Samsung Galaxy S25 Ultra, Android 16, NL), UserFocusedApp (Samsung FE 20 5G + Galaxy Tab A8 SM-X200, US)

Status: noted 17 Dec 2026. Work on Lighthouse AFTER Veereel Phase 1. Do not start fixes until Frank says so.

**Update 17 Dec 2026:** Frank said to go ahead ("Lighthouse it is then"). Issues 1–2 fixed and committed locally (not pushed); Issue 3 scoped as a Milestone 1 roadmap item only. Detail in `FIXES_2026-12-17.md`. Still needs a real Samsung device check before the next closed-test build.

## Issue 1 — Delete account & data hidden behind bottom nav (HIGH priority fix, LOW severity in report)
- Reporters: SYNTEXAPPS + thedragen99 (same root cause, two devices)
- "Delete account & data is hidden behind the bottom nav bar on certain older Samsung phones"
- "Delete data button seems to be too low on the screen. Making it just partially visible"
- Fix once: add bottom padding / safe-area inset to the account/data screen so the delete control sits fully above the bottom nav bar. Verify on older Samsung (S10 Plus) and S25 Ultra.
- Why it matters: a delete-account control you cannot see is the kind of thing Google flags in review.

## Issue 2 — "Lighthouse" text wraps mid-word (quick fix)
- Reporter: UserFocusedApp
- "see todays check in Lighthous (e on next line) should be fixed"
- Fix: prevent the word breaking / adjust layout so "Lighthouse" stays on one line on the check-in screen, including on Tab A8 width.

## Issue 3 — Random reflection reminders (roadmap, Milestone 1 feature)
- Reporter: UserFocusedApp (Medium)
- "I would find this more useful if some how it opened randomly based on some hours that I set. Or when phone goes to sleep you could show a page. Sometimes it is better to be reminded to reflect that having to remember (at least for me)"
- Proposal: user-set random reflection prompts within hours they choose, and/or a prompt on sleep/wake. This is the core loop — remembering to open a wellbeing app is the hardest part — and is the one item likely to move retention.
- Bigger job than Issues 1–2; add to roadmap, do not build in the quick-fix pass.
