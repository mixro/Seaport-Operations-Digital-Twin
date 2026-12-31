# Progress

Read this and `docs/SPEC.md` at the start of every session. The approved plan: https://claude.ai/artifact/VKEMY4in1fEAHSbhz8bgKM

## Finished phases

| Phase | Finished | Notes |
| --- | --- | --- |
| 1. Foundation | 2026-12-28 | Engine core in a worker, seeded streams, event log with causes, commands with roles, PI loops, alarms, faults, recorder with rewind and replay, trends, tide and weather, drinking water station as the first full system, app shell for desktop and phone |
| 2. The port in 3D | 2026-12-28 | Whole site at true scale, seabed, water with tide and waves, sky, day and night, fog, rain, about 10,000 numbered containers from the engine, cranes, tank farm, silos, jetty, buoys with light rhythms, first-person modes, rooms, X-ray, networks, find list, map, saved views and links |
| 3. One complete port call | 2026-12-28 | Eight ship types and a fictional fleet, routes from sea to every berth, one-way channel, pilots, pilot boats and tugs, squat and keel clearance, tide windows, silt and surveys, mooring lines and fender energy, 14-day berth plan with drag and checks, four times for each step, just-in-time arrival, buoys with batteries, positions and both IALA regions, ships in 3D with follow and bridge cameras; pages for port calls, vessel traffic, pilots and tugs, channel |
| 4. Container terminal | 2026-12-28 | Every container has one place at every second: ship, crane, vehicle, yard, train or inspection bay. Six quay cranes, 18 yard cranes and two rail cranes with real motion limits, 36 tractors and all trucks on a road network with junctions and queues, loading plans, hatch covers, stability, refrigerated and dangerous goods, truck gate with a park and lanes, four trains a day, level crossing, customs and verified weight. In 3D everything moves from the same state, with open cargo holds and the crane cabin view. Pages for ship and crane work, container yard, gate and rail |
| 5. Electrical power | 2026-12-28 | Two 33 kV feeders, two 40 MVA transformers, an 11 kV ring with six substations and seven cables, breakers with interlocks, fault indicators, three generators, automatic transfer, load shedding and staged return, UPS, solar field, battery, tap changers, compensation and filter. Crane power comes from the mass and speed of each lift, with power given back. Two shore connections with eight steps and eleven conditions. In 3D the lamps, windows, engine smoke, shore cables, substations and the power layer follow the same state. Page with the live one-line diagram, ring exercise, generators, shore power, crane peaks, energy and emissions |
| 6. Other terminals and services | 2026-12-28 | Grain ships with hatches, grab unloaders, three belts with interlocks, dust, silos, trucks and trains. General cargo with two mobile harbour cranes, 22 stacks, fork-lifts and trucks. Tankers with eleven transfer steps, checklist, pressure waves, two-stage emergency stop, 12 tanks, pipeline and trucks. Vehicles with a tidal ramp, driver groups, 5,328 parking places and transporters. Cruise passengers counted one by one through gangways, border, security, luggage and buses. Seven ship services with a bunker barge. One ship of each type completes its full work, and everything that comes and goes is balanced for seven days |
| 7. Safety and environment | 2026-12-29 | Ten fire zones with a cause and effect table where an order counts only when the plant answers. Ring main, electric and diesel fire pumps, foam, a water reserve for fire. Fires in a tank, ship, warehouse and vehicle yard, gas, a leak of dangerous goods, a person in the water, a broken crane boom and a collision, with teams that drive on the roads and stand upwind. Oil as particles that drift, evaporate and strand, four booms and two skimmers. Six drain areas with outfall gates, pumps, first-rain tanks, a separator and flooding; a sewage plant. Storm plan, tsunami plan. Security levels and six kinds of events. A dredger that cuts silt, stops for muddy water and moves aside for ships; wear of quays and breakwaters. Air, noise, sea water and birds. All of it in 3D |
| 8. Services and control | 2026-12-29 | Cooling of four buildings and a cold store with two chillers, where all heat is balanced. 11 lifts and four escalators with real motion, rescue and power failure. 15 IT systems with their dependencies, spare copies in two server rooms, two network switches, clocks and positions. A failed terminal system gives old positions, wrong boxes, slower cranes and gate, and records to correct. An exercise for harmful software with six defence steps. Mast lights that follow the work. Electricity, diesel, cost and CO₂ by user, call and container move, and tractors from diesel to electric. 49 wearing parts, work orders with people, spares, access, weather, permits and safe isolation; a worn rope stops its crane before the limit. Daily records with reports, CSV and print. A new Overview as a control centre with one shared status calculation. Workshop vans, lift cabins, chillers and dimmed lights in 3D |
| 9. Take the controls | 2026-12-29 | Four hands-on stations inside the running port: quay crane, yard crane, ship berthing and traffic desk. Swinging load with wind, contact and twist-lock interlocks; ship with engine, rudder, bow thruster, tugs, wind and shallow water; calls, passing distance and message markers at the desk. Practice and test, three help levels, score for safety, accuracy and time, results in the reports and in the browser. Keyboard, game controller, mouse and two touch sticks. The automatic operator takes over at any moment. |
| 10. Simulation Center | 2026-12-29 | 58 scenarios in six groups, each with stages, an explanation and answers; own date, time, tide, traffic, yard filling, weather and extra faults; automatic and guided mode, next stage, end, reset; live view with stages, 3D, key figures, affected systems, time line, events and readings; comparison with a normal run of the same seed in a second worker; rewind, replay and a different decision with the earlier try kept; debrief with cause chain, reaction times and a better response; a surprise scenario; new faults: grounding, hard landing, broken lines, fallen stack, few workers, closed railway, failed overfill switch |
| 11. Learning | 2026-12-29 | A Learning Center with five ways to learn and three explanation levels. 22 guided lessons that check what the student really did in the port, with a guide beside every page. 24 find-the-fault exercises in three levels, eight safe repairs, seven shifts, four team cases with codes, seven journeys, nine laboratories, 108 quiz questions, 98 words with pop-up help. Skill map, weak topics, suggested lesson, result file and printed summary. Instructor view with hidden faults, codes, class table, CSV and large text. A Why? button on alarms, delays and every reading |
| 12. Final quality | 2026-12-29 | Comparison of the app with every point of the specification. Eight more layers in the 3D port, lines from each object to what feeds it and what depends on it, lightning with a soft flash that stays off when the device asks for less motion, optional sound made in code. Brighter dawn and night. Hand calculations for tank filling and electrical load. An accessibility test (axe, WCAG 2.2 AA) of every page and tab in light, dark, large text and at 390 px. A browser test of one full port call. README and user guide |

## Decisions

- Offline: `public/sw.js` saves every built file on the first visit. `vite.config.ts` writes the file list and a version into it at build time, so it works only in a build, not in `npm run dev`. All files or none are stored, and a new version waits for "Update now". The start page is stored as `/`, because a host may redirect `/index.html`. `tests/e2e/offline.spec.ts` stops its server and opens every page. All other browser tests run without the script.
- Installing: `src/store/app.ts` and `src/ui/components/Install.tsx`. Chrome gives a real install button. Apple devices have none for web pages, so the app shows the steps.
- The port and the app are called SeaPort (before: Port of Meridian, Meridian Twin). Browser storage keys and the `format` field of saved files keep the old word `meridian`, so that saved progress and old files still work. Do not rename them.
- `src/seed/links.ts` is the one graph of what feeds what. The chain stops at berths and cooling units, so that it stays one story.
- The storm plan ends when its own storm has passed, also when the next storm is already in the forecast. Before phase 12 the cranes could stay pinned for a day between two storms.
- The 3D layers for noise and dust show the sources with a simple distance rule. The measured value stays that of the one station.
- Tracks of ships are kept by the screen (`src/store/trails.ts`), not by the engine, because they do not change the port.
- Approved changes to the specification: about three ship calls a day instead of five; 1.5 million t of liquid bulk a year instead of 3; outer channel depth rule 1.15 to 1.4 × draught by swell; crane stop at 18 m/s with a warning at 15 m/s.
- The engine uses its own maths functions (`src/engine/core/math.ts`), because browsers may round `Math.sin` and others differently. ESLint blocks the built-in ones in `src/engine`.
- Modules share quantities only through `ctx.set` and `ctx.get`. Values are published together at the end of each step, so module order cannot matter.
- Causes: `ctx.point(id, value, quality, cause)` stores the event that changed a value. The alarm on that point then links to it.
- TypeScript stays on 6.0 until typescript-eslint supports 7.
- Seed files are typed TypeScript in `src/seed`, separate from the engine. All shown text is in `src/i18n/en`.
- 3D uses site axes (x east, y north, z up from chart datum); three.js gets X = x, Y = z, Z = -y. `World` (`src/three/world.ts`) reads snapshots and decides nothing about the port.
- Static things are merged into a few meshes; containers and cranes are instanced. Draw calls are 34 to 72 with a full yard (limit 300).
- The 3D page reads all containers once (`allBoxes`). After that each snapshot brings only the containers that have a new place (`cargo`). After a rewind or a new run it reads them all again.
- The place of a container (`Box.at`) is always written as a new list, never changed in place, because the worker finds moved containers by comparing the lists.
- Traffic: vehicles take a junction only when they can leave it. Vehicles for a yard lane need one of its tickets first, so nobody waits on the main roads. After ten minutes of waiting a vehicle is waved through; this happens 95 to 135 times in a simulated week (`log.waved`).
- Yard rules that keep it from jamming: a block takes no new containers above 84 % so there is room to dig, a crane gives up a job when it has no free stack in reach and tries again two minutes later, and cranes in one row reserve enough distance for every crane between them.
- Trucks for which the yard has no place wait in the truck park, and the rest wait outside the port.
- Yard cranes work in fixed rows and do not change blocks between rows.
- A run starts one hour before the student sees it, so that cranes and roads are already busy.
- Full state copies for rewind take 2 to 3 MB each: every 15 minutes for six hours, every 3 hours for two days, then every 12 hours.
- Waves and light rhythms run in real time and stop when the simulation is paused, because waves at x300 cannot be read.
- The channel is one-way: the harbour master gives it to one ship at a time (`entry` and `exit` in `calls.ts`). Ships that leave go first.
- Moving ships are kept apart by hull distance, not by the distance between their middles. The seven-day test checks it.
- 3D ships glide between the last two snapshots, so they are drawn about a fifth of a second late.
- At the start of a run ships already lie at the berths and at anchor, and one ship is in the channel when the plan allows it.
- Power is the last module in a step. It reads what cranes, ships and pumps really do, and publishes one flag for each load group (`pwr.SS-n.short|essential|normal`). Other modules only look at their flag, so equipment without supply cannot work.
- Two feeders run side by side, never joined: the coupler is open, and interlocks refuse to join two sources or to close the ring.
- When the grid returns, generators stop before the grid takes over, with a gap shorter than one step. There is no synchronised return to the grid.
- Shore power plans room on the transformer without counting solar power, because a cloud can take it away. That is why only one large ship is connected when one transformer is out.
- When the national grid fails, the windows of the city go dark too.
- Colours in the power layer: yellow for the grid, orange with short dashes for generators, grey dots for no voltage, red for a cable that carried a fault current.
- Under water the view is clearer than in a real harbour, so that the wall and seabed can be studied.

- Work at the smaller terminals drives the ship: `calls.ts` asks each terminal for the work done (`jobOf` in `src/engine/terminal/job.ts`), and the draught follows the cargo.
- Belts are rows of cells, one for each second of travel, so grain arrives when it really would. Loss as dust and spillage is a stated part of the balance.
- Trucks, buses and transporters of these terminals use their own one-way roads (`WAYS`), apart from the container trucks. A bridge carries the eastern roads over the main road.
- At the start of a run a half-empty grain ship, and in most runs a tanker that has just arrived, lie at their berths, so that every terminal has something to show on the first day.
- The barge may cross the basin only when no ship moves there, and no ship starts while it crosses. No bunkers are given at the tanker jetty.
- The port gives very low sulphur fuel oil. LNG, methanol and ammonia are compared in a table, not simulated.
- In 3D an invisible lid over each open hold keeps the sea from showing inside the ship (`DRY` in `ships.ts`).
- `SEED=32 node scripts/shots3d.mjs …` takes pictures of another run, for example one with a car carrier at the start.

- Guards and the patrol boat belong to the security module, all other teams to the safety module. One person or vehicle must never be in two states.
- Incidents come from faults, or from a car battery that gets too hot. They end by the work of the teams, so clearing the fault does not put a fire out.
- The storm plan starts 24 hours before the wind passes the crane limit. The alarm comes 12 hours before, so that a normal run starts without alarms.
- The dredger never waits inside the lane that a ship wants. Before this rule the two could wait for each other for ever.
- While a separator is full, its water stays in the first-rain tanks and the oil meter keeps its reading.
- The words of the limits (`app.limits`) stand under every page and in the menu, and each alarm carries the word "simulated".
- A system that is down sends no new values. Its points keep the last value and get the quality "stale", so screens, trends and alarms show the same thing.
- Office, control and radio networks are separate. Harmful software reaches only the office network, and the app shows defence and recovery only.
- Three parts start nearly worn, so that a first normal day shows planned repairs. Repairs wait for a free machine, a team, a part, daylight or wind.
- Electricity is counted by user in the power module, and the parts add up to the load. Nothing is counted twice.
- Reports start with 14 synthetic days. They are marked in the chart, the table and the CSV file. Days of the run are calculated.
- The status of each system on the Overview, in the header and in 3D comes from one function (`src/store/status.ts`).

- A hands-on station takes over one real job of the running port: the lift, the ship or the call that the port handles at that moment. There is no separate training world, so the result needs no copy step.
- Levers are kept as 20 whole-number samples a second. The app runs the same steps (`src/engine/drive`) ahead of the worker, so the crane answers at once, and it corrects itself with each answer of the engine. Samples and ship orders are part of the saved run, but not of the event log.
- When a person stops in the middle of a lift or a manoeuvre, the automatic operator goes on from that place.
- The clock runs at full speed only until there is something to do at the station, then at ×1. A ship may be steered at up to ×10.
- At the traffic desk no ship gets a clearance from the automatic desk. A refusal is judged by the same rules that the automatic desk uses.
- With less than 50 safety points the total score cannot be higher than safety.
- Results are in the engine state of the run and also in this browser (`src/store/results.ts`).

- A scenario is a list of planned events, stages and good answers (`src/seed/scenarios.ts`). It changes nothing in the port directly: it sends the same faults and commands that a person can send.
- A stage is reached when an event happens or a reading passes a value, not at a fixed minute. So another seed, date or answer moves the stages, and some may not be reached then.
- With the settings that the scenario brings, all stages of all 58 scenarios are reached with seed 2027. This is tested. Other seeds and dates are not tested one by one.
- The normal run has the same seed, date, traffic and yard filling. Only the planned events are missing. Storms that a seed brings by itself are switched off in both.
- The key figures count from the start of the run. Costs use teaching prices for a waiting ship, a damaged container and a safety event (`PRICE`).
- "I answer myself" switches off the automatic answers of the systems in that scenario. Safety interlocks in the machines always stay on.
- A new decision after a rewind deletes the later orders. The figures of the earlier try stay for comparison, up to four tries.
- When the ordinary blocks are full, a container goes to any block with room. Before, the yard could stop completely.

- Each lesson, exercise and shift starts a fresh port with a fixed seed, so every student sees the same port and a test can prove that it can be completed.
- A lesson step is done when the engine reports the order, event or reading, not when a button of the guide is pressed. "Show me" does the step for the student and is counted.
- From level 2 of find-the-fault the faulty machine raises no alarm of its own (`mute` of a fault). Its effects on other systems stay real.
- The Why? button is locked while a hidden fault is not yet answered.
- Codes for students are packed text with a check sum. They hide an answer from a quick look only.
- The long learning texts load only when somebody learns.
- Marks: skill of a system is lesson 40, quiz 30, faults and repairs 20, laboratory 10. A hint costs 10 points, a wrong try 15.

- On a phone (`src/ui/media.ts`): the header shows time and alarms, and a tap on the time opens the other states. Speed is one field. The list button in the bar names the sections of the page and goes to one. Held sideways (`low` in `index.css`), the page bar moves to the left side.
- A wide drawing keeps readable text and slides sideways. Full view turns it by 90 degrees on an upright phone. Long lists of points and faults show six rows first.
- Fields use 16 px text on touch screens, because an iPhone zooms the page for smaller text.
- `scripts/phone-shots.mjs` photographs every page at a phone size and lists what is too wide or too small.

## How to add a system

1. Parameters in `src/seed/params.ts`; points, alarms, loops and faults in `src/seed/catalogue.ts`.
2. A module in `src/engine/modules`, listed in `src/engine/index.ts`.
3. Text for each new key in `src/i18n/en`.
4. A page in `src/ui/pages`, listed in `src/main.tsx`; remove the page from `PHASE`.
5. Tests in `tests/engine`, then `npm run check` and `npm run e2e`.

## Known limits

- Speed on a real graphics card and a real phone is not tested. The build machine has neither.
- Silos are closed. A bar on the outside shows how full each one is.
- Far out at sea a container ship shows a usual deck load. Its real cargo appears when it enters the channel.
- Lashing of containers, twin lifts of 40 ft containers and lifts for oversize cargo are left out. Yard vehicles do not overtake.
- Quay cranes are drawn almost 22 m wide. Real ones are 26 to 27 m, but then two cranes could not work two bays apart when both handle 20 ft containers.
- Stability uses a teaching formula with values that are normal for each ship size. It is not a loading computer.
- The rules that keep dangerous goods apart are simplified. The IMDG Code has many more.
- At very high speed the 3D view shows vehicles in straight lines between two snapshots, so they cut corners.
- Squat uses a rule of thumb for teaching. Real ports use measured data and approved software.
- Mooring load is one figure for each ship, not one for each line.
- Silt growth, muddy water and wear of structures are teaching models, not surveys.
- The network is solved once a second as a balanced load flow. Short dips, fault currents in amperes, relay curves and single phases are described in text, not calculated. Harmonics use one formula for the whole port.
- Efficiency of crane drives, losses, costs, the size of the solar field and of the battery are teaching values.
- Yard cranes and tractors: yard cranes are electric. Tractors burn diesel unless the energy page changes a share of them to electric. Their charging time is not simulated.
- The shore cable meets the ship at the side of the hull. A connection room is not drawn.
- The warehouse is a building only: no cargo is counted inside it. A piece of general cargo in 3D stands for about 20 tonnes.
- Water, stores, waste, sewage and crew are counted for each ship, but their trucks are not driven one by one. The bunker barge is.
- Passengers are counted as groups in the engine. The 3D view draws up to about 200 in each queue, and those on the gangways walk in a loop as long as the engine says that people are on the way.
- The lifting table of the harbour crane, the pressure wave formula, the limits of the loading arms and the heating of a battery are simplified for teaching. They are not for use at a real terminal.
- Containers in a flooded block are not moved out. The block closes, sockets switch off, and new containers go elsewhere.
- Fires use one size between 0 and 1, not a heat or smoke calculation. Gas and smoke move with the wind in one direction.
- Oil is a cloud of particles with the wind and a simple tide current. It does not mix into the water or sink.
- The tsunami is a set change of the water level with a warning. It is not a wave calculation.
- People in teams are counted, not simulated one by one. Injured people have no detail beyond found, saved or lost.
- Security shows flow, staff, equipment health and the order of steps only. It names no detection limits.
- Cars vanish through the stern door of the car carrier. Its decks are not drawn.
- The trend history starts empty after a session file is opened.
- Rooms have one temperature each. Moisture, fresh air rules and the refrigerant circuit are left out.
- Technicians are counted by trade, not as single persons. Parts wear by work done only, not by weather or bad handling.
- Port IT is a model of what depends on what. Messages are counted, not sent one by one.
- Money has no currency. Prices are teaching values.
- The swinging load is one pendulum across the crane. It does not swing along the quay and does not turn. Rope stretch is left out.
- The ship at the berthing station moves in three directions with simple forces. Its values are chosen for teaching and are not those of a real ship. Lines pull it the last metres to its place without help from the student.
- A hard landing or a touch costs points, but it does not damage the container, the crane or the ship.
- The traffic desk asks one thing at a time in text. There is no voice, and masters always follow a clear message.
- The touch sticks and the game controller were tested in a browser with simulated input, not on a real phone or with a real controller.
- In a scenario, a person at the Simulation Center chooses from a short list of orders. All other orders are on the pages of each system and count in the debrief as orders, not as good or late answers.
- The debrief text for a better response is written for each scenario. It does not calculate the best possible answer.
- A run of several days needs some minutes at the highest speed, and the normal run beside it needs a second processor core.
- Dredging after a storm takes longer than its scenario. The scenario ends when the first load goes to sea.
- Fallen containers are drawn as a group beside the block, not at the place of each container.
- Roles are for practice. A site that runs only in the browser cannot give real security.
- Learning marks are kept in one browser. Students can change them, so they are not good enough for a graded exam. The app says so.
- The team exercise uses codes that students copy to each other. There is no connection between computers.
- Lessons and exercises are tested with the seed that they use. With another seed the instructor should try the exercise first.
- Laboratories are small models beside the port. Stability, mooring force and queues in them are simplified more than in the port itself.
- Quizzes, lessons and the glossary were written for this app. No teacher has reviewed them yet.
- There are no reach stackers. Yard cranes, rail cranes and tractors do all container work in this layout, and a vehicle without work would only be decoration.
- Ships follow planned routes by autopilot with a simple turning and drift model. At the berthing station a person steers the last part. Ship-to-ship and bank effects are left out.
- Installing and offline use were tested in Chromium with the server switched off, not on a real iPhone or Android phone. A phone that is very short of storage can delete the saved files. The next visit with internet saves them again.
- Speed on a real graphics card and use on a real phone could not be tested in the cloud workspace, which draws 3D with the processor. The draw calls (under 300) and the memory were measured there.
- The accessibility test finds only what a program can find. No person who uses a screen reader has tried the app. The 3D picture itself cannot be read by one; the Find tab, the Details tab and the other pages give the same facts as text.
- In fog and heavy storm the port is hidden from far viewpoints, as in reality. Move the camera closer.
