# Progress

Read this and `docs/SPEC.md` at the start of every session. The approved plan: https://claude.ai/artifact/VKEMY4in1fEAHSbhz8bgKM

## Finished phases

| Phase | Finished | Notes |
| --- | --- | --- |
| 1. Foundation | 2026-12-28 | Engine core in a worker, seeded streams, event log with causes, commands with roles, PI loops, alarms, faults, recorder with rewind and replay, trends, tide and weather, drinking water station as the first full system, app shell for desktop and phone |
| 2. The port in 3D | 2026-12-28 | Whole site at true scale, seabed, water with tide and waves, sky, day and night, fog, rain, about 10,000 numbered containers from the engine, cranes, tank farm, silos, jetty, buoys with light rhythms, first-person modes, rooms, X-ray, networks, find list, map, saved views and links |
| 3. One complete port call | 2026-12-28 | Eight ship types and a fictional fleet, routes from sea to every berth, one-way channel, pilots, pilot boats and tugs, squat and keel clearance, tide windows, silt and surveys, mooring lines and fender energy, 14-day berth plan with drag and checks, four times for each step, just-in-time arrival, buoys with batteries, positions and both IALA regions, ships in 3D with follow and bridge cameras; pages for port calls, vessel traffic, pilots and tugs, channel |

## Decisions

- Approved changes to the specification: about three ship calls a day instead of five; 1.5 million t of liquid bulk a year instead of 3; outer channel depth rule 1.15 to 1.4 × draught by swell; crane stop at 18 m/s with a warning at 15 m/s.
- The engine uses its own maths functions (`src/engine/core/math.ts`), because browsers may round `Math.sin` and others differently. ESLint blocks the built-in ones in `src/engine`.
- Modules share quantities only through `ctx.set` and `ctx.get`. Values are published together at the end of each step, so module order cannot matter.
- Causes: `ctx.point(id, value, quality, cause)` stores the event that changed a value. The alarm on that point then links to it.
- TypeScript stays on 6.0 until typescript-eslint supports 7.
- Seed files are typed TypeScript in `src/seed`, separate from the engine. All shown text is in `src/i18n/en`.
- Pages whose engine is not built yet say so and show no invented values (`PHASE` in `src/ui/nav.ts`).
- 3D uses site axes (x east, y north, z up from chart datum); three.js gets X = x, Y = z, Z = -y. `World` (`src/three/world.ts`) reads snapshots and decides nothing about the port.
- Static things are merged into a few meshes; containers and cranes are instanced. Draw calls are 34 to 72 with a full yard (limit 300).
- The 3D page reads all containers once (`allBoxes`), not in each snapshot. Phase 4 must add the changes.
- Waves and light rhythms run in real time and stop when the simulation is paused, because waves at x300 cannot be read.
- The channel is one-way: the harbour master gives it to one ship at a time (`entry` and `exit` in `calls.ts`). Ships that leave go first.
- Moving ships are kept apart by hull distance, not by the distance between their middles. The seven-day test checks it.
- 3D ships glide between the last two snapshots, so they are drawn about a fifth of a second late.
- At the start of a run ships already lie at the berths and at anchor, and one ship is in the channel when the plan allows it.
- Under water the view is clearer than in a real harbour, so that the wall and seabed can be studied.

## How to add a system

1. Parameters in `src/seed/params.ts`; points, alarms, loops and faults in `src/seed/catalogue.ts`.
2. A module in `src/engine/modules`, listed in `src/engine/index.ts`.
3. Text for each new key in `src/i18n/en`.
4. A page in `src/ui/pages`, listed in `src/main.tsx`; remove the page from `PHASE`.
5. Tests in `tests/engine`, then `npm run check` and `npm run e2e`.

## Known limits

- Speed on a real graphics card and a real phone is not tested. The build machine has neither.
- Cranes stand still with the boom up, and floating tank roofs sit at one fixed height, until their engines exist (phases 4 and 6).
- The grain silo and ship hold interiors come with phases 6 and 4. The bridge camera has no instruments until phase 9.
- Cargo work runs at a fixed rate until the terminals exist (phases 4 and 6), and the containers on deck do not change. The berth planner reads the real yard from phase 4 on.
- Ships follow planned routes by autopilot with a simple turning and drift model. A person can steer from phase 9 on. Ship-to-ship and bank effects are left out.
- Squat uses a rule of thumb for teaching. Real ports use measured data and approved software.
- Mooring load is one figure for each ship, not one for each line.
- Silt grows and storms add to it, but dredging comes with phase 8.
- Power, drain and product networks show only the route, in grey, until their phase.
- The trend history starts empty after a session file is opened.
