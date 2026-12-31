# SeaPort operations digital twin

A teaching web app that simulates a complete, fictional international seaport. Students watch it, operate it, break it, find what is wrong and repair it. Everything runs in the browser: no server, no account, no secret keys.

**All data is simulated.** The port, ships, companies and ratings are fictional teaching values. The app never connects to real equipment or live ship tracking. It is not for navigation, and it does not replace certified training for pilots, masters, VTS operators, crane operators, engineers or fire crews.

## What is in it

- One simulation engine in a Web Worker drives the 3D port, the diagrams, the dashboards, the alarms and the lessons. The same seed gives the same run.
- Ships, pilots, tugs, tides and dredging; container, grain, general cargo, tanker, car and cruise terminals; yard, gate and rail.
- Power, water, drains, cooling, lifts, port IT, controls, fire, security, environment, maintenance and energy.
- Hands-on stations: quay crane, yard crane, ship berthing and traffic desk.
- 58 scenarios, 22 guided lessons, 24 find-the-fault exercises, eight laboratories, quizzes, a glossary and tools for teachers.
- Installs on phones, tablets and computers, and works without internet after the first visit.

How to use it: [User guide](docs/USER-GUIDE.md).

## Run it

You need Node.js 22.12 or newer.

```sh
npm ci
npm run dev       # development, http://localhost:5173
npm run build     # type check and production build in dist/
npm run preview   # serves dist/, http://localhost:4173
```

## Check it

```sh
npm run typecheck
npm run lint
npm test                      # engine tests. The week-long runs need about 20 minutes on four cores
npx vitest run tests/engine/core.test.ts   # one file. The speed test in it needs a computer that does nothing else
npm run build && npm run e2e  # browser tests, about 15 minutes. Run "npx playwright install chromium" once before
```

## Publish it

`netlify.toml` holds the settings for Netlify: build command, folder `dist` and the redirect that lets page addresses work. Connect the repository in Netlify and choose the branch. No environment variables are needed.

## Where things are

| Folder | Content |
| --- | --- |
| `src/engine` | The simulation. No browser code, no clock of the computer, only seeded random numbers |
| `src/seed` | The port: site, ships, equipment, limits, scenarios, lessons |
| `src/store` | The link between the engine and the screen |
| `src/three` | The 3D port. It draws what the engine says and decides nothing |
| `src/ui` | Pages, diagrams, stations and the Learning Center |
| `src/i18n/en` | Every text. A new language is a copy of this folder |
| `tests` | Engine tests and browser tests |

Specification: [docs/SPEC.md](docs/SPEC.md). Decisions and known limits: [docs/PROGRESS.md](docs/PROGRESS.md). Facts and their sources: [docs/SOURCES.md](docs/SOURCES.md). Assets and licences: [docs/ASSETS.md](docs/ASSETS.md).

Work happens on the `development` branch. `main` receives reviewed releases.
