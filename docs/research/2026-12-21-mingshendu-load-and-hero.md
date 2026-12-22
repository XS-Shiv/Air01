# mingshendu.com: how the load and hero work, and how FLY copies the moves

Studied 21 Dec 2026 in a cloud browser (which had no WebGL, so it showed the flat 2D fallback) and from the site's own scripts. We copy the timing and the ideas. Their code, art and assets stay theirs.

## 1. Loader (cards dealt around a compass)

- Cream paper screen. A centre card holds a compass, the word "Loading" and a percentage. It fades in over 380 ms while scaling from 0.94 to 1.
- 14 small island postcards are dealt from the centre, one per project. A card is dealt each time progress passes another 1/(N+1) step. The first goes at 320 ms, then at least 90 ms between cards.
- Each card flies a curved path. It spins from -170° down to a slight tilt and lifts mid-flight, with its shadow growing and offset. It lands on an oval ring around the centre card with a small squash (560 ms ease-out, then a 150 ms settle).
- The compass needle springs to point at each card as it lands. While nothing is landing it wobbles.
- The percentage is real. Script downloads are weighted by size (three.js 171, main 65, the rest 8) and read through PerformanceObserver. After that, the 3D app reports each build stage (land, islands, shader compile, places) as 0.30 to 0.97. The number shown eases toward the target and never reaches 100 before the work is done.
- Finish sequence, about 1.8 s:
  1. The cards gather back into the centre, 18 ms apart, over 320 ms.
  2. The compass card flips 90° on its vertical axis (210 ms) with a small scale bump.
  3. Its back face, a framed card, grows from card size to full screen (850 ms, ease-in-out).
  4. The live 3D canvas is clipped to the card's inner rectangle and scaled with it. The card turns into a window onto the 3D world.
- On a second visit in the same session (sessionStorage `dealt`) it runs faster: 420 ms per card, 50 ms gaps. With reduced motion it simply fades.
- Without WebGL2 the caption becomes "The chart could not be drawn here. The plain list follows." and a plain list loads.

## 2. Intro flight (about 4.8 s, any wheel, key or touch skips it)

- The camera starts straight overhead on a chart view of the whole archipelago.
- 0 to 1.6 s: a reveal circle opens from the centre. 1.1 to 2.4 s: the sea floods in. 1.4 to 2.9 s: wave height ramps up.
- From 1.55 s the islands rise out of the flat sea with an overshoot. They are staggered by distance from the hero island, and their markers pop in 0.7 s later.
- 0.6 to 2.6 s: island name labels type out letter by letter, 30 ms apart.
- 1.85 to 4.25 s: the camera swoops from overhead to the hero's three-quarter view. It blends azimuth and elevation, and moves distance on a log scale so the zoom feels even. A view offset slides the subject off centre to leave room for text.
- 2.0 to 3.1 s: the sky fades in.
- 3.9 s: the hero headline lines slide up out of clipping masks (1 s, cubic-bezier(.2,.8,.15,1)).
- 4.8 s: tour mode starts and the page unlocks (`html.locked` keeps the scroll off until then).
- A deep link (#island-slug) skips the chart and flies straight to that island in about 1.5 s.

## 3. Scroll tour

- The page is a stack of full-height (100svh) sections with mandatory scroll snap. The 3D canvas is fixed behind them. Only the cards are HTML.
- Scroll position becomes a continuous progress value: stop index plus the fraction travelled. The progress shown chases that value with damping (rate 4.2), so the camera glides instead of jumping.
- Each stop has a precomputed camera: target island, angle, height, distance, and a screen offset that puts the island opposite the card. Cards alternate right and left.
- Between stops the camera follows a Catmull-Rom spline through the stop poses with smoothstep easing. It also arcs upward in the middle of the leg (a sine hump, at most 22 units), so it lifts off, travels and settles.
- The boat follows a pre-planned sea route at the same progress. Its heading turns smoothly and it leaves a wake.
- After settling 0.35 s at a stop:
  - the arrival label shows;
  - the island is marked visited in localStorage;
  - the URL hash updates;
  - the card's own decoration plays (ferns growing up the frame, a film reel with a waveform and timestamp chips).
- Other UI: a left rail of 14 ticks with the current one in orange, a custom scrollbar, a header tally ("Visited 0 of 14, played 0 of 2"), sound off by default, "Take the helm" for free steering, "Chart" for a clickable overhead map, "Step inside" rooms, and a credits list at the end.

## 4. FLY version

| mingshendu | FLY portfolio |
|---|---|
| Compass card, "Loading %" | Attitude-indicator or radar card. The sweep or needle points at each card as it lands |
| 14 island postcards dealt to a ring | One mission card per case study, dealt to the ring in pixel style |
| Weighted real progress | Game module download, world-generation stages in the worker (heightmap, colours, trees, clouds), jet models, font |
| Card flips, its back grows into a window on the 3D world | Card flips, its back is a canopy/HUD frame that grows to full screen with the voxel world behind |
| Overhead chart, islands rise, labels type in | Overhead view of the archipelago, terrain rises from sea level with an overshoot, mission names type in |
| Camera swoops to the hero angle | Camera swoops down to the chase/attract angle behind the flyby jet; headline lines rise |
| Scroll stops = islands | Scroll stops = waypoints, one island per mission; the jet flies the route on autopilot |
| Camera arcs up between stops | Camera arcs between waypoints; the jet banks into each turn |
| "Visited x of 14" | "Waypoints x of N · sorties flown y" |
| Take the helm | Press Start (play mode) |
| Plain list fallback | Plain list without WebGL/canvas, or with reduced motion |

Technical note: the voxel ray-caster cannot look straight down. The overhead opening is either a 2D map drawn from the same heightmap and colormap that cross-fades into the voxel view during the swoop, or a high, steep chase camera that pitches down by shifting the horizon. To be settled in the build plan.
