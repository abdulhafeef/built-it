# 🏙️ BUILD IT!

**BUILD IT!** is an interactive isometric city-builder and Python learning game built with vanilla HTML, CSS, and JavaScript. Grow your tech metropolis on a `14×14` isometric island by balancing **CodeCoins (`🪙`)**, **Goods (`📦`)**, and **Power/Water utilities**—while solving **Python coding challenges** to earn XP, unlock new districts, complete City Quests, and rescue your city from live crises.

---

## ✨ Features

### 🎨 Isometric City Canvas & World
* **Daytime Isometric Viewport:** Custom HTML5 Canvas rendering on a `14×14` grid with deterministic grass shading, grounded 3D building footprints, directional cast shadows, and custom sprites (`house_small.webp`, `trees.webp`).
* **Seamless Ponds & Connected Roads:** Adjacent water tiles render with a 3-pass seamless pond fill (no internal tile grid seams), and connected roads automatically join into smooth asphalt lanes with outer sidewalks/curbs, dashed centerlines, and intersection crosswalks.
* **Animated Ambient Popups:** Every 10-second economy tick spawns lightweight floating `+🪙` and `+📦` popups directly above revenue- and goods-producing buildings.

### 🏠 Buildings, Small/Medium/Large Houses & Level Unlocks
* **Three Residential Sizes:** Choose between **Small House** (`50 🪙`, `+10 Pop`, `+5 🪙/10s`, Level 1), **Medium House** (`120 🪙`, `+25 Pop`, `+14 🪙/10s`, Level 1), and **Large House** (`220 🪙`, `+50 Pop`, `+28 🪙/10s`, Level 2) in the Residential build sub-bar.
* **XP-Gated District Categories:** Answer Python challenges to gain XP and unlock new city infrastructure:
  * **Level 1 (`0 XP`):** Residential (Small & Medium Houses) & Roads (`10 🪙` per tile)
  * **Level 2 (`50 XP`):** Commerce (*Python Café* — `120 🪙`, converts `1 📦` → `+25 🪙/10s`) & Large House
  * **Level 3 (`150 XP`):** Services (*Solar Grid* `+60 MW Power`, *Water Station* `+75 kL Water` — `150 🪙` each)
  * **Level 4 (`300 XP`):** Industry (*Data Foundry* — `180 🪙`, produces `+2 📦 Goods/10s`)
  * **Level 5 (`500 XP`):** Education (*AI Academy* — `220 🪙`, grants `+20% Python XP Bonus`)
  * **Level 6 (`750 XP`):** Parks/Landmarks (*Central Tech Park* — `250 🪙`, boosts nearby coin yield & happiness)

### 🧭 Economy, Utilities & Adjacency Synergies
* **10-Second City Income Tick:** Road-connected Residential and Commerce buildings generate **CodeCoins (`🪙`)**, while Industry produces **Goods (`📦`)** consumed by Commerce.
* **Road & Utility Mechanics:** Unconnected buildings operate at `25%` coin yield (`100%` when adjacent to a road), and Power (`MW`) or Water (`kL`) shortages apply a `0.5×` utility penalty until capacity is expanded.
* **Adjacency Synergies (`+15% 🪙`):**
  * **Residential next to Parks/Landmarks:** `+15%` CodeCoin yield (*Park Adjacency*).
  * **Commerce next to Industry:** `+15%` CodeCoin yield (*Industry Supply*).
  * Inspect any placed structure in the **Contextual Building Inspector** to view road status, utility demand, output rates, and active adjacency bonuses.

### 🛠️ Interactive City Editing
* **Inspect & Move / Relocate:** Select any placed building to open its inspector card and click **📍 Move** to preview valid (green) vs. blocked (red) tiles and relocate it anywhere on valid grass terrain without losing its identity.
* **Continuous Road Build & Removal:** Switch between **Build Road** and **Remove Road** in the Roads sub-bar and click or drag across tiles to lay or clear road networks smoothly.

### 📜 Active City Quests & Live Crisis Events
* **Collapsible City Quest Card:** Track the 5-step sequential quest chain directly in the top-left HUD (*Road Planner* → *Growing Neighborhood* → *Python Apprentice* → *Open for Business* → *Powering Up*) with live progress bars and claimable CodeCoin + XP rewards.
* **Live City Crises:** City milestones and ongoing growth can trigger emergency events (**Power Grid Overload**, **Syntax Bug Outbreak**, or **Traffic Bottleneck**). Clicking **`⚠️ CITY CRISIS`** in the Top HUD launches a 2-question Python Rescue Sprint that stabilizes the city and awards **`+200 CodeCoins`** and **`+100 XP`**.

### 🐍 Python Learning Modes & Persistence
* **Multiple Practice Flows:** Earn CodeCoins and XP anytime via **Practice Python (+Coins)**, take on the 3-question **Daily Challenge** (with daily streak tracking), or revisit missed concepts with interactive retries in **Mistake Review**.
* **Progress & Trophies:** Tracks **16 unlockable achievements**, personal records, synthesized Web Audio sound effects (with HUD toggle), and automatic `localStorage` saving (`BUILD_IT_SAVE`) with backward-compatible state migration.

---

## 🎮 Controls & Shortcuts

| Action | Control |
| :--- | :--- |
| **Inspect / Place / Move Tile** | Left-click a grid tile |
| **Pan Camera** | Click and drag on empty terrain (or touch drag on mobile) |
| **Zoom In / Out** | Mouse wheel, pinch gesture, or top-right `＋` / `－` camera buttons (`0.4×`–`2.8×`) |
| **Recenter / Overview** | Top-right `🎯` / `🌐` buttons, or press `Space` to recenter |
| **Build / Remove Roads Continuously** | Select **Roads**, choose **Build** or **Remove**, and click-drag across tiles |
| **Cancel Move / Deselect Tool** | Press `Escape`, right-click during Move mode, or click **Cancel Move** / `✕` |

---

## 🚀 Getting Started

1. Clone the repository:
   ```bash
   git clone https://github.com/abdulhafeef/built-it.git
   cd built-it
   ```
2. Start any static local server (recommended so sprites and browser APIs load cleanly):
   ```bash
   python3 -m http.server 8000
   ```
3. Open `http://localhost:8000` in a modern desktop or mobile browser. *(You can also open `index.html` directly for quick local preview.)*

---

## 🛠️ Tech Stack

* **HTML5** — Semantic HUD, modals, and `<canvas>` isometric viewport
* **CSS3** — Daytime glassmorphic HUD, responsive toolbar/inspector, and CSS variables (`:root`)
* **Vanilla JavaScript (ES6+)** — Canvas renderer, economy/utility simulation, quest/crisis systems, and Python challenge engine with zero external frameworks or build tools

---

## 📂 Project Structure

```text
built-it/
├── assets/
│   └── buildings/
│       ├── house_small.webp    # Small house isometric sprite
│       └── trees.webp          # Park / foliage sprite asset
├── cityCanvas.js               # 14x14 isometric renderer, seamless roads/ponds, move & road tools, adjacency bonuses & popups
├── cityEngine.js               # Core CityEngine state, 10s economy tick, XP levels, utility capacity & HUD sync
├── script.js                   # Python question banks, Practice/Daily/Mistake Review, CityQuestManager, CityCrisisManager & save persistence
├── index.html                  # Main game entry point, Top HUD, Quest card, Bottom Build Dock & challenge modals
├── style.css                   # Daytime UI design system, responsive HUD, toolbar, inspector & modal styling
├── test_runner.html            # Standalone browser test page
├── ATTRIBUTION.md              # Third-party IsoCity MIT License attribution
└── README.md                   # Project documentation
```

---

## 📄 Attribution

Portions of the isometric projection math, road rendering, and visual assets are adapted from **IsoCity** by Alex Milich (`amilich`) under the MIT License. See [ATTRIBUTION.md](ATTRIBUTION.md) for full license details.

