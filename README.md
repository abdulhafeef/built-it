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

## 📖 Overview

**BUILD IT!** turns Python programming practice and technical interview preparation into an interactive, rewarding city-building game. Instead of waiting on passive timers, Python challenges fuel your metropolis with construction plans, **CodeCoins**, materials, and **XP**—letting you lay road networks, zone homes, balance Power and Water utilities, complete City Quests, and rescue your city from live engineering crises right in the browser.

---

## 📸 Screenshots

> _Preview screenshots will be added in `docs/`._

<!-- Uncomment once screenshots are added to docs/
| Isometric City Overview | Construction Shop & Inspector | Python Challenge Modal |
| :---: | :---: | :---: |
| ![City Overview](docs/city-overview.png) | ![Construction Shop](docs/construction-shop.png) | ![Python Challenge](docs/python-challenge.png) |
-->

---

## ✨ Current Features

### 🗺️ Isometric City Canvas (`cityCanvas.js`)
- **Daytime Floating Island World:** `24×24` isometric grid rendered on HTML5 Canvas over a bright sky-to-meadow backdrop with sculpted cliff cutaways and directional drop shadows.
- **IsoCity-Style Sprites & Terrain:** Pixel-crisp building sprites grounded on tile pads, seamless textured ponds (`water.webp`) with sandy shorelines, and continuous asphalt roads with outer sidewalks, dashed yellow centerlines, and intersection crosswalks.
- **Smooth Editing & Navigation:** Click-and-drag pan, mouse-wheel/pinch zoom (`0.4×`–`2.8×`), collapsible Minimap navigation, **Inspect / Move** relocation with valid/blocked tile previews, and drag-to-paint **Build / Remove Road** tools.

### 🪙 Python-Powered Economy & Progression (`cityEngine.js`)
- **City Resources & Utilities:** Manage **CodeCoins (`🪙`)**, **Goods (`📦`)**, **XP**, **Streaks**, **Population**, **Power (`MW`)**, **Water (`kL`)**, and **Happiness (`%`)**.
- **Road Efficiency & Utility Rules:** Road-connected buildings operate at **`100%`** yield (disconnected tiles drop to **`25%`**), while Power or Water shortages apply a utility penalty until grid capacity is expanded.
- **Passive Income & Synergies:** Every 10-second city tick awards passive Coins/Goods with floating `+🪙` / `+📦` tile popups, plus **`+15%` Adjacency Bonuses** when Homes border Parks or Commerce borders Industry.
- **Level-Based Category Unlocks:** Gain XP to advance City Levels and unlock **Houses** (`Small`, `Medium`, `Large`), **Roads**, **Commerce** (*Python Café*), **Services** (*Solar Grid*, *Water Station*), **Industry** (*Data Foundry*), **Education** (*AI Academy*), and **Parks & Nature** (*Pine Grove*, *Botanical Garden*, *Central Tech Park*).

### 🧠 Learning & Practice Modes (`script.js`)
- **Practice Python (`+Coins`):** Launch coding challenges anytime to earn **`+10 XP`** and **`+50 CodeCoins`** per correct answer without hurting your city on mistakes.
- **Daily Challenges & Streaks:** Complete a curated 3-question daily sprint to build your Daily Streak and claim bonus rewards.
- **Mistake Review & Achievements:** Missed questions are saved with explanations for targeted retries, alongside a **Trophy Room**, a **Hall of Records**, and an interactive **City Architect Handbook**.
- **Live City Crisis Events:** Standalone crises trigger a two-question Python rescue for a base reward of **200 CodeCoins and 100 XP**. During Powering Up, grid overloads go through the chapter instead of paying a separate rescue reward. Traffic and syntax crises still run independently.

### 🎨 4-Corner Floating HUD & Local Persistence (`index.html`, `style.css`)
- **Uncluttered Corner Layout:** Full-screen `100vw × 100vh` map surrounded by floating corner clusters—Profile Badge & collapsible **Assignment** pill (top-left), Resources & slim **City Health** pill (top-right), **Practice Python** & utility icons (bottom-left), and **Shop**, **Inspect / Move**, and collapsible **Minimap & Zoom** (bottom-right).
- **Categorized 5-Tab Shop & Tile Inspector:** Browse structures by category and click any building on the map to inspect its road access, utility draw, output, and adjacency bonus.
- **Automatic Persistence:** Saves progress automatically to `localStorage` (`BUILD_IT_SAVE`) with backward-compatible state migration and synthesized Web Audio sound effects.

---

## 🎮 How to Play

### First Neighborhood

Open the game and choose **Solve the budget** in the top-left Assignment panel. Predict the output of three short Python snippets as you grow the neighborhood. Wrong answers give hints and cost nothing. The puzzles check your prediction locally without executing code.

1. **Welcome, Mayor!** Earn a one-time construction grant. Place two cottages on gold plots next to roads and claim the reward.
2. **The first shift** gives the new residents jobs. Place a Small Factory and trace the loop to collect wood.
3. **The first order** takes you to the Building Supplies Store. Craft planks, collect the batch and verify the order. Claim the funds for the next assignment.

Use the **Assignment** button to reopen a collapsed mission. Progress and active orders save in the current browser. Cities that already claimed Road Planner continue with their existing assignments.

### Bungalow Workshop

Claim **The first order** to open the Bungalow Workshop in **Assignment**. Work through multiple choice, bug finding, code rearrangement, and a typed output prediction. The exercises cover the bungalow budget, inspection, delivery, and roofing. Each first completion earns **10 XP**, for **40 XP** total. Hints and explanations are built in.

Once the plans are ready, choose **Place Bungalow** and click a gold roadside tile. Claim the **Growing Neighborhood** reward after building. Revisit the exercises under **Workshop Practice**. Replaying completed exercises awards no extra XP.

### Chapter 2 · Powering Up

After **Growing Neighborhood**, finish **Python Apprentice** and **Open for Business** to reach the City Engineer. The Assignment panel shows live electricity demand, available capacity, and the current shortage or surplus. Diagnose a saved grid reading, fix the controller's shortage condition, and rearrange a loop that totals the output of three generators. A city with spare capacity gets a maintenance exercise.

Approved plans show the projected grid capacity. A Power Plant unlocks at City Level 3, costs **150 CodeCoins**, and adds **60 MW** at its first tier. Choose **Place Power Plant** and click an open gold tile beside a road. Cancelling or choosing an invalid tile costs nothing. A city with an existing plant that already meets demand can use it for certification.

The assignment becomes claimable once the plans are approved, the city has a power plant, and available capacity meets demand. A restored grid shows before-and-after readings and a thank-you from residents. Claim **300 CodeCoins and 100 XP** once. Workshop answers and replays do not pay additional chapter XP.

### Mayor's Legacy

Open **Trophy Room** from the city HUD to browse story, city, Python, and crisis trophies. Filter by category or unlock status to see requirements and live progress. Existing saves earn trophies when their saved buildings, completed assignments, workshop results, population, or crisis records establish eligibility.

After the current story, use **Assignment** to pin a **Mayor's Goal**. Grow to 75 residents, place three decorations, or keep both utilities within capacity at 75 residents. You can freely switch goals, and each completed goal earns a cosmetic citation.

### Construction and city balance

The shop lists each building's cost and effects. Point at a plot during placement to compare the city's population, utilities, income, and happiness. A purchase that would create or worsen a shortage asks for confirmation before charging coins. Enable **Keep Building** for repeated placement. Duplexes, City Apartments, and Grand Apartment Towers each need a one-time Python permit. Existing owners receive the corresponding permit automatically.

Each utility shortage subtracts 12 points from normal happiness after the 100% cap, with a 25% minimum. The utility alert opens the Community shop. Scripted city crises appear separately by name.

### The Living City

Open **Chapter Map** for chapter requirements, concepts, and rewards. Saves that claimed Powering Up start **Water for Everyone** without replaying earlier assignments. Mayor’s Goals can still be opened separately from the city controls.

| Chapter | Assignment | Python |
| --- | --- | --- |
| 3 · Water for Everyone | Audit live water use, diagnose a shortage or spare capacity, and verify both utilities. Existing service buildings and upgrades count. | Lists, `sum()`, subtraction, and comparisons |
| 4 · Streets in Motion | Inspect connected buildings, repair a signal, then choose a real delivery route and test it. | Loop debugging, conditions, and breadth-first search |
| 5 · A Healthy Community | Inspect residents’ requests and connect a hospital to nearby homes. The coverage overlay distinguishes served homes and homes that need a shorter road route. A one-home pilot is available for unusual layouts. | Functions, return values, and boundary comparisons |
| 6 · Industrial Expansion | Accept a supplies contract, produce and craft its items, then reserve and deliver the goods on connected roads. | Dictionaries, inventory checks, and loop ordering |

A hospital serves homes up to eight road steps from an entrance. Coverage adds one normal happiness point per served home, capped at six extra points. Utility penalties still apply after the normal happiness cap.

The **City Budget** opens from the income badge. After Powering Up, collections occur on the existing production heartbeat after 120 seconds of active play. Catalog coin rates are gross revenue per financial cycle. Collected revenue equals gross revenue adjusted by current happiness, rounded to the nearest coin. Maintenance is five coins per factory and ten each per power plant, water tower, or hospital. Net revenue bottoms out at zero. Goods still update every ten seconds, raw production and crafting keep their own queues, and Python practice still pays immediately. Partial progress is saved. Closed tabs do not accrue income.

After Industrial Expansion, open the **City Festival** to unlock a trophy and the placeable Festival Banner in Decorations. The **Trade Desk** offers additional contracts. Cargo is reserved when dispatched and can be returned before delivery if a road or building changes. Under **Settings → City life animation**, choose Full, Reduced, or Off. Journey objectives include an immediate completion option.

### Free building and practice

1. Use **Build** to choose a building and place it on grass.
2. Choose **Practice Python** to earn CodeCoins and XP at any time.
3. Connect buildings to roads for full efficiency. Pair homes with parks or stores with factories for a 15% bonus. Expand power and water capacity as demand grows.
4. Claim rewards through **Assignment**. Once the first neighborhood is complete, watch for **City Crisis** alerts and solve rescue challenges.

---

## 🛠️ Tech Stack & Project Structure

- **Vanilla JavaScript (ES6+):** Game state, Python curriculum engine, quests, crises, and isometric canvas renderer.
- **HTML5 Canvas 2D:** Hardware-friendly isometric projection, sprite sheet rendering, terrain, seamless water, roads, and minimap.
- **CSS3 Custom Properties:** Responsive 4-corner floating HUD, categorized Shop drawer, modal themes, and mobile layout rules.
- **Browser Storage & Audio:** `localStorage` persistence and synthesized Web Audio API sound effects.

```text
built-it/
├── assets/                 # IsoCity-adapted sprite sheets, water texture & building sprites
├── ATTRIBUTION.md          # Third-party asset and MIT license attribution (IsoCity)
├── cityCanvas.js           # Isometric Canvas renderer, Shop logic, Move mode, Roads & MiniMap
├── cityEngine.js           # City progression, utilities, resources, 10s economy tick & HUD sync
├── index.html              # 4-corner HUD shell, Shop drawer & learning/game modals
├── neighborhood.js         # First Neighborhood missions and Bungalow Workshop
├── pythonWorkshop.js       # Shared Python challenge dialog, hints, feedback, and navigation
├── powerChallenges.js      # Powering Up engineering exercises
├── poweringUp.js           # Powering Up assignment, construction, and restoration
├── chapter_test.html       # Browser gameplay suite for story progression and workshops
├── chapter_test.js         # Isolated gameplay fixtures, save tests, and browser assertions
├── README.md               # Project documentation
├── script.js               # Python question bank, quiz flow, Daily Build, Crises, Quests & saves
├── style.css               # Daytime canvas UI, floating HUD pills, Shop drawer & modal styling
└── test_runner.html        # Browser test runner validating CityEngine, districts, economy & saves
```

---

## 🚀 Getting Started (Run Locally)

Use a modern browser and a static HTTP server. The commands below use Python 3 to serve the game locally. There is no package installation or build step.

```bash
# Clone the development branch
git clone --branch gameplay-redesign https://github.com/abdulhafeef/built-it.git
cd built-it

# Start a local web server
python3 -m http.server 8000
```

Open `http://localhost:8000/` in your browser to play. Autosaves belong to the browser profile and server address, so use the same address and port when returning to your city.

- `http://localhost:8000/test_runner.html` runs the core engine, economy, UI, and saved-state checks. Use a separate browser profile if you already play at this address, since this suite writes to the game's local save slot.
- `http://localhost:8000/chapter_test.html` runs the story and workshop gameplay checks in an isolated test city with in-memory saves.
- `http://localhost:8000/living_test.html` runs the new chapter, budget, route, coverage, contract, and festival checks with isolated saves.
- `http://localhost:8000/balance_test.html` runs isolated permits, construction, utility, notification, and city balance checks.
- `http://localhost:8000/legacy_test.html` checks Mayor’s Legacy saves, achievement and goal progression, and Trophy Room layout at desktop and mobile sizes.

---

## 🗺️ Roadmap (Planned Upgrades)

- [ ] Add more Python puzzle formats, including fill-in-the-blank
- [ ] *SimCity*-style Yellow Hard-Hat building upgrades & interactive Factory production loop
- [ ] City Hall Daily Tax Vault (offline coin collection scaled by Population × Happiness)
- [ ] Expanded Mayor's Assignments & Crisis cooldown balancing
- [ ] Export / Import Save File (`.json`)

---

## 👤 Author & License

Created by **Abdul Hafeef** ([@abdulhafeef](https://github.com/abdulhafeef)).

Licensed under the **MIT License**. Third-party isometric sprites and rendering adaptations are credited in [ATTRIBUTION.md](ATTRIBUTION.md).
