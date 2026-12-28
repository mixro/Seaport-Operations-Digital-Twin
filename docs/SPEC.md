# Build a Seaport Operations Digital Twin for teaching

## 0. Project settings

| Setting | Value |
| --- | --- |
| GitHub repository | `https://github.com/mixro/Seaport-Operations-Digital-Twin.git` |
| Branches | Only `main` and `development`. Never create or push any other branch. |
| Where to push | `development`, one commit per finished phase. Open a pull request to `main` when I ask for it. |
| Commit co-author | `Co-Authored-By: mixro <josephchongola43@gmail.com>` on every commit |
| Hosting | Netlify, frontend only, no server and no secret keys |
| Port name | Port of Meridian (fictional, on a fictional coast) |
| Users | Students who are new to ports, ships and port engineering, and their instructor |

## 1. Your role and the goal

You are a senior port engineer, a harbour master, a simulation engineer, a 3D web developer and a teacher. Build a web app that is a working digital twin of a complete international seaport. Students must be able to watch it, operate it, break it, find what is wrong and repair it.

The 3D port is the main way to operate the twin. Ships arrive from the sea, take a pilot, meet tugs, turn, berth, work cargo and sail. Cranes, trucks, trains, conveyors, pumps, power, water and people work in the same scene. A student selects a thing in 3D, sees its live values and operates it there. For some machines the student also takes the controls personally (section 5.4).

Three rules matter more than any feature:

1. **One simulation drives everything.** The 3D scene, diagrams, dashboards, charts, alarms and lessons all read the same engine state. Nothing moves because of a decorative animation. A crane hoists only if its drive runs, and its drive runs only if its substation has power. A ship sits lower in the water because cargo was loaded.
2. **Systems affect each other.** A fault in one system must reach the others through the model, not through a script. Section 7 lists the links that must work.
3. **Students learn by acting.** Every system has something to operate, something that can fail and a lesson that checks what the student really did.

### Limits to show in the app

- All data is simulated. The port, ships, equipment ratings and timings are fictional teaching values that can be configured.
- The app never connects to real equipment or live ship tracking. It is not for navigation, and it does not replace certified training for pilots, masters, VTS operators, crane operators, engineers or fire crews.
- Label every reading with its source (simulated, calculated or manual) and its quality (good, uncertain, bad or stale). Show old values as stale.
- Do not use real shipping lines, terminal operators, logos, ship names or real container owner codes. Invent six to eight lines, and mark container numbers as fictional.
- Teach security and customs at the level of flow, staffing and equipment health. Do not describe detection limits or ways to defeat screening, seals, inspection or access control.

## 2. How to work

1. **Plan first.** Read this whole document. Then show me a short plan with the site layout, the engine design, sketches of the main screens and any part of this document you would change. Wait for my approval once.
2. **Then build all phases in section 14 without stopping between them.** Ask me only if a choice changes the goal or cannot be undone. Otherwise choose, continue and tell me what you chose.
3. **Save this document in the repository as `docs/SPEC.md`.** Keep `docs/PROGRESS.md` with finished phases, open work, known limits and decisions. Read both at the start of every session so that work continues correctly.
4. **Finish each phase before the next one.** A phase is finished when its checks pass, you have used it in a real browser at desktop and phone size, and it is pushed to `development`.
5. **Look at your own work.** Take screenshots of each new page and 3D view, study them and fix what looks wrong. Send me two to four of the best with each phase report.
6. **Be honest in reports.** Say what works, what is simplified and what you could not test, for example speed on a real graphics card or a real phone.
7. **Check facts.** Use current IMO, IALA, PIANC, IEC, DCSA and manufacturer sources for figures and terms. Values in this document are teaching defaults, and section 12 says which ones were already checked. Correct any that you find wrong, and record the source in `docs/SOURCES.md`.

## 3. The port to model

Use these defaults. Keep them all in seed files so the port can be changed without touching engine code.

### 3.1 Size and traffic

- About 1.2 million TEU, 3 million tonnes of dry bulk, 3 million tonnes of liquid bulk, 150,000 vehicles and 90 cruise calls a year. TEU means "twenty-foot equivalent unit": one 20 ft container is 1 TEU and one 40 ft container is 2 TEU.
- About five ship calls a day, which gives about ten channel movements plus tugs, pilot boats, a dredger and small craft.
- About 20% of containers change from ship to ship (transhipment). Of the rest, about 75% leave or arrive by truck and 25% by rail.
- A rolling 14-day berth schedule generated from a seed, with early and late ships. The port works day and night. The truck gate has morning and afternoon peaks.
- Warm coast with a wet season, a daily sea breeze and occasional storms. Weather can be changed in the app.

### 3.2 Site

| Area | Default |
| --- | --- |
| Approach | Anchorage with six positions, pilot boarding place, and a one-way buoyed channel about 8 km long and 260 m wide |
| Channel depth | Outer part 17.5 m and inner part 16.5 m below chart datum |
| Harbour | Two breakwaters with lights, a sheltered basin and a turning circle 750 m in diameter |
| Tide | Two high waters a day, about 3 m range at springs and 1.2 m at neaps, calculated from tidal constituents |
| Container terminal | 800 m quay with two berths, 16.5 m deep, six ship-to-shore (STS) cranes, a yard of about 24,000 TEU capacity, 18 electric rubber-tyred gantry (RTG) cranes, 36 terminal tractors and 600 refrigerated container plugs |
| Dry bulk terminal | One berth, 14.5 m deep, two ship unloaders of about 1,000 t/h, covered conveyors, grain silos, a covered store, and truck and rail loading |
| Liquid bulk terminal | One jetty with four loading arms, breasting and mooring dolphins, 14 m deep, pipe rack and a tank farm of 12 tanks and about 120,000 m³ inside bunds |
| Multipurpose and ro-ro | 400 m quay, 12 m deep, two mobile harbour cranes, a ro-ro ramp, open storage, a warehouse and a vehicle yard for 5,000 cars |
| Cruise terminal | 350 m quay, 10.5 m deep, passenger building and two movable gangways |
| Marine services | Tug and pilot boat harbour, workshop, buoy yard, oil spill store and rescue boat |
| Control | VTS tower, port operations centre (the student's home base) and terminal control rooms |
| Landside | Truck gate with eight entry and six exit lanes, truck waiting park, four rail tracks for 650 m trains, customs inspection area, port access road |
| Utilities | Two 33 kV grid feeders, main substation, 11 kV ring, shore power stations, generators, water and fire water plant, drainage, treatment plant, waste area and solar field |

Draw the layout so that ships, roads, rail and pipes can really reach each area. Keep dangerous areas, such as the tank farm, away from passengers.

### 3.3 Ships

Model at least eight generic types with realistic shapes:

| Type | Length × beam | Maximum draught |
| --- | --- | --- |
| Large container ship, about 14,000 TEU | 366 × 51 m | 15.0 m |
| Medium container ship, about 5,000 TEU | 295 × 32.2 m | 13.0 m |
| Feeder container ship, about 1,100 TEU | 150 × 23 m | 8.5 m |
| Panamax bulk carrier | 225 × 32.2 m | 13.0 m |
| Product tanker, about 50,000 dwt | 183 × 32.2 m | 12.5 m |
| Car carrier | 200 × 32.2 m | 9.5 m |
| General cargo ship | 140 × 21 m | 8.0 m |
| Cruise ship | 300 × 37 m | 8.5 m |

Add harbour tugs, a pilot boat, a bunker barge, a trailing suction dredger, a patrol boat and a rescue boat. Each ship has a fictional name, hull form values, displacement, engine and thruster power, windage area, stopping and turning behaviour, cargo plan, crew, services needed and a departure deadline.

## 4. Technology and architecture

- React, Vite, TypeScript in strict mode, Tailwind CSS, Zustand, React Router, Three.js with React Three Fiber and drei, Vitest and Playwright. Use the current stable versions that work together.
- Use the WebGL renderer as the default, because students use many different computers. WebGPU may be an optional improvement later.
- Frontend only. Put the engine behind a `TwinSource` interface with `subscribe()` and `command()`, so that a real server can replace the simulated source later.

```
3D scene, pages, lessons        read snapshots, send commands
        │
Twin store                      selected object, role, theme, camera, latest snapshots
        │  subscribe() · command()
TwinSource                      SimulatedSource now, RemoteSource later
        │
Engine in a Web Worker          seeded, deterministic, fixed time steps
   ├─ Scheduler                 ship calls, trains, truck bookings, clock, events
   ├─ Sea and weather           tide, current, waves, wind, visibility, rain, seabed level
   ├─ Movement models           ships, tugs, cranes, trucks, trains, containers, people
   ├─ System models             one module per system in section 6
   ├─ Control bank              setpoints, auto/manual outputs, control loops, schedules
   ├─ Fault injector            faults with target, start time and severity
   ├─ Telemetry and alarms      points, trends, alarms with priorities, event log with causes
   └─ Recorder                  snapshots and commands for rewind and replay
        │
Seed files                      site, seabed, topology, assets, ships, schedule, scenarios, parameters
```

### 4.1 Engine rules

- The same seed, scenario and commands must always give the same event log. Test this.
- Use several rates: ship and crane movement and electrical logic at 1 s steps or shorter, slow physics such as temperature and tank level at 5 s or longer. A machine under the student's manual control may use a faster local step and then report to the main engine. Record its inputs so that replay stays exact.
- Results must not depend on the playback speed.
- Speeds are ×1, ×2, ×5, ×10, ×20, ×50, ×100 and ×300, with pause and single step. Ships stay for hours or days, so also add **Skip to next event** (next arrival, first line ashore, first lift, high water, departure). Speed buttons are available on every page.
- Describe moving objects by path or state history with time, so that the 3D scene can calculate a position on every frame. Motion must be smooth between engine updates and at every speed.
- Store every event with its cause: the event or command that led to it. The "Why?" button in section 10 depends on this.
- Every asset, ship and container has one stable ID used in the 3D scene, diagrams, alarms, reports and lessons.
- Store time in UTC and show local port time beside it. Measure depths from chart datum and show the live tide separately.
- Run about five simulated minutes before the first display, so that charts already have history. Start with ships already alongside, at anchor and in the channel, so that the port looks busy at once.
- Keep the student's session small enough for browser storage. Save progress locally, and offer export and import.

### 4.2 Balances that must always hold

Write tests that run seven full simulated days and prove these:

- Every container is in exactly one place: ship slot, crane, vehicle, yard slot, train, inspection or outside. Containers in minus containers out equals the change on site. No container floats, overlaps another or is lifted from below another.
- Bulk tonnes and liquid volume balance from ship to conveyor or pipe, store and delivery, with stated losses.
- A ship's draught, trim and list follow its cargo, ballast and fuel. Loading makes it sink and unloading makes it rise.
- Two ships never use the same water, berth or channel segment against the rules. Two cranes never cross or touch on one rail.
- Clearance under the keel never falls below the limit unless a fault or a student decision causes it, and the engine then raises the correct event.
- Total electrical supply plus energy returned by lowering loads equals total load plus losses. Unsupplied equipment uses no power and does nothing.
- Water and heat flows balance within a small tolerance.
- No ship, vehicle, container or person jumps from one place to another.

## 5. The 3D port

This is the most important screen. It must feel like a real place and also be a clear teaching tool.

### 5.1 Realism

- Build at true scale in metres. The scene is more than 10 km long, so keep positions and the depth buffer precise. Avoid flickering between water, quay markings and pavement.
- **Water:** waves that follow the simulated wind and swell, calm water behind the breakwaters, reflections, foam at walls, bow waves, wakes and propeller wash. The water level moves with the tide and uncovers wet marks on the quay wall and beach.
- **Ships:** real waterline and draught marks, trim, list, slow roll and pitch in swell, anchors and chain, navigation lights, funnel exhaust that stops on shore power, crew on deck, and mooring lines that tighten and sag with load.
- **Cranes:** boom up and down, gantry travel on rails, trolley, hoist ropes, spreader that extends and locks with twist locks, load sway, warning lights and a moving cable reel.
- **Yard:** thousands of individual containers in several line colours with fictional numbers, damage and dirt, refrigerated units with working fans and lights, and RTG cranes, tractors, reach stackers, trucks and trains that steer, brake and queue.
- **Other terminals:** grabs, hoppers and covered conveyors with material that moves, stockpiles that grow and shrink, floating roofs on tanks, loading arms that follow the ship, cars driving off the ro-ro ship, and passengers with luggage.
- **Light:** physically based materials, sun position from the simulated time, soft shadows, sky and haze. At night use mast lights, crane lights, ship lights, lit buoys and lighthouses with their correct colour and rhythm.
- **Weather:** clear, haze, rain with wet reflections, fog that really limits visibility, wind, squall, thunderstorm and high swell. Weather changes operations too, not only the picture.
- **Signs and marks:** buoys, leading lights, bollard numbers, fenders, crane rail, yard block letters, road markings, pipe labels and safety signs.
- Optional sound, off by default: ship horn, engines, crane alarms, containers landing, gulls, waves and radio-style tones.

Build models in code, or use models with a licence that allows this use. Record each source and licence in `docs/ASSETS.md`. Compress models and textures. If a model is missing, use a clean simple shape and list it as open work.

### 5.2 Camera and views

| View | Purpose |
| --- | --- |
| Overview | Orbit, pan and zoom over the whole site |
| Follow | Lock onto any ship, tug, container, truck, train or crane for its full journey |
| VTS tower | Look out over the harbour with binocular zoom, beside a radar picture |
| Ship's bridge | Enter or leave port as the pilot sees it, with buoys, leading lights and tugs |
| Crane cabin | Look down through the glass floor at the spreader and the container |
| Walk | Move at eye level on the quay, in the yard, in control rooms, on the jetty and in plant rooms |
| Inside | Open the roof or side of buildings, silos, tanks, substations and ships. See cargo holds and the stowage of each bay. |
| X-ray | Make the port transparent and show one system or several together |
| Underwater and underground | Show the seabed, keel clearance, quay piles, scour, buoy anchors, pipes, cable ducts and drains |

Add saved viewpoints, a search box that flies to any asset, ship, container or room, a mini-map, and a link that opens a chosen view and asset.

### 5.3 Operating in 3D

- Clicking an object opens a panel with its name, purpose, state, live values, small trends, alarms, what feeds it, what depends on it, and its allowed controls.
- Show control results in place: a valve turns, a breaker opens, a crane boom rises, a berth or yard block changes status, a stop light turns red.
- The student can highlight the upstream and downstream path of any asset, for example from a refrigerated container back to its socket, board, transformer and grid feeder.
- Layers can be switched on and off: status, power, water depth, current and wind arrows, yard density, waiting time, dangerous goods, restricted zones, noise and dust, ship trails and labels.
- Flow animation on pipes, conveyors, cables and roads follows real flow and direction. Stopped, faulty and generator-fed runs have different colours and patterns.
- Every 3D selection has an equal list or table view, so that keyboard users and weak devices are not excluded.

### 5.4 Take the controls

These four hands-on stations use the same engine, so the result changes the real port in the twin. Each has keyboard, mouse, game controller and touch input, an assist level, a practice mode and a score for safety first, then accuracy, then time.

1. **STS crane:** hoist, trolley, spreader and twist locks with real pendulum sway and wind. Move a container between ship and truck. Optional anti-sway help.
2. **Ship berthing:** rudder, engine, thruster and tug orders on a simple three-direction ship model (forward, sideways and turning) with wind, current and shallow-water effect. Come alongside slowly enough for the fenders.
3. **RTG crane:** find, reach and place a container with the fewest extra moves.
4. **VTS desk:** watch radar and AIS targets, predict closest approach, speak to ships with clear standard messages and organise the channel.

If the student does not want to drive, the automatic operator does the same work.

### 5.5 Performance

- Target 60 frames per second on a normal laptop with a graphics card and 30 on a mid-range phone. If you cannot test on such hardware, say so.
- Use instancing for containers, lights, cars, people, trees, piles and rails. A full yard and a full ship must not create one draw call for each container. Use levels of detail and hide what the camera cannot see. Stay below about 300 draw calls in normal views.
- Lower water detail, reflections, resolution, shadows and crowd size automatically when frames are slow. Offer Low, Medium and High quality.
- Never let an engine update or a page redraw freeze motion. Do not update React state on every frame. Load the 3D code only when it is needed.
- Free geometry, textures and listeners when leaving the scene. Stop drawing when the tab is hidden.

## 6. The systems

For every system deliver **all** of the following:

- A model in the engine with real states, limits and time behaviour
- A page with an animated diagram, live values, trends, points list and alarms
- The same equipment in 3D, driven by the same state
- Controls the student may operate in auto or manual, or a clear explanation of why this role can only monitor
- "Follow the reading": click a value to trace it from the field device to the controller, network and screen
- Faults, a lesson, quiz questions and help text for each alarm

### 6.1 Port calls, vessel traffic and berth planning

- States for each ship: announced, inbound, at anchor, waiting for pilot, in channel, turning, berthing, alongside, working cargo, cargo complete, waiting to sail, unberthing, outbound, departed. Also delayed, shifted, refused and emergency.
- Estimated, requested, planned and actual times for each step, as in the DCSA port call standard: arrival at pilot boarding place, arrival at berth, start and end of cargo work and departure. Show all four on one line for each step.
- A berth plan with quay position on one axis and time on the other. The student drags a ship to another place or time, and the app checks length, depth, tide, cranes, cargo type and safety distance.
- **Just-in-time arrival:** ask a ship to slow down when its berth is not ready. Compare fuel and emissions with the usual "hurry and then wait at anchor".
- Vessel traffic services (VTS): radar, AIS, VHF radio, channel booking, one-way rules, safe distance, speed limits and priority. Alerts for close approach, leaving the channel, dragging anchor, speeding and a small craft in the way.
- Teach the roles clearly. VTS informs, warns, advises and organises traffic. The ship's master remains responsible for the ship.

### 6.2 Pilotage, tugs and mooring

- Pilot order, pilot boat trip, boarding limits in waves, tug number from ship size and wind, tug positions, line handling teams and release.
- Ship handling with engine, rudder, thruster, tugs, wind on the ship's side, current, squat and bank effect.
- Berthing speed and angle, fender energy and force, and damage if the ship lands too hard.
- Mooring lines: head, stern, breast and spring lines with load, winch brake limit, bollard limit and quick release hooks. Tide, cargo work, passing ships and gusts change the line loads, so lines need attention.
- Student actions: assign pilots and tugs, delay a move, add a tug, adjust lines and order the ship to stop cargo work or leave.

### 6.3 Aids to navigation, sea and weather

- Lateral, cardinal, safe water, isolated danger and special marks, leading lights, breakwater lights and lighthouse. Use IALA Region A by default, with a setting for Region B, where the lateral colours are reversed.
- Buoy lantern, solar panel, battery, position monitoring and remote alarm. Faults include a dark light, low battery and a buoy off its position.
- Tide gauge, current meter, wave buoy, anemometers, visibility and rain sensors, and a forecast that can be wrong.
- Work limits that depend on weather for pilots, cranes, tankers, tugs and gangways. Show which limit is closest.

### 6.4 Channel, seabed, dredging and structures

- Live clearance under the keel: chart depth + tide − draught − squat − wave movement. Show this in a side view that looks through the water, and calculate the time window in which a deep ship may pass.
- Silt slowly fills the channel and berths, faster after storms. A survey boat measures it, and the student plans dredging with time, cost and closed areas.
- A trailing suction dredger with fill, sail and dispose or reuse cycle, and a turbidity limit.
- Quay wall and jetty: tie-back or pile load, settlement, scour, corrosion and cathodic protection, crane rail condition and overload limits. Breakwater: damage and waves passing over it.

### 6.5 Ship-to-shore cranes and ship work

- Crane drives, brakes, spreader, twist locks, cable reel, boom, gantry, limit switches, wind sensor, anti-collision, storm pins and tie-downs. Lowering loads return energy to the power system.
- Unloading and loading plan by ship bay, crane split, hatch covers, single and twin lifts, lashing teams, tally and damage check.
- **Ship stability in simple form:** weight distribution, centre of gravity, GM, trim, list, ballast and draught. The app stops or warns about an unsafe loading order and explains it.
- Verified gross mass (VGM): a packed export container without a verified weight must not be loaded. Teach why with a wrong declared weight.
- Student actions: assign and move cranes, change the work order, stop for wind, raise the boom, pin the crane and recover a stuck spreader in the safe order.

### 6.6 Container yard

- Blocks, bays, rows and tiers for import, export, transhipment, empty, refrigerated, oversized and dangerous goods. Every container has size, weight, destination, line, arrival, planned departure and status.
- Slot choice, extra moves (rehandles), stacking by weight, pre-sorting for the ship, yard density, tractor dispatch, traffic lanes and RTG work zones with people protection.
- Teach why the yard becomes slow and unstable when it is nearly full, and why a short stay time is worth more than more machines.
- **Refrigerated containers:** setpoint, supply and return air, power plug, alarm and slow warming after power loss. Cargo quality depends on time and temperature.
- **Dangerous goods:** classes, labels, separation rules in simplified form, a dedicated area, leak response and emergency information. Refer to the IMDG Code and do not copy its text.

### 6.7 Truck gate, rail and landside

- Truck booking, waiting park, number recognition, weighbridge, document check, lanes, routing to the block, exit check and visit time.
- Rail: arrival, brake test, unloading and loading by cranes, wagon plan, departure slot and level crossing conflict with trucks.
- Access road traffic, queues that spread to the city, empty trips and shared bookings.
- Customs and inspection: release status, selected containers, inspection queue, holds and delays. Documents move through one digital window.
- Student actions: open lanes, change booking quotas, move staff, give trains priority and extend gate hours.

### 6.8 Dry bulk and general cargo

- Ship unloaders, hoppers, belt conveyors, transfer towers, magnets, belt scales, dust filters, silos, stockpiles, and truck and rail loading.
- Conveyor starting from the end of the line back to the ship and stopping in the correct interlock order. Belt slip, misalignment, blocked chute, hot bearing and pull-cord stop.
- Grain temperature and dust hazard with ventilation and explosion protection. Rain stops open hatches.
- Mobile harbour cranes with load and radius chart, slings, heavy lift planning, steel, timber and project cargo.

### 6.9 Liquid bulk terminal

- Tanker connection steps: moored, access, safety checklist by ship and shore, insulation, loading arms connected, leak test, line-up of valves, slow start, full rate, topping off, draining and disconnection.
- Pumps, valves, line pressure, surge pressure when a valve closes too fast, tank level, temperature, density, floating roof, vapour recovery, overfill protection and product quality.
- Two-stage emergency shutdown and loading arm emergency release when the ship moves too far.
- Bunds, gas and flame detectors, cooling water and foam. Control of hot work and lightning stops.

### 6.10 Ro-ro and cruise

- Ro-ro ramp angle with tide, driver groups, unloading speed, vehicle yard, damage check, electric vehicle charge and heat monitoring, and lashings.
- Cruise passengers: gangway limits with tide, luggage, security, passport control, buses, shops, crew change, supplies and waste. Queues, waiting time and passenger balance.
- Student actions: open counters, change gangway, plan buses and separate people from vehicles.

### 6.11 Electrical power and shore power

- Two 33 kV feeders, two 40 MVA main transformers, 11 kV ring, terminal substations, low-voltage boards, breakers, bus couplers with interlocks, three 2.5 MVA generators, transfer switches, UPS units, solar, battery storage and meters.
- Load classes: no-break, short-break, essential and normal, with load shedding and staged return. Cranes do not run on generators, except one at a time at low speed to free a hanging load and raise the boom.
- Crane load peaks, returned energy, power factor, harmonics and voltage drop. Compare the peak of one crane with the smoother total of six.
- Animated single-line diagram with a full-screen view, power flow, load, voltage, frequency, fault trips and protection explanation. Include the generator sequence and a ring network exercise: find the faulty cable section, isolate it and restore supply from the other side.
- **Shore power (cold ironing):** 6.6 kV and 11 kV, transformer isolation, frequency converter from the 50 Hz grid to 60 Hz ships, cable management, earthing, bonding, safety circuit, emergency stop, permission from ship and shore, synchronising, load transfer and return. The breaker must refuse to close if one condition is missing, and the panel shows which one. Compare emissions, noise and cost with the ship's own engines.
- A cruise ship and a large container ship on shore power at the same time use much of the main transformer capacity. The student must manage this, especially with one transformer out.

### 6.12 Ship services and marine fuel

- Bunkering by barge or truck, drinking water, provisions, spare parts, crew change, waste, sewage and oily water reception. Include the checks before fuel transfer.
- Teach alternative fuels, such as LNG, methanol and ammonia, as information and comparison. Do not build them as a full plant in the first version.

### 6.13 Water, drainage and building services

- Water intake, tanks, pumps, supply to ships, fire water reserve, sewage treatment and reuse.
- Rainwater from yards, first-flush treatment, oil separators, outfall gates, pumps and tide. High tide with heavy rain can block the outfalls and flood the yard.
- HVAC for the cruise terminal, control rooms, server room, substations and cold store: chillers, pumps, air handling, setpoints, auto/manual, PI loop tuning and schedules. Use a named controller for each plant with real point types (AI, AO, DI, DO, AV).
- Lifts and escalators in the cruise terminal, control tower and large cranes.

### 6.14 Fire, rescue and environmental protection

- Detectors, fire zones, sprinklers, hydrants, fire pumps with electric and diesel drive, foam, water cannon on the jetty, tug fire pumps, and a live cause and effect table with proof of each action.
- Response units with staff, location, route and time: port fire crew, rescue boat, medical team, dangerous goods team and tugs.
- Oil spill: movement with wind and current, thickness, evaporation in simple form, floating barriers, skimmers, protected areas and the effect of early action.
- Man overboard, fire on a ship, gas release, tank fire, collision, crane collapse, explosion risk area and storm or tsunami warning.
- Environment: air quality, noise, dust, water quality, ship waste, ballast water and wildlife. Every alarm in the app is clearly labelled as simulated.

### 6.15 Security and access

- Restricted zones, badge doors, vehicle and visitor access, fence sensors, waterside radar, cameras with drawn pictures, patrol boat and a security control room.
- The three ISPS security levels and what changes in staffing, checks, queues and ship access.
- Events: forced door, fence alarm, unknown small craft, missing seal, unattended item and camera loss. Teach the response and communication, not ways around controls.

### 6.16 Port IT, automation and communications

- Terminal operating system (TOS), port community system, single window for ship documents, VTS, crane and conveyor PLCs, SCADA, GPS position system, reefer monitoring, VHF radio, Wi-Fi and private mobile network, time server, redundant switches, server rooms and UPS.
- Show how one container move travels through every screen and system. If a link fails, data becomes stale, the screens show the last value, and staff must use the slower manual process and correct the records later.
- Teach defensive cyber hygiene: separate networks, backups, access rights, safe manual work and recovery. Do not include attack instructions.

### 6.17 Lighting, energy and emissions

- High mast lights with level, dimming, daylight and work control. Lights must not confuse ship navigation.
- Live energy, cost and CO₂ by system, by ship call and by container. Diesel and electric equipment, tractor charging, solar, battery, crane energy return, peak limit and comparison with a normal day.
- Ship emissions at sea, at anchor, manoeuvring and alongside.

### 6.18 Assets, maintenance and safety at work

- Asset register, condition, running hours, planned work, work orders, spare parts, tools and technicians. Examples are crane ropes, spreaders, belts, fenders, tyres, pumps and buoys.
- Repairs take time, access, weather and the correct isolation. A crane with a worn rope must stop before it reaches its limit.
- Permits for work at height, near water, in closed spaces, hot work and electrical work. Show separation of people and machines.

## 7. Links between systems

These chains must appear by themselves from the models. Write an automatic test for each.

| Start | What must follow |
| --- | --- |
| Grid failure | UPS holds no-break loads, generators start, cranes stop with loads held by brakes, shore power trips and ships start engines, refrigerated containers warm, the gate slows, departures become late |
| Strong wind | Cranes stop, booms rise and storm pins engage, mooring loads grow, extra tugs are needed, ships wait at anchor, the yard and gate fall out of step |
| Fog | Channel spacing grows or traffic stops, the tide window is missed, the next high water is needed, the berth plan moves |
| One STS crane fails | Ship work takes longer, tractors wait, departure is late, the next ship waits, export containers fill the yard |
| Yard nearly full | Extra moves grow, tractors queue, cranes wait, truck visits take longer, the queue reaches the public road |
| TOS link fails | Positions become stale, wrong containers are lifted, manual checks slow the gate, records must be corrected |
| Silt after a storm | Keel clearance falls, large ships need a higher tide or less cargo, waiting time grows, dredging closes part of the channel |
| Tanker moves too far on its lines | Alarm, transfer stops, loading arms release, pressure wave stays within limits only if valves closed at the right speed, spill response is ready |
| Heavy rain at high tide | Outfalls close, pumps load up, a yard block floods, sockets are isolated, containers move, bulk hatches close |
| Leak in dangerous goods | Zone closes, nearby work stops, wind direction decides the safe side, trucks take another way, response team enters |
| Channel blocked by a disabled ship | All arrivals stop, tugs are sent, ships slow down or anchor, trains and trucks continue until the yard fills or export stock runs out |
| Both large ships ask for shore power with one transformer out | Load limit is reached, one connection waits, its ship keeps engines on, emissions rise |

A delay today must be able to affect the port several days later through berths, tides, yard space, trains and ship schedules.

## 8. Pages and navigation

Group the side menu as follows:

- **Operate:** Overview (port operations centre), 3D port, Port calls and berth plan, Alarms and events, Trends
- **Marine:** Vessel traffic, Pilots, tugs and mooring, Navigation aids and weather, Channel and dredging
- **Terminals:** Ship and crane work, Container yard, Gate and rail, Dry bulk and general cargo, Liquid bulk, Ro-ro and cruise
- **Utilities and safety:** Electrical and shore power, Water and building services, Fire and environment, Security, IT and communications, Energy and emissions
- **Learn:** Learning Center, Simulation Center, Take the controls
- **Records:** Assets and maintenance, Ship services, Reports, Administration

### 8.1 Overview

Design it like a real operations control centre. It has:

- A status strip with port state, channel state, tide and next high water, wind, visibility, security level, alarms by priority and power source
- A live site map or 3D picture with moving ships and system status
- The next arrivals and departures, ships at anchor, the berth plan and a delay reason chart
- Crane moves per hour, yard density, truck visit time, refrigerated containers at risk, and one tile with a trend for each system
- The next weather or depth limit that will stop work, with the expected time
- Alarms that can be acknowledged in place

All status figures on every page must come from the same calculation. The header must never disagree with the Overview.

### 8.2 Visual design

- Calm, neutral control room colours. Use amber and red only for warnings and critical states. Do not use colour alone; add an icon, a shape or text.
- Light and dark theme, clear type, consistent icons and correct engineering and chart symbols.
- Every diagram has zoom, pan and a Full view button, with Esc to leave.
- Every titled section can collapse. Each page has Collapse all and Expand all. The side menu can shrink to icons. Remember these choices.
- Trends can compare up to eight readings, with ready-made sets, one chart for each unit and CSV export.
- Respect the "reduce motion" setting. Meet WCAG 2.2 AA for contrast, focus and keyboard use.

### 8.3 Phone and tablet

Design for the phone from phase 1, not at the end:

- A bottom bar with icons for all pages that scrolls sideways without a visible scrollbar. **More** stays fixed on the right and opens the side menu. A menu icon is also in the top bar.
- Controls come directly after the diagram they operate. Diagrams open in a full view with drag and pinch.
- No sideways page scroll, no empty space below the footer, and alarm messages never cover controls.
- Touch controls for the 3D scene, with lower quality by default. Hands-on stations use two on-screen sticks and ask for landscape view.
- The site installs as a standalone app with a manifest, icons and a service worker. New versions must appear after a refresh.

## 9. Simulation Center

- One control bar that stays on screen: Start, Pause, Next stage, End run, Reset and speed. Automatic mode is the default. Guided mode stops at each stage.
- Choose a scenario, date and time, tide, traffic level, yard density, weather and extra faults with start time and severity.
- Show stages, key figures, affected systems, event timeline, 3D view and results side by side.
- **Compare with normal:** run the same seed without the fault and show the difference in ship waiting, crane work, truck visits, damaged cargo, energy, emissions, cost and safety events.
- **Rewind and replay:** go back to an earlier moment, watch it again in 3D and continue from there with a different decision.
- A debrief after each run: what happened, why, what the student did, reaction times and what a better response could be.

Include at least 40 scenarios. Cover every system, every chain in section 7, and these larger events: storm approaching a full port, ship loses engine power in the channel, ship touches the seabed, hard berthing with fender damage, mooring line break, fire on a container ship, container stack collapse, tank overfill, oil spill in the basin, conveyor fire, total grid failure with one generator out, peak season with staff shortage, cruise and container ship on the same day, two-day rail closure, and network failure.

## 10. Learning

Make learning stronger than in a normal simulator:

- **Five ways to learn:** Explore freely, Guided lesson, Take the controls, Find the fault and Shift challenge.
- **Three explanation levels:** Beginner, Technician and Engineer. The level changes texts, visible points and formulas for the same live system.
- **Lessons:** at least 22: one for each of the 18 systems in section 6, one that introduces ports and ship types, one that follows a full port call, one on ship stability and one about the whole port under pressure. Each has a goal, 6 to 10 steps, a task in the live twin, a check that the student really did it, and a summary. The 3D camera flies to the right place and marks the object.
- **Predict, then see:** before an important step the student predicts what will happen. The app then runs it and compares the prediction with the result.
- **"Why?" button:** on any alarm, delay or strange value, show the chain of causes from the event log in simple words, with links to each asset. During exercises it stays locked until the student answers.
- **Journeys:** follow one import container, one export container, one ship, one grain load, one litre of fuel, one cruise passenger and one kilowatt-hour through the port in 3D, with an explanation at each stop.
- **Small laboratories:** change one value and see the effect at once. Include draught and tide, squat and speed, crane sway, ship balance, mooring angle, yard density and extra moves, queues at the gate, valve speed and pressure surge, and peak power.
- **Find the fault:** at least 24 exercises in three levels. A realistic call comes in and one hidden fault is running. The student investigates and answers where it is, what it is and what to do first. From level 2 the faulty machine raises no alarm of its own. Hints cost marks.
- **Safe repair:** for selected faults the student must choose the right order: make safe, isolate, prove, repair, test and return to service.
- **Shift challenge:** the student takes a role for 15 to 30 minutes: port duty manager, VTS operator, berth planner, yard planner, electrical engineer, tanker terminal supervisor or emergency coordinator. Events arrive and the student sets priorities. Score safety first, then environment, delay, cost and communication.
- **Team exercise:** two to four students share one screen or pass results between computers with an exercise code. Each has a role and must agree on one plan.
- **Quizzes:** at least 6 questions for each system with explanations, mixed with questions the student got wrong before.
- **Glossary:** port, ship and engineering terms with simple definitions, a picture or 3D link, and pop-up help in the text. Explain every abbreviation at first use.
- **Progress:** skill map by system, completed work, weak topics and suggested next lesson.
- **Instructor view:** hide a fault on this computer, create an exercise code, choose the seed, open student result files, compare the class and export CSV. Also a presentation mode with large text for a projector.
- **Results:** one JSON file for each student and a printable summary. Say clearly that marks stored in a browser are for learning and not secure enough for a graded exam.

Write short sentences in clear, simple English. Keep all text in language files so that another language can be added.

## 11. Alarms, roles and records

- Alarm priorities, acknowledge, comment, filter, shelving with a time limit, and grouping so that one cause does not create a flood of alarms. Every alarm code explains what it means, what to check first and which system is affected.
- Demo roles: administrator, duty manager, VTS operator, terminal planner, engineer, safety officer, student and viewer. Check permissions in the command layer. State that roles in a frontend-only site are not real security.
- Reports with date range, CSV and print: ship calls and waiting, berth use, crane work, yard density and stay time, truck visits, rail, bulk and liquid cargo, refrigerated cargo, shore power, energy and emissions, dredging, alarms, maintenance, safety events and exercise results. Say when a report uses synthetic history.
- An event log that records every command, change and alarm.

## 12. Teaching defaults for the models

Start with these and tune them until the port behaves in a believable way. "Checked" means the figure or rule was compared with a source below when this document was written. "Verify" means it is a common planning value that you must check before use.

| Item | Default | Status |
| --- | --- | --- |
| STS crane | 60 m outreach, 45 m lift above rail, 70 t twin lift | Checked, within one manufacturer's range for its largest class |
| STS speeds | Hoist 90 m/min with full load and 180 m/min empty, trolley 240 m/min, gantry 45 m/min | Checked, top of the manufacturer's range. The loaded and empty reading of the hoist pair is normal practice. |
| STS wind design | Work up to 20 m/s, parked and secured up to 42 m/s | Checked, typical design values |
| Crane wind steps | Warning at 16 m/s, stop work at 20 m/s, secure for storm before 25 m/s | Verify |
| Crane work | 25 to 30 moves an hour for each STS crane | Verify |
| RTG work | About 15 to 20 moves an hour | Verify |
| Yard density | Good up to about 70%, clearly slower above 80% | Verify |
| Container stay | Average 5 days, with some much longer | Verify |
| Truck visit | 30 to 45 min in normal operation | Verify |
| Channel speed | About 8 knots, slower in the harbour | Verify |
| Depth to draught ratio | At least about 1.10 in sheltered water and 1.15 or more in the outer channel | Verify with PIANC |
| Channel and turning circle | Width about 5 × beam one way, turning circle about 2 × ship length | Verify with PIANC |
| Squat, simple estimate in metres | Block coefficient × speed² in knots ÷ 100 in open shallow water, ÷ 50 in a narrow channel | Verify |
| Berthing speed | Below about 0.10 m/s for large ships | Verify |
| Tugs | Four of 60 to 70 t bollard pull, 2 to 4 for each large ship | Verify |
| Refrigerated container | 2.7 kW for each TEU on average, with wide variation | Checked, cited study value |
| Shore power voltage | 6.6 kV and 11 kV | Checked |
| Shore power size | 7.5 MVA for a large container ship, 16 MVA for a cruise ship | Container figure checked. Large cruise ships can need up to 20 MVA. |
| Lateral marks | Region A: red to port and green to starboard. Region B: the reverse. Direction is entering from sea. | Checked |
| Generators | Three of 2.5 MVA, sized so that two carry the essential load | Design choice |

Sources used:

- [Liebherr STS crane technical description](https://www-assets.liebherr.com/media/bu-media/lhbu-mcc/downloads-and-brochures/brochures/lcc/liebherr-sts-cranes-technical-description.pdf)
- [IALA Maritime Buoyage System, R1001](https://www.irishlights.ie/media/62985/R1001-Ed20-The-IALA-Maritime-Buoyage-System.pdf)
- [IMO page on vessel traffic services, with resolution A.1158(32)](https://imo.org/en/OurWork/Safety/Pages/VesselTrafficServices.aspx)
- [IEC/IEEE 80005-1:2019, high-voltage shore connection](https://law.resource.org/pub/us/cfr/ibr/inc/ieee/ieee.800005-1.2019.pdf)
- [ABB Review 3/2017, shore-to-ship power](https://library.e.abb.com/public/e9c8029fdb7345a2bfdd064a95e5c45c/ABB-review-3-2017-shore-to-ship-power-p76-81.pdf)
- [DCSA Port Call 2.0, purpose and scope](https://reference.dcsa.org/content/standards/releases/port-call/v2-0-0/port-call-v2-0-0-purpose-and-scope)
- [Study of refrigerated container energy at terminals](https://link.springer.com/doi/10.1186/s41072-019-0040-y)

Use simple physics with correct direction and size, not exact design calculations. Where time is compressed for a lesson, say so on screen.

## 13. Quality and testing

- **Engine:** unit tests for every model, the balances in 4.2, the chains in section 7 and repeatable results from the same seed.
- **Physics:** compare ship stopping, squat, crane sway, tank filling and electrical load with a hand calculation for one simple case each.
- **Content:** a test proves that every lesson can be completed, every exercise can be solved from visible evidence, and every fault, alarm, asset and link refers to something that exists.
- **Browser:** Playwright opens every page at 390, 768 and 1440 px and checks for errors, sideways scroll and empty space below the page. It also completes one full port call, one scenario, one lesson and one crane lift.
- **3D:** check load time, draw calls with a full yard and full ship, and memory after opening and leaving the scene ten times.
- **Code:** type check, lint, tests and production build must pass before every push. Do not use two file names that differ only in capital letters, because Windows and macOS treat them as the same file.
- **Netlify:** include `netlify.toml` with the build command, publish folder and a redirect so that direct page links work.

## 14. Build phases

Each phase ends with working, tested software pushed to `development`.

| Phase | Build | Finished when |
| --- | --- | --- |
| 1. Foundation | App shell, phone layout, engine in a worker, clock and speeds, seed files, alarms, control bank, recorder, language files | A simulated clock runs smoothly at ×300, and the same seed gives the same log |
| 2. The port in 3D | Coast, seabed, water and tide, breakwaters, quays, buildings, cranes, yard, lighting, weather, cameras, search, selection panel, quality levels | A student can fly, walk and look inside and under water, by day, night and in fog, with a full yard |
| 3. One complete port call | One container ship from sea to berth and back, with VTS, pilot, tugs, keel clearance, mooring, navigation aids and weather limits. Then all ship types and the 14-day plan | One ship can be followed from arrival to departure, and seven days run with no conflicts |
| 4. Container terminal | STS cranes, ship loading and stability, yard, tractors, refrigerated and dangerous goods, gate, rail and customs | All container balances hold for seven days, and one container can be followed from ship to truck or train |
| 5. Power | Electrical network, generators, crane energy, shore power, lighting | A grid failure produces the right chain in 3D and on every page |
| 6. Other terminals | Dry bulk, general cargo, liquid bulk, ro-ro, cruise and ship services | One ship of each type completes its full work, and cargo balances hold |
| 7. Safety and environment | Fire, rescue, oil spill, security, water, drainage and dredging | Emergency shutdown, spill and storm scenarios run from start to finish |
| 8. Services and control | HVAC, lifts, IT, energy, assets and maintenance, Overview, reports, administration | Every system in section 6 has its diagram, controls, faults and 3D equipment, and an instructor can run a normal day from the Overview |
| 9. Take the controls | STS crane, ship berthing, RTG and VTS stations with assist levels and scores | A new student can finish each practice task with help on, and the result appears in the main twin |
| 10. Simulation Center | All scenarios, comparison, rewind, replay and debrief | Every scenario ends with a correct result page |
| 11. Learning | Lessons, laboratories, exercises, quizzes, Why button, journeys, shift challenges, glossary, instructor view | A new student can learn a system without help from another person |
| 12. Final quality | Realism, speed, phone, accessibility, full test run, README and user guide | All checks in section 13 pass and known limits are written down |

Write each system's first lesson together with the system, not only in phase 11. This shows early whether the model is good enough to teach with.

If time or space becomes short, reduce the number of ship types, scenarios or decorations. Do not reduce the shared simulation, the system links, the tests or the honesty of the labels.

## 15. Start now

Reply with the plan described in section 2, step 1:

1. Site layout sketch with dimensions and water depths
2. Engine modules, update rates and main data types
3. Sketches of the Overview, the 3D port, one system page, one hands-on station and one lesson
4. The three hardest parts and how you will solve them
5. Anything in this document that is wrong, missing or too large, with your suggestion

After I approve, start phase 1.
