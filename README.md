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

**BUILD IT!** turns Python programming practice and technical interview preparation into an interactive, rewarding city-building game. Instead of waiting on passive timers, every Python challenge you solve fuels your metropolis with **CodeCoins**, **Goods**, and **XP**—letting you lay road networks, zone homes, balance Power and Water utilities, complete City Quests, and rescue your city from live engineering crises right in the browser.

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
- **Daytime Floating Island World:** `14×14` isometric grid rendered on HTML5 Canvas over a bright sky-to-meadow backdrop with sculpted cliff cutaways and directional drop shadows.
- **IsoCity-Style Sprites & Terrain:** Pixel-crisp building sprites grounded on tile pads, seamless textured ponds (`water.webp`) with sandy shorelines, and continuous asphalt roads with outer sidewalks, dashed yellow centerlines, and intersection crosswalks.
- **Smooth Editing & Navigation:** Click-and-drag pan, mouse-wheel/pinch zoom (`0.4×`–`2.8×`), collapsible Minimap navigation, **Inspect / Move** relocation with valid/blocked tile previews, and drag-to-paint **Build / Remove Road** tools.

### 🪙 Python-Powered Economy & Progression (`cityEngine.js`)
- **City Resources & Utilities:** Manage **CodeCoins (`🪙`)**, **Goods (`📦`)**, **XP**, **Streaks**, **Population**, **Power (`MW`)**, **Water (`kL`)**, and **Happiness (`%`)**.
- **Road Efficiency & Utility Rules:** Road-connected buildings operate at **`100%`** yield (disconnected tiles drop to **`25%`**), while Power or Water shortages apply a utility penalty until grid capacity is expanded.
- **Passive Income & Synergies:** Every 10-second city tick awards passive Coins/Goods with floating `+🪙` / `+📦` tile popups, plus **`+15%` Adjacency Bonuses** when Homes border Parks or Commerce borders Industry.
- **Level-Based Category Unlocks:** Gain XP to advance City Levels `1–6` and unlock **Houses** (`Small`, `Medium`, `Large`), **Roads**, **Commerce** (*Python Café*), **Services** (*Solar Grid*, *Water Station*), **Industry** (*Data Foundry*), **Education** (*AI Academy*), and **Parks & Nature** (*Pine Grove*, *Botanical Garden*, *Central Tech Park*).

### 🧠 Learning & Practice Modes (`script.js`)
- **Practice Python (`+Coins`):** Launch coding challenges anytime to earn **`+10 XP`** and **`+50 CodeCoins`** per correct answer without hurting your city on mistakes.
- **Daily Challenges & Streaks:** Complete a curated 3-question daily sprint to build your Daily Streak and claim bonus rewards.
- **Mistake Review & Achievements:** Missed questions are saved with explanations for targeted retries, alongside **16 unlockable achievements**, a **Hall of Records**, and an interactive **City Architect Handbook**.
- **Live City Crisis Events:** Milestone emergencies (*Power Grid Overload*, *Syntax Bug Outbreak*, *Traffic Bottleneck*) trigger a 2-question Python Rescue Sprint for **`+200 CodeCoins`** and **`+100 XP`**.

### 🎨 4-Corner Floating HUD & Local Persistence (`index.html`, `style.css`)
- **Uncluttered Corner Layout:** Full-screen `100vw × 100vh` map surrounded by floating corner clusters—Profile Badge & collapsible **City Quest** pill (top-left), Resources & slim **City Health** pill (top-right), **Practice Python** & utility icons (bottom-left), and **Shop**, **Inspect / Move**, and collapsible **Minimap & Zoom** (bottom-right).
- **Categorized 5-Tab Shop & Tile Inspector:** Browse structures by category and click any building on the map to inspect its road access, utility draw, output, and adjacency bonus.
- **Automatic Persistence:** Saves progress automatically to `localStorage` (`BUILD_IT_SAVE`) with backward-compatible state migration and synthesized Web Audio sound effects.

---

## 🎮 How to Play

1. **Enter Your City:** Open `BUILD IT!` and click **Start Game** to load your starter `14×14` island.
2. **Earn CodeCoins & XP:** Click **Practice Python** (bottom-left) and answer coding questions to earn CodeCoins, XP, and streaks.
3. **Build via the Shop:** Open **Shop** (bottom-right), choose a House, Road, Factory, Utility, or Park, and click an open grass tile to place it.
4. **Connect Roads & Balance Utilities:** Connect buildings to roads for `100%` efficiency, pair Houses with Parks (`+15% 🪙`), and build **Solar Grids** / **Water Stations** before Power or Water demand exceeds supply.
5. **Clear Quests & City Crises:** Claim rewards from the **City Quest** tracker (top-left), resolve **`⚠️ CITY CRISIS`** alerts when they appear, and keep leveling up your metropolis.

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
├── README.md               # Project documentation
├── script.js               # Python question bank, quiz flow, Daily Build, Crises, Quests & saves
├── style.css               # Daytime canvas UI, floating HUD pills, Shop drawer & modal styling
└── test_runner.html        # Browser test runner validating CityEngine, districts, economy & saves
```

---

## 🚀 Getting Started (Run Locally)

No package installation or build step is required—serve the folder over any static HTTP server:

```bash
# 1. Clone the repository
git clone https://github.com/abdulhafeef/built-it.git
cd built-it

# 2. Start a local web server
python3 -m http.server 8000
```

Open **`http://localhost:8000`** in your browser to play, or **`http://localhost:8000/test_runner.html`** to run the automated browser tests.

---

## 🗺️ Roadmap (Planned Upgrades)

- [ ] Interactive Python puzzle formats (Fill-in-the-Blank, Parsons Line-Reorder, Bug Hunt, Output Predictor)
- [ ] *SimCity*-style Yellow Hard-Hat building upgrades & interactive Factory production loop
- [ ] City Hall Daily Tax Vault (offline coin collection scaled by Population × Happiness)
- [ ] Expanded Mayor's Assignments & Crisis cooldown balancing
- [ ] Export / Import Save File (`.json`)

---

## 👤 Author & License

Created by **Abdul Hafeef** ([@abdulhafeef](https://github.com/abdulhafeef)).

Licensed under the **MIT License**. Third-party isometric sprites and rendering adaptations are credited in [ATTRIBUTION.md](ATTRIBUTION.md).
