# Boston Unbuilt interiors plan

> Status, December 28, 2026: 342 of the 519 generated Mission Hill houses open, all unfurnished. The rest are too wide, narrow or irregular for the current layouts, or overlap a neighbor in the survey, and stay closed. City records set the homes in each house, and the layout nearest their bedroom and room counts wins. The lot, windows and a stable seed settle the stair, hall, kitchen and room arrangement. A window bay belongs to one room. Window daylight and ceiling lamps light its rooms. Scanned wood, tile, plaster and carpet cover its surfaces. Casings, sills, baseboards, stairs and rails are swept from rounded profiles. Each house draws its trim, stain, floors and paint from one of three histories: kept, painted over or renovated. Where flats have their own doors, the entry and stair belong to the whole house and have their own worn finishes. Private rooms have doors that open for someone headed through, while halls, living rooms, dining rooms and kitchens join through cased openings. Baths have wall tile and windows have radiators below them. Kitchens have cabinets, a sink, a range and a refrigerator, and baths have a tub, toilet and basin, all fitted to the free walls. It has no furniture or enclosed rear stair. Everything after it is a proposal. The code notes below describe the city before that work.

## Goal

Walk from the sidewalk into a building and find an interior that fits its exterior. Rooms should match the building's age, use, footprint, floors, windows and doors. They should vary between buildings and stay the same on every visit. Landmarks should be recognizable. Everything else should be plausible, without claiming to be the real floor plan.

Build four pilots first. Expand only if they pass the gates below.

| Pilot                     | Site                                              | What it proves                                         |
| ------------------------- | ------------------------------------------------- | ------------------------------------------------------ |
| Triple-decker             | 87 Hillside Street, `B030999`                     | Generated flats, stacked floors, stairs and rear porch |
| Cafe                      | Solid Ground Cafe, Brigham Circle, `B031094`      | A real storefront opening and a view in from outside   |
| Northeastern lecture hall | Shillman Hall, `NW29574944`                       | A large room with a stepped floor                      |
| Boston Public Library     | McKim entrance, main stair, Bates Hall, `B014353` | A recognizable landmark built from references          |

The triple-decker has a plain rectangular lot of about 8.3 × 18.5 m. The current generator already gives it a rear porch at the main floor. Only 257 of the 519 generated houses get one. The address is the nearest record to the footprint, so confirm it on site.

City outlines place 85 Hillside directly against its entry side. That shared wall has no windows, so the middle room there becomes a den.

The interior at 87 Hillside must stay generic. It is a private home, and the plan does not try to reproduce it.

## How each kind of building is handled

| Tier               | Examples                                                 | Source of the layout                                                   | Where the player can go                    |
| ------------------ | -------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------ |
| Landmark           | BPL, later the Prudential Center                         | Authored main rooms from plans and photos, generated secondary rooms   | Public rooms                               |
| Public place       | Cafes, restaurants, shops                                | Generated from trade, frontage and depth, with optional local settings | Customer area, with a closed staff door    |
| Repeatable type    | Triple-deckers, rowhouses, dorms, offices, lecture halls | Shared layout family with variation by building ID                     | Whole unit or floor for selected buildings |
| Unknown or private | Labs, records without a use                              | Lobby and corridor from the closest known type                         | Lobby only. Other doors are locked         |

A locked door is the placeholder. Never show an empty gray room.

Prudential Center comes after the pilots. It is a large connected mall with many tenants and needs its own milestone.

## What the current code allows

- **Buildings are solid.** `floor()` in [district.ts](src/generation/district.ts) returns nothing inside a blocked footprint. House stairs are tested before that check, so interior floors can be added at the same point.
- **Levels need the walker's height.** `floor()` already receives the previous level, but house `support(x, z)` does not. Three stacked floors share the same coordinates, so interior support must choose a floor by height.
- **Movement can mostly stay.** [motion.ts](src/viewer/motion.ts) accepts steps under 0.55 m and slides along obstacles. Returning no floor inside a wall will stop the walker.
- **Outdoor colliders do not cover furniture.** [contacts.ts](src/generation/contacts.ts) builds one grid from street fixtures. Interiors need a small collider set created and released with the building.
- **House dimensions are already known.** `housePlan()` in [decker.ts](src/buildings/decker.ts) calculates the entry side, main floor height, storey height, side walls and rear porch. Expose those values instead of deriving them again.
- **Windows show a fake room.** `roomLight()` in [surface.glsl](src/shaders/surface.glsl) traces a furnished box. Keep it for buildings that are not open.
- **Streaming is incremental.** [tiles.ts](src/render/tiles.ts) yields between pieces of work and disposes tile geometry on eviction. Interiors should follow the same pattern, with one building as the unit.

## Design

### 1. One plan drives everything

Add `src/interiors/` with a plain data format. A plan contains levels, rooms, walls, openings, stairs, fixtures and materials in local meters. Drawing, walking, collisions, lighting and window views all read that plan.

Generate in this order:

1. Read the shell: footprint, floors, floor heights, entry, windows and party walls.
2. Choose a layout family from use, trade, era, width, depth and floor count.
3. Place the fixed parts: entry, stairs, chimneys and stacked plumbing.
4. Divide the remaining space into rooms. A wall may meet a window pier but never cross glass.
5. Add doors and check that every open room can be reached.
6. Place large furniture, then small objects. Keep door swings and a 0.8 m main route clear.
7. Choose finishes and wear.

Use separate seeds for layout, finishes, furniture and clutter, following the rule in [AGENTS.md](AGENTS.md). Changing the clutter must not move a wall.

If a plan fails, try the mirrored version, then a simpler layout in the same family. If that fails, leave the building closed.

### 2. First layout families

**Triple-decker.** One flat per floor, arranged along a central hall. The [Dorchester reference plans](references/interiors/README.md) give the first arrangement to test:

- The living room fills the front bay. A second room, the dining room and a rear bedroom follow on the same side.
- The bath backs onto the kitchen on the other side, so their plumbing shares a wall. The hall leads straight to the kitchen.
- A pantry and enclosed rear stair sit between the kitchen and rear porch.
- The entrance floor differs. Its foyer and first stair flight take the space used by a front bedroom upstairs. The front stair also changes position between floors.

Scaled from the drawing, that house is roughly 8.0 m wide and 17.4 m deep including the front bay. The lot at 87 Hillside is 8.3 × 18.5 m, so the arrangement should fit with small changes. Approximate starting sizes are a 1.0 m hall, a 3.7 m wide living room, a 3.8 × 3.7 m kitchen and a 2.6 × 1.7 m bath. These come from one house. Use them to check the first plan, then vary the arrangement instead of repeating it.

**Cafe.** Use Solid Ground's visible features for the pilot: a recessed glass door between display windows on low masonry walls, a compact tiled counter across the room, hanging menus, a dropped tile ceiling and wood-look floor. Equipment stands behind the counter, with staff access at one end. Its seating and full depth are not shown. Kohi's plan provides a second case with a long counter, shared table and tapered walls.

For every cafe, trace entry, order, pickup and exit before placing tables.

**Lecture hall.** The Shillman photos show broad carpeted tiers, long angled desks that wrap toward the teaching wall and rolling mesh chairs. A stepped side aisle has a wall rail. Ribbon windows, whiteboards, a projector and a panel ceiling complete the room. Generate each tier, desk run and aisle step from the same elevations. Accent colors change between rooms. The same family should later handle flat classrooms.

**Dorm room.** Add this after the pilots. West Village photos support a bed and desk sharing the window wall or facing each other. Check the heater, window opening and wardrobe clearance for either arrangement.

**McKim building.** Authored vestibule, stair hall and Bates Hall. Reuse arches, vault ribs, shelves, tables and lamps. Align the windows with the 13 front bays in [the Copley builder](src/neighborhoods/back-bay/copley/index.ts).

### 3. Entering without a loading screen

Cut a real opening in the facade when its building is active. Prepare the interior before the player reaches the door. Keep the door closed until its geometry is ready.

- **Far:** current facade and window rooms.
- **Near:** the front room only, visible through real glass where the pilot needs it.
- **Inside:** the current floor and connected stairs. Skip rooms hidden behind closed doors.

Hide interior geometry when neither a window nor door can reveal it. Hide the city from windowless rooms.

### 4. Lighting

Each open house has one light volume with cells of about 25 cm that follow its walls. Up to two workers plan the nearest houses, build their rooms and solve the light, starting 64 m away. Up to nine houses are kept ready. Light enters through the real windows, less what the neighbors hide, then passes through doorways and the stairwell and bounces. The house stays closed until its volume is ready.

The front, rear and two sides are solved separately, as are the evening lamps and the ones in windowless halls. A new time of day only mixes them, which takes about 10 ms. Direct sun still comes from the shadow map. No lamp adds a real-time light.

The exposure meter covers a narrow range, so [roomLight.ts](src/render/roomLight.ts) compresses daylight to stand in for the eye adapting.

### 5. Materials and props

Start with shared sets for oak strip floor, painted plaster, bathroom tile, vinyl, carpet tile, acoustic ceiling, marble and dark wood. Share geometry for repeated furniture and use instancing.

Check every asset's license and add it to [data/SOURCES.md](data/SOURCES.md) when it is imported.

## Open source and references

| Source                                                         | License      | Use                                                                      |
| -------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------ |
| [ProcTHOR](https://github.com/allenai/procthor)                | Apache-2.0   | Room and furniture placement rules                                       |
| [Infinigen Indoors](https://github.com/princeton-vl/infinigen) | BSD-3-Clause | Room constraints and possible offline prop generation                    |
| [Swiss Dwellings](https://zenodo.org/records/7788422)          | CC BY 4.0    | Room sizes and connections. Do not treat Swiss layouts as Boston layouts |
| [Poly Haven](https://polyhaven.com/license)                    | CC0          | Furniture, props and materials after simplification                      |
| [ambientCG](https://docs.ambientcg.com/license/)               | CC0          | Floor, wall, tile and ceiling materials                                  |
| [3DWorld](https://github.com/fegennari/3DWorld)                | GPL-3.0      | Ideas only. Do not copy code unless the project accepts GPL terms        |

### References found so far

The [interior reference guide](references/interiors/README.md) covers 135 images of homes, cafes, Shillman, West Village, [lobbies and the Prudential Center](references/interiors/README.md#lobbies-and-the-pru). Its [catalog](references/interiors/catalog.csv) links every image to its source page. The photos and `references/interiors/index.html` gallery stay local because no reuse rights are established. The [source list](data/SOURCES.md#interior-studies) identifies the publishers and photographers.

All of these are visual references. A public-domain or Creative Commons label does not make a photo a ready texture.

**BPL**

- [McKim floor plan](https://commons.wikimedia.org/wiki/File:Boston_Public_Library_Plan.jpg), public domain. Small, so use the handbook for detail.
- [1890s library handbook](<https://commons.wikimedia.org/wiki/File:Handbook_of_the_new_public_library_in_Boston_(IA_handbookofnewpub1899smal).pdf>), public domain
- [Bates Hall, Baldwin Coolidge](https://commons.wikimedia.org/wiki/File:Bates_Hall._Main_reading_room._Boston_Public_Library_-_DPLA_-_596b0e2d02ea241df6f689d92e2b3e2e.jpg), public domain
- [Reading room](https://commons.wikimedia.org/wiki/File:Boston_Public_Library_McKim_Building_Reading_Room.jpg), public domain
- [Bates Hall](https://commons.wikimedia.org/wiki/File:Bates_Hall_-_Boston_Public_Library.jpg), CC BY-SA 4.0
- [Bates Hall category](https://commons.wikimedia.org/wiki/Category:BPL_McKim_Building_Bates_Hall) and [main staircase category](https://commons.wikimedia.org/wiki/Category:BPL_McKim_Building_main_staircase). Check each file's license.

**Homes**

- [Triple-decker porches, Rosseter Street](https://commons.wikimedia.org/wiki/File:Triple-decker_porches_on_Rosseter_Street,_Dorchester,_July_2013.JPG), CC BY-SA 4.0. Exterior only.
- [Architectural plans for 183 Marlborough Street](https://backbayhouses.org/architectural-plans-183-marlborough-1882), for the later rowhouse family. Image rights not cleared.

**Gaps.** Searches of Wikimedia Commons did not find useful interiors for triple-deckers, Boston cafes, Northeastern lecture halls or dorms. The local collection fills that gap, with limits. The Dorchester views show one renovated house. The [Mission Hill set](references/interiors/README.md#mission-hill-rentals) adds 14 views from 10 sublet posts. Several cafe views are chains or comparisons outside Boston. The McKim entrance and stair have photo references. The full route to Bates Hall and site measurements remain open. The Mission Hill sample still needs verified street and floor coverage.

## Mission Hill listing review

Zillow bars automated access and its listing photos are copyrighted. Browse it yourself. Do not scrape it, commit its photos, trace a unit's plan or turn its images into textures. The same approach works for other listing sites.

Look at about 15 apartments across at least five streets. Include older units, renovated units and different floors. Record patterns, not addresses:

| Field             | What to note                                                           |
| ----------------- | ---------------------------------------------------------------------- |
| Building          | Triple-decker, rowhouse or apartment block; approximate age; floor     |
| Layout            | Which rooms touch the front, side and rear; hallway or connected rooms |
| Kitchen           | Shape, cabinet color, counter, appliances, dining space                |
| Bath              | Location, tile, tub or shower, window                                  |
| Floors and walls  | Oak, vinyl, tile or carpet; paint color; visible wear                  |
| Trim              | Door style, casing, baseboard, picture rail, built-ins                 |
| Heat and light    | Radiator, baseboard heat or vents; ceiling light type                  |
| Windows and porch | Count, sill height, shades, rear door and porch access                 |
| Renovation        | Original, partly updated or recently renovated                         |

A feature seen in at least four of the 15 can become a normal variation. Treat rarer features as occasional details.

## Photo shot list

### Rules for every location

- Ask before photographing a business, class, dorm or home. Check the library's and university's current photo policies.
- Avoid people, screens, mail, names, dorm room numbers, keypads, alarms and staff-only areas.
- Use the main lens at eye height. Hold the phone level and avoid ultra-wide shots except as an extra overview.
- Overlap neighboring views by about half so the room connections are clear.
- Photograph materials straight on in even light. Include a tape measure or a card of known size.
- Write down ceiling height, door width and one long room dimension. A laser measure or phone measuring app is enough.
- Keep originals outside the repository. Name them `place-room-number`, such as `shillman-hall-03`.

### Triple-decker: about 20 photos

Use your own home or one where the resident agrees. It does not need to be 87 Hillside.

- [ ] Sidewalk view with the door, bay and all floors
- [ ] Rear or side view with the porches, if accessible
- [ ] Front door, vestibule and first stair flight
- [ ] Stair from below, landing and handrail close-up
- [ ] Living room from two opposite corners
- [ ] Bay windows from inside, including sill and trim
- [ ] Hallway from both ends
- [ ] One bedroom from two corners
- [ ] Kitchen from two corners
- [ ] Kitchen cabinets, counter and appliances
- [ ] Bathroom from the door, then its floor and wall tile
- [ ] Rear door, porch and rear stair
- [ ] Close-ups of floor, baseboard, door casing, radiator and ceiling light
- [ ] Measure: ceiling height, hallway width, stair rise and tread

### Cafe: about 16 photos

- [ ] Storefront straight on, then from each side
- [ ] View through the window from the sidewalk
- [ ] Doorway from outside and inside
- [ ] Customer area from the entrance and the opposite corner
- [ ] Counter straight on and from the customer line
- [ ] Menu, pastry case and visible equipment
- [ ] Wall seating, loose table and chair
- [ ] Restroom hallway and closed staff door from the public side
- [ ] Ceiling, lights and exposed ducts
- [ ] Floor, counter front and wall finish close-ups
- [ ] Measure: frontage, ceiling height, counter height and aisle width

### Northeastern lecture hall: about 18 photos

Use an empty Shillman room when access is allowed. The reference photos confirm tiered rooms and cover the general views. Prioritize measurements, the tier edges, chair and desk contact and the route from the building entrance.

- [ ] Building entrance and route to the room
- [ ] Hallway and lecture hall door, without the room number
- [ ] Room from both rear corners
- [ ] Room from both front corners
- [ ] Teaching wall straight on
- [ ] Side view that shows the tiers
- [ ] Aisle and step edge
- [ ] One seat and desk from the front, side and rear
- [ ] Lectern, board, screen and projector
- [ ] Ceiling panels, lights and speakers
- [ ] Rear wall, doors and exit signs
- [ ] Floor, wall panel and seat material close-ups
- [ ] Measure: room width, row spacing, step rise and seat width

### BPL McKim building: about 30 photos

- [ ] Copley Square entrance and the doors
- [ ] Vestibule facing in and facing out
- [ ] Main stair from the bottom, landing and top
- [ ] One lion and its base
- [ ] Stair hall walls, ceiling and floor pattern
- [ ] Doorway into Bates Hall from both sides
- [ ] Bates Hall down the center from each end
- [ ] Bates Hall from all four corners
- [ ] One full window bay, floor to vault
- [ ] Vault, ribs and rosettes looking up
- [ ] The apse at each end
- [ ] Bookcases, doorway, clock and wall stone
- [ ] Reading table, chair and green lamp from two angles
- [ ] Floor and shelf close-ups
- [ ] View out one window toward Copley Square
- [ ] Measure: table length and height, table spacing and one window bay

### Later: about 8 photos per place

Dorm room and hallway, office floor, restaurant, clothing store, bookstore, apartment lobby, Snell Library and the Prudential Center arcades. Get the entrance, two opposite corners, ceiling, floor, main furniture, service door and one distinctive detail.

## Build order and gates

1. **References.** Use the reference collection to start. Expand the Mission Hill sample and collect site measurements and the missing views before finishing each pilot.
2. **Gray-box triple-decker.** Build the plan format, floors, stairs, walls and collisions. Gate: walk from the sidewalk to every room, the third floor and the rear porch without getting stuck or crossing a wall.
3. **Finished flat.** Add openings, light, materials and furniture to one floor. Gate: the doorway holds up at noon and night, and windows match from both sides.
4. **Repeatability.** Run the generator on 10 other triple-deckers with different widths and rooflines. Gate: every plan passes automatic checks without one-off edits.
5. **Cafe.** Add the storefront transition and counter layout. Gate: the view through the glass matches the room after entry.
6. **Lecture hall.** Add tiers, angled desks and rolling chairs. Gate: every aisle works, chairs rest on their tier and the board is visible from the back row.
7. **Bates Hall.** Build the entrance route and hall. Gate: matched views are recognizable beside the reference photos.
8. **Decision.** Expand to more families, limit interiors to selected buildings, or return to street work.

### Automatic checks

- The same building ID produces the same plan after eviction and return.
- Every open room connects to an entrance.
- Walls do not cross windows. Furniture does not block doors or stairs.
- Walking height matches visible floors and stairs.
- Eviction releases interior geometry and colliders while keeping shared assets.

### Performance limits

The [1080p notes](PERFORMANCE_1080P.md) put Newbury at about 28 FPS on an M2, so there is little room to spare. These are proposed limits, not measurements:

- A closed or distant interior adds no draw calls.
- Preparing or viewing an interior adds no more than 1 ms median GPU time on the matching street view.
- A pilot interior is at least as fast as the street outside.
- Entering causes no frame over 50 ms that the baseline walk does not also show.

Record matched sidewalk, doorway and indoor runs on the MacBook Air before continuing past steps 3, 5 and 7.

## Decisions still open

- Whether the finished project is a demo or a game. A demo may need only the four pilots. A game should add interiors where its activities happen.
- Whether Solid Ground Cafe is still open and willing to be photographed. Any independent cafe with a similar frontage can supply the interior reference.
- Which Shillman room to measure. [JDL’s renovation photos](https://jdlcorporateinteriors.com/projects/northeastern-university-shillman-hall-classrooms/) show stepped seating in the building.
- Whether real business names stay when an interior is generated instead of modeled from that business.
