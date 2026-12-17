# Player journey and redesign audit

This audit follows a fresh city through the City Festival and documents the City Reimagined changes. The examples use synthetic browser saves.

## Code Your City

New players start through a local profile selector. The production boot routine starts after choosing a player. The original seven fixtures request classic boot in an isolated srcdoc page. The guided regression page exercises the profile selector with its own storage object. The classic achievement, challenge and production records still persist. Only confirmed guided applications change the island level.

The optional island record holds the completed lesson count, current question, frozen readings, draft, mistakes, review index, first-order receipt, project funding and accumulated passive support. Per-building occupants share the existing saved grid. Empty capacity can be filled at the next approval. Civic plans fund construction directly, so spending down to zero does not block the opening. A blocked road or missing source still requires a real repair or construction decision.

The factory and inventory link to current requests. A learner can deliver one real batch for the first order and use later batches for projects or sales. The final order debits inventory on dispatch. The receipt advances the story without a second payment. The Festival unlocks repeat shipping and free variations.

Verify the opening by entering 55, retrying with 10, comparing string output, then changing the arrival count in the simulation. Close the preview before applying. Check the old headcount, reload, and approve only once. Verify progress through Academy and Missions. Test recovery and competing tabs only in disposable storage.

## CITY ALIVE review

- Inspect mode tests the last painted sprites from front to back. Each image crop gets a lazy alpha mask. Ground tools bypass sprite picking. The camera, mirroring and displayed canvas size are applied when interpreting input.
- A multi-plot road plan stays in memory until confirmed. It checks continuity, occupancy, available coins and unique new tiles again before charging. New entrances count buildings gaining adjacent road access, which differs from establishing a complete delivery route.
- The city budget, construction forecasts and coverage still use the existing calculations. Academy starts the next unsolved exercise or labels an exhausted bank as review. Results from older campaigns are separate from recorded city exercises.
- The ground cache covers terrain and roads at the current camera position. Water, selection, placement guidance, production badges and journeys remain live. The graph has road links but no pedestrian paths or marked crossing links. Street life uses the existing test and delivery courier and feedback tied to real activity.
- Housing art grows vertically. Each grid cell still owns its building and entrance data. Multi-cell occupancy would require a separate save and routing migration.

## Fresh-city journey

1. Welcome, Mayor! asks for an output prediction that releases a cottage grant. Place two additional roadside cottages, then claim the assignment.
2. The first shift guides factory placement and a loop prediction. Its wood reward feeds The first order, which asks players to craft and collect planks at the supplies store before verifying dispatch.
3. Bungalow Workshop covers multiple choice, bug identification, code ordering and output prediction. Its four first completions grant 40 XP. Place a bungalow and claim Growing Neighborhood.
4. Python Apprentice checks accumulated correct answers. Open for Business checks the city level and a commercial building. The tracker collects both certificates together if the player has already qualified. The supplies store counts.
5. Powering Up freezes a grid reading for three exercises, then requires an actual stable grid and a power plant. Existing plants count.
6. Water for Everyone audits live building-category consumption with a list, fixes the shortage or reserve calculation, then verifies power and water together. Existing utilities and upgrades count.
7. Streets in Motion records road access, debugs a traffic loop, teaches breadth-first search and asks for two actual buildings. A highlighted road path supports a test van, with immediate completion available.
8. A Healthy Community reviews a resident request, teaches a function boundary, shows hospital coverage, and verifies nearby homes. The normal target is three homes, capped by the number of homes. A first-home pilot offers an achievable alternative for unusual layouts.
9. Industrial Expansion asks for two planks and one batch of nails, checks dictionaries, uses the existing factory and crafting queues, checks a loading loop and reserves goods for a road delivery. Arrival precedes the receipt and chapter claim.
10. The City Festival grants a permanent trophy and unlocks a placeable banner. Mayor's Goals, repeat contracts, Python practice, citizen requests, construction and the collection remain available.

## Findings addressed in City Reimagined

| Earlier problem | Current behavior |
| --- | --- |
| Permanent panels competed with the map and duplicated navigation. | Build, Python, Missions and City share a four-button dock. The tracker shows one next action. Expand it for dialogue, readings and alternative actions. Placement tools appear only while editing. |
| Two camera systems listened for the same events. A late recenter also replaced restored views. | The active canvas owns zoom, pan, framing and the badge. The SVG renderer retains its fallback camera. Saves can also store viewport dimensions to retain the same center after resizing. |
| Random cars and large residents crowded small roads. | Streets remain clear between actual trips. A single shaded courier follows validated links for tests and deliveries. Resident requests appear in Missions and at relevant homes. |
| Practice used answer buttons regardless of format. The World briefing opened outside its dialog. | The Academy uses the workshop editor, including typed output, case-sensitive identifiers, line repairs, missing operators and ordering. The original level path keeps lives and checkpoints in its own dialog. |
| Earlier missions could immediately satisfy two later assignments. | Both qualifications are explained together, with separate permanent claim IDs and original rewards. Unmet requirements retain an individual action. |
| Supply, road access and cash issues looked alike. | The service report shows actual and connected output. A road or move may restore full output. Funding practice returns to the purchase. A new build still requires a valid tile. |
| Contracts listed ingredients already consumed by jobs. | Raw requirements exclude products queued in supplies stores. Queued products must be collected before dispatch. The loading challenge is available during production. |
| A hidden control or modal could pass a DOM existence check. | Core tests load the actual game. The redesigned suite checks center-point hit targets, scroll access, modal transitions, camera state and learning records. |

## Returning cities and balance

The player resumes at the first unclaimed objective. Claimed Powering Up saves start Water for Everyone if they have no later progress. Full episode history is in Missions. Old trophies, honors, permits, queue IDs, stored products and independent crises remain intact.

| Isolated scenario | Revenue and recovery |
| --- | --- |
| 260 residents, 134/120 MW, 125/80 kL | 149 gross × 76% rounds to 113. Maintenance of 15 leaves 98 coins. |
| 270 residents, 159/120 MW, 143/99 kL, Syntax Outbreak | 155 gross × 76% rounds to 118. The factory, plant and tower cost 25, leaving 93 coins. The disconnected tower produces 19 of 75 kL. A 10-coin roadside tile raises capacity to 155 kL and happiness to 88%. Power still needs attention and the crisis stays active. |

The second example reproduces the readings with a representative arrangement. A player's building positions, adjacency, stock and road access determine their own breakdown. An adjacent road restores local efficiency. A complete connected route is additionally required for shipments and healthcare.

Opening chapters pay every ten seconds. After Powering Up, financial time advances during visible play, with a one-second heartbeat and saved partial progress. Generic goods remain on the ten-second cycle. Materials and recipes have their own queues. Happiness affects collections once. The existing utility production modifier applies to goods.

Academy practice previously paid 50 coins for each success. First solutions now give 25 coins and 10 base XP. Five new solutions can pay for a bungalow and six can pay for a Power Plant. Ordinary topic replays pay no further XP. A small three-coin review allowance keeps funding possible when the bank is exhausted. A full fresh campaign can be completed using mission grants and ordinary production without a mandatory practice grind.

## Remaining design boundaries

- Routing and health use real road geometry. Coverage counts homes within eight road steps. The first-home pilot remains available for constrained layouts. The algorithm challenge explains breadth-first search and the game performs the search.
- The Academy checks predefined answers locally. Mistake Review covers the current session. The learning ledger stores observed first attempts and solutions. Older saves cannot supply unrecorded answer histories.
- The original Python World retains its separate level statistics and older cosmetic mechanics. Legacy silicon, circuits, steel and construction kits remain distinct from the four city inventory groups.
- The Trade Desk uses repeatable recipes and reports catalog value. Historical production costs cannot be reconstructed. A shipment keeps its original building IDs until arrival or cargo return.
- Browser saves belong to a single local profile and origin. There is no cross-tab transaction coordinator. Use one game tab at a time.

## Manufacturing and delivery accounting

A stored Planks batch and a Nails batch can fund a bench with five General Goods, remain available for an order, or sell for 42 + 36 = 78 coins. Dispatch removes products and any selected crate from spendable inventory in the same save. A return restores both. The five-coin premium values each extra Good at one coin, adding about 14% to a single 36-coin Nails shipment. It requires five units and a successful delivery. The chapter payout and municipal budget stay independent.

A missing legacy raw inventory receives starter quantities. A present inventory with missing keys counts those materials as zero. Unnumbered buildings retain their original coordinate-based queue keys. Stationary artwork is cached above 60 objects on canvases up to four million pixels. Courier travel and rotating mill equipment use live depth sorting. A filled road square uses continuous paving because the courier graph has no circular lanes.

## Verification

A fresh city reached the festival through visible controls, including the production waits, test journey, hospital placement, delivery and chapter claims. The isolated returning-city checks also verified road repair without replacing the active crisis or buying a second tower. At widths from 320 to 1920 pixels, the suite checks the actual element under the center of each primary control. Camera checks derive the percentage from the active renderer and cover the separate SVG fallback.

The browser review found a hidden level briefing, cramped production controls and a clipped input prompt. The level path now keeps the briefing in the active dialog. Short screens use scrollable content, with a compact production header and shorter answer prompts. Test coverage uses desktop Chrome with emulated viewports and synthetic touch input. Physical phones and other browser engines remain unverified.
