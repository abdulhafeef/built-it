/**
 * BUILD IT! — CityCanvas
 * IsoCity-Style HTML5 Canvas Isometric City Viewport Engine
 * 
 * Adapted from IsoCity (MIT License, Copyright (c) 2025 amilich)
 * See ATTRIBUTION.md for full license information.
 */

(function (window) {
    "use strict";

    // ========================================================================
    // 1. ISOMETRIC CONSTANTS & PROJECTION (from IsoCity)
    // ========================================================================
    const TILE_WIDTH = 64;
    const HEIGHT_RATIO = 0.60;
    const TILE_HEIGHT = TILE_WIDTH * HEIGHT_RATIO; // 38.4
    const GRID_SIZE = 14;

    const MIN_ZOOM = 0.4;
    const MAX_ZOOM = 2.8;
    const DEFAULT_ZOOM = 1.25;

    // Road colors (Clean daytime asphalt, concrete sidewalks, crisp markings)
    const ROAD_COLORS = {
        ASPHALT: "#475569",
        ASPHALT_DARK: "#334155",
        ASPHALT_LIGHT: "#64748b",
        LANE_MARKING: "rgba(248, 250, 252, 0.82)",
        CENTER_LINE: "#fbbf24",
        SIDEWALK: "#d6dee8",
        SIDEWALK_HIGHLIGHT: "#eef2f6",
        CURB_LIGHT: "#94a3b8",
        CURB_DARK: "#64748b"
    };

    // Lush daytime grass palette
    const GRASS_SHADES = [
        "#63ad4b",
        "#5da646",
        "#68b250",
        "#59a043",
        "#60a948"
    ];

    // Fast deterministic per-tile hash in [0, 1)
    function tileHash(x, y) {
        let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
    }

    // ========================================================================
    // 2. COORDINATE TRANSFORMATIONS (from IsoCity utils.ts)
    // ========================================================================
    function gridToScreen(x, y, offsetX = 0, offsetY = 0) {
        const screenX = (x - y) * (TILE_WIDTH / 2) + offsetX;
        const screenY = (x + y) * (TILE_HEIGHT / 2) + offsetY;
        return { screenX, screenY };
    }

    function screenToGrid(screenX, screenY, offsetX = 0, offsetY = 0) {
        const adjustedX = screenX - offsetX - TILE_WIDTH / 2;
        const adjustedY = screenY - offsetY - TILE_HEIGHT / 2;
        const gridX = (adjustedX / (TILE_WIDTH / 2) + adjustedY / (TILE_HEIGHT / 2)) / 2;
        const gridY = (adjustedY / (TILE_HEIGHT / 2) - adjustedX / (TILE_WIDTH / 2)) / 2;
        return { gridX: Math.round(gridX), gridY: Math.round(gridY) };
    }

    // Map local tile UV coordinates (u, v in [0, 1]) to isometric screen coordinates
    function tileUV(screenX, screenY, u, v, offsetY = 0) {
        return {
            x: screenX + TILE_WIDTH * 0.5 + (u - v) * (TILE_WIDTH * 0.5),
            y: screenY + offsetY + (u + v) * (TILE_HEIGHT * 0.5)
        };
    }

    // Fill a parallelogram in local tile UV space [u0, u1] x [v0, v1]
    function fillTileRect(ctx, screenX, screenY, u0, v0, u1, v1, fillStyle, offsetY = 0) {
        const p0 = tileUV(screenX, screenY, u0, v0, offsetY);
        const p1 = tileUV(screenX, screenY, u1, v0, offsetY);
        const p2 = tileUV(screenX, screenY, u1, v1, offsetY);
        const p3 = tileUV(screenX, screenY, u0, v1, offsetY);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.closePath();
        if (fillStyle) ctx.fillStyle = fillStyle;
        ctx.fill();
    }

    // Trace an isometric diamond path for a tile with optional inset in px
    function traceTileDiamond(ctx, screenX, screenY, inset = 0) {
        const w = TILE_WIDTH;
        const h = TILE_HEIGHT;
        const insetY = inset * HEIGHT_RATIO;
        ctx.beginPath();
        ctx.moveTo(screenX + w / 2, screenY + insetY);
        ctx.lineTo(screenX + w - inset, screenY + h / 2);
        ctx.lineTo(screenX + w / 2, screenY + h - insetY);
        ctx.lineTo(screenX + inset, screenY + h / 2);
        ctx.closePath();
    }

    // ========================================================================
    // 3. ASSET LOADER
    // ========================================================================
    const images = {};
    const assetSources = {
        house_small: "assets/buildings/house_small.webp",
        trees: "assets/buildings/trees.webp"
    };

    let assetsLoaded = false;
    let pendingRender = false;

    function loadAssets(onReady) {
        let loadedCount = 0;
        const total = Object.keys(assetSources).length;

        Object.entries(assetSources).forEach(([key, src]) => {
            const img = new Image();
            img.onload = () => {
                images[key] = img;
                loadedCount++;
                if (loadedCount >= total) {
                    assetsLoaded = true;
                    if (onReady) onReady();
                }
            };
            img.onerror = () => {
                console.warn(`CityCanvas: Asset ${src} failed to load, will use procedural fallback.`);
                loadedCount++;
                if (loadedCount >= total) {
                    assetsLoaded = true;
                    if (onReady) onReady();
                }
            };
            img.src = src;
        });
    }

    // ========================================================================
    // 3B. BUILDING CATALOG & ECONOMY METADATA (PHASE 2A)
    // ========================================================================
    const ROAD_BUILD_COST = 10;

    const CITY_CATEGORIES = {
        residential: { id: "residential", label: "Residential", unlockLevel: 1, defaultVariant: "house_small", variants: ["house_small", "house_medium", "house_large"] },
        roads:       { id: "roads",       label: "Roads",       unlockLevel: 1, defaultVariant: "road_segment", variants: ["road_segment"] },
        commerce:    { id: "commerce",    label: "Commerce",    unlockLevel: 2, defaultVariant: "commerce_cafe", variants: ["commerce_cafe"] },
        services:    { id: "services",    label: "Services",    unlockLevel: 3, defaultVariant: "service_solar", variants: ["service_solar", "service_water"] },
        industry:    { id: "industry",    label: "Industry",    unlockLevel: 4, defaultVariant: "industry_foundry", variants: ["industry_foundry"] },
        education:   { id: "education",   label: "Education",   unlockLevel: 5, defaultVariant: "education_academy", variants: ["education_academy"] },
        parks:       { id: "parks",       label: "Parks/Landmarks", unlockLevel: 6, defaultVariant: "park_tech", variants: ["park_tech"] }
    };

    const BUILDING_CATALOG = {
        house_small: {
            id: "house_small",
            toolId: "residential",
            category: "Residential",
            name: "Small House",
            subtitle: "Cottage",
            icon: "🏠",
            unlockLevel: 1,
            cost: 50,
            powerDemand: [10],
            waterDemand: [10],
            popByTier: [10],
            coinsByTier: [5],
            shortEffect: "+10 Pop • +5 🪙/10s",
            zoning: "Urban Residential"
        },
        house_medium: {
            id: "house_medium",
            toolId: "residential",
            category: "Residential",
            name: "Medium House",
            subtitle: "Townhouse",
            icon: "🏡",
            unlockLevel: 1,
            cost: 120,
            powerDemand: [16],
            waterDemand: [14],
            popByTier: [25],
            coinsByTier: [14],
            shortEffect: "+25 Pop • +14 🪙/10s",
            zoning: "Urban Residential"
        },
        house_large: {
            id: "house_large",
            toolId: "residential",
            category: "Residential",
            name: "Large House",
            subtitle: "Villa",
            icon: "🏘️",
            unlockLevel: 2,
            cost: 220,
            powerDemand: [24],
            waterDemand: [22],
            popByTier: [50],
            coinsByTier: [28],
            shortEffect: "+50 Pop • +28 🪙/10s",
            zoning: "Estate Residential"
        },
        commerce_cafe: {
            id: "commerce_cafe",
            toolId: "commerce",
            category: "Commerce",
            name: "Python Café",
            tierNames: ["Python Café", "Code Roastery", "Tech Bistro Hub"],
            icon: "☕",
            unlockLevel: 2,
            cost: 120,
            upgradeCosts: [140, 220],
            powerDemand: [15, 20, 25],
            waterDemand: [10, 14, 18],
            goodsConsumed: [1, 1, 2],
            coinsPerGoods: [25, 40, 65],
            baseCoinsByTier: [6, 10, 15],
            shortEffect: "1 📦 ➔ +25 🪙/10s",
            zoning: "Commercial District"
        },
        service_solar: {
            id: "service_solar",
            toolId: "services",
            category: "Services",
            name: "Solar Grid",
            tierNames: ["Solar Grid", "Solar Array II", "Fusion Microgrid"],
            icon: "☀️",
            unlockLevel: 3,
            cost: 150,
            upgradeCosts: [180, 270],
            powerOutput: [60, 100, 150],
            waterDemand: [5, 5, 5],
            shortEffect: "+60 MW Power ⚡",
            zoning: "Clean Energy Utility"
        },
        service_water: {
            id: "service_water",
            toolId: "services",
            category: "Services",
            name: "Water Station",
            tierNames: ["Water Station", "Hydro Filter Plant", "Aquifer Spire"],
            icon: "💧",
            unlockLevel: 3,
            cost: 150,
            upgradeCosts: [180, 270],
            waterOutput: [75, 120, 180],
            powerDemand: [5, 5, 5],
            shortEffect: "+75 kL Water 💧",
            zoning: "Municipal Waterworks"
        },
        industry_foundry: {
            id: "industry_foundry",
            toolId: "industry",
            category: "Industry",
            name: "Data Foundry",
            tierNames: ["Data Foundry", "Automated Mill", "Quantum Fab"],
            icon: "🏭",
            unlockLevel: 4,
            cost: 180,
            upgradeCosts: [220, 320],
            powerDemand: [25, 32, 40],
            waterDemand: [20, 26, 32],
            goodsByTier: [2, 4, 6],
            shortEffect: "Produces +2 Goods 📦/10s",
            zoning: "Industrial Production"
        },
        education_academy: {
            id: "education_academy",
            toolId: "education",
            category: "Education",
            name: "AI Academy",
            tierNames: ["AI Academy", "Neural Institute", "Turing Campus"],
            icon: "🎓",
            unlockLevel: 5,
            cost: 220,
            upgradeCosts: [260, 380],
            powerDemand: [15, 20, 25],
            waterDemand: [10, 12, 15],
            xpBonusPctByTier: [20, 35, 50],
            coinsByTier: [4, 7, 12],
            shortEffect: "+20% Python XP Bonus ⭐",
            zoning: "Higher Education"
        },
        park_tech: {
            id: "park_tech",
            toolId: "parks",
            category: "Parks/Landmarks",
            name: "Central Tech Park",
            tierNames: ["Central Tech Park", "Botanical Plaza", "Grand Civic Oasis"],
            icon: "🌳",
            unlockLevel: 6,
            cost: 250,
            upgradeCosts: [300, 450],
            powerDemand: [5, 8, 10],
            waterDemand: [10, 14, 18],
            coinBoostPctByTier: [25, 40, 60],
            happinessByTier: [12, 20, 30],
            coinsByTier: [4, 8, 14],
            shortEffect: "+25% Nearby Coin Yield & Happiness",
            zoning: "Civic Landmark"
        }
    };

    const CATEGORY_TO_VARIANT = {
        residential: "house_small",
        commerce: "commerce_cafe",
        services: "service_solar",
        industry: "industry_foundry",
        education: "education_academy",
        parks: "park_tech"
    };

    function resolveBuildingSpec(building) {
        if (!building) return BUILDING_CATALOG.house_small;
        const vid = building.variantId || CATEGORY_TO_VARIANT[building.type] || building.type || "house_small";
        return BUILDING_CATALOG[vid] || BUILDING_CATALOG.house_small;
    }

    function drawIsoBox(ctx, cx, baseY, wHalf, dHalf, height, leftColor, rightColor, roofColor, strokeColor) {
        // Left face
        ctx.fillStyle = leftColor;
        ctx.beginPath();
        ctx.moveTo(cx - wHalf, baseY);
        ctx.lineTo(cx, baseY + dHalf);
        ctx.lineTo(cx, baseY + dHalf - height);
        ctx.lineTo(cx - wHalf, baseY - height);
        ctx.closePath();
        ctx.fill();

        // Right face
        ctx.fillStyle = rightColor;
        ctx.beginPath();
        ctx.moveTo(cx, baseY + dHalf);
        ctx.lineTo(cx + wHalf, baseY);
        ctx.lineTo(cx + wHalf, baseY - height);
        ctx.lineTo(cx, baseY + dHalf - height);
        ctx.closePath();
        ctx.fill();

        // Roof
        ctx.fillStyle = roofColor;
        ctx.beginPath();
        ctx.moveTo(cx, baseY - dHalf - height);
        ctx.lineTo(cx + wHalf, baseY - height);
        ctx.lineTo(cx, baseY + dHalf - height);
        ctx.lineTo(cx - wHalf, baseY - height);
        ctx.closePath();
        ctx.fill();

        if (strokeColor) {
            ctx.strokeStyle = strokeColor;
            ctx.lineWidth = 0.7;
            ctx.stroke();
        }
    }

    // ========================================================================
    // 4. MAIN CITY CANVAS ENGINE
    // ========================================================================
    const CityCanvas = {
        CATALOG: BUILDING_CATALOG,
        CATEGORIES: CITY_CATEGORIES,
        ROAD_BUILD_COST: ROAD_BUILD_COST,
        container: null,
        canvas: null,
        ctx: null,
        inspectorEl: null,
        dpr: 1,

        gridSize: GRID_SIZE,
        grid: [],
        _pendingState: null,

        camera: {
            x: 0,
            y: 0,
            zoom: DEFAULT_ZOOM
        },

        // Interaction state
        selectedTool: "select", // "select" | "road" | "residential" | "commerce" | "services" | "industry" | "education" | "parks" | "move"
        roadSubMode: "build",   // "build" | "remove"
        selectedResidentialVariant: "house_small", // "house_small" | "house_medium" | "house_large"
        selectedServiceVariant: "service_solar",   // "service_solar" | "service_water"
        movingBuilding: null,   // { building, fromX, fromY } | null
        hoveredTile: null,
        selectedTile: null,
        selectedBuilding: null,

        // Mouse drag / pan state
        isPointerDown: false,
        isPanning: false,
        hasPanned: false,
        panStartPointer: { x: 0, y: 0 },
        panStartCamera: { x: 0, y: 0 },

        // Road placement drag state
        isRoadDragging: false,
        placedRoadTilesInDrag: new Set(),

        // Touch state
        initialPinchDistance: null,
        initialZoom: DEFAULT_ZOOM,
        lastTouchCenter: null,

        // Lightweight floating income popups (1.2s drift + fade)
        floatingPopups: [],
        popupAnimFrameId: null,

        // --------------------------------------------------------------------
        // Initialization
        // --------------------------------------------------------------------
        init(containerId = "city-viewport") {
            this.container = document.getElementById(containerId);
            if (!this.container) {
                console.warn(`CityCanvas: Container #${containerId} not found.`);
                return;
            }

            // Find or create canvas
            let existingCanvas = document.getElementById("city-canvas");
            if (!existingCanvas) {
                this.canvas = document.createElement("canvas");
                this.canvas.id = "city-canvas";
                this.canvas.className = "city-canvas";
                this.canvas.tabIndex = 0;
                this.container.insertBefore(this.canvas, this.container.firstChild);
            } else {
                this.canvas = existingCanvas;
            }

            this.ctx = this.canvas.getContext("2d");

            // Setup inspector element
            this.setupInspector();

            // Initialize grid (or apply pending saved state if loaded before init)
            this.initGrid();
            if (this._pendingState) {
                const pending = this._pendingState;
                this._pendingState = null;
                this.loadState(pending);
            }

            // Load assets
            loadAssets(() => {
                this.render();
            });

            // Setup dimensions & camera
            this.resize();
            this.recenter();

            // Event bindings
            this.bindEvents();

            // Setup floating build toolbar & level locks
            this.setupBuildToolbar();
            this.refreshBuildDock();

            // Initial render
            this.render();

            // Test hook for automated verification
            try {
                const urlParams = new URLSearchParams(window.location.search);
                const testAction = urlParams.get("testAction");
                if (testAction === "inspect_house") {
                    this.handleTileClick(5, 6);
                } else if (testAction === "place_roads") {
                    this.setTool("road");
                    this.placeRoadAt(5, 7);
                    this.placeRoadAt(5, 8);
                    this.placeRoadAt(4, 7);
                    this.placeRoadAt(3, 7);
                } else if (testAction === "place_house") {
                    this.setTool("residential");
                    this.placeResidentialAt(7, 6);
                    this.setTool("select");
                    this.handleTileClick(7, 6);
                }
            } catch (e) {}
        },

        // --------------------------------------------------------------------
        // Grid Initialization (Compact 14x14 Starter City)
        // --------------------------------------------------------------------
        initGrid() {
            this.grid = [];
            for (let y = 0; y < this.gridSize; y++) {
                const row = [];
                for (let x = 0; x < this.gridSize; x++) {
                    row.push({
                        x,
                        y,
                        type: "grass",
                        building: null,
                        elevation: 0
                    });
                }
                this.grid.push(row);
            }

            // Natural details: small tranquil pond
            const pondTiles = [
                { x: 1, y: 10 }, { x: 1, y: 11 }, { x: 2, y: 11 }, { x: 2, y: 10 }
            ];
            pondTiles.forEach(p => {
                if (this.isValidTile(p.x, p.y)) {
                    this.grid[p.y][p.x].type = "water";
                }
            });

            // Natural details: small groves of trees
            const treeTiles = [
                { x: 2, y: 2 }, { x: 3, y: 2 }, { x: 2, y: 3 },
                { x: 11, y: 2 }, { x: 10, y: 3 },
                { x: 11, y: 10 }, { x: 11, y: 11 }, { x: 10, y: 11 },
                { x: 3, y: 11 }
            ];
            treeTiles.forEach(t => {
                if (this.isValidTile(t.x, t.y)) {
                    this.grid[t.y][t.x].type = "tree";
                }
            });

            // Starter road corridor
            // Horizontal street: (5,5) to (8,5)
            for (let x = 5; x <= 8; x++) {
                this.grid[5][x].type = "road";
            }
            // Vertical avenue connecting: (6,5) to (6,8)
            for (let y = 5; y <= 8; y++) {
                this.grid[y][6].type = "road";
            }

            // One starter residential house (house_small.webp) placed by the road
            this.grid[6][5].type = "residential";
            this.grid[6][5].building = {
                id: "house_starter_1",
                type: "house_small",
                variantId: "house_small",
                toolId: "residential",
                name: "Cottage",
                category: "Residential",
                tier: 1,
                level: 1,
                status: "Active",
                x: 5,
                y: 6
            };
        },

        isValidTile(x, y) {
            return x >= 0 && x < this.gridSize && y >= 0 && y < this.gridSize;
        },

        hasRoad(x, y) {
            return this.isValidTile(x, y) && this.grid[y][x].type === "road";
        },

        hasWater(x, y) {
            return this.isValidTile(x, y) && this.grid[y][x].type === "water";
        },

        isBuildingRoadConnected(x, y) {
            return this.hasRoad(x - 1, y) || this.hasRoad(x + 1, y) || this.hasRoad(x, y - 1) || this.hasRoad(x, y + 1);
        },

        isAdjacentToTool(tx, ty, targetToolId) {
            if (!Array.isArray(this.grid) || this.grid.length === 0) return false;
            const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
            for (let i = 0; i < dirs.length; i++) {
                const nx = tx + dirs[i][0];
                const ny = ty + dirs[i][1];
                if (!this.isValidTile(nx, ny) || !this.grid[ny] || !this.grid[ny][nx]) continue;
                const b = this.grid[ny][nx].building;
                if (!b) continue;
                const spec = resolveBuildingSpec(b);
                if (spec.toolId === targetToolId || this.grid[ny][nx].type === targetToolId) {
                    return true;
                }
            }
            return false;
        },

        getAdjacencyBonus(building, x, y) {
            const spec = resolveBuildingSpec(building);
            if (spec.toolId === "residential" && this.isAdjacentToTool(x, y, "parks")) {
                return { pct: 15, label: "🌳 Park Adjacency (+15% 🪙)" };
            }
            if (spec.toolId === "commerce" && this.isAdjacentToTool(x, y, "industry")) {
                return { pct: 15, label: "🏭 Industry Supply (+15% 🪙)" };
            }
            return { pct: 0, label: "" };
        },

        countConnectedHouses() {
            if (!Array.isArray(this.grid) || this.grid.length === 0) return 0;
            let count = 0;
            for (let y = 0; y < this.gridSize; y++) {
                if (!this.grid[y]) continue;
                for (let x = 0; x < this.gridSize; x++) {
                    const tile = this.grid[y][x];
                    const b = tile && tile.building;
                    if (!b) continue;
                    const spec = resolveBuildingSpec(b);
                    if (spec.toolId === "residential" && this.isBuildingRoadConnected(x, y)) {
                        count++;
                    }
                }
            }
            return count;
        },

        countBuildingsByTool(toolId, variantId = null) {
            if (!Array.isArray(this.grid) || this.grid.length === 0) return 0;
            let count = 0;
            for (let y = 0; y < this.gridSize; y++) {
                if (!this.grid[y]) continue;
                for (let x = 0; x < this.gridSize; x++) {
                    const tile = this.grid[y][x];
                    const b = tile && tile.building;
                    if (!b) continue;
                    const spec = resolveBuildingSpec(b);
                    if (spec.toolId === toolId && (!variantId || spec.id === variantId)) {
                        count++;
                    }
                }
            }
            return count;
        },

        getParkBonusForTile(tx, ty) {
            let bonusPct = 0;
            for (let y = 0; y < this.gridSize; y++) {
                for (let x = 0; x < this.gridSize; x++) {
                    const b = this.grid[y][x].building;
                    if (!b) continue;
                    const spec = resolveBuildingSpec(b);
                    if (spec.id === "park_tech") {
                        const dist = Math.max(Math.abs(x - tx), Math.abs(y - ty));
                        if (dist > 0 && dist <= 2) {
                            const tierIdx = Math.max(0, Math.min(2, (b.tier || b.level || 1) - 1));
                            const eff = this.isBuildingRoadConnected(x, y) ? 1.0 : 0.25;
                            bonusPct += Math.round(spec.coinBoostPctByTier[tierIdx] * eff);
                        }
                    }
                }
            }
            return Math.min(120, bonusPct);
        },

        getBuildingStats(building, x, y, currentGoods = null) {
            const spec = resolveBuildingSpec(building);
            const rawTier = Math.max(1, Math.min(3, building.tier || building.level || 1));
            const pickByTier = (arr) => {
                if (!Array.isArray(arr) || arr.length === 0) return 0;
                return arr[Math.min(arr.length - 1, rawTier - 1)];
            };
            const connected = this.isBuildingRoadConnected(x, y);
            const roadEff = connected ? 1.0 : 0.25;
            const adjacency = this.getAdjacencyBonus(building, x, y);
            const parkBoostPct = spec.id !== "park_tech" ? this.getParkBonusForTile(x, y) : 0;
            const totalCoinMult = 1 + (adjacency.pct + parkBoostPct) / 100;

            const powerOut = spec.powerOutput ? Math.round(pickByTier(spec.powerOutput) * roadEff) : 0;
            const waterOut = spec.waterOutput ? Math.round(pickByTier(spec.waterOutput) * roadEff) : 0;
            const powerDemand = spec.powerDemand ? pickByTier(spec.powerDemand) : 0;
            const waterDemand = spec.waterDemand ? pickByTier(spec.waterDemand) : 0;
            const pop = spec.popByTier ? Math.round(pickByTier(spec.popByTier) * roadEff) : 0;

            let coinsPerTick = 0;
            let goodsDeltaPerTick = 0;
            let xpBonusPct = 0;
            let happinessBonus = 0;

            if (spec.id === "commerce_cafe") {
                const goodsNeeded = pickByTier(spec.goodsConsumed);
                const hasGoods = currentGoods === null || currentGoods >= goodsNeeded;
                const rawCoins = hasGoods ? pickByTier(spec.coinsPerGoods) : pickByTier(spec.baseCoinsByTier);
                coinsPerTick = Math.max(1, Math.round(rawCoins * roadEff * totalCoinMult));
                if (hasGoods) {
                    goodsDeltaPerTick = -goodsNeeded;
                }
            } else if (spec.id === "industry_foundry") {
                goodsDeltaPerTick = Math.max(1, Math.round(pickByTier(spec.goodsByTier) * roadEff));
            } else {
                if (spec.coinsByTier) {
                    coinsPerTick = Math.max(1, Math.round(pickByTier(spec.coinsByTier) * roadEff * totalCoinMult));
                }
                if (spec.xpBonusPctByTier) {
                    xpBonusPct = Math.round(pickByTier(spec.xpBonusPctByTier) * roadEff);
                }
                if (spec.happinessByTier) {
                    happinessBonus = Math.round(pickByTier(spec.happinessByTier) * roadEff);
                }
            }

            const displayName = spec.subtitle ? `${spec.name} (${spec.subtitle})` : (building.name || spec.name);

            return {
                spec,
                tier: rawTier,
                displayName,
                connected,
                roadEffPct: Math.round(roadEff * 100),
                adjacencyBonusPct: adjacency.pct,
                adjacencyLabel: adjacency.label,
                parkBoostPct,
                powerOut,
                waterOut,
                powerDemand,
                waterDemand,
                pop,
                coinsPerTick,
                goodsDeltaPerTick,
                xpBonusPct,
                happinessBonus,
                upgradeCost: null
            };
        },

        getCityStats() {
            let buildingCount = 0;
            let population = 0;
            let powerCapacity = 60;
            let waterCapacity = 80;
            let powerDemand = 0;
            let waterDemand = 0;
            let coinsPerTick = 0;
            let goodsPerTick = 0;
            let goodsConsumedPerTick = 0;
            let xpBonusPct = 0;
            let happinessPct = 70;
            let upgradedCount = 0;

            for (let y = 0; y < this.gridSize; y++) {
                for (let x = 0; x < this.gridSize; x++) {
                    const b = this.grid[y][x].building;
                    if (!b) continue;
                    buildingCount++;
                    const stats = this.getBuildingStats(b, x, y, null);
                    if (stats.tier > 1) upgradedCount += (stats.tier - 1);
                    population += stats.pop;
                    powerCapacity += stats.powerOut;
                    waterCapacity += stats.waterOut;
                    powerDemand += stats.powerDemand;
                    waterDemand += stats.waterDemand;
                    coinsPerTick += stats.coinsPerTick;
                    if (stats.goodsDeltaPerTick > 0) goodsPerTick += stats.goodsDeltaPerTick;
                    if (stats.goodsDeltaPerTick < 0) goodsConsumedPerTick += Math.abs(stats.goodsDeltaPerTick);
                    xpBonusPct += stats.xpBonusPct;
                    happinessPct += stats.happinessBonus;
                }
            }

            if (powerDemand > powerCapacity) happinessPct -= 12;
            if (waterDemand > waterCapacity) happinessPct -= 12;
            happinessPct = Math.max(25, Math.min(100, happinessPct));
            xpBonusPct = Math.min(100, xpBonusPct);

            return {
                buildingCount,
                upgradedCount,
                population,
                powerCapacity,
                powerDemand,
                waterCapacity,
                waterDemand,
                coinsPerTick,
                goodsPerTick,
                goodsConsumedPerTick,
                xpBonusPct,
                happinessPct
            };
        },

        // --------------------------------------------------------------------
        // Canvas Sizing & High-DPI Support
        // --------------------------------------------------------------------
        resize() {
            if (!this.canvas || !this.container) return;

            const rect = this.container.getBoundingClientRect();
            const width = Math.max(300, rect.width || window.innerWidth);
            const height = Math.max(300, rect.height || window.innerHeight);

            this.dpr = window.devicePixelRatio || 1;
            this.canvas.width = Math.round(width * this.dpr);
            this.canvas.height = Math.round(height * this.dpr);
            this.canvas.style.width = `${width}px`;
            this.canvas.style.height = `${height}px`;

            this.render();
        },

        // Recenter camera on the center of the 14x14 starter map
        recenter() {
            if (!this.container) return;
            const rect = this.container.getBoundingClientRect();
            const width = rect.width || window.innerWidth;
            const height = rect.height || window.innerHeight;

            const mapCenter = gridToScreen(this.gridSize / 2, this.gridSize / 2);
            this.camera.zoom = DEFAULT_ZOOM;
            this.camera.x = width / 2 - mapCenter.screenX * this.camera.zoom;
            this.camera.y = height / 2 - (mapCenter.screenY + 20) * this.camera.zoom;

            this.updateZoomBadge();
            this.render();
        },

        updateZoomBadge() {
            const badge = document.getElementById("cam-zoom-badge");
            if (badge) {
                const pct = Math.round(this.camera.zoom * 100);
                let label = "District View";
                if (this.camera.zoom <= 0.75) label = "Overview";
                else if (this.camera.zoom >= 1.6) label = "Street Level";
                badge.textContent = `${pct}% • ${label}`;
            }
        },

        // --------------------------------------------------------------------
        // Event Listeners (Desktop Pan/Zoom + Mobile Touch)
        // --------------------------------------------------------------------
        bindEvents() {
            window.addEventListener("resize", () => this.resize());

            // ResizeObserver for container resizing
            if (window.ResizeObserver && this.container) {
                const ro = new ResizeObserver(() => this.resize());
                ro.observe(this.container);
            }

            // Mouse / Pointer Events
            this.canvas.addEventListener("mousedown", (e) => this.handlePointerDown(e));
            window.addEventListener("mousemove", (e) => this.handlePointerMove(e));
            window.addEventListener("mouseup", (e) => this.handlePointerUp(e));
            this.canvas.addEventListener("contextmenu", (e) => {
                if (this.selectedTool === "move") {
                    e.preventDefault();
                    this.cancelMoveBuilding(true);
                }
            });
            this.canvas.addEventListener("mouseleave", () => {
                this.hoveredTile = null;
                this.render();
            });

            // Wheel Zoom
            this.canvas.addEventListener("wheel", (e) => this.handleWheel(e), { passive: false });

            // Touch Events
            this.canvas.addEventListener("touchstart", (e) => this.handleTouchStart(e), { passive: false });
            this.canvas.addEventListener("touchmove", (e) => this.handleTouchMove(e), { passive: false });
            this.canvas.addEventListener("touchend", (e) => this.handleTouchEnd(e), { passive: false });

            // Floating camera controls (Top-Right)
            const zoomInBtn = document.getElementById("cam-zoom-in");
            if (zoomInBtn) zoomInBtn.addEventListener("click", () => this.zoomBy(1.2));

            const zoomOutBtn = document.getElementById("cam-zoom-out");
            if (zoomOutBtn) zoomOutBtn.addEventListener("click", () => this.zoomBy(0.83));

            const recenterBtn = document.getElementById("cam-recenter");
            if (recenterBtn) recenterBtn.addEventListener("click", () => this.recenter());

            const overviewBtn = document.getElementById("cam-overview");
            if (overviewBtn) {
                overviewBtn.addEventListener("click", () => {
                    this.camera.zoom = 0.65;
                    this.recenter();
                });
            }

            // Keyboard navigation
            window.addEventListener("keydown", (e) => {
                if (e.key === "Escape") {
                    if (this.selectedTool === "move") {
                        this.cancelMoveBuilding(true);
                        return;
                    }
                    this.dismissInspector();
                    this.setTool("select");
                } else if (e.key === " " && document.activeElement === document.body) {
                    e.preventDefault();
                    this.recenter();
                }
            });
        },

        // --------------------------------------------------------------------
        // Mouse / Pointer Interaction
        // --------------------------------------------------------------------
        getCanvasCoords(e) {
            const rect = this.canvas.getBoundingClientRect();
            const canvasX = e.clientX - rect.left;
            const canvasY = e.clientY - rect.top;
            const worldX = (canvasX - this.camera.x) / this.camera.zoom;
            const worldY = (canvasY - this.camera.y) / this.camera.zoom;
            return { canvasX, canvasY, worldX, worldY };
        },

        handlePointerDown(e) {
            if (e.button === 2 && this.selectedTool === "move") {
                e.preventDefault();
                this.cancelMoveBuilding(true);
                return;
            }
            if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;

            const { canvasX, canvasY, worldX, worldY } = this.getCanvasCoords(e);
            this.isPointerDown = true;
            this.hasPanned = false;
            this.panStartPointer = { x: canvasX, y: canvasY };
            this.panStartCamera = { x: this.camera.x, y: this.camera.y };

            const { gridX, gridY } = screenToGrid(worldX, worldY);

            // If Road tool active and primary button, start road drag placement or removal
            if (this.selectedTool === "road" && e.button === 0 && this.isValidTile(gridX, gridY)) {
                this.isRoadDragging = true;
                this.placedRoadTilesInDrag.clear();
                if (this.roadSubMode === "remove") {
                    this.removeRoadAt(gridX, gridY);
                } else {
                    this.placeRoadAt(gridX, gridY);
                }
            }
        },

        handlePointerMove(e) {
            const { canvasX, canvasY, worldX, worldY } = this.getCanvasCoords(e);
            const { gridX, gridY } = screenToGrid(worldX, worldY);

            // Update hovered tile
            if (this.isValidTile(gridX, gridY)) {
                if (!this.hoveredTile || this.hoveredTile.x !== gridX || this.hoveredTile.y !== gridY) {
                    this.hoveredTile = { x: gridX, y: gridY };
                    this.requestRender();
                }
            } else if (this.hoveredTile !== null) {
                this.hoveredTile = null;
                this.requestRender();
            }

            // Drag to pan / road edit check
            if (this.isPointerDown) {
                const dx = canvasX - this.panStartPointer.x;
                const dy = canvasY - this.panStartPointer.y;

                if (!this.isRoadDragging && (Math.abs(dx) > 4 || Math.abs(dy) > 4 || this.isPanning)) {
                    this.isPanning = true;
                    this.hasPanned = true;
                    this.camera.x = this.panStartCamera.x + dx;
                    this.camera.y = this.panStartCamera.y + dy;
                    this.requestRender();
                } else if (this.isRoadDragging && this.selectedTool === "road" && this.isValidTile(gridX, gridY)) {
                    if (this.roadSubMode === "remove") {
                        this.removeRoadAt(gridX, gridY);
                    } else {
                        this.placeRoadAt(gridX, gridY);
                    }
                }
            }
        },

        handlePointerUp(e) {
            if (!this.isPointerDown) return;

            const { worldX, worldY } = this.getCanvasCoords(e);
            const { gridX, gridY } = screenToGrid(worldX, worldY);

            const wasPanning = this.hasPanned;
            this.isPointerDown = false;
            this.isPanning = false;
            this.isRoadDragging = false;
            this.placedRoadTilesInDrag.clear();

            // Clean primary click without pan
            if (e.button === 0 && !wasPanning && this.isValidTile(gridX, gridY)) {
                this.handleTileClick(gridX, gridY);
            }
        },

        handleTileClick(x, y) {
            const tile = this.grid[y][x];

            if (this.selectedTool === "move") {
                this.completeMoveBuilding(x, y);
                return;
            }

            if (this.selectedTool === "select") {
                this.selectedTile = { x, y };

                if (tile.building) {
                    this.selectedBuilding = tile.building;
                    this.showInspector(tile.building, x, y);
                } else if (tile.type === "residential") {
                    this.selectedBuilding = {
                        id: `res_${x}_${y}`,
                        type: "house_small",
                        variantId: "house_small",
                        name: "Cottage",
                        category: "Residential",
                        tier: 1,
                        level: 1,
                        status: "Active",
                        x,
                        y
                    };
                    this.showInspector(this.selectedBuilding, x, y);
                } else {
                    this.selectedBuilding = null;
                    this.dismissInspector();
                }
                this.render();
            } else if (this.selectedTool === "road") {
                if (this.roadSubMode === "remove") {
                    this.removeRoadAt(x, y);
                } else {
                    this.placeRoadAt(x, y);
                }
            } else if (CITY_CATEGORIES[this.selectedTool]) {
                const variantId = this.getActiveVariantForTool(this.selectedTool);
                this.placeCatalogBuildingAt(x, y, variantId);
            }
        },

        getActiveVariantForTool(toolId) {
            if (toolId === "residential") {
                return this.selectedResidentialVariant || "house_small";
            }
            if (toolId === "services") {
                return this.selectedServiceVariant || "service_solar";
            }
            const cat = CITY_CATEGORIES[toolId];
            return cat ? cat.defaultVariant : "house_small";
        },

        notifyUser(title, desc, icon = "🏙️") {
            if (window.showToast) {
                window.showToast("", title, desc, "", icon);
            } else if (window.CityEngine && window.CityEngine.spawnFloatingToast) {
                window.CityEngine.spawnFloatingToast(`${icon} ${title}: ${desc}`);
            }
        },

        canSpendCoins(amount) {
            if (window.CityEngine && typeof window.CityEngine.getCodeCoins === "function") {
                return window.CityEngine.getCodeCoins() >= amount;
            }
            return true;
        },

        spendCoins(amount) {
            if (window.CityEngine && typeof window.CityEngine.spendCodeCoins === "function") {
                return window.CityEngine.spendCodeCoins(amount);
            }
            return true;
        },

        notifyCityChanged() {
            if (window.CityEngine && typeof window.CityEngine.onCanvasChanged === "function") {
                window.CityEngine.onCanvasChanged();
            }
            if (window.saveGameProgress) {
                window.saveGameProgress();
            }
        },

        // --------------------------------------------------------------------
        // Mouse Wheel Zoom (from IsoCity handleWheel)
        // --------------------------------------------------------------------
        handleWheel(e) {
            e.preventDefault();

            const rect = this.canvas.getBoundingClientRect();
            const mouseX = e.clientX - rect.left;
            const mouseY = e.clientY - rect.top;

            // World position under cursor before zoom
            const worldX = (mouseX - this.camera.x) / this.camera.zoom;
            const worldY = (mouseY - this.camera.y) / this.camera.zoom;

            // Proportional zoom factor
            const baseDelta = 0.08;
            const zoomDelta = e.deltaY > 0 ? -baseDelta * this.camera.zoom : baseDelta * this.camera.zoom;
            const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.camera.zoom + zoomDelta));

            if (newZoom === this.camera.zoom) return;

            // Keep the world position under cursor stationary
            this.camera.x = mouseX - worldX * newZoom;
            this.camera.y = mouseY - worldY * newZoom;
            this.camera.zoom = newZoom;

            this.updateZoomBadge();
            this.render();
        },

        zoomBy(factor) {
            if (!this.canvas) return;
            const rect = this.canvas.getBoundingClientRect();
            const centerX = rect.width / 2;
            const centerY = rect.height / 2;

            const worldX = (centerX - this.camera.x) / this.camera.zoom;
            const worldY = (centerY - this.camera.y) / this.camera.zoom;

            const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.camera.zoom * factor));
            this.camera.x = centerX - worldX * newZoom;
            this.camera.y = centerY - worldY * newZoom;
            this.camera.zoom = newZoom;

            this.updateZoomBadge();
            this.render();
        },

        // --------------------------------------------------------------------
        // Touch Handlers for Mobile (from IsoCity CanvasIsometricGrid)
        // --------------------------------------------------------------------
        handleTouchStart(e) {
            if (e.touches.length === 1) {
                const touch = e.touches[0];
                const rect = this.canvas.getBoundingClientRect();
                const touchX = touch.clientX - rect.left;
                const touchY = touch.clientY - rect.top;

                this.isPointerDown = true;
                this.hasPanned = false;
                this.panStartPointer = { x: touchX, y: touchY };
                this.panStartCamera = { x: this.camera.x, y: this.camera.y };
                this.initialPinchDistance = null;
            } else if (e.touches.length === 2) {
                e.preventDefault();
                const dx = e.touches[0].clientX - e.touches[1].clientX;
                const dy = e.touches[0].clientY - e.touches[1].clientY;
                this.initialPinchDistance = Math.hypot(dx, dy);
                this.initialZoom = this.camera.zoom;
                this.lastTouchCenter = {
                    x: (e.touches[0].clientX + e.touches[1].clientX) / 2,
                    y: (e.touches[0].clientY + e.touches[1].clientY) / 2
                };
            }
        },

        handleTouchMove(e) {
            e.preventDefault();
            const rect = this.canvas.getBoundingClientRect();

            if (e.touches.length === 1 && !this.initialPinchDistance) {
                const touch = e.touches[0];
                const touchX = touch.clientX - rect.left;
                const touchY = touch.clientY - rect.top;

                const dx = touchX - this.panStartPointer.x;
                const dy = touchY - this.panStartPointer.y;

                if (Math.abs(dx) > 6 || Math.abs(dy) > 6 || this.isPanning) {
                    this.isPanning = true;
                    this.hasPanned = true;
                    this.camera.x = this.panStartCamera.x + dx;
                    this.camera.y = this.panStartCamera.y + dy;
                    this.requestRender();
                }
            } else if (e.touches.length === 2 && this.initialPinchDistance) {
                const dx = e.touches[0].clientX - e.touches[1].clientX;
                const dy = e.touches[0].clientY - e.touches[1].clientY;
                const dist = Math.hypot(dx, dy);
                const scale = dist / this.initialPinchDistance;

                const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.initialZoom * scale));
                const touchCenterX = (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left;
                const touchCenterY = (e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top;

                const worldX = (touchCenterX - this.camera.x) / this.camera.zoom;
                const worldY = (touchCenterY - this.camera.y) / this.camera.zoom;

                this.camera.x = touchCenterX - worldX * newZoom;
                this.camera.y = touchCenterY - worldY * newZoom;
                this.camera.zoom = newZoom;

                this.updateZoomBadge();
                this.requestRender();
            }
        },

        handleTouchEnd(e) {
            if (e.touches.length === 0) {
                const wasPanning = this.hasPanned;
                this.isPointerDown = false;
                this.isPanning = false;
                this.initialPinchDistance = null;

                if (!wasPanning && e.changedTouches.length === 1) {
                    const rect = this.canvas.getBoundingClientRect();
                    const touch = e.changedTouches[0];
                    const canvasX = touch.clientX - rect.left;
                    const canvasY = touch.clientY - rect.top;
                    const worldX = (canvasX - this.camera.x) / this.camera.zoom;
                    const worldY = (canvasY - this.camera.y) / this.camera.zoom;
                    const { gridX, gridY } = screenToGrid(worldX, worldY);

                    if (this.isValidTile(gridX, gridY)) {
                        this.handleTileClick(gridX, gridY);
                    }
                }
            } else if (e.touches.length === 1) {
                this.initialPinchDistance = null;
            }
        },

        // --------------------------------------------------------------------
        // Building & Road Placement / Removal / Relocation / Upgrade
        // --------------------------------------------------------------------
        placeRoadAt(x, y) {
            if (this.selectedTool !== "road" || this.roadSubMode !== "build") return;
            if (!this.isValidTile(x, y)) return;
            const key = `${x},${y}`;
            if (this.placedRoadTilesInDrag.has(key)) return;
            this.placedRoadTilesInDrag.add(key);

            const tile = this.grid[y][x];
            if (tile.type === "water" || tile.building || tile.type === "road") return;

            if (!this.canSpendCoins(ROAD_BUILD_COST)) {
                this.isRoadDragging = false;
                this.notifyUser("Not enough CodeCoins!", `Road segments cost ${ROAD_BUILD_COST} 🪙. Practice Python to earn +50 🪙!`, "🪙");
                return;
            }

            this.spendCoins(ROAD_BUILD_COST);
            tile.type = "road";
            if (window.AudioManager) window.AudioManager.playSound("click");
            this.render();
            this.notifyCityChanged();
        },

        removeRoadAt(x, y) {
            if (this.selectedTool !== "road" || this.roadSubMode !== "remove") return;
            if (!this.isValidTile(x, y)) return;
            const key = `${x},${y}`;
            if (this.placedRoadTilesInDrag.has(key)) return;
            this.placedRoadTilesInDrag.add(key);

            const tile = this.grid[y][x];
            if (tile.type !== "road" || tile.building) return;

            tile.type = "grass";
            if (window.AudioManager) window.AudioManager.playSound("click");
            this.render();
            this.notifyCityChanged();
        },

        placeResidentialAt(x, y) {
            return this.placeCatalogBuildingAt(x, y, this.selectedResidentialVariant || "house_small");
        },

        placeCatalogBuildingAt(x, y, variantId) {
            if (!this.isValidTile(x, y)) return;
            const tile = this.grid[y][x];
            const spec = BUILDING_CATALOG[variantId];
            if (!spec) return;

            const cityLevel = (window.CityEngine && typeof window.CityEngine.getCityLevel === "function")
                ? window.CityEngine.getCityLevel()
                : 1;
            if (cityLevel < spec.unlockLevel) {
                this.notifyUser(`${spec.category} Locked`, `Unlocks at City Level ${spec.unlockLevel}! Practice Python to earn XP.`, "🔒");
                return;
            }

            if (tile.type !== "grass" || tile.building) {
                if (tile.type !== "grass") {
                    this.notifyUser("Invalid Tile", "Buildings can only be placed on open grass tiles.", "🌿");
                }
                return;
            }

            if (!this.canSpendCoins(spec.cost)) {
                this.notifyUser(
                    "Not Enough CodeCoins!",
                    `${spec.name} costs ${spec.cost} 🪙. Answer Python questions to earn +50 🪙!`,
                    "🪙"
                );
                if (window.AudioManager) window.AudioManager.playSound("wrong");
                return;
            }

            this.spendCoins(spec.cost);
            const buildingId = `${spec.id}_${x}_${y}_${Date.now()}`;
            tile.type = spec.toolId;
            tile.building = {
                id: buildingId,
                type: spec.id,
                variantId: spec.id,
                toolId: spec.toolId,
                name: spec.name,
                category: spec.category,
                tier: 1,
                level: 1,
                status: "Active",
                x,
                y
            };

            if (window.AudioManager) window.AudioManager.playSound("build");
            this.selectedTile = { x, y };
            this.selectedBuilding = tile.building;
            this.showInspector(tile.building, x, y);
            this.render();
            this.notifyCityChanged();
        },

        upgradeBuildingAt(x, y) {
            if (!this.isValidTile(x, y)) return false;
            const tile = this.grid[y][x];
            const b = tile.building;
            if (!b) return false;

            const currentTier = Math.max(1, Math.min(3, b.tier || b.level || 1));
            if (currentTier >= 3) return false;

            const spec = resolveBuildingSpec(b);
            const nextTier = currentTier + 1;
            b.tier = nextTier;
            b.level = nextTier;
            if (spec.tierNames && spec.tierNames[nextTier - 1]) {
                b.name = spec.tierNames[nextTier - 1];
            }
            if (window.AudioManager) window.AudioManager.playSound("achievement");

            this.selectedTile = { x, y };
            this.selectedBuilding = b;
            this.render();
            this.showInspector(b, x, y);
            this.notifyCityChanged();
            return true;
        },

        // --------------------------------------------------------------------
        // Building Movement (Relocate)
        // --------------------------------------------------------------------
        startMoveBuilding(building, x, y) {
            if (!building || !this.isValidTile(x, y)) return;
            const tile = this.grid[y][x];
            const actualBuilding = tile.building || building;

            this.movingBuilding = {
                building: actualBuilding,
                fromX: x,
                fromY: y,
                origType: tile.type || actualBuilding.toolId || "residential"
            };
            this.selectedTool = "move";
            this.placedRoadTilesInDrag.clear();

            if (this.inspectorEl) {
                this.inspectorEl.style.display = "none";
            }

            this.updateToolbarActiveState();
            this.updateDockSubbar();
            this.render();
        },

        completeMoveBuilding(targetX, targetY) {
            if (!this.movingBuilding) return;
            if (!this.isValidTile(targetX, targetY)) return;

            const { building, fromX, fromY, origType } = this.movingBuilding;

            if (targetX === fromX && targetY === fromY) {
                this.cancelMoveBuilding(true);
                return;
            }

            const targetTile = this.grid[targetY][targetX];
            if (targetTile.type !== "grass" || targetTile.building) {
                this.notifyUser("Cannot Relocate Here", "Select an empty green grass tile.", "🌿");
                return;
            }

            const oldTile = this.grid[fromY][fromX];
            if (oldTile) {
                oldTile.building = null;
                oldTile.type = "grass";
            }

            const spec = resolveBuildingSpec(building);
            targetTile.type = origType || building.toolId || spec.toolId || "residential";
            building.x = targetX;
            building.y = targetY;
            targetTile.building = building;

            this.movingBuilding = null;
            this.selectedTool = "select";
            this.selectedTile = { x: targetX, y: targetY };
            this.selectedBuilding = building;

            if (window.AudioManager) window.AudioManager.playSound("build");
            this.updateToolbarActiveState();
            this.updateDockSubbar();
            this.showInspector(building, targetX, targetY);
            this.render();
            this.notifyCityChanged();
        },

        cancelMoveBuilding(reopenInspector = true) {
            const moved = this.movingBuilding;
            this.movingBuilding = null;
            this.selectedTool = "select";
            this.placedRoadTilesInDrag.clear();
            this.updateToolbarActiveState();
            this.updateDockSubbar();

            if (reopenInspector && moved && this.isValidTile(moved.fromX, moved.fromY)) {
                const tile = this.grid[moved.fromY][moved.fromX];
                const b = tile.building || moved.building;
                if (b) {
                    this.selectedTile = { x: moved.fromX, y: moved.fromY };
                    this.selectedBuilding = b;
                    this.showInspector(b, moved.fromX, moved.fromY);
                }
            }
            this.render();
        },

        // --------------------------------------------------------------------
        // Floating Build Toolbar Setup & Dynamic Level Unlocks
        // --------------------------------------------------------------------
        setupBuildToolbar() {
            const toolbar = document.getElementById("city-build-toolbar");
            if (!toolbar) return;

            const tools = [
                { id: "select", label: "Inspect", unlockLevel: 1, svg: '<path d="M5 3l14 9-6.5 1.8L9 20z"/><path d="M13 13l5 5"/>' },
                { id: "residential", label: "Residential", unlockLevel: 1, svg: '<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/><path d="M9.5 21v-6h5v6"/>' },
                { id: "roads", label: "Roads", unlockLevel: 1, svg: '<path d="M6 20L9 4"/><path d="M18 20L15 4"/><path d="M12 5v2"/><path d="M12 11v2"/><path d="M12 17v2"/>' },
                { id: "industry", label: "Industry", unlockLevel: 4, svg: '<path d="M3 21h18"/><path d="M4 21V10l6 4v-4l6 4V5h4v16"/><path d="M8 17h1"/><path d="M13 17h1"/>' },
                { id: "commerce", label: "Commerce", unlockLevel: 2, svg: '<path d="M3 9l1.5-5h15L21 9"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 11.5V20h14v-8.5"/><path d="M9.5 20v-4.5h5V20"/>' },
                { id: "services", label: "Services", unlockLevel: 3, svg: '<path d="M13 2L4 14h7l-1 8 10-12h-7z"/>' },
                { id: "education", label: "Education", unlockLevel: 5, svg: '<path d="M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/><path d="M22 10v6"/>' },
                { id: "parks", label: "Parks/Landmarks", unlockLevel: 6, svg: '<path d="M12 21v-5"/><path d="M7 16h10l-3-5h2l-4-6-4 6h2z"/>' }
            ];

            toolbar.innerHTML = "";
            tools.forEach(t => {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = `build-tool-btn ${t.id === "select" ? "active" : ""}`;
                btn.setAttribute("data-tool-id", t.id);
                btn.setAttribute("data-unlock-level", String(t.unlockLevel));

                btn.innerHTML = `
                    <span class="tool-icon" aria-hidden="true">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            ${t.svg}
                        </svg>
                    </span>
                    <span class="tool-label">${t.label}</span>
                    ${t.unlockLevel > 1 ? `<span class="tool-future-badge">LVL ${t.unlockLevel}</span>` : ""}
                `;

                btn.addEventListener("click", () => {
                    const currentLevel = (window.CityEngine && typeof window.CityEngine.getCityLevel === "function")
                        ? window.CityEngine.getCityLevel()
                        : 1;
                    if (currentLevel < t.unlockLevel) {
                        const cat = CITY_CATEGORIES[t.id];
                        const defaultSpec = cat ? BUILDING_CATALOG[cat.defaultVariant] : null;
                        const itemDesc = defaultSpec ? `${defaultSpec.name} (${defaultSpec.cost} 🪙)` : t.label;
                        this.notifyUser(
                            `${t.label} Unlocks at Level ${t.unlockLevel}`,
                            `Earn XP in Practice Python (+Coins) to unlock ${itemDesc}!`,
                            "🔒"
                        );
                        return;
                    }
                    this.setTool(t.id === "roads" ? "road" : t.id);
                });

                toolbar.appendChild(btn);
            });

            this.refreshBuildDock();
            this.updateDockSubbar();
        },

        refreshBuildDock() {
            const currentLevel = (window.CityEngine && typeof window.CityEngine.getCityLevel === "function")
                ? window.CityEngine.getCityLevel()
                : 1;
            const buttons = document.querySelectorAll(".city-build-toolbar .build-tool-btn");
            buttons.forEach(btn => {
                const id = btn.getAttribute("data-tool-id");
                const unlockLevel = parseInt(btn.getAttribute("data-unlock-level") || "1", 10);
                const unlocked = currentLevel >= unlockLevel;
                const badge = btn.querySelector(".tool-future-badge");

                if (unlocked) {
                    btn.classList.remove("disabled");
                    btn.setAttribute("aria-disabled", "false");
                    if (badge) badge.style.display = "none";

                    if (id === "select") {
                        btn.title = "Inspect & Relocate Buildings";
                    } else if (id === "roads") {
                        btn.title = `Roads: Build (${ROAD_BUILD_COST} 🪙) or Remove Road`;
                    } else if (id === "residential") {
                        btn.title = "Residential: Small (50 🪙), Medium (120 🪙), Large House (220 🪙)";
                    } else if (CITY_CATEGORIES[id]) {
                        const cat = CITY_CATEGORIES[id];
                        const spec = BUILDING_CATALOG[cat.defaultVariant];
                        btn.title = spec ? `${cat.label}: ${spec.name} (${spec.cost} 🪙) — ${spec.shortEffect}` : cat.label;
                    }
                } else {
                    btn.classList.add("disabled");
                    btn.setAttribute("aria-disabled", "true");
                    if (badge) {
                        badge.style.display = "inline-flex";
                        badge.textContent = `LVL ${unlockLevel}`;
                    }
                    btn.title = `${btn.querySelector(".tool-label")?.textContent || id}: Unlocks at City Level ${unlockLevel}`;
                }
            });
            this.updateDockSubbar();
        },

        setTool(tool) {
            if (tool !== "move" && this.movingBuilding) {
                this.movingBuilding = null;
            }
            this.selectedTool = tool;
            this.placedRoadTilesInDrag.clear();
            this.updateToolbarActiveState();
            this.updateDockSubbar();

            if (tool !== "select") {
                this.dismissInspector();
            }

            this.render();
        },

        updateToolbarActiveState() {
            const buttons = document.querySelectorAll(".city-build-toolbar .build-tool-btn");
            buttons.forEach(btn => {
                const id = btn.getAttribute("data-tool-id");
                const matches = (id === this.selectedTool) || (id === "roads" && this.selectedTool === "road");
                if (matches) {
                    btn.classList.add("active");
                    btn.setAttribute("aria-pressed", "true");
                } else {
                    btn.classList.remove("active");
                    btn.setAttribute("aria-pressed", "false");
                }
            });
        },

        getDockSubbarEl() {
            let subbar = document.getElementById("city-dock-subbar");
            if (!subbar) {
                const dock = document.getElementById("city-bottom-dock");
                const toolbar = document.getElementById("city-build-toolbar");
                if (dock) {
                    subbar = document.createElement("div");
                    subbar.id = "city-dock-subbar";
                    subbar.className = "city-dock-subbar";
                    subbar.style.display = "none";
                    if (toolbar) dock.insertBefore(subbar, toolbar);
                    else dock.appendChild(subbar);
                }
            }
            return subbar;
        },

        updateDockSubbar() {
            const subbar = this.getDockSubbarEl();
            if (!subbar) return;

            if (this.selectedTool === "road") {
                const buildActive = this.roadSubMode === "build";
                const removeActive = this.roadSubMode === "remove";
                subbar.innerHTML = `
                    <div class="dock-subbar-pill" role="group" aria-label="Road Tool Mode">
                        <span class="dock-subbar-label">ROADS</span>
                        <button type="button" id="subbar-road-build" class="dock-subbar-btn ${buildActive ? "active" : ""}" aria-pressed="${buildActive}">
                            <span>🛣️ Build Road (${ROAD_BUILD_COST} 🪙)</span>
                        </button>
                        <button type="button" id="subbar-road-remove" class="dock-subbar-btn danger ${removeActive ? "active" : ""}" aria-pressed="${removeActive}">
                            <span>🧹 Remove Road</span>
                        </button>
                    </div>
                `;
                subbar.style.display = "flex";

                const buildBtn = document.getElementById("subbar-road-build");
                const removeBtn = document.getElementById("subbar-road-remove");
                if (buildBtn) buildBtn.addEventListener("click", () => this.setRoadSubMode("build"));
                if (removeBtn) removeBtn.addEventListener("click", () => this.setRoadSubMode("remove"));
            } else if (this.selectedTool === "move" && this.movingBuilding) {
                const name = this.movingBuilding.building.name || "Building";
                subbar.innerHTML = `
                    <div class="dock-subbar-pill move-banner">
                        <span class="move-banner-text">📍 Click an empty grass tile to relocate <strong>${name}</strong></span>
                        <button type="button" id="subbar-cancel-move" class="dock-subbar-btn cancel-move">
                            <span>✕ Cancel Move</span>
                        </button>
                    </div>
                `;
                subbar.style.display = "flex";

                const cancelBtn = document.getElementById("subbar-cancel-move");
                if (cancelBtn) cancelBtn.addEventListener("click", () => this.cancelMoveBuilding(true));
            } else if (this.selectedTool === "services") {
                const solarActive = this.selectedServiceVariant === "service_solar";
                const waterActive = this.selectedServiceVariant === "service_water";
                const sSolar = BUILDING_CATALOG.service_solar;
                const sWater = BUILDING_CATALOG.service_water;
                subbar.innerHTML = `
                    <div class="dock-subbar-pill" role="group" aria-label="Services Utility Selector">
                        <span class="dock-subbar-label">SERVICES</span>
                        <button type="button" id="subbar-service-solar" class="dock-subbar-btn ${solarActive ? "active" : ""}" aria-pressed="${solarActive}">
                            <span>☀️ ${sSolar.name}</span>
                            <span class="subbar-cost-chip">${sSolar.cost} 🪙</span>
                            <span class="subbar-effect-tag">${sSolar.shortEffect}</span>
                        </button>
                        <button type="button" id="subbar-service-water" class="dock-subbar-btn ${waterActive ? "active" : ""}" aria-pressed="${waterActive}">
                            <span>💧 ${sWater.name}</span>
                            <span class="subbar-cost-chip">${sWater.cost} 🪙</span>
                            <span class="subbar-effect-tag">${sWater.shortEffect}</span>
                        </button>
                    </div>
                `;
                subbar.style.display = "flex";

                const solarBtn = document.getElementById("subbar-service-solar");
                const waterBtn = document.getElementById("subbar-service-water");
                if (solarBtn) solarBtn.addEventListener("click", () => {
                    this.selectedServiceVariant = "service_solar";
                    this.updateDockSubbar();
                    this.render();
                });
                if (waterBtn) waterBtn.addEventListener("click", () => {
                    this.selectedServiceVariant = "service_water";
                    this.updateDockSubbar();
                    this.render();
                });
            } else if (this.selectedTool === "residential") {
                const coins = (window.CityEngine && typeof window.CityEngine.getCodeCoins === "function")
                    ? window.CityEngine.getCodeCoins()
                    : 250;
                const cityLevel = (window.CityEngine && typeof window.CityEngine.getCityLevel === "function")
                    ? window.CityEngine.getCityLevel()
                    : 1;
                const houseIds = ["house_small", "house_medium", "house_large"];
                const activeVariant = this.selectedResidentialVariant || "house_small";

                const btnsHtml = houseIds.map(vid => {
                    const spec = BUILDING_CATALOG[vid];
                    const isActive = activeVariant === vid;
                    const isLocked = cityLevel < spec.unlockLevel;
                    const canAfford = coins >= spec.cost;
                    return `
                        <button type="button" id="subbar-res-${vid}" data-variant="${vid}"
                            class="dock-subbar-btn ${isActive ? "active" : ""} ${isLocked ? "locked" : ""}"
                            aria-pressed="${isActive}" ${isLocked ? `title="Unlocks at City Level ${spec.unlockLevel}"` : ""}>
                            <span>${spec.icon} ${spec.name}</span>
                            <span class="subbar-cost-chip ${canAfford ? "" : "insufficient"}">${spec.cost} 🪙</span>
                            <span class="subbar-effect-tag">${isLocked ? `🔒 LVL ${spec.unlockLevel}` : spec.shortEffect}</span>
                        </button>
                    `;
                }).join("");

                subbar.innerHTML = `
                    <div class="dock-subbar-pill res-selector-pill" role="group" aria-label="Residential House Selector">
                        <span class="dock-subbar-label">HOUSES</span>
                        ${btnsHtml}
                    </div>
                `;
                subbar.style.display = "flex";

                houseIds.forEach(vid => {
                    const b = document.getElementById(`subbar-res-${vid}`);
                    if (!b) return;
                    b.addEventListener("click", () => {
                        const spec = BUILDING_CATALOG[vid];
                        const curLvl = (window.CityEngine && typeof window.CityEngine.getCityLevel === "function")
                            ? window.CityEngine.getCityLevel()
                            : 1;
                        if (curLvl < spec.unlockLevel) {
                            this.notifyUser(
                                `${spec.name} (${spec.subtitle}) Locked`,
                                `Unlocks at City Level ${spec.unlockLevel}! Practice Python to earn XP.`,
                                "🔒"
                            );
                            return;
                        }
                        this.selectedResidentialVariant = vid;
                        this.updateDockSubbar();
                        this.render();
                    });
                });
            } else if (CITY_CATEGORIES[this.selectedTool]) {
                const variantId = this.getActiveVariantForTool(this.selectedTool);
                const spec = BUILDING_CATALOG[variantId];
                const coins = (window.CityEngine && typeof window.CityEngine.getCodeCoins === "function")
                    ? window.CityEngine.getCodeCoins()
                    : 250;
                const canAfford = coins >= spec.cost;
                subbar.innerHTML = `
                    <div class="dock-subbar-pill build-preview-pill">
                        <span class="dock-subbar-label">${spec.category.toUpperCase()}</span>
                        <span class="subbar-item-name">${spec.icon} ${spec.name}</span>
                        <span class="subbar-cost-chip ${canAfford ? "" : "insufficient"}">${spec.cost} 🪙</span>
                        <span class="subbar-effect-tag">${spec.shortEffect}</span>
                    </div>
                `;
                subbar.style.display = "flex";
            } else {
                subbar.style.display = "none";
                subbar.innerHTML = "";
            }
        },

        setRoadSubMode(mode) {
            if (mode !== "build" && mode !== "remove") return;
            this.roadSubMode = mode;
            this.placedRoadTilesInDrag.clear();
            if (this.selectedTool !== "road") {
                this.setTool("road");
            } else {
                this.updateDockSubbar();
                this.render();
            }
        },

        // --------------------------------------------------------------------
        // Contextual Building Inspector
        // --------------------------------------------------------------------
        setupInspector() {
            let inspector = document.getElementById("city-contextual-inspector");
            if (!inspector) {
                inspector = document.createElement("div");
                inspector.id = "city-contextual-inspector";
                inspector.className = "city-contextual-inspector";
                inspector.style.display = "none";
                this.container.appendChild(inspector);
            }
            this.inspectorEl = inspector;
        },

        showInspector(building, x, y) {
            if (!this.inspectorEl) return;

            const currentGoods = (window.CityEngine && typeof window.CityEngine.getGoods === "function")
                ? window.CityEngine.getGoods()
                : null;
            const stats = this.getBuildingStats(building, x, y, currentGoods);
            const spec = stats.spec;

            const roadText = stats.connected ? "Connected • 100%" : "No Road • 25%";
            const roadClass = stats.connected ? "text-emerald" : "text-warning";

            const outputParts = [];
            if (stats.pop > 0) outputParts.push(`+${stats.pop} Pop`);
            if (stats.coinsPerTick > 0) outputParts.push(`+${stats.coinsPerTick} 🪙/10s`);
            if (stats.goodsDeltaPerTick > 0) outputParts.push(`+${stats.goodsDeltaPerTick} 📦/10s`);
            if (stats.goodsDeltaPerTick < 0) outputParts.push(`uses ${Math.abs(stats.goodsDeltaPerTick)} 📦`);
            if (stats.powerOut > 0) outputParts.push(`+${stats.powerOut} MW ⚡`);
            if (stats.waterOut > 0) outputParts.push(`+${stats.waterOut} kL 💧`);
            if (stats.xpBonusPct > 0) outputParts.push(`+${stats.xpBonusPct}% XP ⭐`);
            if (spec.id === "park_tech") {
                const boost = spec.coinBoostPctByTier[Math.min(spec.coinBoostPctByTier.length - 1, stats.tier - 1)];
                outputParts.push(`+${Math.round(boost * (stats.connected ? 1 : 0.25))}% Nearby 🪙`);
            }
            const outputSummary = outputParts.join(" • ") || spec.shortEffect;

            const utilParts = [];
            if (stats.powerDemand > 0) utilParts.push(`-${stats.powerDemand} MW`);
            if (stats.waterDemand > 0) utilParts.push(`-${stats.waterDemand} kL`);
            const utilSummary = utilParts.join(" • ") || "Self-Sustaining";

            this.inspectorEl.innerHTML = `
                <div class="inspector-card">
                    <div class="inspector-header">
                        <div class="inspector-title-row">
                            <span class="inspector-icon">${spec.icon}</span>
                            <div>
                                <h4 class="inspector-title">${stats.displayName}</h4>
                                <span class="inspector-subtitle">${spec.category.toUpperCase()} • TILE (${x}, ${y})</span>
                            </div>
                        </div>
                        <button type="button" class="inspector-close-btn" id="inspector-close-btn" aria-label="Close">✕</button>
                    </div>
                    <div class="inspector-body">
                        <div class="inspector-stat">
                            <span class="inspector-stat-label">Road Access</span>
                            <span class="inspector-stat-val ${roadClass}">${roadText}</span>
                        </div>
                        <div class="inspector-stat">
                            <span class="inspector-stat-label">Output</span>
                            <span class="inspector-stat-val text-emerald">${outputSummary}</span>
                        </div>
                        <div class="inspector-stat">
                            <span class="inspector-stat-label">Utilities</span>
                            <span class="inspector-stat-val">${utilSummary}</span>
                        </div>
                        ${stats.adjacencyBonusPct > 0 ? `
                        <div class="inspector-stat inspector-synergy-stat">
                            <span class="inspector-stat-label">Adjacency Bonus</span>
                            <span class="inspector-stat-val text-emerald">${stats.adjacencyLabel}</span>
                        </div>` : (spec.toolId === "residential" || spec.toolId === "commerce" ? `
                        <div class="inspector-stat">
                            <span class="inspector-stat-label">Adjacency Tip</span>
                            <span class="inspector-stat-val">${spec.toolId === "residential" ? "+15% 🪙 next to Park" : "+15% 🪙 next to Industry"}</span>
                        </div>` : "")}
                    </div>
                    <div class="inspector-actions">
                        <button type="button" id="inspector-move-btn" class="inspector-action-btn move">
                            <span>📍 Move</span>
                        </button>
                    </div>
                </div>
            `;

            this.inspectorEl.style.display = "block";

            const closeBtn = document.getElementById("inspector-close-btn");
            if (closeBtn) {
                closeBtn.addEventListener("click", () => this.dismissInspector());
            }

            const moveBtn = document.getElementById("inspector-move-btn");
            if (moveBtn) {
                moveBtn.addEventListener("click", () => {
                    this.startMoveBuilding(building, x, y);
                });
            }
        },

        dismissInspector() {
            if (this.inspectorEl) {
                this.inspectorEl.style.display = "none";
            }
            this.selectedBuilding = null;
            this.selectedTile = null;
            this.render();
        },

        // --------------------------------------------------------------------
        // Rendering Loop
        // --------------------------------------------------------------------
        requestRender() {
            if (!pendingRender) {
                pendingRender = true;
                requestAnimationFrame(() => {
                    pendingRender = false;
                    this.render();
                });
            }
        },

        render() {
            if (!this.ctx || !this.canvas) return;

            const ctx = this.ctx;
            const width = this.canvas.width / this.dpr;
            const height = this.canvas.height / this.dpr;

            // Reset transform & clear
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

            // Scale by DPR
            ctx.scale(this.dpr, this.dpr);

            // Bright airy daytime sky gradient
            const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
            bgGrad.addColorStop(0, "#8cc9f0");
            bgGrad.addColorStop(0.35, "#bfe3fa");
            bgGrad.addColorStop(0.72, "#e4f3fd");
            bgGrad.addColorStop(1, "#f6fbff");
            ctx.fillStyle = bgGrad;
            ctx.fillRect(0, 0, width, height);

            // Subtle lightweight atmospheric cloud bands (no blur filters)
            ctx.fillStyle = "rgba(255, 255, 255, 0.34)";
            ctx.beginPath();
            ctx.ellipse(width * 0.18, height * 0.16, 130, 26, 0, 0, Math.PI * 2);
            ctx.ellipse(width * 0.25, height * 0.145, 75, 20, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = "rgba(255, 255, 255, 0.26)";
            ctx.beginPath();
            ctx.ellipse(width * 0.78, height * 0.22, 150, 28, 0, 0, Math.PI * 2);
            ctx.ellipse(width * 0.84, height * 0.205, 85, 22, 0, 0, Math.PI * 2);
            ctx.fill();

            // Apply camera transform
            ctx.save();
            ctx.translate(this.camera.x, this.camera.y);
            ctx.scale(this.camera.zoom, this.camera.zoom);

            // 0. Soft Drop Shadow beneath floating island
            this.drawIslandShadow(ctx);

            // 1. Draw Layered 3D Island Base Skirt
            this.drawIslandCliffs(ctx);

            // 2. Draw Base Diamond Terrain Tiles, Grass & Pond
            this.drawTerrainTiles(ctx);

            // 3. Draw Seamless Roads (Sidewalks, Curbs & Markings)
            this.drawRoads(ctx);

            // 3b. Draw Grounded Blue Selection Highlight UNDERNEATH Buildings
            this.drawTileSelectionHighlight(ctx);

            // 4. Draw Depth-Sorted Objects & Buildings
            this.drawObjectsAndBuildings(ctx);

            // 5. Draw Hover & Placement Preview
            this.drawHighlightsAndPreview(ctx);

            // 6. Draw Lightweight Floating Income Popups
            this.drawFloatingPopups(ctx);

            ctx.restore();
        },

        // --------------------------------------------------------------------
        // Floating Economy Popups (1.2s upward drift + fade)
        // --------------------------------------------------------------------
        spawnFloatingPopup(x, y, text, color = "#047857") {
            if (!this.isValidTile(x, y) || !text) return;
            const now = Date.now();
            if (this.floatingPopups.length >= 24) {
                this.floatingPopups.shift();
            }
            this.floatingPopups.push({
                x,
                y,
                text,
                color,
                createdAt: now,
                duration: 1200
            });
            this.startPopupLoop();
        },

        startPopupLoop() {
            if (this.popupAnimFrameId !== null) return;
            const step = () => {
                const now = Date.now();
                this.floatingPopups = this.floatingPopups.filter(p => (now - p.createdAt) < p.duration);
                this.render();
                if (this.floatingPopups.length > 0) {
                    this.popupAnimFrameId = requestAnimationFrame(step);
                } else {
                    this.popupAnimFrameId = null;
                }
            };
            this.popupAnimFrameId = requestAnimationFrame(step);
        },

        drawFloatingPopups(ctx) {
            if (!this.floatingPopups || this.floatingPopups.length === 0) return;
            const now = Date.now();
            this.floatingPopups = this.floatingPopups.filter(p => (now - p.createdAt) < p.duration);
            if (this.floatingPopups.length === 0) return;

            ctx.save();
            ctx.font = "800 10.5px Inter, system-ui, sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";

            this.floatingPopups.forEach(p => {
                const progress = Math.max(0, Math.min(1, (now - p.createdAt) / p.duration));
                const { screenX, screenY } = gridToScreen(p.x, p.y);
                const cx = screenX + TILE_WIDTH / 2;
                const yPos = screenY - 12 - progress * 26;
                const alpha = 1 - progress * progress;

                ctx.globalAlpha = Math.max(0, alpha);
                ctx.lineWidth = 3;
                ctx.strokeStyle = "rgba(255, 255, 255, 0.94)";
                ctx.strokeText(p.text, cx, yPos);
                ctx.fillStyle = p.color || "#047857";
                ctx.fillText(p.text, cx, yPos);
            });

            ctx.restore();
        },

        // --------------------------------------------------------------------
        // Soft Floating Island Drop Shadow
        // --------------------------------------------------------------------
        drawIslandShadow(ctx) {
            const top = gridToScreen(0, 0);
            const right = gridToScreen(this.gridSize - 1, 0);
            const bottom = gridToScreen(this.gridSize - 1, this.gridSize - 1);
            const left = gridToScreen(0, this.gridSize - 1);

            const pTop = { x: top.screenX + TILE_WIDTH / 2, y: top.screenY };
            const pRight = { x: right.screenX + TILE_WIDTH, y: right.screenY + TILE_HEIGHT / 2 };
            const pBottom = { x: bottom.screenX + TILE_WIDTH / 2, y: bottom.screenY + TILE_HEIGHT };
            const pLeft = { x: left.screenX, y: left.screenY + TILE_HEIGHT / 2 };

            const layers = [
                { ox: 8, oy: 44, pad: 10, color: "rgba(15, 23, 42, 0.07)" },
                { ox: 5, oy: 36, pad: 2, color: "rgba(15, 23, 42, 0.11)" }
            ];

            layers.forEach(l => {
                ctx.fillStyle = l.color;
                ctx.beginPath();
                ctx.moveTo(pTop.x + l.ox, pTop.y + l.oy - l.pad * 0.6);
                ctx.lineTo(pRight.x + l.ox + l.pad, pRight.y + l.oy);
                ctx.lineTo(pBottom.x + l.ox, pBottom.y + l.oy + l.pad * 0.6);
                ctx.lineTo(pLeft.x + l.ox - l.pad, pLeft.y + l.oy);
                ctx.closePath();
                ctx.fill();
            });
        },

        // --------------------------------------------------------------------
        // 3D Island Layered Cutaway Base Skirt
        // --------------------------------------------------------------------
        drawIslandCliffs(ctx) {
            const grassLip = 5;
            const topsoilDepth = 7;
            const totalDepth = 26;

            // Bottom-right edge (x = gridSize - 1, y = 0 to gridSize - 1) — Shaded side
            for (let y = 0; y < this.gridSize; y++) {
                const x = this.gridSize - 1;
                const { screenX, screenY } = gridToScreen(x, y);
                const pRight = { x: screenX + TILE_WIDTH, y: screenY + TILE_HEIGHT / 2 };
                const pBottom = { x: screenX + TILE_WIDTH / 2, y: screenY + TILE_HEIGHT };
                const shade = tileHash(x, y) > 0.5 ? "#5f4128" : "#68472c";

                // 1. Overhanging grass lip
                ctx.fillStyle = "#488b37";
                ctx.beginPath();
                ctx.moveTo(pBottom.x, pBottom.y);
                ctx.lineTo(pRight.x, pRight.y);
                ctx.lineTo(pRight.x, pRight.y + grassLip);
                ctx.lineTo(pBottom.x, pBottom.y + grassLip);
                ctx.closePath();
                ctx.fill();

                // 2. Upper topsoil band
                ctx.fillStyle = "#7c5735";
                ctx.beginPath();
                ctx.moveTo(pBottom.x, pBottom.y + grassLip);
                ctx.lineTo(pRight.x, pRight.y + grassLip);
                ctx.lineTo(pRight.x, pRight.y + grassLip + topsoilDepth);
                ctx.lineTo(pBottom.x, pBottom.y + grassLip + topsoilDepth);
                ctx.closePath();
                ctx.fill();

                // 3. Lower subsoil / earth layer
                ctx.fillStyle = shade;
                ctx.beginPath();
                ctx.moveTo(pBottom.x, pBottom.y + grassLip + topsoilDepth);
                ctx.lineTo(pRight.x, pRight.y + grassLip + topsoilDepth);
                ctx.lineTo(pRight.x, pRight.y + totalDepth);
                ctx.lineTo(pBottom.x, pBottom.y + totalDepth);
                ctx.closePath();
                ctx.fill();

                // Clean subtle bottom border
                ctx.strokeStyle = "rgba(42, 26, 14, 0.38)";
                ctx.lineWidth = 0.7;
                ctx.beginPath();
                ctx.moveTo(pBottom.x, pBottom.y + totalDepth);
                ctx.lineTo(pRight.x, pRight.y + totalDepth);
                ctx.stroke();
            }

            // Bottom-left edge (y = gridSize - 1, x = 0 to gridSize - 1) — Sunlit side
            for (let x = 0; x < this.gridSize; x++) {
                const y = this.gridSize - 1;
                const { screenX, screenY } = gridToScreen(x, y);
                const pLeft = { x: screenX, y: screenY + TILE_HEIGHT / 2 };
                const pBottom = { x: screenX + TILE_WIDTH / 2, y: screenY + TILE_HEIGHT };
                const shade = tileHash(x, y) > 0.5 ? "#87603e" : "#8f6743";

                // 1. Overhanging grass lip (sunlit)
                ctx.fillStyle = "#66b04d";
                ctx.beginPath();
                ctx.moveTo(pLeft.x, pLeft.y);
                ctx.lineTo(pBottom.x, pBottom.y);
                ctx.lineTo(pBottom.x, pBottom.y + grassLip);
                ctx.lineTo(pLeft.x, pLeft.y + grassLip);
                ctx.closePath();
                ctx.fill();

                // 2. Upper topsoil band (sunlit)
                ctx.fillStyle = "#a5794e";
                ctx.beginPath();
                ctx.moveTo(pLeft.x, pLeft.y + grassLip);
                ctx.lineTo(pBottom.x, pBottom.y + grassLip);
                ctx.lineTo(pBottom.x, pBottom.y + grassLip + topsoilDepth);
                ctx.lineTo(pLeft.x, pLeft.y + grassLip + topsoilDepth);
                ctx.closePath();
                ctx.fill();

                // 3. Lower subsoil / earth layer (sunlit)
                ctx.fillStyle = shade;
                ctx.beginPath();
                ctx.moveTo(pLeft.x, pLeft.y + grassLip + topsoilDepth);
                ctx.lineTo(pBottom.x, pBottom.y + grassLip + topsoilDepth);
                ctx.lineTo(pBottom.x, pBottom.y + totalDepth);
                ctx.lineTo(pLeft.x, pLeft.y + totalDepth);
                ctx.closePath();
                ctx.fill();

                // Subtle sunlit highlight line under grass lip
                ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
                ctx.lineWidth = 0.6;
                ctx.beginPath();
                ctx.moveTo(pLeft.x, pLeft.y + grassLip);
                ctx.lineTo(pBottom.x, pBottom.y + grassLip);
                ctx.stroke();

                // Clean subtle bottom border
                ctx.strokeStyle = "rgba(42, 26, 14, 0.35)";
                ctx.lineWidth = 0.7;
                ctx.beginPath();
                ctx.moveTo(pLeft.x, pLeft.y + totalDepth);
                ctx.lineTo(pBottom.x, pBottom.y + totalDepth);
                ctx.stroke();
            }
        },

        // --------------------------------------------------------------------
        // Base Diamond Terrain, Grass Variation & Natural Seamless Pond
        // --------------------------------------------------------------------
        drawTerrainTiles(ctx) {
            const isPlacementMode = this.selectedTool === "road" || this.selectedTool === "move" || Boolean(CITY_CATEGORIES[this.selectedTool]);
            const waterTiles = [];

            for (let y = 0; y < this.gridSize; y++) {
                for (let x = 0; x < this.gridSize; x++) {
                    const tile = this.grid[y][x];
                    const { screenX, screenY } = gridToScreen(x, y);

                    if (tile.type === "water") {
                        waterTiles.push({ tile, x, y, screenX, screenY });
                        continue;
                    }

                    // Deterministic organic grass variation
                    const hash = tileHash(x, y);
                    const grassFill = GRASS_SHADES[Math.floor(hash * GRASS_SHADES.length)];

                    traceTileDiamond(ctx, screenX, screenY);
                    ctx.fillStyle = grassFill;
                    ctx.fill();

                    ctx.strokeStyle = grassFill;
                    ctx.lineWidth = 0.5;
                    ctx.stroke();

                    // Subtle organic grass flecks on open meadow tiles
                    if (tile.type === "grass" && hash > 0.68) {
                        const p1 = tileUV(screenX, screenY, 0.32 + hash * 0.25, 0.35 + (hash * 0.3) % 0.28);
                        const p2 = tileUV(screenX, screenY, 0.58 - (hash * 0.2), 0.62 - (hash * 0.15));
                        ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
                        ctx.lineWidth = 0.9;
                        ctx.beginPath();
                        ctx.moveTo(p1.x, p1.y);
                        ctx.lineTo(p1.x - 1.5, p1.y - 2.5);
                        ctx.moveTo(p2.x, p2.y);
                        ctx.lineTo(p2.x + 1.5, p2.y - 2.2);
                        ctx.stroke();
                    }

                    // Soft lawn / plaza base pad under buildings
                    if (tile.building || CITY_CATEGORIES[tile.type]) {
                        const isCivic = tile.type === "parks" || tile.type === "education" || tile.type === "commerce";
                        const outerPad = isCivic ? "rgba(226, 232, 240, 0.52)" : "rgba(235, 241, 232, 0.38)";
                        const innerPad = isCivic ? "rgba(241, 245, 249, 0.65)" : "rgba(226, 232, 240, 0.42)";
                        fillTileRect(ctx, screenX, screenY, 0.14, 0.14, 0.86, 0.86, outerPad);
                        fillTileRect(ctx, screenX, screenY, 0.20, 0.20, 0.80, 0.80, innerPad);
                    }

                    // Grid lines: barely perceptible in Inspect mode, clear in Placement/Move mode
                    if (tile.type !== "road") {
                        traceTileDiamond(ctx, screenX, screenY);
                        if (isPlacementMode) {
                            ctx.strokeStyle = "rgba(255, 255, 255, 0.36)";
                            ctx.lineWidth = 0.85;
                        } else {
                            ctx.strokeStyle = "rgba(255, 255, 255, 0.09)";
                            ctx.lineWidth = 0.45;
                        }
                        ctx.stroke();
                    }
                }
            }

            if (waterTiles.length > 0) {
                this.drawWaterPond(ctx, waterTiles);
            }
        },

        // Seamless 3-pass pond renderer: zero dividing borders between adjacent water tiles
        drawWaterPond(ctx, waterTiles) {
            const bank = 0.10;
            const rim = 0.035;
            const waterDrop = 2.2;
            const seamOverlap = 0.015;

            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

            // Pass 1: Grass perimeter, earthen shoreline rim, and recessed bank walls ONLY along non-water edges
            waterTiles.forEach(item => {
                const { x, y, screenX, screenY } = item;
                const wN = this.hasWater(x - 1, y);
                const wE = this.hasWater(x, y - 1);
                const wS = this.hasWater(x + 1, y);
                const wW = this.hasWater(x, y + 1);
                item.wN = wN; item.wE = wE; item.wS = wS; item.wW = wW;
                item.hash = tileHash(x, y);

                minX = Math.min(minX, screenX);
                minY = Math.min(minY, screenY);
                maxX = Math.max(maxX, screenX + TILE_WIDTH);
                maxY = Math.max(maxY, screenY + TILE_HEIGHT);

                const grassFill = GRASS_SHADES[Math.floor(item.hash * GRASS_SHADES.length)];
                traceTileDiamond(ctx, screenX, screenY);
                ctx.fillStyle = grassFill;
                ctx.fill();
                ctx.strokeStyle = grassFill;
                ctx.lineWidth = 0.6;
                ctx.stroke();

                const u0 = wN ? -seamOverlap : bank;
                const v0 = wE ? -seamOverlap : bank;
                const u1 = wS ? 1 + seamOverlap : 1 - bank;
                const v1 = wW ? 1 + seamOverlap : 1 - bank;
                item.u0 = u0; item.v0 = v0; item.u1 = u1; item.v1 = v1;

                if (!wN || !wE || !wS || !wW) {
                    fillTileRect(
                        ctx, screenX, screenY,
                        wN ? 0 : bank - rim, wE ? 0 : bank - rim,
                        wS ? 1 : 1 - bank + rim, wW ? 1 : 1 - bank + rim,
                        "rgba(122, 102, 68, 0.65)"
                    );
                }

                if (!wN) {
                    const a = tileUV(screenX, screenY, wE ? 0 : bank, wE ? 0 : bank);
                    const b = tileUV(screenX, screenY, wE ? 0 : bank, wW ? 1 : 1 - bank);
                    ctx.fillStyle = "#6c5838";
                    ctx.beginPath();
                    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
                    ctx.lineTo(b.x, b.y + waterDrop); ctx.lineTo(a.x, a.y + waterDrop);
                    ctx.closePath(); ctx.fill();
                }
                if (!wE) {
                    const a = tileUV(screenX, screenY, wN ? 0 : bank, bank);
                    const b = tileUV(screenX, screenY, wS ? 1 : 1 - bank, bank);
                    ctx.fillStyle = "#866e49";
                    ctx.beginPath();
                    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
                    ctx.lineTo(b.x, b.y + waterDrop); ctx.lineTo(a.x, a.y + waterDrop);
                    ctx.closePath(); ctx.fill();
                }
            });

            // Pass 2: Shared pond-wide gradient fill with slight overlap along shared edges
            const pondGrad = ctx.createLinearGradient(minX, minY + waterDrop, maxX, maxY + waterDrop);
            pondGrad.addColorStop(0, "#22d3ee");
            pondGrad.addColorStop(0.45, "#0ea5e9");
            pondGrad.addColorStop(1, "#0369a1");

            waterTiles.forEach(item => {
                fillTileRect(ctx, item.screenX, item.screenY, item.u0, item.v0, item.u1, item.v1, pondGrad, waterDrop);
            });

            // Pass 3: Subtle surface shimmer strokes
            ctx.strokeStyle = "rgba(224, 242, 254, 0.52)";
            ctx.lineWidth = 1.1;
            ctx.lineCap = "round";
            waterTiles.forEach(item => {
                const s1 = tileUV(item.screenX, item.screenY, 0.34 + item.hash * 0.14, 0.36 + item.hash * 0.12, waterDrop);
                const s2 = tileUV(item.screenX, item.screenY, 0.56 - item.hash * 0.10, 0.64 - item.hash * 0.08, waterDrop);
                ctx.beginPath();
                ctx.moveTo(s1.x - 5, s1.y); ctx.lineTo(s1.x + 4, s1.y);
                ctx.moveTo(s2.x - 3.5, s2.y); ctx.lineTo(s2.x + 3.5, s2.y);
                ctx.stroke();
            });
        },

        // --------------------------------------------------------------------
        // Seamless Road Rendering, Uniform Outer Curbs & Markings
        // --------------------------------------------------------------------
        drawRoads(ctx) {
            for (let y = 0; y < this.gridSize; y++) {
                for (let x = 0; x < this.gridSize; x++) {
                    if (this.grid[y][x].type === "road") {
                        const { screenX, screenY } = gridToScreen(x, y);
                        this.drawRoadTile(ctx, screenX, screenY, x, y);
                    }
                }
            }
        },

        drawRoadTile(ctx, x, y, gridX, gridY) {
            const north = this.hasRoad(gridX - 1, gridY); // u = 0 edge
            const east = this.hasRoad(gridX, gridY - 1);  // v = 0 edge
            const south = this.hasRoad(gridX + 1, gridY); // u = 1 edge
            const west = this.hasRoad(gridX, gridY + 1);  // v = 1 edge

            const nw = this.hasRoad(gridX - 1, gridY - 1);
            const ne = this.hasRoad(gridX + 1, gridY - 1);
            const se = this.hasRoad(gridX + 1, gridY + 1);
            const sw = this.hasRoad(gridX - 1, gridY + 1);

            const m = 0.16; // Uniform sidewalk margin in local tile UV space
            const eps = 0.012; // Tiny internal overlap to prevent anti-aliasing seams

            // 1. Uniform Sidewalk Base across the full tile
            fillTileRect(ctx, x, y, 0, 0, 1, 1, ROAD_COLORS.SIDEWALK);

            // Seal shared sidewalk boundaries cleanly
            ctx.strokeStyle = ROAD_COLORS.SIDEWALK;
            ctx.lineWidth = 0.7;
            if (north) {
                const a = tileUV(x, y, 0, 0);
                const b = tileUV(x, y, 0, 1);
                ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
            }
            if (east) {
                const a = tileUV(x, y, 0, 0);
                const b = tileUV(x, y, 1, 0);
                ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
            }

            // Outer sidewalk curb edges ONLY where bordering non-road tiles
            const drawEdge = (u0, v0, u1, v1, color, width) => {
                const a = tileUV(x, y, u0, v0);
                const b = tileUV(x, y, u1, v1);
                ctx.strokeStyle = color;
                ctx.lineWidth = width;
                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(b.x, b.y);
                ctx.stroke();
            };

            if (!north) drawEdge(0, 0, 0, 1, ROAD_COLORS.SIDEWALK_HIGHLIGHT, 1.0);
            if (!east) drawEdge(0, 0, 1, 0, ROAD_COLORS.CURB_LIGHT, 0.9);
            if (!south) drawEdge(1, 0, 1, 1, ROAD_COLORS.CURB_DARK, 1.0);
            if (!west) drawEdge(0, 1, 1, 1, ROAD_COLORS.CURB_LIGHT, 0.9);

            // 2. Seamless Asphalt Surface
            fillTileRect(ctx, x, y, m, m, 1 - m, 1 - m, ROAD_COLORS.ASPHALT);
            if (north) fillTileRect(ctx, x, y, 0, m, m + eps, 1 - m, ROAD_COLORS.ASPHALT);
            if (south) fillTileRect(ctx, x, y, 1 - m - eps, m, 1, 1 - m, ROAD_COLORS.ASPHALT);
            if (east) fillTileRect(ctx, x, y, m, 0, 1 - m, m + eps, ROAD_COLORS.ASPHALT);
            if (west) fillTileRect(ctx, x, y, m, 1 - m - eps, 1 - m, 1, ROAD_COLORS.ASPHALT);

            // Fill diagonal corners only when forming a continuous 2x2 paved plaza
            if (north && east && nw) fillTileRect(ctx, x, y, 0, 0, m + eps, m + eps, ROAD_COLORS.ASPHALT);
            if (east && south && ne) fillTileRect(ctx, x, y, 1 - m - eps, 0, 1, m + eps, ROAD_COLORS.ASPHALT);
            if (south && west && se) fillTileRect(ctx, x, y, 1 - m - eps, 1 - m - eps, 1, 1, ROAD_COLORS.ASPHALT);
            if (west && north && sw) fillTileRect(ctx, x, y, 0, 1 - m - eps, m + eps, 1, ROAD_COLORS.ASPHALT);

            // Seal asphalt seams across connected road boundaries
            if (north) drawEdge(0, m, 0, 1 - m, ROAD_COLORS.ASPHALT, 1.1);
            if (east) drawEdge(m, 0, 1 - m, 0, ROAD_COLORS.ASPHALT, 1.1);
            if (south) drawEdge(1, m, 1, 1 - m, ROAD_COLORS.ASPHALT, 1.1);
            if (west) drawEdge(m, 1, 1 - m, 1, ROAD_COLORS.ASPHALT, 1.1);

            // 3. Crisp Inner Curb Lines between Sidewalk & Asphalt
            if (!north) drawEdge(m, m, m, 1 - m, ROAD_COLORS.CURB_DARK, 0.9);
            if (!south) drawEdge(1 - m, m, 1 - m, 1 - m, ROAD_COLORS.SIDEWALK_HIGHLIGHT, 0.9);
            if (!east) drawEdge(m, m, 1 - m, m, ROAD_COLORS.CURB_DARK, 0.9);
            if (!west) drawEdge(m, 1 - m, 1 - m, 1 - m, ROAD_COLORS.SIDEWALK_HIGHLIGHT, 0.9);

            // Short corner curb returns around connected arms
            if (north && (!east || !nw)) drawEdge(0, m, m, m, ROAD_COLORS.CURB_DARK, 0.9);
            if (north && (!west || !sw)) drawEdge(0, 1 - m, m, 1 - m, ROAD_COLORS.SIDEWALK_HIGHLIGHT, 0.9);
            if (south && (!east || !ne)) drawEdge(1 - m, m, 1, m, ROAD_COLORS.CURB_DARK, 0.9);
            if (south && (!west || !se)) drawEdge(1 - m, 1 - m, 1, 1 - m, ROAD_COLORS.SIDEWALK_HIGHLIGHT, 0.9);
            if (east && (!north || !nw)) drawEdge(m, 0, m, m, ROAD_COLORS.CURB_DARK, 0.9);
            if (east && (!south || !ne)) drawEdge(1 - m, 0, 1 - m, m, ROAD_COLORS.SIDEWALK_HIGHLIGHT, 0.9);
            if (west && (!north || !sw)) drawEdge(m, 1 - m, m, 1, ROAD_COLORS.CURB_DARK, 0.9);
            if (west && (!south || !se)) drawEdge(1 - m, 1 - m, 1 - m, 1, ROAD_COLORS.SIDEWALK_HIGHLIGHT, 0.9);

            // 4. Crisp Road Markings (Dashed Yellow Centerlines & Crosswalks)
            const connCount = (north ? 1 : 0) + (east ? 1 : 0) + (south ? 1 : 0) + (west ? 1 : 0);

            if (connCount >= 3) {
                // T-junction or 4-way intersection: clean open asphalt center + crosswalk stripes
                const drawCrosswalk = (arm) => {
                    const stripes = [0.25, 0.40, 0.55, 0.70];
                    stripes.forEach(s => {
                        if (arm === "north") fillTileRect(ctx, x, y, 0.04, s, 0.14, s + 0.075, ROAD_COLORS.LANE_MARKING);
                        if (arm === "south") fillTileRect(ctx, x, y, 0.86, s, 0.96, s + 0.075, ROAD_COLORS.LANE_MARKING);
                        if (arm === "east") fillTileRect(ctx, x, y, s, 0.04, s + 0.075, 0.14, ROAD_COLORS.LANE_MARKING);
                        if (arm === "west") fillTileRect(ctx, x, y, s, 0.86, s + 0.075, 0.96, ROAD_COLORS.LANE_MARKING);
                    });
                };
                if (north) drawCrosswalk("north");
                if (east) drawCrosswalk("east");
                if (south) drawCrosswalk("south");
                if (west) drawCrosswalk("west");
                return;
            }

            // Straight segments, L-turns, and dead-ends: neat dashed yellow centerlines
            ctx.strokeStyle = ROAD_COLORS.CENTER_LINE;
            ctx.lineWidth = 1.3;
            ctx.lineCap = "round";

            if (north && south && !east && !west) {
                drawEdge(0.08, 0.5, 0.38, 0.5, ROAD_COLORS.CENTER_LINE, 1.3);
                drawEdge(0.62, 0.5, 0.92, 0.5, ROAD_COLORS.CENTER_LINE, 1.3);
            } else if (east && west && !north && !south) {
                drawEdge(0.5, 0.08, 0.5, 0.38, ROAD_COLORS.CENTER_LINE, 1.3);
                drawEdge(0.5, 0.62, 0.5, 0.92, ROAD_COLORS.CENTER_LINE, 1.3);
            } else if (connCount === 2) {
                // Smooth curved dashed turn
                const start = north ? tileUV(x, y, 0.06, 0.5)
                    : south ? tileUV(x, y, 0.94, 0.5)
                    : tileUV(x, y, 0.5, 0.06);
                const end = (east && !north && !south) ? tileUV(x, y, 0.5, 0.06)
                    : (east && (north || south)) ? tileUV(x, y, 0.5, 0.06)
                    : tileUV(x, y, 0.5, 0.94);
                const ctrl = tileUV(x, y, 0.5, 0.5);
                ctx.save();
                ctx.setLineDash([4, 3]);
                ctx.beginPath();
                ctx.moveTo(start.x, start.y);
                ctx.quadraticCurveTo(ctrl.x, ctrl.y, end.x, end.y);
                ctx.stroke();
                ctx.restore();
            } else if (connCount === 1) {
                if (north) drawEdge(0.08, 0.5, 0.40, 0.5, ROAD_COLORS.CENTER_LINE, 1.3);
                if (south) drawEdge(0.60, 0.5, 0.92, 0.5, ROAD_COLORS.CENTER_LINE, 1.3);
                if (east) drawEdge(0.5, 0.08, 0.5, 0.40, ROAD_COLORS.CENTER_LINE, 1.3);
                if (west) drawEdge(0.5, 0.60, 0.5, 0.92, ROAD_COLORS.CENTER_LINE, 1.3);
            }
        },

        // --------------------------------------------------------------------
        // Grounded Tile Selection Highlight (Strictly Underneath Buildings)
        // --------------------------------------------------------------------
        drawTileSelectionHighlight(ctx) {
            if (this.selectedTile && this.isValidTile(this.selectedTile.x, this.selectedTile.y)) {
                const { screenX, screenY } = gridToScreen(this.selectedTile.x, this.selectedTile.y);

                traceTileDiamond(ctx, screenX, screenY, 0.5);
                ctx.fillStyle = "rgba(14, 165, 233, 0.22)";
                ctx.fill();

                ctx.strokeStyle = "rgba(56, 189, 248, 0.42)";
                ctx.lineWidth = 4.2;
                ctx.stroke();

                ctx.strokeStyle = "#0284c7";
                ctx.lineWidth = 2.0;
                ctx.stroke();
            }

            if (this.selectedTool === "move" && this.movingBuilding) {
                const { fromX, fromY } = this.movingBuilding;
                const { screenX, screenY } = gridToScreen(fromX, fromY);
                traceTileDiamond(ctx, screenX, screenY, 0.5);
                ctx.fillStyle = "rgba(245, 158, 11, 0.22)";
                ctx.fill();
                ctx.strokeStyle = "#f59e0b";
                ctx.lineWidth = 2.0;
                ctx.stroke();
            }
        },

        // --------------------------------------------------------------------
        // Depth-Sorted Objects & Buildings (Painter's Algorithm)
        // --------------------------------------------------------------------
        drawObjectsAndBuildings(ctx) {
            const renderQueue = [];

            for (let y = 0; y < this.gridSize; y++) {
                for (let x = 0; x < this.gridSize; x++) {
                    const tile = this.grid[y][x];

                    if (tile.type === "residential" || tile.building) {
                        renderQueue.push({
                            type: "building",
                            tile,
                            x,
                            y,
                            depth: x + y
                        });
                    } else if (tile.type === "tree") {
                        renderQueue.push({
                            type: "tree",
                            tile,
                            x,
                            y,
                            depth: x + y
                        });
                    }
                }
            }

            // Stable depth sort: from back (smallest depth) to front
            renderQueue.sort((a, b) => {
                if (a.depth !== b.depth) return a.depth - b.depth;
                return a.y - b.y;
            });

            // Render in sorted order
            renderQueue.forEach(item => {
                const { screenX, screenY } = gridToScreen(item.x, item.y);
                if (item.type === "building") {
                    this.drawBuilding(ctx, screenX, screenY, item.tile);
                } else if (item.type === "tree") {
                    this.drawTreeSprite(ctx, screenX, screenY, item.x, item.y);
                }
            });
        },

        // Unified isometric building renderer — completely flush on tile diamond with tight contact shadows
        drawBuilding(ctx, screenX, screenY, tile, isPreview = false, overrideVariantId = null) {
            const building = tile ? tile.building : null;
            const variantId = overrideVariantId || (building && (building.variantId || building.type)) || CATEGORY_TO_VARIANT[tile && tile.type] || "house_small";
            const tier = isPreview ? 1 : Math.max(1, Math.min(3, (building && (building.tier || building.level)) || 1));

            if (!isPreview) {
                // Subtle flat directional cast shadow on the grass (top-left sun -> bottom-right)
                fillTileRect(ctx, screenX, screenY, 0.24, 0.24, 0.92, 0.92, "rgba(15, 23, 42, 0.10)", 1.0);
                // Tight isometric contact shadow hugging the building footprint edges
                const padMin = variantId === "house_large" ? 0.12 : 0.16;
                const padMax = variantId === "house_large" ? 0.92 : 0.88;
                fillTileRect(ctx, screenX, screenY, padMin, padMin, padMax, padMax, "rgba(15, 23, 42, 0.19)", 0.5);
            }

            if (variantId === "house_small" || variantId === "house_medium" || variantId === "house_large") {
                this.drawResidentialBuilding(ctx, screenX, screenY, variantId, isPreview);
            } else if (variantId === "commerce_cafe") {
                this.drawCommerceCafe(ctx, screenX, screenY, tier);
            } else if (variantId === "service_solar") {
                this.drawSolarGrid(ctx, screenX, screenY, tier);
            } else if (variantId === "service_water") {
                this.drawWaterStation(ctx, screenX, screenY, tier);
            } else if (variantId === "industry_foundry") {
                this.drawIndustryFoundry(ctx, screenX, screenY, tier);
            } else if (variantId === "education_academy") {
                this.drawEducationAcademy(ctx, screenX, screenY, tier);
            } else if (variantId === "park_tech") {
                this.drawTechPark(ctx, screenX, screenY, tier);
            } else {
                this.drawResidentialBuilding(ctx, screenX, screenY, "house_small", isPreview);
            }
        },

        // Legacy alias preserved for compatibility
        drawHouseSprite(ctx, screenX, screenY, tile, isPreview = false) {
            return this.drawBuilding(ctx, screenX, screenY, tile, isPreview, "house_small");
        },

        drawResidentialBuilding(ctx, screenX, screenY, variantId = "house_small", isPreview = false) {
            const cx = screenX + TILE_WIDTH / 2;
            const img = images.house_small;

            if (variantId === "house_small") {
                if (img && img.complete && img.naturalWidth > 0) {
                    const destWidth = TILE_WIDTH * 1.18;
                    const destHeight = destWidth;
                    const drawX = cx - destWidth / 2;
                    // Anchor sprite bottom flush with bottom diamond vertex
                    const drawY = screenY + TILE_HEIGHT * 0.965 - destHeight * 0.887;
                    ctx.drawImage(img, drawX, drawY, destWidth, destHeight);
                    return;
                }
                this.drawProceduralHouse(ctx, screenX, screenY);
                return;
            }

            if (variantId === "house_medium") {
                this.drawMediumTownhouse(ctx, screenX, screenY);
                return;
            }

            this.drawLargeVilla(ctx, screenX, screenY);
        },

        drawMediumTownhouse(ctx, screenX, screenY) {
            const cx = screenX + TILE_WIDTH / 2;
            const wH = 17;
            const dH = 10.2;
            const baseY = screenY + TILE_HEIGHT - dH - 1;
            const h = 23;

            drawIsoBox(ctx, cx, baseY, wH, dH, h, "#fef9ef", "#e5dfd3", "#d97706", "rgba(92, 64, 51, 0.24)");

            // Stone foundation plinth flush on grass diamond
            ctx.fillStyle = "#94a3b8";
            ctx.beginPath();
            ctx.moveTo(cx - wH, baseY);
            ctx.lineTo(cx, baseY + dH);
            ctx.lineTo(cx, baseY + dH - 3.5);
            ctx.lineTo(cx - wH, baseY - 3.5);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = "#64748b";
            ctx.beginPath();
            ctx.moveTo(cx, baseY + dH);
            ctx.lineTo(cx + wH, baseY);
            ctx.lineTo(cx + wH, baseY - 3.5);
            ctx.lineTo(cx, baseY + dH - 3.5);
            ctx.closePath();
            ctx.fill();

            const ridgeH = 12;
            const topY = baseY - h;
            ctx.fillStyle = "#b45309";
            ctx.beginPath();
            ctx.moveTo(cx - wH - 1.5, topY + 0.5);
            ctx.lineTo(cx, topY + dH + 1);
            ctx.lineTo(cx + 3, topY - ridgeH + 2);
            ctx.lineTo(cx - 5, topY - ridgeH - 1);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = "#92400e";
            ctx.beginPath();
            ctx.moveTo(cx, topY + dH + 1);
            ctx.lineTo(cx + wH + 1.5, topY + 0.5);
            ctx.lineTo(cx + 3, topY - ridgeH + 2);
            ctx.closePath();
            ctx.fill();

            drawIsoBox(ctx, cx + 6, topY - 4, 2.6, 1.6, 8, "#b91c1c", "#991b1b", "#7f1d1d", null);

            ctx.fillStyle = "#bae6fd";
            ctx.strokeStyle = "#78350f";
            ctx.lineWidth = 0.8;
            [[-11, -18], [-5, -15], [-11, -9], [5, -16], [10, -18], [8, -8]].forEach(([ox, oy]) => {
                ctx.fillRect(cx + ox, baseY + oy, 3.6, 4.5);
                ctx.strokeRect(cx + ox, baseY + oy, 3.6, 4.5);
            });

            ctx.fillStyle = "#9a3412";
            ctx.fillRect(cx - 5.5, baseY - 3.5, 4, 6.5);
            ctx.fillStyle = "#15803d";
            ctx.beginPath();
            ctx.arc(cx - 12, baseY + 2, 3.2, 0, Math.PI * 2);
            ctx.fill();
        },

        drawLargeVilla(ctx, screenX, screenY) {
            const cx = screenX + TILE_WIDTH / 2;
            const dH = 11.4;
            const baseY = screenY + TILE_HEIGHT - dH - 1;

            // Stone courtyard terrace flush on tile diamond
            fillTileRect(ctx, screenX, screenY, 0.14, 0.14, 0.88, 0.88, "#cbd5e1");

            const hMain = 26;
            drawIsoBox(ctx, cx - 2, baseY, 19, dH, hMain, "#fffdf7", "#e7e0d2", "#c2410c", "rgba(92, 64, 51, 0.22)");
            drawIsoBox(ctx, cx + 10, baseY + 2, 9, 5.5, 16, "#fefce8", "#ddd6c5", "#0f766e", "rgba(15, 23, 42, 0.2)");

            const topY = baseY - hMain;
            const ridgeH = 13;
            ctx.fillStyle = "#ea580c";
            ctx.beginPath();
            ctx.moveTo(cx - 21.5, topY + 0.5);
            ctx.lineTo(cx - 2, topY + dH + 0.5);
            ctx.lineTo(cx - 2, topY - ridgeH);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = "#c2410c";
            ctx.beginPath();
            ctx.moveTo(cx - 2, topY + dH + 0.5);
            ctx.lineTo(cx + 17.5, topY + 0.5);
            ctx.lineTo(cx - 2, topY - ridgeH);
            ctx.closePath();
            ctx.fill();

            ctx.strokeStyle = "#f8fafc";
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(cx + 2, baseY - 15);
            ctx.lineTo(cx + 10, baseY - 11);
            ctx.lineTo(cx + 18, baseY - 15);
            ctx.stroke();

            drawIsoBox(ctx, cx - 9, topY - 4, 2.8, 1.8, 9, "#a8a29e", "#78716c", "#57534e", null);

            ctx.fillStyle = "#bae6fd";
            ctx.strokeStyle = "#7c2d12";
            ctx.lineWidth = 0.8;
            [[-14, -20], [-8, -17], [-14, -10], [4, -19], [10, -16], [11, -7]].forEach(([ox, oy]) => {
                ctx.fillRect(cx + ox, baseY + oy, 3.8, 5);
                ctx.strokeRect(cx + ox, baseY + oy, 3.8, 5);
            });

            ctx.fillStyle = "#7c2d12";
            ctx.fillRect(cx - 6, baseY - 3, 5, 7.5);

            ctx.fillStyle = "#15803d";
            ctx.beginPath();
            ctx.arc(cx - 16, baseY + 3, 3.6, 0, Math.PI * 2);
            ctx.arc(cx + 17, baseY + 4, 3.4, 0, Math.PI * 2);
            ctx.fill();
        },

        // Fallback procedural small cottage (flush with bottom vertex)
        drawProceduralHouse(ctx, screenX, screenY) {
            const cx = screenX + TILE_WIDTH / 2;
            const dH = 9.6;
            const baseY = screenY + TILE_HEIGHT - dH - 1;
            drawIsoBox(ctx, cx, baseY, 16, dH, 19, "#fffbeb", "#e7e0d2", "#dc2626", "rgba(92, 64, 51, 0.2)");
            ctx.fillStyle = "#b91c1c";
            ctx.beginPath();
            ctx.moveTo(cx, baseY - 29);
            ctx.lineTo(cx + 16, baseY - 19);
            ctx.lineTo(cx, baseY - 19 + dH);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = "#ef4444";
            ctx.beginPath();
            ctx.moveTo(cx, baseY - 29);
            ctx.lineTo(cx - 16, baseY - 19);
            ctx.lineTo(cx, baseY - 19 + dH);
            ctx.closePath();
            ctx.fill();
        },

        drawCommerceCafe(ctx, screenX, screenY, tier = 1) {
            const cx = screenX + TILE_WIDTH / 2;
            const dH = 10.2;
            const baseY = screenY + TILE_HEIGHT - dH - 1;
            const h = 18 + (tier - 1) * 9;

            drawIsoBox(ctx, cx, baseY, 17, dH, h, "#fff7ed", "#e2e8f0", "#0f766e", "rgba(15, 23, 42, 0.18)");

            const awY = baseY - 8;
            ctx.fillStyle = "#0ea5e9";
            ctx.beginPath();
            ctx.moveTo(cx - 17, awY);
            ctx.lineTo(cx - 1, awY + 9);
            ctx.lineTo(cx - 3, awY + 13);
            ctx.lineTo(cx - 19, awY + 4);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = "#f59e0b";
            ctx.fillRect(cx - 12, awY + 3, 4, 4);

            ctx.fillStyle = "#fde68a";
            ctx.fillRect(cx + 4, baseY - 11, 7, 7);

            ctx.fillStyle = "#0f172a";
            ctx.fillRect(cx + 12, baseY - 2, 1.5, 6);
            ctx.fillStyle = "#f97316";
            ctx.beginPath();
            ctx.ellipse(cx + 12.8, baseY - 3, 5.5, 2.8, 0, 0, Math.PI * 2);
            ctx.fill();

            if (tier >= 2) {
                drawIsoBox(ctx, cx - 1, baseY - h, 11, 7, 9, "#e0f2fe", "#bae6fd", "#0284c7", null);
            }
            if (tier === 3) {
                ctx.fillStyle = "#fbbf24";
                ctx.beginPath();
                ctx.arc(cx, baseY - h - 13, 3.5, 0, Math.PI * 2);
                ctx.fill();
            }
        },

        drawSolarGrid(ctx, screenX, screenY, tier = 1) {
            const cx = screenX + TILE_WIDTH / 2;
            const baseY = screenY + TILE_HEIGHT * 0.62;

            fillTileRect(ctx, screenX, screenY, 0.15, 0.15, 0.87, 0.87, "#cbd5e1");

            const panels = tier === 1 ? [[-9, -3], [5, 2]] : [[-12, -5], [-1, 0], [10, 4], [-5, 6]];
            panels.forEach(([ox, oy]) => {
                ctx.fillStyle = "#64748b";
                ctx.fillRect(cx + ox - 1, baseY + oy - 6, 2, 6);
                ctx.fillStyle = "#1d4ed8";
                ctx.beginPath();
                ctx.moveTo(cx + ox - 7, baseY + oy - 8);
                ctx.lineTo(cx + ox + 1, baseY + oy - 12);
                ctx.lineTo(cx + ox + 8, baseY + oy - 6);
                ctx.lineTo(cx + ox, baseY + oy - 2);
                ctx.closePath();
                ctx.fill();
                ctx.strokeStyle = "#93c5fd";
                ctx.lineWidth = 0.8;
                ctx.stroke();
            });

            drawIsoBox(ctx, cx + 11, baseY - 3, 5, 3, 10 + (tier - 1) * 4, "#f8fafc", "#94a3b8", "#334155", null);
            ctx.fillStyle = "#22c55e";
            ctx.beginPath();
            ctx.arc(cx + 11, baseY - 10 - (tier - 1) * 4, 2, 0, Math.PI * 2);
            ctx.fill();
        },

        drawWaterStation(ctx, screenX, screenY, tier = 1) {
            const cx = screenX + TILE_WIDTH / 2;
            const dH = 6.5;
            const baseY = screenY + TILE_HEIGHT - dH - 2;

            drawIsoBox(ctx, cx - 6, baseY, 10, dH, 12, "#e0f2fe", "#bae6fd", "#0284c7", "rgba(15, 23, 42, 0.15)");

            const tankX = cx + 7;
            const tankH = 18 + (tier - 1) * 5;
            ctx.strokeStyle = "#475569";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(tankX - 6, baseY + 1); ctx.lineTo(tankX - 3, baseY - tankH);
            ctx.moveTo(tankX + 6, baseY + 1); ctx.lineTo(tankX + 3, baseY - tankH);
            ctx.stroke();

            const r = tier >= 2 ? 10 : 8;
            ctx.fillStyle = "#0ea5e9";
            ctx.beginPath();
            ctx.ellipse(tankX, baseY - tankH - 3, r, r * 0.72, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#bae6fd";
            ctx.beginPath();
            ctx.ellipse(tankX - 2, baseY - tankH - 5, r * 0.45, r * 0.28, -0.3, 0, Math.PI * 2);
            ctx.fill();

            if (tier === 3) {
                ctx.fillStyle = "#38bdf8";
                ctx.fillRect(tankX - 1, baseY - tankH - 14, 2, 6);
            }
        },

        drawIndustryFoundry(ctx, screenX, screenY, tier = 1) {
            const cx = screenX + TILE_WIDTH / 2;
            const dH = 10.8;
            const baseY = screenY + TILE_HEIGHT - dH - 1;
            const h = 20 + (tier - 1) * 6;

            drawIsoBox(ctx, cx - 2, baseY, 18, dH, h, "#64748b", "#475569", "#334155", "rgba(15, 23, 42, 0.25)");

            ctx.fillStyle = "#f59e0b";
            ctx.fillRect(cx - 17, baseY - 6, 12, 2.2);

            const stackCount = tier >= 2 ? 2 : 1;
            for (let i = 0; i < stackCount; i++) {
                const sx = cx + 6 - i * 8;
                const sy = baseY - h - 2;
                ctx.fillStyle = "#94a3b8";
                ctx.fillRect(sx - 2, sy - 11, 4, 12);
                ctx.fillStyle = "#f59e0b";
                ctx.fillRect(sx - 2.3, sy - 11, 4.6, 2);
                ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
                ctx.beginPath();
                ctx.arc(sx + 2, sy - 15, 3, 0, Math.PI * 2);
                ctx.arc(sx + 5, sy - 18, 2.2, 0, Math.PI * 2);
                ctx.fill();
            }

            drawIsoBox(ctx, cx + 14, baseY + 2, 4, 2.5, 5, "#fbbf24", "#d97706", "#fde68a", null);

            if (tier === 3) {
                drawIsoBox(ctx, cx - 4, baseY - h, 8, 5, 6, "#38bdf8", "#0284c7", "#bae6fd", null);
            }
        },

        drawEducationAcademy(ctx, screenX, screenY, tier = 1) {
            const cx = screenX + TILE_WIDTH / 2;
            const dH = 10.8;
            const baseY = screenY + TILE_HEIGHT - dH - 1;
            const h = 21 + (tier - 1) * 6;

            drawIsoBox(ctx, cx, baseY, 18, dH, h, "#f8fafc", "#e2e8f0", "#4f46e5", "rgba(30, 41, 59, 0.18)");

            ctx.fillStyle = "#ffffff";
            for (let c = -11; c <= -3; c += 4) {
                ctx.fillRect(cx + c, baseY - 12, 1.8, 13);
            }

            ctx.fillStyle = "#38bdf8";
            ctx.beginPath();
            ctx.arc(cx, baseY - h - 4, 7 + (tier - 1) * 1.5, Math.PI, 0);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = "#e0f2fe";
            ctx.lineWidth = 0.9;
            ctx.stroke();

            if (tier >= 2) {
                drawIsoBox(ctx, cx + 13, baseY - 1, 6, 4, 14, "#eef2ff", "#c7d2fe", "#4338ca", null);
            }
            if (tier === 3) {
                ctx.strokeStyle = "#fbbf24";
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.moveTo(cx, baseY - h - 14);
                ctx.lineTo(cx, baseY - h - 22);
                ctx.stroke();
            }
        },

        drawTechPark(ctx, screenX, screenY, tier = 1) {
            const cx = screenX + TILE_WIDTH / 2;
            const cy = screenY + TILE_HEIGHT * 0.50;

            fillTileRect(ctx, screenX, screenY, 0.18, 0.18, 0.82, 0.82, "#4ade80");
            ctx.fillStyle = "#e2e8f0";
            ctx.beginPath();
            ctx.ellipse(cx, cy + 1, 16, 9, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = "#0ea5e9";
            ctx.beginPath();
            ctx.ellipse(cx, cy + 1, 9 + (tier - 1), 5 + (tier - 1) * 0.5, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = "#e0f2fe";
            ctx.beginPath();
            ctx.arc(cx, cy - 3 - tier, 2.2, 0, Math.PI * 2);
            ctx.fill();

            const shrubs = [[-13, -1], [13, -1], [0, -8]];
            shrubs.forEach(([ox, oy], idx) => {
                ctx.fillStyle = idx === 2 && tier >= 2 ? "#f43f5e" : "#15803d";
                ctx.beginPath();
                ctx.arc(cx + ox, cy + oy, 4.2, 0, Math.PI * 2);
                ctx.fill();
            });

            if (tier === 3) {
                drawIsoBox(ctx, cx - 10, cy - 2, 3, 2, 16, "#fde047", "#f59e0b", "#fef9c3", null);
            }
        },

        // Render trees.webp grounded with soft elliptical shadows
        drawTreeSprite(ctx, screenX, screenY, gridX = 0, gridY = 0) {
            const hash = tileHash(gridX, gridY);
            const scaleVar = 0.92 + hash * 0.12;
            const cx = screenX + TILE_WIDTH / 2 + (hash - 0.5) * 3;
            const cy = screenY + TILE_HEIGHT * 0.58;

            // Directional cast shadow (top-left sun -> down-right cast)
            ctx.fillStyle = "rgba(15, 23, 42, 0.12)";
            ctx.beginPath();
            ctx.ellipse(cx + 5, cy + 3.5, 16 * scaleVar, 7.5 * scaleVar, 0.1, 0, Math.PI * 2);
            ctx.fill();

            // Grounded contact shadow beneath tree cluster
            ctx.fillStyle = "rgba(15, 23, 42, 0.19)";
            ctx.beginPath();
            ctx.ellipse(cx, cy + 1.5, 13 * scaleVar, 6 * scaleVar, 0, 0, Math.PI * 2);
            ctx.fill();

            const img = images.trees;

            if (img && img.complete && img.naturalWidth > 0) {
                const destWidth = TILE_WIDTH * 0.94 * scaleVar;
                const destHeight = destWidth; // 1024x1024 is 1:1

                const drawX = cx - destWidth / 2;
                const drawY = screenY + TILE_HEIGHT * 0.82 - destHeight * 0.88;

                ctx.drawImage(img, drawX, drawY, destWidth, destHeight);
            } else {
                // Procedural tree fallback
                ctx.fillStyle = "#78350f";
                ctx.fillRect(cx - 2, cy - 8, 4, 10);

                ctx.fillStyle = "#15803d";
                ctx.beginPath();
                ctx.arc(cx, cy - 14, 10 * scaleVar, 0, Math.PI * 2);
                ctx.fill();
            }
        },

        // --------------------------------------------------------------------
        // Tile Hover & Placement Preview
        // --------------------------------------------------------------------
        drawHighlightsAndPreview(ctx) {
            // Hovered Tile & Placement / Move / Road Edit Preview
            if (this.hoveredTile && this.isValidTile(this.hoveredTile.x, this.hoveredTile.y)) {
                const hx = this.hoveredTile.x;
                const hy = this.hoveredTile.y;
                const tile = this.grid[hy][hx];
                const { screenX, screenY } = gridToScreen(hx, hy);

                if (this.selectedTool === "select") {
                    traceTileDiamond(ctx, screenX, screenY, 1);
                    ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
                    ctx.fill();
                    ctx.strokeStyle = "rgba(255, 255, 255, 0.90)";
                    ctx.lineWidth = 1.6;
                    ctx.stroke();
                } else if (this.selectedTool === "road") {
                    const isRemove = this.roadSubMode === "remove";
                    if (isRemove) {
                        const canRemove = tile.type === "road" && !tile.building;
                        traceTileDiamond(ctx, screenX, screenY, 1);
                        ctx.fillStyle = canRemove ? "rgba(239, 68, 68, 0.30)" : "rgba(148, 163, 184, 0.15)";
                        ctx.fill();
                        ctx.strokeStyle = canRemove ? "#ef4444" : "rgba(148, 163, 184, 0.55)";
                        ctx.lineWidth = canRemove ? 2.2 : 1.3;
                        ctx.stroke();
                    } else {
                        const canPlace = tile.type !== "water" && !tile.building;
                        traceTileDiamond(ctx, screenX, screenY, 1);
                        ctx.fillStyle = canPlace ? "rgba(16, 185, 129, 0.24)" : "rgba(239, 68, 68, 0.24)";
                        ctx.fill();
                        ctx.strokeStyle = canPlace ? "#10b981" : "#ef4444";
                        ctx.lineWidth = 2.0;
                        ctx.stroke();
                    }
                } else if (this.selectedTool === "move" && this.movingBuilding) {
                    const canMove = tile.type === "grass" && !tile.building;
                    traceTileDiamond(ctx, screenX, screenY, 1);
                    ctx.fillStyle = canMove ? "rgba(16, 185, 129, 0.28)" : "rgba(239, 68, 68, 0.28)";
                    ctx.fill();
                    ctx.strokeStyle = canMove ? "rgba(16, 185, 129, 0.38)" : "rgba(239, 68, 68, 0.35)";
                    ctx.lineWidth = 4.5;
                    ctx.stroke();
                    ctx.strokeStyle = canMove ? "#10b981" : "#ef4444";
                    ctx.lineWidth = 2.2;
                    ctx.stroke();

                    if (canMove) {
                        const mb = this.movingBuilding.building;
                        ctx.save();
                        ctx.globalAlpha = 0.65;
                        this.drawBuilding(ctx, screenX, screenY, { building: mb, type: mb.toolId }, true, mb.variantId || mb.type);
                        ctx.restore();
                    }
                } else if (CITY_CATEGORIES[this.selectedTool]) {
                    const canPlace = tile.type === "grass" && !tile.building;
                    traceTileDiamond(ctx, screenX, screenY, 1);
                    ctx.fillStyle = canPlace ? "rgba(16, 185, 129, 0.24)" : "rgba(239, 68, 68, 0.24)";
                    ctx.fill();

                    ctx.strokeStyle = canPlace ? "rgba(16, 185, 129, 0.32)" : "rgba(239, 68, 68, 0.30)";
                    ctx.lineWidth = 4.5;
                    ctx.stroke();

                    ctx.strokeStyle = canPlace ? "#10b981" : "#ef4444";
                    ctx.lineWidth = 2.1;
                    ctx.stroke();

                    if (canPlace) {
                        const variantId = this.getActiveVariantForTool(this.selectedTool);
                        ctx.save();
                        ctx.globalAlpha = 0.65;
                        this.drawBuilding(ctx, screenX, screenY, tile, true, variantId);
                        ctx.restore();
                    }
                }
            }
        },

        // --------------------------------------------------------------------
        // Public State Serialization (Backward-Compatible)
        // --------------------------------------------------------------------
        getState() {
            return {
                gridSize: this.gridSize,
                grid: this.grid.map(row => row.map(tile => ({
                    x: tile.x,
                    y: tile.y,
                    type: tile.type,
                    building: tile.building ? Object.assign({}, tile.building) : null
                }))),
                camera: {
                    x: this.camera.x,
                    y: this.camera.y,
                    zoom: this.camera.zoom
                }
            };
        },

        loadState(state) {
            if (!state) return;
            // If loadState is invoked before init() creates this.canvas, defer cleanly
            if (!this.canvas) {
                this._pendingState = state;
                return;
            }
            if (state.gridSize && Array.isArray(state.grid)) {
                this.gridSize = state.gridSize;
                this.grid = state.grid.map((row, y) => row.map((tile, x) => {
                    const normalized = {
                        x: tile.x !== undefined ? tile.x : x,
                        y: tile.y !== undefined ? tile.y : y,
                        type: tile.type || "grass",
                        building: null,
                        elevation: tile.elevation || 0
                    };
                    if (tile.building && typeof tile.building === "object") {
                        const b = Object.assign({}, tile.building);
                        const spec = resolveBuildingSpec(b);
                        b.variantId = b.variantId || spec.id;
                        b.type = b.type || spec.id;
                        b.toolId = b.toolId || spec.toolId;
                        b.category = b.category || spec.category;
                        b.tier = Math.max(1, Math.min(3, b.tier || b.level || 1));
                        b.level = b.tier;
                        b.name = b.name || (spec.tierNames ? spec.tierNames[b.tier - 1] : spec.name);
                        normalized.building = b;
                    }
                    return normalized;
                }));
            }
            if (state.camera) {
                this.camera.x = state.camera.x ?? this.camera.x;
                this.camera.y = state.camera.y ?? this.camera.y;
                this.camera.zoom = state.camera.zoom ?? this.camera.zoom;
            }
            this.refreshBuildDock();
            this.render();
        }
    };

    window.CityCanvas = CityCanvas;

})(window);
