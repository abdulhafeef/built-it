<div align="center">

# 🏙️ BUILD IT!

*An educational isometric city-builder game where solving Python challenges powers your city's growth.*

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![Vanilla JavaScript](https://img.shields.io/badge/Vanilla_JS-ES6+-F7DF1E?style=for-the-badge&logo=javascript&logoColor=111827)
![HTML5 Canvas](https://img.shields.io/badge/HTML5_Canvas-2D_Isometric-0284C7?style=for-the-badge)
![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero-10B981?style=for-the-badge)

</div>

---

## Code Your City

Choose **Start your island** and confirm a new local player, or choose an existing profile and **Continue**. Your first resident is Leena. Open the highlighted task to predict a result, inspect it, try a changed example and approve a build. The tracker, Python Academy and Missions resume the same assignment. The Chapter Map shows the skills along the way.

A new island starts with five people, ten General Goods, 250 coins and empty raw stock. Five more residents move in only after you approve the new cottage. Occupants stay when a building moves or flips. Other housing purchases create empty rooms. When an occupied home is removed, the game checks for room in other connected homes and asks about relocation first.

Each of fourteen applied lessons unlocks one of the fifteen levels. XP from crafting, practice, daily challenges and legacy activities stays separate. Building grants cover the approved plots and any included street extension. A completed plan adds 35 coins. Passive support pays up to two coins per 120 active seconds and ends after 30 coins. The wallet has no cap. Automatic supplies pause at 15 and resume when used. Product collection can still put stock above the target.

| Chapter | Python and city action |
|---|---|
| First Neighborhood | Add numbers, compare strings and trace a loop. Place the cottage, open workshops and deliver one Planks batch to the bus stop. |
| Powering Up | Compare real demand with supply and debug equality. Check the proposed grid balance. |
| Water for Everyone | Read a list, apply sum and distinguish reserve from shortage. |
| Streets in Motion | Trace roads by distance and send Milo on a shortest route. |
| A Healthy Community | Complete a function and test the eight-step limit. |
| Industrial Expansion | Look up stock, count missing materials, dispatch a delivery and combine skills for the City Festival. |

These are guided exercises using a limited set of outputs and expressions. They never execute learner code. Hint and retry are free. A lesson keeps its starting values while the city changes. The confirmation screen recalculates the live plan. After the Festival, continue with variations or open independent practice.

### Local players and backup files

The save button shows the current player or a write problem. Select it to save and return to the title. Under **Help, settings & backups**, export a JSON backup and import it on the other device. Import and last-good recovery create separate slots. There is no cloud sync. Clearing site storage, changing the site address or leaving a guest session can make progress unavailable. Avoid playing the same slot in multiple tabs. If a conflict appears, keep the unsaved tab open while checking which browser copy to retain.

An existing **Original city** continues under classic rules in a separate slot. Its original browser record remains intact. Select the continued **Classic island** slot to resume subsequent saves. Use a new island to play the learning-based balance. Never share a backup containing progress you want to keep private.

## Manufacturing and neighborhood projects

Open **City → Inventory** or tap a factory or store. Choose **Makes** on a material or **Uses** on a product to explore the catalog. A missing ingredient opens a capable factory or shows its price and placement forecast. Use **Back** to return to your recipe. City level unlocks materials, while each factory has its own equipment. The Small Factory makes Metal and Wood. Minerals start at the Basic Factory.

Factory slots run in parallel. A store works through its queue in order and spends inputs when you queue a batch. **Collect ready** collects only finished jobs at the current building. Collection awards XP and adds each product to storage with a one-time General Goods credit. **Sell 1** pays the displayed coins. General Goods, materials, products and dispatched cargo have separate balances.

After claiming **The first order**, open **Neighborhood Projects** in Missions or Inventory, or inspect an eligible lot. Pin one request, compare the two pictures and review the costs. Confirmation spends five General Goods plus the listed products.

| Improvement | Eligible lot | Products |
|---|---|---|
| Porch bench | Cottage or Bungalow | 1 Planks and 1 Nails |
| Brick entrance path | Townhouse or City Apartment | 1 Bricks |
| Planted courtyard | Flowerbed Garden | 1 Tree Saplings |

The change follows the building through moves and flips. Demolition removes it. The resident thanks you once. Projects give no additional income, XP or happiness.

Chapter 6 needs two batches of Planks and one of Nails. With one of each stored, make two Wood together in 20 seconds, collect both, then craft and collect one Planks batch in 25 seconds. The optional Python shopping exercise uses a snapshot and pays no extra credit. The live list accounts for stored products and jobs already underway.

After Industrial Expansion, choose **City → Trade Desk**. Review the producer, customer and price. Choose another offer for free before dispatch. An optional crate adds five General Goods to the shipment and five coins to the receipt. Dispatch removes the cargo from available inventory. If the route breaks, reconnect the original addresses or return the cargo before arrival. Collect payment once after delivery.

## CITY ALIVE

Tap a roof, balcony or wall to inspect a building. The gold marker points to the selected sprite. Open **Details** for services, coordinates (if enabled) and adjacency. **Flip** or **R** mirrors the artwork. Moving and placing still use the plot under the pointer.

Choose **Build → Roads & landscaping → Draw road**. A tap lays a single road for 10 coins. For a longer route, drag through neighboring plots, then confirm the quote. The preview marks new tiles with +, existing roads with = and blocked plots with ×. A gap or obstruction blocks the entire purchase. Escape, Cancel or right-click on the canvas discards the plan. Right-click also cancels a move or placement and otherwise deselects. Local streets by homes have greener verges and fewer markings. All streets use the same road network.

**City** shows budget, collection time, utility demand and capacity, satisfaction, coverage and goods. A disconnected utility offers a road or a free move. **Missions** shows requests from the same homes marked on the map. The chapter path keeps past chapters available for review. In a classic city, during the first two Water for Everyone objectives, choose **Show water use** for a map legend and symbols on participating sites. Select **Done** or press Escape to leave. Yellow exclamation marks open resident requests. The yellow triangle points to the selected building. The readings stay fixed for the exercise. Live capacity determines whether the city passes verification.

### Save compatibility

The save includes frozen water questions in `livingChapters.audit` and `livingChapters.reserve`, optional building fields `project` and `projectPinned`, and the order’s `crates` quantity. Earlier contracts default to zero crates. Earlier saves keep their original chapter progress and service history. Road previews, selection masks and feedback are temporary. Housing uses one plot per building. The classic rules described below apply to returning cities. Guided islands use the smaller household and budget model above.

Start with a cottage and a crossroads. Predict the output of a housing budget, use the grant to move two families in, then follow the tracker to a working factory and store. Each chapter uses a Python concept to solve a problem you can see on the map.

### Navigation

| Destination | What you can do |
| --- | --- |
| **Build** | Browse housing, industry, commerce, utilities, community buildings, education, parks and decorations, or roads and landscaping. Choose **Rivers & Ponds** for terrain and **Utilities** for a Water Tower. |
| **Python** | Start the next exercise in the Academy, try five questions, choose a topic, revisit mistakes from this session, play the daily challenge, or replay unlocked workshops. **Original Python World** contains the traditional levels with lives and hints. |
| **Missions** | Expand your current objective, see chapter history, read requests and find Mayor's Goals after Powering Up. |
| **City** | Check the budget, services, inventory, city overview, trophies, statistics, guide and settings. The Trade Desk opens after Industrial Expansion. |

Click the tracker title for details or use the green action directly. Click a building to inspect, move, flip, upgrade or remove it. Drag the map to pan. Pinch, scroll or use the zoom buttons. Press Space on the map or use the target button to recenter. The percentage opens the island overview. Press R to flip a selection or preview and Escape to cancel a tool.

The city uses the existing isometric sprites and a Canvas renderer. Smoke, water and brief construction effects add movement. Only actual journeys draw a courier. Full, Reduced and Off are available in Settings, and the game respects the browser's reduced-motion preference.

### Python Academy

Practice covers variables, arithmetic, strings, conditions, loops, lists and tuples, functions, dictionaries, debugging and algorithms. Answer by choosing an option, typing an output or missing expression, fixing a line or ordering code. Answers are checked as data. The game never executes player input.

- A new Academy solution earns **25 coins and 10 base XP**. A five-question session of new exercises earns 125 coins, enough for a bungalow. XP bonuses still apply.
- Repeating an exercise earns no extra XP. Reviews normally pay no coins. Funding practice or reviewing after the full question bank is solved can pay up to **3 coins** per review. Funding reviews stop at the missing amount. Return to the original purchase when ready and choose a valid plot before payment.
- Daily challenges have their own once-per-day reward. Independent crises use two fixes and pay 200 coins and 100 base XP. Powering Up incorporates grid overloads, while traffic and syntax events remain separate.

## Classic city guide for returning players

### First Neighborhood

Open the game and choose **Solve the budget** in the mission tracker. Predict the output of three short Python snippets as you grow the neighborhood. Wrong answers give hints and cost nothing. The puzzles check your prediction locally without executing code.

1. **Welcome, Mayor!** Earn a one-time construction grant. Place two cottages on gold plots next to roads and claim the reward.
2. **The first shift** gives the new residents jobs. Place a Small Factory and trace the loop to collect wood.
3. **The first order** takes you to the Building Supplies Store. Craft planks, collect the batch and verify the order. Claim the funds for the next assignment.

Choose **Missions → Current objective** to reopen a collapsed mission. Progress and active orders save in the current browser. Cities that already claimed Road Planner continue with their existing assignments.

### Bungalow Workshop

Claim **The first order** to open the Bungalow Workshop in the mission tracker. Work through multiple choice, bug finding, code rearrangement, and a typed output prediction. The exercises cover the bungalow budget, inspection, delivery, and roofing. Each first completion earns **10 XP**, for **40 XP** total. Hints and explanations are built in.

Once the plans are ready, choose **Place Bungalow** and click a gold roadside tile. Claim the **Growing Neighborhood** reward after building. Revisit the exercises under **Python → Workshop Library**. Replaying completed exercises awards no extra XP.

### Chapter 2 · Powering Up

After **Growing Neighborhood**, collect **Python Apprentice** and **Open for Business** to reach the City Engineer. One action collects both certificates when you already qualify. The expanded tracker shows live electricity demand, available capacity, and the current shortage or surplus. Diagnose a saved grid reading, fix the controller's shortage condition, and rearrange a loop that totals the output of three generators. A city with spare capacity gets a maintenance exercise.

Approved plans show the projected grid capacity. A Power Plant unlocks at City Level 3, costs **150 CodeCoins**, and adds **60 MW** at its first tier. Choose **Place Power Plant** and click an open gold tile beside a road. Cancelling or choosing an invalid tile costs nothing. A city with an existing plant that already meets demand can use it for certification.

The assignment becomes claimable once the plans are approved, the city has a power plant, and available capacity meets demand. A restored grid shows before-and-after readings and a thank-you from residents. Claim **300 CodeCoins and 100 XP** once. Workshop answers and replays do not pay additional chapter XP.

### Mayor's Legacy

Open **Trophy Room** from **City** to browse story, city, Python, and crisis trophies. Filter by category or unlock status to see requirements and live progress. Existing saves earn trophies when their saved buildings, completed assignments, workshop results, population, or crisis records establish eligibility.

After Powering Up, use **Missions** to pin a **Mayor's Goal**. Grow to 75 residents, place three decorations, or keep both utilities within capacity at 75 residents. You can freely switch goals, and each completed goal earns a cosmetic citation.

### Construction and city balance

The shop lists each building's cost and effects. Point at a plot during placement to compare the city's population, utilities, income, and happiness. A purchase that would create or worsen a shortage asks for confirmation before charging coins. Enable **Keep Building** for repeated placement. Duplexes, City Apartments, and Grand Apartment Towers each need a one-time Python permit. Existing owners receive the corresponding permit automatically.

Each utility shortage subtracts 12 points from normal happiness after the 100% cap, with a 25% minimum. The utility alert opens a live service report. Off-road buildings deliver 25% output while drawing full utility demand. Find or move an affected building, or lay a road beside it before buying additional capacity. Scripted city crises appear separately by name.

### The Living City

Open **Missions → Chapter Map** for chapter requirements, concepts, and rewards. Saves that claimed Powering Up start **Water for Everyone** without replaying earlier assignments. Mayor’s Goals can still be opened separately from Missions.

| Chapter | Assignment | Python |
| --- | --- | --- |
| 3 · Water for Everyone | Audit live water use, diagnose a shortage or spare capacity, and verify both utilities. Existing service buildings and upgrades count. | Lists, `sum()`, subtraction, and comparisons |
| 4 · Streets in Motion | Inspect connected buildings, repair a signal, then choose a real delivery route and test it. | Loop debugging, conditions, and breadth-first search |
| 5 · A Healthy Community | Inspect residents’ requests and connect a hospital to nearby homes. The coverage overlay distinguishes served homes and homes that need a shorter road route. A one-home pilot is available for unusual layouts. | Functions, return values, and boundary comparisons |
| 6 · Industrial Expansion | Accept a supplies contract, produce and craft its items, then reserve and deliver the goods on connected roads. | Dictionaries, inventory checks, and loop ordering |

A hospital serves homes up to eight road steps from an entrance. Coverage adds one normal happiness point per served home, capped at six extra points. Utility penalties still apply after the normal happiness cap.

The **City Budget** opens from the coin balance or the City menu. After Powering Up, the budget checks each second and collects after 120 seconds of active play. Catalog coin rates are gross revenue per financial cycle. Collected revenue equals gross revenue adjusted by current happiness, rounded to the nearest coin. Maintenance is five coins per factory and ten each per power plant, water tower, or hospital. Net revenue bottoms out at zero. Goods still update every ten seconds, raw production and crafting keep their own queues, and Python practice still pays immediately. Partial progress is saved. Closed tabs do not accrue income.

After Industrial Expansion, open the **City Festival** to unlock a trophy and the placeable Festival Banner in Decorations. The **Trade Desk** offers additional contracts. Cargo is reserved when dispatched and can be returned before delivery if a road or building changes. Under **Settings → City life animation**, choose Full, Reduced, or Off. Journey objectives include an immediate completion option.

### Free building and practice

1. Use **Build** to choose a building and place it on grass.
2. Choose **Python → Next exercise** for a practice question.
3. Connect buildings to roads for full efficiency. Pair homes with parks or stores with factories for a 15% bonus. Expand power and water capacity as demand grows.
4. Claim rewards through the mission tracker. Once the first neighborhood is complete, watch for **City Crisis** alerts and solve rescue challenges.

---

## 🛠️ Tech Stack & Project Structure

- **Vanilla JavaScript (ES6+):** Game state, Python curriculum engine, quests, crises, and isometric canvas renderer.
- **HTML5 Canvas 2D:** Hardware-friendly isometric projection, sprite sheet rendering, terrain, seamless water, roads, and route overlays.
- **CSS3 Custom Properties:** Responsive four-destination dock, categorized Shop drawer, modal themes, and mobile layout rules.
- **Browser Storage & Audio:** `localStorage` persistence and synthesized Web Audio API sound effects.

```text
built-it/
├── assets/                 # IsoCity-adapted sprite sheets, water texture & building sprites
├── ATTRIBUTION.md          # Third-party asset and MIT license attribution (IsoCity)
├── manufacturing.js        # Supply calculations, source guidance and production controls
├── projects.js             # Resident requests, previews and project purchases
├── cityCanvas.js           # Isometric Canvas renderer, Shop logic, Move mode, roads and camera
├── cityHomes.js            # Original townhouse and apartment artwork
├── cityEngine.js           # City progression, utilities, resources, economy heartbeat & HUD sync
├── academy.js              # City practice sessions, topics, funding and rewards
├── challengeCredit.js      # Exercise outcomes and first-attempt credit
├── cityUI.js / cityUI.css  # Dock, tracker, services and inventory
├── cityBudget.js           # Active time, revenue and maintenance
├── cityRoads.js / cityLife.js  # Road graph, coverage and mission journeys
├── livingChapters.js       # Chapters 3–6 and festival progression
├── cityTrade.js            # Orders and reserved cargo
├── index.html              # City HUD shell, Shop drawer & learning/game modals
├── neighborhood.js         # First Neighborhood missions and Bungalow Workshop
├── pythonWorkshop.js       # Shared Python challenge dialog, hints, feedback, and navigation
├── powerChallenges.js      # Powering Up engineering exercises
├── poweringUp.js           # Powering Up assignment, construction, and restoration
├── chapter_test.html       # Browser gameplay suite for story progression and workshops
├── chapter_test.js         # Isolated gameplay fixtures, save tests, and browser assertions
├── README.md               # Project documentation
├── script.js               # Python question bank, quiz flow, Daily Challenge, Crises, Quests & saves
├── style.css               # Daytime canvas UI, base styles for the city, shop and legacy dialogs
└── test_runner.html        # Browser test runner validating CityEngine, districts, economy & saves
```

---

## 🚀 Getting Started (Run Locally)

Use a modern browser and a static HTTP server. The commands below use Python 3 to serve the game locally. There is no package installation or build step.

```bash
# From this working directory, start a local web server
python3 -m http.server 8000
```

Open `http://localhost:8000/` in your browser to play. Autosaves belong to the browser profile and server address, so use the same address and port when returning to your city.

- `http://localhost:8000/test_runner.html` runs the core engine, economy, UI, and saved-state checks. Like the other suites, it loads the real game in an iframe with in-memory storage.
- `http://localhost:8000/chapter_test.html` runs the story and workshop gameplay checks in an isolated test city with in-memory saves.
- `http://localhost:8000/living_test.html` runs the new chapter, budget, route, coverage, contract, and festival checks with isolated saves.
- `http://localhost:8000/balance_test.html` runs isolated permits, construction, utility, notification, and city balance checks.
- `http://localhost:8000/legacy_test.html` checks Mayor’s Legacy saves, achievement and goal progression, and Trophy Room layout at desktop and mobile sizes.
- `http://localhost:8000/reimagined_test.html` checks the returning city, roof selection, road quotes, saved water audits, service recovery, mobile controls, camera, Python Academy, production and navigation.

- `http://localhost:8000/combined_test.html` checks manufacturing, projects, old queue keys, storage failures, delivery accounting, utility overlays, paved junctions and cached sprites.

- `http://localhost:8000/island_test.html` exercises a temporary player store, the opening lesson, all fourteen approvals, manufacturing, the Festival, idle support and progress isolation.

For development, use an isolated browser profile and run all eight suites sequentially. The seven original pages exercise classic rules through the shared fixture loader.

---

## 👤 Author & License

Created by **Abdul Hafeef** ([@abdulhafeef](https://github.com/abdulhafeef)).

Licensed under the **MIT License**. Third-party isometric sprites and rendering adaptations are credited in [ATTRIBUTION.md](ATTRIBUTION.md).

The player journey, balance examples and redesign findings are documented in [GAMEPLAY_AUDIT.md](GAMEPLAY_AUDIT.md).
