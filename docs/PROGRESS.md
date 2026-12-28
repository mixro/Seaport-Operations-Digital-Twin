# Progress

Read this and `docs/SPEC.md` at the start of every session. The approved plan: https://claude.ai/artifact/VKEMY4in1fEAHSbhz8bgKM

## Finished phases

| Phase | Finished | Notes |
| --- | --- | --- |
| 1. Foundation | 2026-12-28 | Engine core in a worker, seeded streams, event log with causes, commands with roles, PI loops, alarms, faults, recorder with rewind and replay, trends, tide and weather, drinking water station as the first full system, app shell for desktop and phone |

## Decisions

- Approved changes to the specification: about three ship calls a day instead of five; 1.5 million t of liquid bulk a year instead of 3; outer channel depth rule 1.15 to 1.4 × draught by swell; crane stop at 18 m/s with a warning at 15 m/s.
- The engine uses its own maths functions (`src/engine/core/math.ts`), because browsers may round `Math.sin` and others differently. ESLint blocks the built-in ones in `src/engine`.
- Modules share quantities only through `ctx.set` and `ctx.get`. Values are published together at the end of each step, so module order cannot matter.
- Causes: `ctx.point(id, value, quality, cause)` stores the event that changed a value. The alarm on that point then links to it.
- TypeScript stays on 6.0 until typescript-eslint supports 7.
- Seed files are typed TypeScript in `src/seed`, separate from the engine. All shown text is in `src/i18n/en`.
- Pages whose engine is not built yet say so and show no invented values (`PHASE` in `src/ui/nav.ts`).

## How to add a system

1. Parameters in `src/seed/params.ts`; points, alarms, loops and faults in `src/seed/catalogue.ts`.
2. A module in `src/engine/modules`, listed in `src/engine/index.ts`.
3. Text for each new key in `src/i18n/en`.
4. A page in `src/ui/pages`, listed in `src/main.tsx`; remove the page from `PHASE`.
5. Tests in `tests/engine`, then `npm run check` and `npm run e2e`.

## Known limits

- Speed on a real graphics card and a real phone is not tested. The build machine has neither.
- The trend history starts empty after a session file is opened.
