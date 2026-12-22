---
title: FLY Portfolio Site - Plan
type: feat
date: 2026-12-21
topic: fly-portfolio-site
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

# FLY Portfolio Site - Plan

## Goal Capsule

**Objective:** Judges at the Masters' Union portfolio challenge, and recruiters after them, remember Shiv's portfolio and trust that he is a PM who ships. Within two minutes, without playing, a visitor can name his role, his three best projects and how to reach him.

**Means:** A standalone one-page portfolio in an 8-bit fighter-jet theme, with the FLY game as the hero.

**Product authority:** Shivanand Shukla (owner). The CRT monitor-head portfolio is a separate site and is not touched by this work.

**Open blockers:** None for planning. The challenge's judging rubric is unknown; the plan assumes laptop-first judging of two to five minutes per site.

## Product Contract

### Summary

A one-page site whose hero is FLY in attract mode, with two exits: Press Start hands the page to the game, and Scroll climbs into the clouds and descends through the portfolio. The page reads as one flight, from Pre-flight brief to Landing. The jet theme lives in labels, HUD chrome, transitions and microcopy, while case studies read as a serious portfolio. Easter eggs reward people who play.

### Problem Frame

At the college portfolio challenge, judges open many portfolios and give each a few minutes. Most look alike: a headline, a grid of cards, a contact link. A playable jet game makes Shiv's site memorable, but on its own it could read as a toy and cost trust. The judges need two things in order: a reason to stop, then proof of shipped work they can check quickly. The same site later goes to recruiters for PM, strategy and generalist roles, who skim even faster.

### Actors

- A1. Judge: a portfolio-challenge panelist on a laptop, skimming many sites, scoring memorability and substance.
- A2. Recruiter or hiring manager: reaches the site from a resume or LinkedIn, wants role, proof and contact fast, may be on a phone.
- A3. Player: anyone who presses Start and stays to fly; the audience for easter eggs.
- A4. Shiv: owner, adds and edits missions, log entries and experiments.

### Key Flows

- F1. Skim without playing
  - **Trigger:** A1 or A2 lands on the site.
  - **Steps:** Boot screen → hero attract mode → scroll → cloud-dive → Pre-flight brief → Missions → Comms.
  - **Outcome:** Role, three projects and contact are known without touching the game.
  - **Covers:** R1–R4, R10–R12, R16, R19.
- F2. Play, then explore
  - **Trigger:** A3 presses Start.
  - **Steps:** Hangar (pick jet, difficulty) → fly waves → Eject or game over → debrief screen → "See my work" → Missions.
  - **Outcome:** The game hands the player back to the portfolio at the point they left, with a clear way into the work.
  - **Covers:** R6–R9, R12.
- F3. Return visit
  - **Trigger:** A visitor comes back or follows a section link.
  - **Steps:** Lands directly on a section; boot and hero are skipped or shortened.
  - **Outcome:** Deep links work and returning visitors are not made to wait.
  - **Covers:** R1, R4.

### Requirements

**Boot and hero**

- R1. A boot screen shows an 8-bit loading bar with a running systems-check line (fuel, avionics, weapons) while the world builds, and gives way to the hero within about two seconds on a laptop. Any key or click skips it; deep links and return visits skip it.
- R2. The hero is the FLY world in attract mode: the camera orbits a jet flying over the islands, rotating through the jet roster, exactly as the hangar background behaves today.
- R3. The hero overlay holds only Shiv's name, his callsign, a one-line positioning statement, role tags, and two buttons: PRESS START and SCROLL TO EXPLORE.
- R4. After the hero, a slim HUD bar stays pinned: callsign, waypoint links to each section, a sound toggle, and a Comms button reachable from anywhere.
- R5. Sound is off by default and plays only after a visitor turns it on or presses Start.

**Play path**

- R6. Press Start opens the hangar (jet and difficulty), locks page scrolling and gives the game the full screen.
- R7. An EJECT button in the game plays the ejection and parachute, then returns to the hero with page scrolling restored.
- R8. Game over and eject end on a debrief card: score, best score, medals earned, and a "See what I build when I'm not dogfighting" button that scrolls to Missions.
- R9. The jet roster is rebalanced on real-world counterparts: seven ratings per jet (Speed, Agility, Armour, Gun, Missiles, Sensors, Stealth) and one special ability taken from a real feature of that jet.

**Scroll path and sections**

- R10. Scrolling past the hero plays a scroll-linked cloud-dive: the jet climbs, a dithered pixel-cloud wipe fills the screen, and the first section emerges. Scrolling back reverses it. The game stops rendering once it is off-screen.
- R11. PRE-FLIGHT BRIEF (Summary) states in about ten seconds who Shiv is, what he ships, and three proof points shown as cockpit gauges, using only real numbers.
- R12. MISSIONS (Work) shows three flagship mission dossiers in depth, then a compact mission log of the rest, filterable by Live products, Case competitions and Design studies.
- R13. Each mission dossier follows one shape: Briefing (problem), Loadout (role, team, tools), Flight path (key decisions), Debrief (outcome and evidence), plus a mission patch and a status stamp of SHIPPED, IN FLIGHT or CONCEPT.
- R14. TEST RANGE (Experiments) lists side builds, playable or clickable where possible, with FLY first and a short note on how it was built with AI.
- R15. FLIGHT LOG (Writing) lists Medium essays as dated log entries with read time, linking out.
- R16. COMMS (Contact) offers email, LinkedIn and GitHub as radio channels, with a copy-email button and a one-line reply-time note.
- R17. PILOT CARD (About) reuses the hangar card style: portrait, skill stat bars, one special ability, flight hours (years of product experience), training (IIIT Una, Masters' Union) and bases (the five cities he grew up in), plus a medals case for easter eggs found.
- R18. LANDING (Footer): the jet touches down on a runway as the visitor reaches the bottom; a "Take off again" control returns to the top.

**Theme across the page**

- R19. Every themed label carries a plain twin (MISSIONS / Work), and the plain twin is always visible.
- R20. A right-edge altitude tape doubles as scroll progress: the page is a descent from cruise altitude at the hero to zero at Landing, with ticks for each section.
- R21. HUD styling frames cards with corner brackets, uses the pixel font for labels and headings only, and sets long text in a readable sans.

**Easter eggs**

- R22. No easter egg blocks content, plays sound unprompted or is needed to see any work.
- R23. Konami code (↑↑↓↓←→←→BA) in the hangar unlocks a secret eighth aircraft, the SR-71 Blackbird: fastest of all, no weapons, flown to outrun the bandits.
- R24. Flying medals, each shown as a toast and kept in the Pilot card's medals case: Sonic boom (hold the afterburner past a speed threshold, shown as a vapour cone), Low pass (skim below 5 m over a village), Icarus (fly straight at the sun), Cobra (perform the Su-30MKI or Su-57 special), Ace hunter (shoot down five aces, unlocks a gold paint scheme), Roll call (ten barrel rolls in a row).
- R25. Airshow: after a minute idle on the hero, a three-jet formation flies past trailing saffron, white and green smoke.
- R26. Typing MAYDAY anywhere on the page sounds a short alert, shakes the HUD and opens Comms with the line "Mayday received. Need a PM?".
- R27. Clicking the jet in the Landing section five times makes it take off and fly across the page.
- R28. Developers who open the browser console see a pixel jet and a short note pointing to Shiv's GitHub.
- R29. The not-found page reads "Lost in the clouds" with a "Return to base" link.

**Quality bar**

- R30. The hero is interactive within about 2.5 seconds on a laptop with ordinary broadband and holds smooth motion on a mid-range laptop.
- R31. On phones the hero plays attract mode, the page reads well in portrait, and Press Start offers touch controls.
- R32. With reduced motion requested, the hero shows a still frame and transitions cut instead of animating.
- R33. Every section is reachable and usable by keyboard, and all portfolio content is real page text that can be searched, selected and copied.

### Acceptance Examples

- AE1. **Covers R3, R11, R12, R16.** A judge who never presses Start and scrolls for under two minutes can say Shiv's role, name three projects and find his email.
- AE2. **Covers R7, R8.** A player who ejects mid-wave lands back on the hero with scrolling restored, and the debrief card's button takes them to Missions.
- AE3. **Covers R22, R26.** Typing MAYDAY while reading a mission opens Comms without losing the reader's place when they close it.
- AE4. **Covers R32.** A visitor with reduced motion turned on sees a still hero and no cloud-dive animation, and every section still loads.

### Success Criteria

- The site places at the Masters' Union portfolio challenge.
- AE1 holds for a classmate who has never seen the site.
- Judges or recruiters mention the jet site unprompted when they recall it.

### Scope Boundaries

**Deferred for later**

- Top-down island map where each island is a section.
- Visitor high-score board.
- Intel crates dropped by aces that unlock project cards.
- Wingmen and formation flying in gameplay.
- Night mode and other time-of-day themes.

**Outside this work**

- The CRT monitor-head portfolio and the older HUD site.
- Hosting essays on the site; the Flight log links out to Medium.
- Multiplayer and any account system.

### Key Decisions

- Standalone site. (session-settled: user-directed — chosen over replacing the CRT and HUD portfolios or merging the CRT character into this one: the jet site stands on its own)
- Game as hero with two exits, Play or Scroll. (session-settled: user-approved — proposed with the trade-off that most judges will not play, accepted)
- Third-person chase camera only in the game. (session-settled: user-directed — chosen over cockpit and top-down views: they make height hard to judge)
- Easy difficulty by default. (session-settled: user-directed — chosen over a harder default: the game should feel easy for players)
- Jet ratings follow real-world counterparts. (session-settled: user-directed — chosen over the earlier game-balance numbers: stats should match the real aircraft)
- Pre-flight brief added after the cloud-dive. (session-settled: user-approved — proposed because judges skim and need proof within seconds, accepted)
- Easter eggs serve players' enjoyment and never gate portfolio content. (session-settled: user-directed — chosen over eggs that unlock work: trust and quality come first)
- Depth over breadth in Missions: three dossiers in full, the rest as a compact log. (session-settled: user-approved — proposed as the bet that wins judges, accepted)
- Themed names always paired with plain labels, so the theme never costs clarity.
- Page scroll is framed as a descent from hero altitude to a landing, which gives the theme a beginning and an end.

Real-world jet ratings, out of 10 (from approximate public figures, to be checked against sources during planning):

| Jet | Speed | Agility | Armour | Gun | Missiles | Sensors | Stealth | Special |
|---|---|---|---|---|---|---|---|---|
| F-22 Raptor | 10 | 9 | 7 | 8 | 8 | 9 | 10 | Supercruise: fast cruise without afterburner |
| F-35 Lightning II | 6 | 6 | 5 | 5 | 5 | 10 | 9 | Sensor fusion: sees enemies at double range |
| Su-30MKI | 8 | 10 | 9 | 7 | 10 | 7 | 2 | Cobra: nose flips up so chasers overshoot |
| Rafale | 7 | 8 | 7 | 7 | 9 | 8 | 5 | SPECTRA: jams one incoming missile every ~20 s |
| Su-57 Felon | 9 | 10 | 8 | 7 | 8 | 8 | 6 | Ripple fire: two missiles at once |
| MiG-29 Fulcrum | 9 | 8 | 6 | 7 | 5 | 6 | 2 | Helmet sight: locks targets well off-axis |
| Tejas | 6 | 8 | 4 | 6 | 6 | 7 | 5 | Small and light: smallest target, quickest turn-in |
| SR-71 Blackbird (secret) | 10+ | 3 | 5 | 0 | 0 | 8 | 6 | Outrun: no weapons, nothing catches it |

### Outstanding Questions

**Deferred to Planning**

- Which three projects become flagship mission dossiers (candidates: Sentry, a case-competition result, a fintech design study).
- Which three real proof points appear as gauges in the Pre-flight brief.
- The portrait on the Pilot card: a photo, or a pixel portrait drawn from a photo.
- Whether a resume download appears in Comms.
- The site's web address and repository name.
- The challenge's judging rubric, if one exists; if it does, re-check AE1 and the Success Criteria against it.
