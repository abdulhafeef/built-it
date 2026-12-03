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

    // IsoCity exact road colors (trafficSystem.ts)
    const ROAD_COLORS = {
        ASPHALT: "#4a4a4a",
        ASPHALT_DARK: "#3a3a3a",
        ASPHALT_LIGHT: "#5a5a5a",
        LANE_MARKING: "#ffffff",
        CENTER_LINE: "#fbbf24",
        SIDEWALK: "#9ca3af",
        SIDEWALK_HIGHLIGHT: "#cbd5e1",
        CURB_LIGHT: "#6b7280",
        CURB_DARK: "#4b5563"
    };

    // Vibrant Township / SimCity daytime lawn checkerboard & clean grid stroke
    const GRASS_SHADES = [
        "#5ca946",
        "#55a140"
    ];

    const GRASS_STROKE = "rgba(255, 255, 255, 0.28)";

    const GREY_TILE_COLORS = {
        top: "#6b7280",
        left: "#4b5563",
        right: "#9ca3af",
        stroke: "#374151"
    };

    const BEACH_COLORS = {
        fill: "#dfd0a0",
        curb: "#b69f66"
    };

    const ISOCITY_CAR_COLORS = ["#d97777", "#d4a01f", "#2ba67a", "#4d84c8", "#9a6ac9"];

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
    // 3. ISOCITY ASSET LOADER & SPRITE SHEET REGISTRY (renderConfig.ts + buildingSprite.ts)
    // ========================================================================
    const images = {};
    const assetSources = {
        sprites_main: "assets/sprites_red_water_new.webp",
        sprites_shops: "assets/sprites_red_water_new_shops.webp",
        sprites_parks: "assets/sprites_red_water_new_parks.webp",
        sprites_services: "assets/sprites_red_water_new_services.webp",
        sprites_infra: "assets/sprites_red_water_new_services-2.webp",
        sprites_farm: "assets/sprites_red_water_new_farm.webp",
        sprites_mansions: "assets/mansion_alternates.webp",
        water: "assets/water.webp",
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
                if (key === "sprites_main" && typeof window.renderStartSpriteGallery === "function") {
                    window.renderStartSpriteGallery();
                }
                if (onReady) onReady();
                if (loadedCount >= total) {
                    assetsLoaded = true;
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

    // Exact IsoCity SPRITE_PACK_SPRITES4 coordinates, scaling, and offsets (renderConfig.ts)
    const ISOCITY_MAIN_SPRITES = {
        house_small:       { sheet: "sprites_main", cols: 5, rows: 6, col: 3, row: 3, scale: 1.08, vOffset: -0.20, hOffset: 0, rowShift: 0.10 },
        house_medium:      { sheet: "sprites_main", cols: 5, rows: 6, col: 1, row: 3, scale: 1.00, vOffset: -0.05, hOffset: 0, rowShift: 0.10 },
        house_large:       { sheet: "sprites_main", cols: 5, rows: 6, col: 2, row: 3, scale: 1.00, vOffset: -0.35, hOffset: 0, rowShift: 0.10 },
        commerce_cafe:     { sheet: "sprites_main", cols: 5, rows: 6, col: 0, row: 4, scale: 1.00, vOffset: -0.30, hOffset: 0, rowShift: 0.05 },
        commerce_t2:       { sheet: "sprites_main", cols: 5, rows: 6, col: 4, row: 3, scale: 1.00, vOffset: -0.15, hOffset: 0, rowShift: 0.10 },
        commerce_t3:       { sheet: "sprites_main", cols: 5, rows: 6, col: 1, row: 0, scale: 1.00, vOffset: -0.40, hOffset: 0, rowShift: 0 },
        service_solar:     { sheet: "sprites_main", cols: 5, rows: 6, col: 2, row: 2, scale: 1.00, vOffset: -0.30, hOffset: 0, rowShift: 0.20 },
        service_water:     { sheet: "sprites_main", cols: 5, rows: 6, col: 1, row: 2, scale: 0.90, vOffset: -0.50, hOffset: 0, rowShift: 0.20 },
        industry_foundry:  { sheet: "sprites_main", cols: 5, rows: 6, col: 3, row: 4, scale: 1.00, vOffset: -0.30, hOffset: 0, rowShift: 0.05 },
        industry_t2:       { sheet: "sprites_main", cols: 5, rows: 6, col: 4, row: 4, scale: 1.00, vOffset: -0.50, hOffset: 0, rowShift: 0.05, cropBottom: 0.08 },
        education_academy: { sheet: "sprites_main", cols: 5, rows: 6, col: 4, row: 1, scale: 1.05, vOffset: -0.35, hOffset: 0, rowShift: 0.10 },
        education_t3:      { sheet: "sprites_main", cols: 5, rows: 6, col: 0, row: 2, scale: 0.95, vOffset: -0.55, hOffset: 0, rowShift: 0.20 },
        park_tech:         { sheet: "sprites_main", cols: 5, rows: 6, col: 0, row: 1, scale: 1.00, vOffset: -0.125, hOffset: 0, rowShift: 0.10 },
        tree:              { sheet: "sprites_main", cols: 5, rows: 6, col: 0, row: 3, scale: 1.00, vOffset: -0.30, hOffset: 0, rowShift: 0.10 }
    };

    function drawIsoSheetSprite(ctx, spriteSpec, screenX, screenY, gridX, gridY, allowFlip = true, rotation = 0) {
        if (!spriteSpec) return false;
        const img = images[spriteSpec.sheet];
        if (!img || !img.complete || !(img.naturalWidth > 0 || img.width > 0)) {
            return false;
        }

        const sheetW = img.naturalWidth || img.width;
        const sheetH = img.naturalHeight || img.height;
        const cellW = Math.floor(sheetW / spriteSpec.cols);
        const cellH = Math.floor(sheetH / spriteSpec.rows);

        const sx = spriteSpec.col * cellW;
        const sy = spriteSpec.row * cellH + (spriteSpec.rowShift || 0) * cellH;
        const sw = cellW;
        const sh = cellH * (1 - (spriteSpec.cropBottom || 0));

        const globalScale = 0.8;
        const scaleMultiplier = (spriteSpec.scale || 1) * globalScale;
        const destWidth = TILE_WIDTH * 1.2 * scaleMultiplier;
        const aspectRatio = sh / sw;
        const destHeight = destWidth * aspectRatio;

        const drawX = screenX + TILE_WIDTH / 2 - destWidth / 2 + (spriteSpec.hOffset || 0) * TILE_WIDTH;
        const verticalPush = destHeight * 0.15 + (spriteSpec.vOffset || 0) * TILE_HEIGHT;
        const drawY = screenY + TILE_HEIGHT - destHeight + verticalPush;

        const rot = ((Number(rotation) || 0) % 4 + 4) % 4;
        const isFlipped = allowFlip && (rot === 1 || rot === 3);

        ctx.save();
        ctx.imageSmoothingEnabled = false;
        if (isFlipped) {
            const centerX = Math.round(drawX + destWidth / 2);
            ctx.translate(centerX, 0);
            ctx.scale(-1, 1);
            ctx.translate(-centerX, 0);
        }
        ctx.drawImage(
            img,
            sx, sy, sw, sh,
            Math.round(drawX), Math.round(drawY),
            Math.round(destWidth), Math.round(destHeight)
        );
        // Subtle orientation nuance for rear-facing rotations (rot 2 or 3)
        if (rot === 2 || rot === 3) {
            const dx = rot === 2 ? -6 : 6;
            const dYBase = Math.round(screenY + TILE_HEIGHT * 0.72);
            ctx.fillStyle = "rgba(15, 23, 42, 0.28)";
            ctx.fillRect(Math.round(screenX + TILE_WIDTH / 2 + dx - 3), dYBase - 8, 6, 7);
            ctx.fillStyle = "#fef3c7";
            ctx.fillRect(Math.round(screenX + TILE_WIDTH / 2 + dx - 2), dYBase - 7, 4, 3);
        }
        ctx.restore();
        return true;
    }

    // ========================================================================
    // 3B. BUILDING CATALOG & ECONOMY METADATA (PHASE 2A)
    // ========================================================================
    const ROAD_BUILD_COST = 10;

    const CITY_CATEGORIES = {
        residential: { id: "residential", label: "Residential", unlockLevel: 1, defaultVariant: "house_small", variants: ["house_small", "house_medium", "house_large"] },
        roads:       { id: "roads",       label: "Roads",       unlockLevel: 1, defaultVariant: "road_segment", variants: ["road_segment"] },
        commerce:    { id: "commerce",    label: "Commerce",    unlockLevel: 2, minPop: 30,  defaultVariant: "commerce_cafe", variants: ["commerce_cafe"] },
        services:    { id: "services",    label: "Services",    unlockLevel: 3, minPop: 60,  defaultVariant: "service_solar", variants: ["service_solar", "service_water"] },
        industry:    { id: "industry",    label: "Industry",    unlockLevel: 4, minPop: 100, defaultVariant: "industry_foundry", variants: ["industry_foundry"] },
        education:   { id: "education",   label: "Education",   unlockLevel: 5, minPop: 150, defaultVariant: "education_academy", variants: ["education_academy"] },
        parks:       { id: "parks",       label: "Parks & Nature", unlockLevel: 1, minPop: 0, defaultVariant: "nature_tree", variants: ["nature_tree", "garden_plaza", "park_tech"] }
    };

    const BUILDING_CATALOG = {
        house_small: {
            id: "house_small",
            toolId: "residential",
            category: "Residential",
            name: "Small House",
            subtitle: "Cottage",
            houseStage: 1,
            icon: "🏠",
            unlockLevel: 1,
            minPop: 0,
            cost: 50,
            powerDemand: [10],
            waterDemand: [10],
            popByTier: [10],
            coinsByTier: [0],
            shortEffect: "+10 Citizens",
            zoning: "Urban Residential"
        },
        house_medium: {
            id: "house_medium",
            toolId: "residential",
            category: "Residential",
            name: "Medium House",
            subtitle: "Townhouse",
            houseStage: 2,
            icon: "🏡",
            unlockLevel: 2,
            minPop: 0,
            cost: 120,
            powerDemand: [16],
            waterDemand: [14],
            popByTier: [25],
            coinsByTier: [0],
            shortEffect: "+25 Citizens",
            zoning: "Urban Residential"
        },
        house_large: {
            id: "house_large",
            toolId: "residential",
            category: "Residential",
            name: "Large House",
            subtitle: "Family Home",
            houseStage: 3,
            icon: "🏘️",
            unlockLevel: 3,
            minPop: 0,
            cost: 220,
            powerDemand: [24],
            waterDemand: [22],
            popByTier: [50],
            coinsByTier: [0],
            shortEffect: "+50 Citizens",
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
            minPop: 30,
            cost: 120,
            upgradeCosts: [140, 220],
            powerDemand: [15, 20, 25],
            waterDemand: [10, 14, 18],
            goodsConsumed: [1, 1, 2],
            coinsPerGoods: [0, 0, 0],
            baseCoinsByTier: [0, 0, 0],
            shortEffect: "1 📦 ➔ Order (+60 🪙)",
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
            minPop: 60,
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
            minPop: 60,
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
            minPop: 100,
            cost: 180,
            upgradeCosts: [220, 320],
            powerDemand: [25, 32, 40],
            waterDemand: [20, 26, 32],
            goodsByTier: [6, 6, 6],
            shortEffect: "Shifts: +6 📦 & +30 🪙",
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
            minPop: 150,
            cost: 220,
            upgradeCosts: [260, 380],
            powerDemand: [15, 20, 25],
            waterDemand: [10, 12, 15],
            xpBonusPctByTier: [20, 35, 50],
            coinsByTier: [0, 0, 0],
            shortEffect: "+20% Python XP Bonus ⭐",
            zoning: "Higher Education"
        },
        park_tech: {
            id: "park_tech",
            toolId: "parks",
            category: "Parks & Nature",
            name: "Central Tech Park",
            tierNames: ["Central Tech Park", "Botanical Plaza", "Grand Civic Oasis"],
            icon: "🌳",
            unlockLevel: 6,
            minPop: 200,
            cost: 250,
            upgradeCosts: [300, 450],
            powerDemand: [5, 8, 10],
            waterDemand: [10, 14, 18],
            coinBoostPctByTier: [25, 40, 60],
            happinessByTier: [12, 20, 30],
            coinsByTier: [0, 0, 0],
            shortEffect: "+12% Happy • +25% Area Value",
            zoning: "Civic Landmark"
        },
        garden_plaza: {
            id: "garden_plaza",
            toolId: "parks",
            category: "Parks & Nature",
            name: "Botanical Garden",
            subtitle: "Floral Oasis",
            icon: "🌷",
            unlockLevel: 2,
            minPop: 0,
            cost: 90,
            powerDemand: [2],
            waterDemand: [4],
            happinessByTier: [8],
            coinsByTier: [0],
            shortEffect: "+8% Happy • +15% Adj. Bonus",
            zoning: "Botanical Park"
        },
        nature_tree: {
            id: "nature_tree",
            toolId: "parks",
            category: "Parks & Nature",
            name: "Pine Grove",
            subtitle: "Nature Decor",
            icon: "🌲",
            unlockLevel: 1,
            minPop: 0,
            cost: 25,
            happinessByTier: [4],
            coinsByTier: [0],
            shortEffect: "+4% Happy • +15% Adj. Bonus",
            zoning: "Scenic Nature"
        }
    };

    const CATEGORY_TO_VARIANT = {
        residential: "house_small",
        commerce: "commerce_cafe",
        services: "service_solar",
        industry: "industry_foundry",
        education: "education_academy",
        parks: "nature_tree"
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
        selectedParkVariant: "nature_tree",        // "nature_tree" | "garden_plaza" | "park_tech"
        activeShopTab: "houses",
        shopOpen: false,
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

        // Preview & Overlay State
        previewRotation: 0,
        floatingPopups: [],
        popupAnimFrameId: null,
        hardHatHitboxes: [],
        hardHatAnimFrameId: null,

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
            const pop = spec.popByTier ? pickByTier(spec.popByTier) : 0;

            let coinsPerTick = 0;
            let goodsDeltaPerTick = 0;
            let xpBonusPct = 0;
            let happinessBonus = 0;

            if (spec.id === "commerce_cafe") {
                goodsDeltaPerTick = 0;
            } else if (spec.id === "industry_foundry") {
                goodsDeltaPerTick = 0;
            } else {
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

        getHouseStage(building) {
            if (!building) return 1;
            const vid = building.variantId || building.type || "house_small";
            if (vid === "house_large") return 3;
            if (vid === "house_medium") return 2;
            return 1;
        },

        getHouseUpgradeConfig() {
            return null;
        },

        canAffordHouseUpgrade() {
            return false;
        },

        upgradeHouseStageAt() {
            return null;
        },

        getPlacedVariantCount(variantId) {
            let count = 0;
            if (!Array.isArray(this.grid)) return 0;
            for (let y = 0; y < this.gridSize; y++) {
                for (let x = 0; x < this.gridSize; x++) {
                    const b = this.grid[y][x] && this.grid[y][x].building;
                    if (b && (b.variantId || b.type) === variantId) count++;
                }
            }
            return count;
        },

        getHouseQuotaInfo(variantId, cityLevel = 1) {
            const lvl = Math.max(1, Number(cityLevel) || 1);
            let unlockLevel = 1;
            let maxCount = 0;
            if (variantId === "house_small") {
                unlockLevel = 1;
                maxCount = lvl >= 2 ? 5 : 3;
            } else if (variantId === "house_medium") {
                unlockLevel = 2;
                maxCount = lvl >= 3 ? 4 : (lvl >= 2 ? 2 : 0);
            } else if (variantId === "house_large") {
                unlockLevel = 3;
                maxCount = lvl >= 4 ? 4 : (lvl >= 3 ? 2 : 0);
            } else {
                return null;
            }
            const builtCount = this.getPlacedVariantCount(variantId);
            return {
                variantId,
                unlockLevel,
                builtCount,
                maxCount,
                remaining: Math.max(0, maxCount - builtCount),
                reachedLimit: maxCount > 0 && builtCount >= maxCount
            };
        },

        getUnlockGateStatus(spec, cityLevel = 1, population = 0) {
            if (!spec) return { unlocked: false, reason: "Unknown building" };
            const lvl = Math.max(1, Number(cityLevel) || 1);
            const pop = Math.max(0, Number(population) || 0);
            const reqLvl = spec.unlockLevel || 1;
            const reqPop = spec.minPop || 0;
            if (lvl < reqLvl || pop < reqPop) {
                const msg = reqPop > 0
                    ? `Unlocks at LVL ${reqLvl} & ${reqPop} Citizens`
                    : `Unlocks at City Level ${reqLvl}`;
                return { unlocked: false, reqLvl, reqPop, reason: msg };
            }
            return { unlocked: true, reqLvl, reqPop, reason: "" };
        },

        rotatePreview() {
            this.previewRotation = ((this.previewRotation || 0) + 1) % 4;
            this.updateDockSubbar();
            this.render();
            return this.previewRotation;
        },

        rotateBuildingAt(x, y) {
            if (!this.isValidTile(x, y)) return false;
            const b = this.grid[y][x] && this.grid[y][x].building;
            if (!b) return false;
            b.rotation = ((typeof b.rotation === "number" ? b.rotation : 0) + 1) % 4;
            if (window.AudioManager) window.AudioManager.playSound("click");
            this.selectedTile = { x, y };
            this.selectedBuilding = b;
            this.render();
            this.showInspector(b, x, y);
            if (typeof window.saveGameProgress === "function") window.saveGameProgress();
            return true;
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
            let happinessPct = 85;
            let upgradedCount = 0;
            let factoryPollutionPenalty = 0;

            for (let y = 0; y < this.gridSize; y++) {
                for (let x = 0; x < this.gridSize; x++) {
                    const b = this.grid[y][x].building;
                    if (!b) continue;
                    buildingCount++;
                    const stats = this.getBuildingStats(b, x, y, null);
                    if (stats.spec.toolId === "residential") {
                        const hStage = this.getHouseStage(b);
                        if (hStage > 1) upgradedCount += (hStage - 1);
                        if (this.isAdjacentToTool(x, y, "industry")) {
                            factoryPollutionPenalty += 10;
                        }
                    } else if (stats.tier > 1) {
                        upgradedCount += (stats.tier - 1);
                    }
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
            happinessPct -= factoryPollutionPenalty;
            happinessPct = Math.max(0, Math.min(100, Math.round(happinessPct)));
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

            // Floating CoC Corner Controls (Shop, Inspect/Move, Minimap Toggle)
            const shopBtn = document.getElementById("hud-shop-btn");
            if (shopBtn && !shopBtn.dataset.boundShop) {
                shopBtn.dataset.boundShop = "1";
                shopBtn.addEventListener("click", () => this.toggleShop());
            }

            const shopCloseBtn = document.getElementById("city-shop-close");
            if (shopCloseBtn && !shopCloseBtn.dataset.boundShop) {
                shopCloseBtn.dataset.boundShop = "1";
                shopCloseBtn.addEventListener("click", () => this.closeShop());
            }

            const shopModal = document.getElementById("city-shop-modal");
            if (shopModal && !shopModal.dataset.boundShop) {
                shopModal.dataset.boundShop = "1";
                shopModal.addEventListener("click", (e) => {
                    if (e.target === shopModal) this.closeShop();
                });
            }

            const inspectBtn = document.getElementById("hud-inspect-btn");
            if (inspectBtn && !inspectBtn.dataset.boundInspect) {
                inspectBtn.dataset.boundInspect = "1";
                inspectBtn.addEventListener("click", () => {
                    this.closeShop();
                    this.setTool("select");
                });
            }

            const minimapToggle = document.getElementById("hud-minimap-toggle");
            if (minimapToggle && !minimapToggle.dataset.boundMmToggle) {
                minimapToggle.dataset.boundMmToggle = "1";
                minimapToggle.addEventListener("click", () => {
                    const card = document.getElementById("city-minimap-card");
                    if (!card) return;
                    const willOpen = card.style.display === "none";
                    card.style.display = willOpen ? "block" : "none";
                    minimapToggle.setAttribute("aria-expanded", String(willOpen));
                    minimapToggle.classList.toggle("active", willOpen);
                    if (willOpen) this.renderMiniMap();
                });
            }

            // Mouse move / pan / minimap events
            this.bindMiniMapEvents();

            // Keyboard navigation
            window.addEventListener("keydown", (e) => {
                if (e.key === "Escape") {
                    if (this.shopOpen) {
                        this.closeShop();
                        return;
                    }
                    if (this.selectedTool === "move") {
                        this.cancelMoveBuilding(true);
                        return;
                    }
                    this.dismissInspector();
                    this.setTool("select");
                } else if ((e.key === "r" || e.key === "R") && !(document.activeElement && (document.activeElement.tagName === "INPUT" || document.activeElement.tagName === "TEXTAREA"))) {
                    const challengeEl = document.getElementById("city-challenge-modal");
                    if (challengeEl && challengeEl.style && challengeEl.style.display === "flex") return;
                    if (CITY_CATEGORIES[this.selectedTool]) {
                        e.preventDefault();
                        this.rotatePreview();
                    } else if (this.selectedTool === "select" && this.selectedTile && this.selectedBuilding) {
                        e.preventDefault();
                        this.rotateBuildingAt(this.selectedTile.x, this.selectedTile.y);
                    }
                } else if (e.key === " " && document.activeElement === document.body) {
                    e.preventDefault();
                    this.recenter();
                }
            });
        },

        bindMiniMapEvents() {
            const mmCanvas = document.getElementById("city-minimap-canvas");
            if (!mmCanvas || mmCanvas.dataset.boundMm) return;
            mmCanvas.dataset.boundMm = "1";

            let mmDragging = false;
            const navTo = (e) => {
                if (!this.container) return;
                const rect = mmCanvas.getBoundingClientRect();
                const cx = Math.max(0, Math.min(140, e.clientX - rect.left));
                const cy = Math.max(0, Math.min(140, e.clientY - rect.top));
                const gx = Math.max(0, Math.min(this.gridSize - 1, Math.floor((cx / 140) * this.gridSize)));
                const gy = Math.max(0, Math.min(this.gridSize - 1, Math.floor((cy / 140) * this.gridSize)));
                const pos = gridToScreen(gx, gy);
                const cRect = this.container.getBoundingClientRect();
                const w = cRect.width || window.innerWidth;
                const h = cRect.height || window.innerHeight;
                this.camera.x = w / 2 - (pos.screenX + TILE_WIDTH / 2) * this.camera.zoom;
                this.camera.y = h / 2 - (pos.screenY + TILE_HEIGHT / 2) * this.camera.zoom;
                this.render();
            };

            mmCanvas.addEventListener("mousedown", (e) => { mmDragging = true; navTo(e); });
            window.addEventListener("mousemove", (e) => { if (mmDragging) navTo(e); });
            window.addEventListener("mouseup", () => { mmDragging = false; });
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
            if (e.button === 0 && !wasPanning) {
                if (this.isValidTile(gridX, gridY)) {
                    this.handleTileClick(gridX, gridY);
                }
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
                } else if (tile.type === "tree") {
                    this.selectedBuilding = {
                        id: `forest_tree_${x}_${y}`,
                        type: "tree",
                        isForestTree: true,
                        name: "Forest Tree",
                        x,
                        y
                    };
                    this.showTreeInspector(x, y);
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
            if (toolId === "parks") {
                return this.selectedParkVariant || "nature_tree";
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
        isSandboxPreview() {
            return Boolean(window.SandboxPreviewMode);
        },

        placeRoadAt(x, y) {
            if (this.selectedTool !== "road" || this.roadSubMode !== "build") return;
            if (!this.isValidTile(x, y)) return;
            const key = `${x},${y}`;
            if (this.placedRoadTilesInDrag.has(key)) return;
            this.placedRoadTilesInDrag.add(key);

            const tile = this.grid[y][x];
            if (tile.type === "tree") {
                this.isRoadDragging = false;
                this.notifyUser("Tree Blocking Tile", "Clear or move the tree first!", "🌳");
                if (window.AudioManager) AudioManager.playSound("wrong");
                return;
            }
            if (tile.type === "water" || tile.building || tile.type === "road") return;

            const sandbox = this.isSandboxPreview();
            if (!sandbox && !this.canSpendCoins(ROAD_BUILD_COST)) {
                this.isRoadDragging = false;
                this.notifyUser("Not enough CodeCoins!", `Road segments cost ${ROAD_BUILD_COST} 🪙. Practice Python to earn +50 🪙!`, "🪙");
                return;
            }

            if (!sandbox) this.spendCoins(ROAD_BUILD_COST);
            tile.building = null;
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

        placeCatalogBuildingAt(x, y, variantId, skipChallenge = false, forcedRotation = null) {
            if (!this.isValidTile(x, y)) return false;
            const tile = this.grid[y][x];
            const spec = BUILDING_CATALOG[variantId];
            if (!spec) return false;

            const sandbox = this.isSandboxPreview();
            const cityLevel = (window.CityEngine && typeof window.CityEngine.getCityLevel === "function")
                ? window.CityEngine.getCityLevel()
                : 1;
            const curPop = this.getCityStats().population || 0;

            if (!sandbox) {
                const gate = this.getUnlockGateStatus(spec, cityLevel, curPop);
                if (!gate.unlocked) {
                    this.notifyUser(`${spec.name} Locked`, `${gate.reason}! Keep growing your town and solving Python challenges.`, "🔒");
                    return false;
                }

                const quota = spec.toolId === "residential" ? this.getHouseQuotaInfo(spec.id, cityLevel) : null;
                if (quota && quota.reachedLimit) {
                    this.notifyUser(
                        `${spec.name} Limit Reached (${quota.builtCount}/${quota.maxCount})`,
                        `Reach City Level ${cityLevel + 1} to unlock +2 more house slots!`,
                        "🏘️"
                    );
                    if (window.AudioManager) window.AudioManager.playSound("wrong");
                    return false;
                }
            }

            if (tile.type === "tree") {
                this.notifyUser("Tree Blocking Tile", "Clear or move the tree first!", "🌳");
                if (window.AudioManager) window.AudioManager.playSound("wrong");
                return false;
            }
            if (tile.type !== "grass" || tile.building) {
                if (tile.type !== "grass") {
                    this.notifyUser("Invalid Tile", "Buildings can only be placed on open grass tiles.", "🌿");
                }
                return false;
            }

            if (!sandbox && !this.canSpendCoins(spec.cost)) {
                this.notifyUser(
                    "Not Enough CodeCoins!",
                    `${spec.name} costs ${spec.cost} 🪙. Answer Python questions to earn +50 🪙!`,
                    "🪙"
                );
                if (window.AudioManager) window.AudioManager.playSound("wrong");
                return false;
            }

            const rot = ((typeof forcedRotation === "number" ? forcedRotation : this.previewRotation) || 0) % 4;
            if (!sandbox && spec.toolId === "residential" && !skipChallenge && typeof window.startHouseBuildChallenge === "function") {
                window.startHouseBuildChallenge(x, y, spec, rot);
                return false;
            }

            return this.commitBuildingPlacement(x, y, variantId, rot);
        },

        commitBuildingPlacement(x, y, variantId, rotation = 0) {
            if (!this.isValidTile(x, y)) return false;
            const tile = this.grid[y][x];
            const spec = BUILDING_CATALOG[variantId];
            if (!spec || tile.type !== "grass" || tile.building) return false;
            const sandbox = this.isSandboxPreview();
            if (!sandbox && !this.canSpendCoins(spec.cost)) return false;

            if (!sandbox) this.spendCoins(spec.cost);
            const rot = ((Number(rotation) || 0) % 4 + 4) % 4;
            const buildingId = `${spec.id}_${x}_${y}_${Date.now()}`;
            tile.type = spec.toolId;
            tile.building = {
                id: buildingId,
                type: spec.id,
                variantId: spec.id,
                toolId: spec.toolId,
                name: spec.name,
                category: spec.category,
                houseStage: spec.toolId === "residential" ? (spec.houseStage || 1) : undefined,
                tier: spec.toolId === "residential" ? (spec.houseStage || 1) : 1,
                level: spec.toolId === "residential" ? (spec.houseStage || 1) : 1,
                rotation: rot,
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
            return true;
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

        startMoveTree(x, y) {
            if (!this.isValidTile(x, y)) return;
            const tile = this.grid[y][x];
            if (!tile || tile.type !== "tree" || tile.building) return;

            const treeObj = {
                id: `forest_tree_${x}_${y}`,
                type: "tree",
                isForestTree: true,
                name: "Forest Tree",
                x,
                y
            };
            this.movingBuilding = {
                building: treeObj,
                fromX: x,
                fromY: y,
                origType: "tree",
                isForestTree: true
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

        removeTreeAt(x, y) {
            if (!this.isValidTile(x, y)) return false;
            const tile = this.grid[y][x];
            if (!tile || tile.type !== "tree" || tile.building) return false;

            tile.type = "grass";
            tile.building = null;
            if (window.AudioManager) window.AudioManager.playSound("click");
            this.dismissInspector();
            this.notifyCityChanged();
            this.notifyUser("Tree Cleared", `Tile (${x}, ${y}) is now clear for roads or buildings.`, "🪓");
            return true;
        },

        completeMoveBuilding(targetX, targetY) {
            if (!this.movingBuilding) return;
            if (!this.isValidTile(targetX, targetY)) return;

            const { building, fromX, fromY, origType, isForestTree } = this.movingBuilding;

            if (targetX === fromX && targetY === fromY) {
                this.cancelMoveBuilding(true);
                return;
            }

            const targetTile = this.grid[targetY][targetX];
            if (targetTile.type === "tree") {
                this.notifyUser("Tree Blocking Tile", "Clear or move the tree first!", "🌳");
                if (window.AudioManager) window.AudioManager.playSound("wrong");
                return;
            }
            if (targetTile.type !== "grass" || targetTile.building) {
                this.notifyUser("Cannot Relocate Here", "Select an empty green grass tile.", "🌿");
                return;
            }

            const oldTile = this.grid[fromY][fromX];
            if (oldTile) {
                oldTile.building = null;
                oldTile.type = "grass";
            }

            if (isForestTree) {
                targetTile.type = "tree";
                targetTile.building = null;
                const movedTree = {
                    id: `forest_tree_${targetX}_${targetY}`,
                    type: "tree",
                    isForestTree: true,
                    name: "Forest Tree",
                    x: targetX,
                    y: targetY
                };
                this.movingBuilding = null;
                this.selectedTool = "select";
                this.selectedTile = { x: targetX, y: targetY };
                this.selectedBuilding = movedTree;
                if (window.AudioManager) window.AudioManager.playSound("build");
                this.updateToolbarActiveState();
                this.updateDockSubbar();
                this.showTreeInspector(targetX, targetY);
                this.render();
                this.notifyCityChanged();
                return;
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
                if (moved.isForestTree) {
                    this.selectedTile = { x: moved.fromX, y: moved.fromY };
                    this.selectedBuilding = moved.building;
                    this.showTreeInspector(moved.fromX, moved.fromY);
                } else {
                    const tile = this.grid[moved.fromY][moved.fromX];
                    const b = tile.building || moved.building;
                    if (b) {
                        this.selectedTile = { x: moved.fromX, y: moved.fromY };
                        this.selectedBuilding = b;
                        this.showInspector(b, moved.fromX, moved.fromY);
                    }
                }
            }
            this.render();
        },

        // --------------------------------------------------------------------
        // Floating Build Toolbar Setup & Dynamic Level Unlocks
        // --------------------------------------------------------------------
        // --------------------------------------------------------------------
        // Categorized Construction Shop & Placement Banner Controls
        // --------------------------------------------------------------------
        openShop(tabId = null) {
            const modal = document.getElementById("city-shop-modal");
            const shopBtn = document.getElementById("hud-shop-btn");
            if (!modal) return;
            if (tabId) this.activeShopTab = tabId;
            this.shopOpen = true;
            this.renderShopModal();
            modal.style.display = "flex";
            if (shopBtn) shopBtn.setAttribute("aria-expanded", "true");
        },

        closeShop() {
            const modal = document.getElementById("city-shop-modal");
            const shopBtn = document.getElementById("hud-shop-btn");
            this.shopOpen = false;
            if (modal) modal.style.display = "none";
            if (shopBtn) shopBtn.setAttribute("aria-expanded", "false");
        },

        toggleShop() {
            if (this.shopOpen) this.closeShop();
            else this.openShop();
        },

        renderShopModal() {
            const tabsEl = document.getElementById("city-shop-tabs");
            const gridEl = document.getElementById("city-shop-grid");
            const coinsEl = document.getElementById("city-shop-coins");
            if (!tabsEl || !gridEl) return;

            const coins = (window.CityEngine && typeof window.CityEngine.getCodeCoins === "function")
                ? window.CityEngine.getCodeCoins()
                : 250;
            const cityLevel = (window.CityEngine && typeof window.CityEngine.getCityLevel === "function")
                ? window.CityEngine.getCityLevel()
                : 1;

            if (coinsEl) coinsEl.textContent = `🪙 ${coins.toLocaleString()}`;

            const shopTabs = [
                { id: "houses", label: "🏠 Houses" },
                { id: "roads", label: "🛣️ Roads" },
                { id: "economy", label: "🏭 Factories & Commerce" },
                { id: "civic", label: "⚡ Services & Education" },
                { id: "nature", label: "🌳 Parks & Nature" }
            ];

            if (!shopTabs.some(t => t.id === this.activeShopTab)) {
                this.activeShopTab = "houses";
            }

            tabsEl.innerHTML = shopTabs.map(t => `
                <button type="button" class="coc-shop-tab ${t.id === this.activeShopTab ? "active" : ""}" data-shop-tab="${t.id}" role="tab" aria-selected="${t.id === this.activeShopTab}">
                    ${t.label}
                </button>
            `).join("");

            tabsEl.querySelectorAll(".coc-shop-tab").forEach(btn => {
                btn.addEventListener("click", () => {
                    this.activeShopTab = btn.getAttribute("data-shop-tab");
                    this.renderShopModal();
                });
            });

            const itemsByTab = {
                houses: ["house_small", "house_medium", "house_large"],
                roads: [
                    { isRoadAction: true, mode: "build", id: "road_build", icon: "🛣️", name: "Build Road", subtitle: "Connect houses & zones", cost: ROAD_BUILD_COST, unlockLevel: 1, shortEffect: "100% Building Output • Drag to paint" },
                    { isRoadAction: true, mode: "remove", id: "road_remove", icon: "🧹", name: "Remove Road", subtitle: "Demolish road tile", cost: 0, unlockLevel: 1, shortEffect: "Free • Reclaim grass tiles" }
                ],
                economy: ["commerce_cafe", "industry_foundry"],
                civic: ["service_solar", "service_water", "education_academy"],
                nature: ["nature_tree", "garden_plaza", "park_tech"]
            };

            const rawItems = itemsByTab[this.activeShopTab] || [];
            const sandbox = this.isSandboxPreview();
            gridEl.innerHTML = rawItems.map(entry => {
                if (typeof entry === "object" && entry.isRoadAction) {
                    const canAfford = sandbox || entry.cost === 0 || coins >= entry.cost;
                    const isActive = this.selectedTool === "road" && this.roadSubMode === entry.mode;
                    const priceText = (entry.cost > 0 && !sandbox) ? `${entry.cost} 🪙` : "FREE";
                    return `
                        <button type="button" class="coc-shop-card ${isActive ? "selected" : ""}" data-shop-road="${entry.mode}">
                            <div class="coc-shop-card-top">
                                <span class="coc-shop-card-icon">${entry.icon}</span>
                                <span class="coc-shop-level-pill unlocked">${sandbox ? "🧪 SANDBOX" : "LVL 1"}</span>
                            </div>
                            <div class="coc-shop-card-body">
                                <h3 class="coc-shop-card-title">${entry.name}</h3>
                                <p class="coc-shop-card-sub">${entry.subtitle}</p>
                                <p class="coc-shop-card-effect">${entry.shortEffect}</p>
                            </div>
                            <div class="coc-shop-card-footer">
                                <span class="coc-shop-price ${canAfford ? "" : "insufficient"}">${priceText}</span>
                                <span class="coc-shop-pick-cta">${isActive ? "Placing ✓" : "Select"}</span>
                            </div>
                        </button>
                    `;
                }

                const spec = BUILDING_CATALOG[entry];
                if (!spec) return "";
                const curPop = this.getCityStats().population || 0;
                const gate = this.getUnlockGateStatus(spec, cityLevel, curPop);
                const quota = spec.toolId === "residential" ? this.getHouseQuotaInfo(spec.id, cityLevel) : null;
                const gateUnlocked = sandbox || gate.unlocked;
                const quotaFull = sandbox ? false : Boolean(quota && quota.reachedLimit);
                const unlocked = gateUnlocked && !quotaFull;
                const canAfford = sandbox || coins >= spec.cost;
                const isActive = this.selectedTool === spec.toolId && this.getActiveVariantForTool(spec.toolId) === spec.id;
                const isParkAdjacency = spec.toolId === "parks";
                const pillText = sandbox
                    ? "🧪 SANDBOX"
                    : (gate.unlocked
                        ? (quota ? `Built: ${quota.builtCount} / ${quota.maxCount}` : `LVL ${spec.unlockLevel}`)
                        : (spec.minPop > 0 ? `🔒 LVL ${spec.unlockLevel} & ${spec.minPop} 👥` : `🔒 LVL ${spec.unlockLevel}`));
                const ctaText = sandbox
                    ? (isActive ? "Placing ✓" : "Select")
                    : (!gate.unlocked
                        ? (spec.minPop > 0 ? `Need LVL ${spec.unlockLevel} & ${spec.minPop} 👥` : `Unlock LVL ${spec.unlockLevel}`)
                        : (quotaFull ? `Max (${quota.builtCount}/${quota.maxCount})` : (isActive ? "Placing ✓" : "Select")));

                return `
                    <button type="button" class="coc-shop-card ${isActive ? "selected" : ""} ${unlocked ? "" : "locked"}" data-shop-variant="${spec.id}" data-unlock-level="${spec.unlockLevel}">
                        <div class="coc-shop-card-top">
                            <span class="coc-shop-card-icon">${spec.icon}</span>
                            <span class="coc-shop-level-pill ${unlocked ? "unlocked" : "locked"}">${pillText}</span>
                        </div>
                        <div class="coc-shop-card-body">
                            <h3 class="coc-shop-card-title">${spec.name}</h3>
                            <p class="coc-shop-card-sub">${spec.subtitle || spec.zoning || spec.category}</p>
                            <p class="coc-shop-card-effect">${spec.shortEffect}</p>
                            ${quota && gateUnlocked ? `<span class="coc-shop-quota-chip">Built: ${quota.builtCount} / ${sandbox ? "∞" : quota.maxCount}</span>` : ""}
                            ${isParkAdjacency ? `<span class="coc-shop-bonus-chip">+15% Happy &amp; Value Nearby</span>` : ""}
                        </div>
                        <div class="coc-shop-card-footer">
                            <span class="coc-shop-price ${canAfford ? "" : "insufficient"}">${sandbox ? "FREE (🧪)" : `${spec.cost} 🪙`}</span>
                            <span class="coc-shop-pick-cta">${ctaText}</span>
                        </div>
                    </button>
                `;
            }).join("");

            gridEl.querySelectorAll("[data-shop-road]").forEach(card => {
                card.addEventListener("click", () => {
                    const mode = card.getAttribute("data-shop-road");
                    this.closeShop();
                    this.setRoadSubMode(mode);
                });
            });

            gridEl.querySelectorAll("[data-shop-variant]").forEach(card => {
                card.addEventListener("click", () => {
                    const variantId = card.getAttribute("data-shop-variant");
                    const spec = BUILDING_CATALOG[variantId];
                    if (!spec) return;
                    if (!this.isSandboxPreview()) {
                        const curLvl = (window.CityEngine && typeof window.CityEngine.getCityLevel === "function")
                            ? window.CityEngine.getCityLevel()
                            : 1;
                        const curPopNow = this.getCityStats().population || 0;
                        const gate = this.getUnlockGateStatus(spec, curLvl, curPopNow);
                        if (!gate.unlocked) {
                            this.notifyUser(
                                `${spec.name} Locked`,
                                `${gate.reason}! Grow your city and solve Python puzzles.`,
                                "🔒"
                            );
                            return;
                        }
                        const quota = spec.toolId === "residential" ? this.getHouseQuotaInfo(spec.id, curLvl) : null;
                        if (quota && quota.reachedLimit) {
                            this.notifyUser(
                                `${spec.name} Quota Full`,
                                `Built ${quota.builtCount} / ${quota.maxCount}. Reach City Level ${curLvl + 1} for +2 more slots!`,
                                "🏘️"
                            );
                            return;
                        }
                    }
                    if (spec.toolId === "residential") this.selectedResidentialVariant = spec.id;
                    if (spec.toolId === "services") this.selectedServiceVariant = spec.id;
                    if (spec.toolId === "parks") this.selectedParkVariant = spec.id;
                    this.closeShop();
                    this.setTool(spec.toolId);
                });
            });
        },

        setupBuildToolbar() {
            const tools = [
                { id: "select", section: "tools", label: "Inspect", unlockLevel: 1, costText: "", svg: '<path d="M5 3l14 9-6.5 1.8L9 20z"/><path d="M13 13l5 5"/>' },
                { id: "roads", section: "tools", label: "Road", unlockLevel: 1, costText: "$10", svg: '<path d="M6 20L9 4"/><path d="M18 20L15 4"/><path d="M12 5v2"/><path d="M12 11v2"/><path d="M12 17v2"/>' },
                { id: "residential", section: "zones", label: "Residential", unlockLevel: 1, costText: "50+", svg: '<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/><path d="M9.5 21v-6h5v6"/>' },
                { id: "commerce", section: "zones", label: "Commercial", unlockLevel: 2, costText: "120", svg: '<path d="M3 9l1.5-5h15L21 9"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 11.5V20h14v-8.5"/><path d="M9.5 20v-4.5h5V20"/>' },
                { id: "industry", section: "zones", label: "Industrial", unlockLevel: 4, costText: "180", svg: '<path d="M3 21h18"/><path d="M4 21V10l6 4v-4l6 4V5h4v16"/><path d="M8 17h1"/><path d="M13 17h1"/>' },
                { id: "services", section: "buildings", label: "Services", unlockLevel: 3, costText: "150", svg: '<path d="M13 2L4 14h7l-1 8 10-12h-7z"/>' },
                { id: "education", section: "buildings", label: "Education", unlockLevel: 5, costText: "220", svg: '<path d="M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/><path d="M22 10v6"/>' },
                { id: "parks", section: "buildings", label: "Parks & Nature", unlockLevel: 1, costText: "25+", svg: '<path d="M12 21v-5"/><path d="M7 16h10l-3-5h2l-4-6-4 6h2z"/>' }
            ];

            const secTools = document.getElementById("sidebar-tools-list");
            const secZones = document.getElementById("sidebar-zones-list");
            const secBuildings = document.getElementById("sidebar-buildings-list");
            const toolbar = document.getElementById("city-build-toolbar");

            if (secTools && secZones && secBuildings) {
                secTools.innerHTML = "";
                secZones.innerHTML = "";
                secBuildings.innerHTML = "";
            } else if (toolbar) {
                toolbar.innerHTML = "";
            }

            if (toolbar) {
                tools.forEach(t => {
                    const btn = document.createElement("button");
                    btn.type = "button";
                    btn.className = `build-tool-btn ${t.id === "select" ? "active" : ""}`;
                    btn.setAttribute("data-tool-id", t.id);
                    btn.setAttribute("data-unlock-level", String(t.unlockLevel));

                    btn.innerHTML = `
                        <span class="tool-icon" aria-hidden="true">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                ${t.svg}
                            </svg>
                        </span>
                        <span class="tool-label">${t.label}</span>
                        ${t.unlockLevel > 1 ? `<span class="tool-future-badge">LVL ${t.unlockLevel}</span>` : (t.costText ? `<span class="tool-cost-badge">${t.costText} 🪙</span>` : "")}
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

                    if (secTools && secZones && secBuildings) {
                        if (t.section === "tools") secTools.appendChild(btn);
                        else if (t.section === "zones") secZones.appendChild(btn);
                        else secBuildings.appendChild(btn);
                    } else {
                        toolbar.appendChild(btn);
                    }
                });
            }

            this.refreshBuildDock();
            if (this.shopOpen) this.renderShopModal();
            this.updateDockSubbar();
        },

        refreshBuildDock() {
            const currentLevel = (window.CityEngine && typeof window.CityEngine.getCityLevel === "function")
                ? window.CityEngine.getCityLevel()
                : 1;
            const coins = (window.CityEngine && typeof window.CityEngine.getCodeCoins === "function")
                ? window.CityEngine.getCodeCoins()
                : 250;
            const shopCoinsEl = document.getElementById("city-shop-coins");
            if (shopCoinsEl) shopCoinsEl.textContent = `🪙 ${coins.toLocaleString()}`;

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
            if (this.shopOpen) this.renderShopModal();
            this.updateToolbarActiveState();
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

            const inspectBtn = document.getElementById("hud-inspect-btn");
            if (inspectBtn) {
                const isInspect = this.selectedTool === "select";
                inspectBtn.classList.toggle("active", isInspect);
                inspectBtn.setAttribute("aria-pressed", String(isInspect));
            }

            const shopBtn = document.getElementById("hud-shop-btn");
            if (shopBtn) {
                const isBuildingMode = this.selectedTool !== "select" && this.selectedTool !== "move";
                shopBtn.classList.toggle("placing-active", isBuildingMode);
            }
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
                const labelText = buildActive ? `Build Road (${ROAD_BUILD_COST} 🪙)` : "Remove Road (Free)";
                subbar.innerHTML = `
                    <div class="dock-subbar-pill coc-placing-pill" role="group" aria-label="Road Tool Mode">
                        <span class="coc-placing-text">🛣️ Placing: <strong>${labelText}</strong></span>
                        <button type="button" id="subbar-road-build" class="dock-subbar-btn ${buildActive ? "active" : ""}" aria-pressed="${buildActive}">
                            <span>Build Road</span>
                        </button>
                        <button type="button" id="subbar-road-remove" class="dock-subbar-btn danger ${removeActive ? "active" : ""}" aria-pressed="${removeActive}">
                            <span>Remove</span>
                        </button>
                        <button type="button" id="subbar-cancel-place" class="dock-subbar-btn cancel-move">
                            <span>✕ Cancel</span>
                        </button>
                    </div>
                `;
                subbar.style.display = "flex";

                const buildBtn = document.getElementById("subbar-road-build");
                const removeBtn = document.getElementById("subbar-road-remove");
                const cancelBtn = document.getElementById("subbar-cancel-place");
                if (buildBtn) buildBtn.addEventListener("click", () => this.setRoadSubMode("build"));
                if (removeBtn) removeBtn.addEventListener("click", () => this.setRoadSubMode("remove"));
                if (cancelBtn) cancelBtn.addEventListener("click", () => this.setTool("select"));
            } else if (this.selectedTool === "move" && this.movingBuilding) {
                const name = this.movingBuilding.building.name || "Building";
                subbar.innerHTML = `
                    <div class="dock-subbar-pill move-banner coc-placing-pill">
                        <span class="move-banner-text">📍 Moving <strong>${name}</strong> — click an open grass tile</span>
                        <button type="button" id="subbar-cancel-move" class="dock-subbar-btn cancel-move">
                            <span>✕ Cancel</span>
                        </button>
                    </div>
                `;
                subbar.style.display = "flex";

                const cancelBtn = document.getElementById("subbar-cancel-move");
                if (cancelBtn) cancelBtn.addEventListener("click", () => this.cancelMoveBuilding(true));
            } else if (CITY_CATEGORIES[this.selectedTool]) {
                const variantId = this.getActiveVariantForTool(this.selectedTool);
                const spec = BUILDING_CATALOG[variantId];
                const coins = (window.CityEngine && typeof window.CityEngine.getCodeCoins === "function")
                    ? window.CityEngine.getCodeCoins()
                    : 250;
                const canAfford = coins >= spec.cost;

                subbar.innerHTML = `
                    <div class="dock-subbar-pill build-preview-pill coc-placing-pill">
                        <span class="coc-placing-text">${spec.icon} Placing: <strong>${spec.name}</strong></span>
                        <span class="subbar-cost-chip ${canAfford ? "" : "insufficient"}">${spec.cost} 🪙</span>
                        <span class="subbar-effect-tag">${spec.shortEffect}</span>
                        <button type="button" id="subbar-rotate-place" class="dock-subbar-btn" title="Rotate Building (R)">🔄 Rotate (R)</button>
                        <button type="button" id="subbar-open-shop-quick" class="dock-subbar-btn" title="Switch item in Shop">Shop</button>
                        <button type="button" id="subbar-cancel-place" class="dock-subbar-btn cancel-move">✕ Cancel</button>
                    </div>
                `;
                subbar.style.display = "flex";

                const rotateBtn = document.getElementById("subbar-rotate-place");
                const quickShop = document.getElementById("subbar-open-shop-quick");
                const cancelBtn = document.getElementById("subbar-cancel-place");
                if (rotateBtn) rotateBtn.addEventListener("click", () => this.rotatePreview());
                if (quickShop) {
                    quickShop.addEventListener("click", () => {
                        const tabMap = { residential: "houses", roads: "roads", commerce: "economy", industry: "economy", services: "civic", education: "civic", parks: "nature" };
                        this.openShop(tabMap[this.selectedTool] || "houses");
                    });
                }
                if (cancelBtn) cancelBtn.addEventListener("click", () => this.setTool("select"));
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

        showTreeInspector(x, y) {
            if (!this.inspectorEl) return;

            this.inspectorEl.innerHTML = `
                <div class="inspector-card isocity-tile-card">
                    <div class="inspector-header">
                        <div class="inspector-title-row">
                            <span class="inspector-icon">🌳</span>
                            <div>
                                <h4 class="inspector-title">🌳 Forest Tree</h4>
                                <span class="inspector-subtitle">Tile (${x}, ${y}) • Decorative Woodland</span>
                            </div>
                        </div>
                        <button type="button" class="inspector-close-btn" id="inspector-close-btn" aria-label="Close">✕</button>
                    </div>
                    <div class="inspector-body">
                        <div class="inspector-stat">
                            <span class="inspector-stat-label">Category</span>
                            <span class="inspector-stat-val inspector-zone-badge zone-parks">Natural Tree</span>
                        </div>
                        <div class="inspector-stat">
                            <span class="inspector-stat-label">Status</span>
                            <span class="inspector-stat-val text-warning">Blocks construction until moved or removed</span>
                        </div>
                    </div>
                    <div class="inspector-actions">
                        <button type="button" id="inspector-move-tree-btn" class="inspector-action-btn move">
                            <span>📍 Move Tree</span>
                        </button>
                        <button type="button" id="inspector-remove-tree-btn" class="inspector-action-btn remove">
                            <span>🪓 Remove Tree</span>
                        </button>
                    </div>
                </div>
            `;

            this.inspectorEl.style.display = "block";

            const closeBtn = document.getElementById("inspector-close-btn");
            if (closeBtn) closeBtn.addEventListener("click", () => this.dismissInspector());

            const moveTreeBtn = document.getElementById("inspector-move-tree-btn");
            if (moveTreeBtn) {
                moveTreeBtn.addEventListener("click", () => this.startMoveTree(x, y));
            }

            const removeTreeBtn = document.getElementById("inspector-remove-tree-btn");
            if (removeTreeBtn) {
                removeTreeBtn.addEventListener("click", () => this.removeTreeAt(x, y));
            }
        },

        showInspector(building, x, y) {
            if (!this.inspectorEl) return;
            if (building && building.isForestTree) {
                this.showTreeInspector(x, y);
                return;
            }

            const currentGoods = (window.CityEngine && typeof window.CityEngine.getGoods === "function")
                ? window.CityEngine.getGoods()
                : null;
            const stats = this.getBuildingStats(building, x, y, currentGoods);
            const spec = stats.spec;

            const roadText = stats.connected ? "Connected • 100%" : "No Road • 25%";
            const roadClass = stats.connected ? "text-emerald" : "text-warning";

            const outputParts = [];
            if (stats.pop > 0) outputParts.push(`+${stats.pop} Citizens`);
            if (stats.powerOut > 0) outputParts.push(`+${stats.powerOut} MW ⚡`);
            if (stats.waterOut > 0) outputParts.push(`+${stats.waterOut} kL 💧`);
            if (stats.xpBonusPct > 0) outputParts.push(`+${stats.xpBonusPct}% XP ⭐`);
            if (stats.happinessBonus > 0) outputParts.push(`+${stats.happinessBonus}% Happy`);
            const outputSummary = outputParts.join(" • ") || spec.shortEffect;

            const utilParts = [];
            if (stats.powerDemand > 0) utilParts.push(`-${stats.powerDemand} MW`);
            if (stats.waterDemand > 0) utilParts.push(`-${stats.waterDemand} kL`);
            const utilSummary = utilParts.join(" • ") || "Self-Sustaining";

            const hasFactorySmog = spec.toolId === "residential" && this.isAdjacentToTool(x, y, "industry");
            const curRot = ((typeof building.rotation === "number" ? building.rotation : 0) % 4 + 4) % 4;
            const rotLabels = ["Front-Left (0°)", "Front-Right (90°)", "Back-Right (180°)", "Back-Left (270°)"];

            let produceBtnHtml = "";
            if (spec.id === "industry_foundry") {
                produceBtnHtml = `
                    <button type="button" id="inspector-produce-goods-btn" class="inspector-action-btn produce">
                        <span>📦 Produce Goods (+6 📦, +30🪙)</span>
                    </button>
                `;
            }

            let commerceBtnHtml = "";
            if (spec.id === "commerce_cafe") {
                commerceBtnHtml = `
                    <button type="button" id="inspector-commerce-order-btn" class="inspector-action-btn produce">
                        <span>☕ Fulfill Order (1 📦 ➔ +60 🪙)</span>
                    </button>
                `;
            }

            this.inspectorEl.innerHTML = `
                <div class="inspector-card isocity-tile-card">
                    <div class="inspector-header">
                        <div class="inspector-title-row">
                            <span class="inspector-icon">${spec.icon}</span>
                            <div>
                                <h4 class="inspector-title">Tile (${x}, ${y})</h4>
                                <span class="inspector-subtitle">${stats.displayName} • ${rotLabels[curRot]}</span>
                            </div>
                        </div>
                        <button type="button" class="inspector-close-btn" id="inspector-close-btn" aria-label="Close">✕</button>
                    </div>
                    <div class="inspector-body">
                        <div class="inspector-stat">
                            <span class="inspector-stat-label">Category</span>
                            <span class="inspector-stat-val inspector-zone-badge zone-${spec.toolId}">${spec.category}</span>
                        </div>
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
                        ${hasFactorySmog ? `
                        <div class="inspector-stat">
                            <span class="inspector-stat-label">Environment</span>
                            <span class="inspector-stat-val text-warning">⚠️ Near Factory (-10 Happy)</span>
                        </div>` : ""}
                        ${stats.adjacencyBonusPct > 0 ? `
                        <div class="inspector-stat inspector-synergy-stat">
                            <span class="inspector-stat-label">Adjacency Bonus</span>
                            <span class="inspector-stat-val text-emerald">${stats.adjacencyLabel}</span>
                        </div>` : (spec.toolId === "residential" || spec.toolId === "commerce" ? `
                        <div class="inspector-stat">
                            <span class="inspector-stat-label">Adjacency Tip</span>
                            <span class="inspector-stat-val inspector-muted-tip">${spec.toolId === "residential" ? "+15% Park Synergy" : "+15% Industry Synergy"}</span>
                        </div>` : "")}
                    </div>
                    <div class="inspector-actions">
                        ${produceBtnHtml}
                        ${commerceBtnHtml}
                        <button type="button" id="inspector-rotate-btn" class="inspector-action-btn rotate" title="Rotate Building (R)">
                            <span>🔄 Rotate</span>
                        </button>
                        <button type="button" id="inspector-move-btn" class="inspector-action-btn move">
                            <span>📍 Move Building</span>
                        </button>
                    </div>
                </div>
            `;

            this.inspectorEl.style.display = "block";

            const closeBtn = document.getElementById("inspector-close-btn");
            if (closeBtn) {
                closeBtn.addEventListener("click", () => this.dismissInspector());
            }

            const produceBtn = document.getElementById("inspector-produce-goods-btn");
            if (produceBtn) {
                produceBtn.addEventListener("click", () => {
                    if (typeof window.startFactoryProductionChallenge === "function") {
                        window.startFactoryProductionChallenge(x, y, building);
                    }
                });
            }

            const commerceBtn = document.getElementById("inspector-commerce-order-btn");
            if (commerceBtn) {
                commerceBtn.addEventListener("click", () => {
                    if (typeof window.startCommerceOrderChallenge === "function") {
                        window.startCommerceOrderChallenge(x, y, building);
                    }
                });
            }

            const rotateBtn = document.getElementById("inspector-rotate-btn");
            if (rotateBtn) {
                rotateBtn.addEventListener("click", () => {
                    this.rotateBuildingAt(x, y);
                });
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

            // Scale by DPR & preserve IsoCity pixel-crisp sprite rendering
            ctx.scale(this.dpr, this.dpr);
            ctx.imageSmoothingEnabled = false;

            // Bright Clean Daytime Sky-to-Meadow Horizon Backdrop (Clash of Clans daylight island feel)
            const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
            bgGrad.addColorStop(0, "#7dd3fc");
            bgGrad.addColorStop(0.28, "#bae6fd");
            bgGrad.addColorStop(0.47, "#e0f4ed");
            bgGrad.addColorStop(0.65, "#bfe6c5");
            bgGrad.addColorStop(1, "#9bd4ac");
            ctx.fillStyle = bgGrad;
            ctx.fillRect(0, 0, width, height);

            // Soft sunlit halo behind the island & gentle distant hills (zero heavy blur filters)
            const sunHalo = ctx.createRadialGradient(width * 0.5, height * 0.44, 30, width * 0.5, height * 0.48, Math.max(width, height) * 0.55);
            sunHalo.addColorStop(0, "rgba(255, 255, 255, 0.45)");
            sunHalo.addColorStop(0.55, "rgba(224, 247, 250, 0.16)");
            sunHalo.addColorStop(1, "rgba(167, 243, 208, 0)");
            ctx.fillStyle = sunHalo;
            ctx.fillRect(0, 0, width, height);

            // Faint soft daytime horizon hills
            ctx.fillStyle = "rgba(116, 186, 138, 0.24)";
            ctx.beginPath();
            ctx.moveTo(0, height * 0.48);
            ctx.quadraticCurveTo(width * 0.24, height * 0.41, width * 0.50, height * 0.46);
            ctx.quadraticCurveTo(width * 0.78, height * 0.40, width, height * 0.47);
            ctx.lineTo(width, height);
            ctx.lineTo(0, height);
            ctx.closePath();
            ctx.fill();

            // Subtle high sky clouds
            ctx.fillStyle = "rgba(255, 255, 255, 0.48)";
            const cloudBands = [
                { x: width * 0.16, y: height * 0.14, r: 34 },
                { x: width * 0.20, y: height * 0.13, r: 42 },
                { x: width * 0.24, y: height * 0.145, r: 30 },
                { x: width * 0.78, y: height * 0.12, r: 36 },
                { x: width * 0.82, y: height * 0.11, r: 44 },
                { x: width * 0.86, y: height * 0.125, r: 32 }
            ];
            cloudBands.forEach(c => {
                ctx.beginPath();
                ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
                ctx.fill();
            });

            // Apply camera transform
            ctx.save();
            ctx.translate(this.camera.x, this.camera.y);
            ctx.scale(this.camera.zoom, this.camera.zoom);

            // 0. Soft island drop shadow & sculpted isometric island base skirt
            this.drawIslandShadow(ctx);
            this.drawIslandCliffs(ctx);

            // 1. IsoCity terrain tiles (green grass, grey building foundations, seamless water + sandy beaches)
            this.drawTerrainTiles(ctx);

            // 2. Seamless IsoCity roads (outer sidewalks, curbs, asphalt, yellow lines & crosswalks)
            this.drawRoads(ctx);

            // 3. Selection highlight underneath buildings (#60a5fa)
            this.drawTileSelectionHighlight(ctx);

            // 4. Depth-sorted IsoCity sprite buildings & trees
            this.drawObjectsAndBuildings(ctx);

            // 5. Hover, placement & move previews
            this.drawHighlightsAndPreview(ctx);

            // 6. Floating economy popups (+Coins / +Goods)
            this.drawFloatingPopups(ctx);

            ctx.restore();

            // 7. Sync live IsoCity MiniMap
            this.renderMiniMap();
        },

        renderMiniMap() {
            const mm = document.getElementById("city-minimap-canvas");
            if (!mm || typeof mm.getContext !== "function" || !Array.isArray(this.grid) || this.grid.length === 0) return;
            const mctx = mm.getContext("2d");
            if (!mctx) return;

            const size = 140;
            const scale = size / this.gridSize;
            mctx.fillStyle = "#c7ead5";
            mctx.fillRect(0, 0, size, size);

            for (let y = 0; y < this.gridSize; y++) {
                if (!this.grid[y]) continue;
                for (let x = 0; x < this.gridSize; x++) {
                    const tile = this.grid[y][x];
                    let color = "#4d8142";
                    if (tile.type === "water") color = "#38bdf8";
                    else if (tile.type === "road") color = "#64748b";
                    else if (tile.type === "tree") color = "#15803d";
                    else if (tile.building) {
                        const tid = tile.building.toolId || resolveBuildingSpec(tile.building).toolId;
                        if (tid === "residential") color = "#22c55e";
                        else if (tid === "commerce") color = "#0284c7";
                        else if (tid === "industry") color = "#f59e0b";
                        else if (tid === "services" || tid === "education") color = "#8b5cf6";
                        else if (tid === "parks") color = "#84cc16";
                    }
                    mctx.fillStyle = color;
                    mctx.fillRect(x * scale, y * scale, Math.ceil(scale), Math.ceil(scale));
                }
            }

            if (this.canvas) {
                const cW = this.canvas.width / this.dpr;
                const cH = this.canvas.height / this.dpr;
                const toGrid = (sx, sy) => {
                    const ax = (sx - this.camera.x) / this.camera.zoom;
                    const ay = (sy - this.camera.y) / this.camera.zoom;
                    return {
                        gx: (ax / (TILE_WIDTH / 2) + ay / (TILE_HEIGHT / 2)) / 2,
                        gy: (ay / (TILE_HEIGHT / 2) - ax / (TILE_WIDTH / 2)) / 2
                    };
                };
                const tl = toGrid(0, 0);
                const tr = toGrid(cW, 0);
                const br = toGrid(cW, cH);
                const bl = toGrid(0, cH);
                mctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
                mctx.lineWidth = 1.8;
                mctx.beginPath();
                mctx.moveTo(tl.gx * scale, tl.gy * scale);
                mctx.lineTo(tr.gx * scale, tr.gy * scale);
                mctx.lineTo(br.gx * scale, br.gy * scale);
                mctx.lineTo(bl.gx * scale, bl.gy * scale);
                mctx.closePath();
                mctx.stroke();
            }
        },

        // --------------------------------------------------------------------
        // Floating Economy Popups (1.2s upward drift + fade)
        // --------------------------------------------------------------------
        spawnFloatingPopup(x, y, text, color = "#4ade80") {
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
            ctx.font = "800 10.5px 'DM Sans', system-ui, sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";

            this.floatingPopups.forEach(p => {
                const progress = Math.max(0, Math.min(1, (now - p.createdAt) / p.duration));
                const { screenX, screenY } = gridToScreen(p.x, p.y);
                const cx = screenX + TILE_WIDTH / 2;
                const yPos = screenY - 12 - progress * 26;
                const alpha = 1 - progress * progress;

                const popupColor = p.color === "#047857" ? "#4ade80"
                    : p.color === "#b45309" ? "#fbbf24"
                    : p.color === "#0284c7" ? "#38bdf8"
                    : (p.color || "#4ade80");

                ctx.globalAlpha = Math.max(0, alpha);
                ctx.lineWidth = 3.2;
                ctx.strokeStyle = "rgba(15, 20, 25, 0.92)";
                ctx.strokeText(p.text, cx, yPos);
                ctx.fillStyle = popupColor;
                ctx.fillText(p.text, cx, yPos);
            });

            ctx.restore();
        },

        // --------------------------------------------------------------------
        // Subtle Floating Island Shadow & Cutaway Base Skirt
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
                { ox: 6, oy: 26, pad: 8, color: "rgba(21, 68, 42, 0.15)" },
                { ox: 3, oy: 20, pad: 2, color: "rgba(18, 55, 34, 0.22)" }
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

        drawIslandCliffs(ctx) {
            const grassLip = 4;
            const earthDepth = 16;

            for (let y = 0; y < this.gridSize; y++) {
                const x = this.gridSize - 1;
                const { screenX, screenY } = gridToScreen(x, y);
                const pRight = { x: screenX + TILE_WIDTH, y: screenY + TILE_HEIGHT / 2 };
                const pBottom = { x: screenX + TILE_WIDTH / 2, y: screenY + TILE_HEIGHT };

                ctx.fillStyle = "#488937";
                ctx.beginPath();
                ctx.moveTo(pBottom.x, pBottom.y); ctx.lineTo(pRight.x, pRight.y);
                ctx.lineTo(pRight.x, pRight.y + grassLip); ctx.lineTo(pBottom.x, pBottom.y + grassLip);
                ctx.closePath(); ctx.fill();

                ctx.fillStyle = (x + y) % 2 === 0 ? "#5a4538" : "#644e40";
                ctx.beginPath();
                ctx.moveTo(pBottom.x, pBottom.y + grassLip); ctx.lineTo(pRight.x, pRight.y + grassLip);
                ctx.lineTo(pRight.x, pRight.y + earthDepth); ctx.lineTo(pBottom.x, pBottom.y + earthDepth);
                ctx.closePath(); ctx.fill();
            }

            for (let x = 0; x < this.gridSize; x++) {
                const y = this.gridSize - 1;
                const { screenX, screenY } = gridToScreen(x, y);
                const pLeft = { x: screenX, y: screenY + TILE_HEIGHT / 2 };
                const pBottom = { x: screenX + TILE_WIDTH / 2, y: screenY + TILE_HEIGHT };

                ctx.fillStyle = "#569c42";
                ctx.beginPath();
                ctx.moveTo(pLeft.x, pLeft.y); ctx.lineTo(pBottom.x, pBottom.y);
                ctx.lineTo(pBottom.x, pBottom.y + grassLip); ctx.lineTo(pLeft.x, pLeft.y + grassLip);
                ctx.closePath(); ctx.fill();

                ctx.fillStyle = (x + y) % 2 === 0 ? "#7a604e" : "#866a56";
                ctx.beginPath();
                ctx.moveTo(pLeft.x, pLeft.y + grassLip); ctx.lineTo(pBottom.x, pBottom.y + grassLip);
                ctx.lineTo(pBottom.x, pBottom.y + earthDepth); ctx.lineTo(pLeft.x, pLeft.y + earthDepth);
                ctx.closePath(); ctx.fill();
            }
        },

        // --------------------------------------------------------------------
        // Base Diamond Terrain, Smart Grid Lines & Bright Daytime Pond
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

                    const hasBuilding = Boolean(tile.building || CITY_CATEGORIES[tile.type]);
                    const isParkOrTree = tile.type === "tree" || tile.type === "parks" ||
                        (tile.building && (tile.building.toolId === "parks" || tile.building.variantId === "park_tech"));

                    traceTileDiamond(ctx, screenX, screenY);
                    if (hasBuilding && !isParkOrTree) {
                        ctx.fillStyle = GREY_TILE_COLORS.top;
                        ctx.fill();
                        if (isPlacementMode) {
                            ctx.strokeStyle = GRASS_STROKE;
                            ctx.lineWidth = 1;
                            ctx.stroke();
                        } else {
                            ctx.strokeStyle = GREY_TILE_COLORS.top;
                            ctx.lineWidth = 0.5;
                            ctx.stroke();
                        }
                    } else {
                        const grassFill = GRASS_SHADES[(x + y) % 2];
                        ctx.fillStyle = grassFill;
                        ctx.fill();

                        // Show soft 1px translucent grid lines ONLY while placing/moving roads or buildings
                        if (isPlacementMode) {
                            ctx.strokeStyle = GRASS_STROKE;
                            ctx.lineWidth = 1;
                            ctx.stroke();
                        } else {
                            // Seal subpixel tile seam cleanly with matching grass tone (hide grid lines in view mode)
                            ctx.strokeStyle = grassFill;
                            ctx.lineWidth = 0.6;
                            ctx.stroke();
                        }
                    }
                }
            }

            if (waterTiles.length > 0) {
                this.drawWaterPond(ctx, waterTiles);
            }
        },

        // Bright daytime sky-blue pond with subtle white ripples and soft natural sandy/grassy shoreline
        drawWaterPond(ctx, waterTiles) {
            const w = TILE_WIDTH;
            const h = TILE_HEIGHT;

            // Clip pond to map perimeter so blending never spills outside island
            const tl = gridToScreen(0, 0);
            const tr = gridToScreen(this.gridSize - 1, 0);
            const br = gridToScreen(this.gridSize - 1, this.gridSize - 1);
            const bl = gridToScreen(0, this.gridSize - 1);

            ctx.save();
            ctx.beginPath();
            ctx.moveTo(tl.screenX + w / 2, tl.screenY);
            ctx.lineTo(tr.screenX + w, tr.screenY + h / 2);
            ctx.lineTo(br.screenX + w / 2, br.screenY + h);
            ctx.lineTo(bl.screenX, bl.screenY + h / 2);
            ctx.closePath();
            ctx.clip();

            waterTiles.forEach(item => {
                const { x, y, screenX, screenY } = item;

                // Bright daytime sky-blue water gradient
                const grad = ctx.createLinearGradient(screenX, screenY, screenX + w, screenY + h);
                grad.addColorStop(0, "#38bdf8");
                grad.addColorStop(0.55, "#0ea5e9");
                grad.addColorStop(1, "#38bdf8");
                traceTileDiamond(ctx, screenX, screenY);
                ctx.fillStyle = grad;
                ctx.fill();

                // Seal shared interior water tile seams
                ctx.strokeStyle = "#38bdf8";
                ctx.lineWidth = 0.8;
                ctx.stroke();

                // Subtle white surface ripples seeded per tile
                if (this.camera.zoom >= 0.45) {
                    const seedA = ((x * 37 + y * 53) % 10) / 10;
                    const r1 = tileUV(screenX, screenY, 0.25 + seedA * 0.25, 0.28);
                    const r2 = tileUV(screenX, screenY, 0.25 + seedA * 0.25, 0.56);
                    const r3 = tileUV(screenX, screenY, 0.62 - seedA * 0.18, 0.48);
                    const r4 = tileUV(screenX, screenY, 0.62 - seedA * 0.18, 0.74);

                    ctx.strokeStyle = "rgba(255, 255, 255, 0.48)";
                    ctx.lineWidth = 1.15;
                    ctx.lineCap = "round";
                    ctx.beginPath();
                    ctx.moveTo(r1.x, r1.y);
                    ctx.quadraticCurveTo((r1.x + r2.x) / 2, r1.y - 1.5, r2.x, r2.y);
                    ctx.moveTo(r3.x, r3.y);
                    ctx.quadraticCurveTo((r3.x + r4.x) / 2, r3.y + 1.3, r4.x, r4.y);
                    ctx.stroke();
                }
            });

            ctx.restore();

            // Natural soft sandy/grassy shoreline bank along pond edges bordering land
            if (this.camera.zoom >= 0.4) {
                const bw = 0.065;
                waterTiles.forEach(item => {
                    const { x, y, screenX, screenY } = item;
                    const landN = this.isValidTile(x - 1, y) && !this.hasWater(x - 1, y);
                    const landE = this.isValidTile(x, y - 1) && !this.hasWater(x, y - 1);
                    const landS = this.isValidTile(x + 1, y) && !this.hasWater(x + 1, y);
                    const landW = this.isValidTile(x, y + 1) && !this.hasWater(x, y + 1);

                    if (landN) fillTileRect(ctx, screenX, screenY, 0, 0, bw, 1, BEACH_COLORS.fill);
                    if (landE) fillTileRect(ctx, screenX, screenY, 0, 0, 1, bw, BEACH_COLORS.fill);
                    if (landS) fillTileRect(ctx, screenX, screenY, 1 - bw, 0, 1, 1, BEACH_COLORS.curb);
                    if (landW) fillTileRect(ctx, screenX, screenY, 0, 1 - bw, 1, 1, BEACH_COLORS.curb);

                    ctx.strokeStyle = "#97b86f";
                    ctx.lineWidth = 1.05;
                    const strokeEdge = (u0, v0, u1, v1) => {
                        const a = tileUV(screenX, screenY, u0, v0);
                        const b = tileUV(screenX, screenY, u1, v1);
                        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
                    };
                    if (landN) strokeEdge(0, 0, 0, 1);
                    if (landE) strokeEdge(0, 0, 1, 0);
                    if (landS) strokeEdge(1, 0, 1, 1);
                    if (landW) strokeEdge(0, 1, 1, 1);
                });
            }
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

        isWideRoadTile(gx, gy) {
            if (!this.hasRoad(gx, gy)) return false;
            const n = this.hasRoad(gx - 1, gy);
            const e = this.hasRoad(gx, gy - 1);
            const s = this.hasRoad(gx + 1, gy);
            const w = this.hasRoad(gx, gy + 1);
            const nw = this.hasRoad(gx - 1, gy - 1);
            const ne = this.hasRoad(gx + 1, gy - 1);
            const se = this.hasRoad(gx + 1, gy + 1);
            const sw = this.hasRoad(gx - 1, gy + 1);
            return (n && e && nw) || (e && s && ne) || (s && w && se) || (w && n && sw);
        },

        getRoadConnCount(gx, gy) {
            if (!this.hasRoad(gx, gy)) return 0;
            return (this.hasRoad(gx - 1, gy) ? 1 : 0) +
                (this.hasRoad(gx, gy - 1) ? 1 : 0) +
                (this.hasRoad(gx + 1, gy) ? 1 : 0) +
                (this.hasRoad(gx, gy + 1) ? 1 : 0);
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

            const isWide = (north && east && nw) || (east && south && ne) || (south && west && se) || (west && north && sw);

            const m = 0.16; // Uniform sidewalk margin in local tile UV space
            const eps = 0.012; // Tiny internal overlap to prevent anti-aliasing seams

            // 1. Sidewalk Base across outer non-road edges
            fillTileRect(ctx, x, y, 0, 0, 1, 1, ROAD_COLORS.SIDEWALK);

            // Seal shared sidewalk boundaries cleanly between adjacent road tiles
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

            // Outer sidewalk curb edges ONLY where bordering grass/buildings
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

            // Merge 2x2 diagonal corners into continuous open dark asphalt plaza
            if (north && east && nw) fillTileRect(ctx, x, y, 0, 0, m + eps, m + eps, ROAD_COLORS.ASPHALT);
            if (east && south && ne) fillTileRect(ctx, x, y, 1 - m - eps, 0, 1, m + eps, ROAD_COLORS.ASPHALT);
            if (south && west && se) fillTileRect(ctx, x, y, 1 - m - eps, 1 - m - eps, 1, 1, ROAD_COLORS.ASPHALT);
            if (west && north && sw) fillTileRect(ctx, x, y, 0, 1 - m - eps, m + eps, 1, ROAD_COLORS.ASPHALT);

            // Seal asphalt seams across ALL connected road boundaries (zero gray curb seams between road tiles)
            if (north) drawEdge(0, (west && sw ? 0 : m), 0, (east && nw ? 1 : 1 - m), ROAD_COLORS.ASPHALT, 1.2);
            if (east) drawEdge((north && nw ? 0 : m), 0, (south && ne ? 1 : 1 - m), 0, ROAD_COLORS.ASPHALT, 1.2);
            if (south) drawEdge(1, (west && se ? 0 : m), 1, (east && ne ? 1 : 1 - m), ROAD_COLORS.ASPHALT, 1.2);
            if (west) drawEdge((north && sw ? 0 : m), 1, (south && se ? 1 : 1 - m), 1, ROAD_COLORS.ASPHALT, 1.2);

            // 3. Inner Curb Lines ONLY where Sidewalk borders Asphalt + neat mitered corner caps
            if (!north) drawEdge(m, m, m, 1 - m, ROAD_COLORS.CURB_DARK, 0.9);
            if (!south) drawEdge(1 - m, m, 1 - m, 1 - m, ROAD_COLORS.SIDEWALK_HIGHLIGHT, 0.9);
            if (!east) drawEdge(m, m, 1 - m, m, ROAD_COLORS.CURB_DARK, 0.9);
            if (!west) drawEdge(m, 1 - m, 1 - m, 1 - m, ROAD_COLORS.SIDEWALK_HIGHLIGHT, 0.9);

            // Seal mitered corner curb caps wherever road arms meet an inner grass corner (no jagged notches)
            if (north && (!east || !nw)) {
                drawEdge(0, m, m, m, ROAD_COLORS.CURB_DARK, 0.95);
                if (east && !nw) fillTileRect(ctx, x, y, m - 0.025, m - 0.025, m + 0.015, m + 0.015, ROAD_COLORS.CURB_DARK);
            }
            if (north && (!west || !sw)) {
                drawEdge(0, 1 - m, m, 1 - m, ROAD_COLORS.SIDEWALK_HIGHLIGHT, 0.95);
                if (west && !sw) fillTileRect(ctx, x, y, m - 0.025, 1 - m - 0.015, m + 0.015, 1 - m + 0.025, ROAD_COLORS.CURB_DARK);
            }
            if (south && (!east || !ne)) {
                drawEdge(1 - m, m, 1, m, ROAD_COLORS.CURB_DARK, 0.95);
                if (east && !ne) fillTileRect(ctx, x, y, 1 - m - 0.015, m - 0.025, 1 - m + 0.025, m + 0.015, ROAD_COLORS.CURB_DARK);
            }
            if (south && (!west || !se)) {
                drawEdge(1 - m, 1 - m, 1, 1 - m, ROAD_COLORS.SIDEWALK_HIGHLIGHT, 0.95);
                if (west && !se) fillTileRect(ctx, x, y, 1 - m - 0.015, 1 - m - 0.015, 1 - m + 0.025, 1 - m + 0.025, ROAD_COLORS.CURB_DARK);
            }
            if (east && (!north || !nw)) drawEdge(m, 0, m, m, ROAD_COLORS.CURB_DARK, 0.95);
            if (east && (!south || !ne)) drawEdge(1 - m, 0, 1 - m, m, ROAD_COLORS.SIDEWALK_HIGHLIGHT, 0.95);
            if (west && (!north || !sw)) drawEdge(m, 1 - m, m, 1, ROAD_COLORS.CURB_DARK, 0.95);
            if (west && (!south || !se)) drawEdge(1 - m, 1 - m, 1 - m, 1, ROAD_COLORS.SIDEWALK_HIGHLIGHT, 0.95);

            // 4. Clean Real-World Road Markings
            // Wide/Plaza 2x2 tiles remain completely open dark asphalt with zero internal crosswalks or yellow lines
            if (isWide) return;

            const connCount = (north ? 1 : 0) + (east ? 1 : 0) + (south ? 1 : 0) + (west ? 1 : 0);
            const isStraightAlongNS = (gx, gy) => {
                if (!this.hasRoad(gx, gy) || this.isWideRoadTile(gx, gy)) return false;
                const cc = this.getRoadConnCount(gx, gy);
                return cc <= 2 && !this.hasRoad(gx, gy - 1) && !this.hasRoad(gx, gy + 1);
            };
            const isStraightAlongEW = (gx, gy) => {
                if (!this.hasRoad(gx, gy) || this.isWideRoadTile(gx, gy)) return false;
                const cc = this.getRoadConnCount(gx, gy);
                return cc <= 2 && !this.hasRoad(gx - 1, gy) && !this.hasRoad(gx + 1, gy);
            };

            if (connCount >= 3) {
                // Clean T-junction or 4-way intersection: open dark asphalt center.
                // Draw white zebra stripes ONLY where a 1-tile-wide straight road enters (neither tile is 2x2).
                const drawCrosswalk = (arm) => {
                    const stripes = [0.25, 0.40, 0.55, 0.70];
                    stripes.forEach(s => {
                        if (arm === "north") fillTileRect(ctx, x, y, 0.04, s, 0.14, s + 0.075, ROAD_COLORS.LANE_MARKING);
                        if (arm === "south") fillTileRect(ctx, x, y, 0.86, s, 0.96, s + 0.075, ROAD_COLORS.LANE_MARKING);
                        if (arm === "east") fillTileRect(ctx, x, y, s, 0.04, s + 0.075, 0.14, ROAD_COLORS.LANE_MARKING);
                        if (arm === "west") fillTileRect(ctx, x, y, s, 0.86, s + 0.075, 0.96, ROAD_COLORS.LANE_MARKING);
                    });
                };
                if (north && isStraightAlongNS(gridX - 1, gridY)) drawCrosswalk("north");
                if (east  && isStraightAlongEW(gridX, gridY - 1)) drawCrosswalk("east");
                if (south && isStraightAlongNS(gridX + 1, gridY)) drawCrosswalk("south");
                if (west  && isStraightAlongEW(gridX, gridY + 1)) drawCrosswalk("west");
                return;
            }

            // Single-lane roads: skip yellow line tips adjacent to a 2x2 Wide/Plaza tile
            const wideN = north && this.isWideRoadTile(gridX - 1, gridY);
            const wideE = east && this.isWideRoadTile(gridX, gridY - 1);
            const wideS = south && this.isWideRoadTile(gridX + 1, gridY);
            const wideW = west && this.isWideRoadTile(gridX, gridY + 1);

            ctx.strokeStyle = ROAD_COLORS.CENTER_LINE;
            ctx.lineWidth = 1.3;
            ctx.lineCap = "round";

            if (north && south && !east && !west) {
                if (!wideN) drawEdge(0.08, 0.5, 0.38, 0.5, ROAD_COLORS.CENTER_LINE, 1.3);
                if (!wideS) drawEdge(0.62, 0.5, 0.92, 0.5, ROAD_COLORS.CENTER_LINE, 1.3);
            } else if (east && west && !north && !south) {
                if (!wideE) drawEdge(0.5, 0.08, 0.5, 0.38, ROAD_COLORS.CENTER_LINE, 1.3);
                if (!wideW) drawEdge(0.5, 0.62, 0.5, 0.92, ROAD_COLORS.CENTER_LINE, 1.3);
            } else if (connCount === 2) {
                // Curved yellow line ONLY on a true 1-tile-wide 90-degree bend (diagonal not a road,
                // and NOT directly adjacent to a T-junction, 4-way intersection, or 2x2 plaza).
                const connN = north ? this.getRoadConnCount(gridX - 1, gridY) : 0;
                const connE = east ? this.getRoadConnCount(gridX, gridY - 1) : 0;
                const connS = south ? this.getRoadConnCount(gridX + 1, gridY) : 0;
                const connW = west ? this.getRoadConnCount(gridX, gridY + 1) : 0;

                let start = null;
                let end = null;
                if (north && east && !nw && !wideN && !wideE && connN <= 2 && connE <= 2) {
                    start = tileUV(x, y, 0.08, 0.5); end = tileUV(x, y, 0.5, 0.08);
                } else if (north && west && !sw && !wideN && !wideW && connN <= 2 && connW <= 2) {
                    start = tileUV(x, y, 0.08, 0.5); end = tileUV(x, y, 0.5, 0.92);
                } else if (south && east && !ne && !wideS && !wideE && connS <= 2 && connE <= 2) {
                    start = tileUV(x, y, 0.92, 0.5); end = tileUV(x, y, 0.5, 0.08);
                } else if (south && west && !se && !wideS && !wideW && connS <= 2 && connW <= 2) {
                    start = tileUV(x, y, 0.92, 0.5); end = tileUV(x, y, 0.5, 0.92);
                }
                if (start && end) {
                    const ctrl = tileUV(x, y, 0.5, 0.5);
                    ctx.save();
                    ctx.setLineDash([4, 3]);
                    ctx.beginPath();
                    ctx.moveTo(start.x, start.y);
                    ctx.quadraticCurveTo(ctrl.x, ctrl.y, end.x, end.y);
                    ctx.stroke();
                    ctx.restore();
                }
            } else if (connCount === 1) {
                if (north && !wideN) drawEdge(0.08, 0.5, 0.40, 0.5, ROAD_COLORS.CENTER_LINE, 1.3);
                if (south && !wideS) drawEdge(0.60, 0.5, 0.92, 0.5, ROAD_COLORS.CENTER_LINE, 1.3);
                if (east && !wideE) drawEdge(0.5, 0.08, 0.5, 0.40, ROAD_COLORS.CENTER_LINE, 1.3);
                if (west && !wideW) drawEdge(0.5, 0.60, 0.5, 0.92, ROAD_COLORS.CENTER_LINE, 1.3);
            }
        },

        // --------------------------------------------------------------------
        // Grounded Tile Selection Highlight (Strictly Underneath Buildings)
        // --------------------------------------------------------------------
        drawTileSelectionHighlight(ctx) {
            if (this.selectedTile && this.isValidTile(this.selectedTile.x, this.selectedTile.y)) {
                const { screenX, screenY } = gridToScreen(this.selectedTile.x, this.selectedTile.y);

                traceTileDiamond(ctx, screenX, screenY, 0.5);
                ctx.fillStyle = "rgba(100, 200, 255, 0.30)";
                ctx.fill();

                ctx.strokeStyle = "#60a5fa";
                ctx.lineWidth = 2.0;
                ctx.stroke();
            }

            if (this.selectedTool === "move" && this.movingBuilding) {
                const { fromX, fromY } = this.movingBuilding;
                const { screenX, screenY } = gridToScreen(fromX, fromY);
                traceTileDiamond(ctx, screenX, screenY, 0.5);
                ctx.fillStyle = "rgba(245, 158, 11, 0.25)";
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

            renderQueue.sort((a, b) => {
                if (a.depth !== b.depth) return a.depth - b.depth;
                return a.y - b.y;
            });

            this.hardHatHitboxes = [];
            if (this.hardHatAnimFrameId !== null && typeof cancelAnimationFrame === "function") {
                cancelAnimationFrame(this.hardHatAnimFrameId);
                this.hardHatAnimFrameId = null;
            }

            renderQueue.forEach(item => {
                const { screenX, screenY } = gridToScreen(item.x, item.y);
                if (item.type === "building") {
                    this.drawBuilding(ctx, screenX, screenY, item.tile, false, null, item.x, item.y);
                } else if (item.type === "tree") {
                    this.drawTreeSprite(ctx, screenX, screenY, item.x, item.y);
                }
            });
        },

        // Unified IsoCity sprite building renderer with rotation support & grounded procedural fallbacks
        drawBuilding(ctx, screenX, screenY, tile, isPreview = false, overrideVariantId = null, gx = null, gy = null) {
            const building = tile ? tile.building : null;
            const variantId = overrideVariantId || (building && (building.variantId || building.type)) || CATEGORY_TO_VARIANT[tile && tile.type] || "house_small";
            const tier = isPreview ? 1 : Math.max(1, Math.min(3, (building && (building.tier || building.level)) || 1));
            const tx = gx !== null ? gx : (tile && tile.x !== undefined ? tile.x : 0);
            const ty = gy !== null ? gy : (tile && tile.y !== undefined ? tile.y : 0);
            const rawRot = isPreview
                ? (building && typeof building.rotation === "number" ? building.rotation : this.previewRotation)
                : (building && typeof building.rotation === "number" ? building.rotation : 0);
            const rot = ((Number(rawRot) || 0) % 4 + 4) % 4;

            if (!isPreview) {
                fillTileRect(ctx, screenX, screenY, 0.16, 0.16, 0.88, 0.88, "rgba(0, 0, 0, 0.18)", 0.5);
            }

            // Pick IsoCity sprite sheet key for current building + tier
            let spriteKey = variantId;
            if (variantId === "nature_tree") {
                this.drawTreeSprite(ctx, screenX, screenY, tx, ty);
                return;
            }
            if (variantId === "garden_plaza") {
                this.drawGardenPlaza(ctx, screenX, screenY);
                return;
            }
            if (variantId === "commerce_cafe") spriteKey = tier === 3 ? "commerce_t3" : (tier === 2 ? "commerce_t2" : "commerce_cafe");
            if (variantId === "industry_foundry" && tier >= 2) spriteKey = "industry_t2";
            if (variantId === "education_academy" && tier === 3) spriteKey = "education_t3";

            const spriteSpec = ISOCITY_MAIN_SPRITES[spriteKey];
            if (spriteSpec && drawIsoSheetSprite(ctx, spriteSpec, screenX, screenY, tx, ty, true, rot)) {
                return;
            }

            const cx = screenX + TILE_WIDTH / 2;
            const flipHoriz = (rot === 1 || rot === 3);
            ctx.save();
            if (flipHoriz) {
                ctx.translate(cx, 0);
                ctx.scale(-1, 1);
                ctx.translate(-cx, 0);
            }

            if (variantId === "house_small" || variantId === "house_medium" || variantId === "house_large") {
                this.drawResidentialBuilding(ctx, screenX, screenY, variantId, isPreview, rot);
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
            } else if (variantId === "garden_plaza") {
                this.drawGardenPlaza(ctx, screenX, screenY);
            } else if (variantId === "park_tech") {
                this.drawTechPark(ctx, screenX, screenY, tier);
            } else {
                this.drawResidentialBuilding(ctx, screenX, screenY, "house_small", isPreview, rot);
            }
            ctx.restore();
        },

        // Legacy alias preserved for compatibility
        drawHouseSprite(ctx, screenX, screenY, tile, isPreview = false) {
            return this.drawBuilding(ctx, screenX, screenY, tile, isPreview, "house_small");
        },

        drawResidentialBuilding(ctx, screenX, screenY, variantId = "house_small", isPreview = false, rotation = 0) {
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
                this.drawProceduralHouse(ctx, screenX, screenY, rotation);
                return;
            }

            if (variantId === "house_medium") {
                this.drawMediumTownhouse(ctx, screenX, screenY, rotation);
                return;
            }

            this.drawLargeVilla(ctx, screenX, screenY, rotation);
        },

        drawMediumTownhouse(ctx, screenX, screenY, rotation = 0) {
            const cx = screenX + TILE_WIDTH / 2;
            const wH = 17;
            const dH = 10.2;
            const baseY = screenY + TILE_HEIGHT - dH - 1;
            const h = 23;
            const rearFacing = rotation >= 2;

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
            ctx.fillStyle = rearFacing ? "#92400e" : "#b45309";
            ctx.beginPath();
            ctx.moveTo(cx - wH - 1.5, topY + 0.5);
            ctx.lineTo(cx, topY + dH + 1);
            ctx.lineTo(cx + 3, topY - ridgeH + 2);
            ctx.lineTo(cx - 5, topY - ridgeH - 1);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = rearFacing ? "#b45309" : "#92400e";
            ctx.beginPath();
            ctx.moveTo(cx, topY + dH + 1);
            ctx.lineTo(cx + wH + 1.5, topY + 0.5);
            ctx.lineTo(cx + 3, topY - ridgeH + 2);
            ctx.closePath();
            ctx.fill();

            drawIsoBox(ctx, cx + (rearFacing ? -6 : 6), topY - 4, 2.6, 1.6, 8, "#b91c1c", "#991b1b", "#7f1d1d", null);

            ctx.fillStyle = "#bae6fd";
            ctx.strokeStyle = "#78350f";
            ctx.lineWidth = 0.8;
            [[-11, -18], [-5, -15], [-11, -9], [5, -16], [10, -18], [8, -8]].forEach(([ox, oy]) => {
                ctx.fillRect(cx + ox, baseY + oy, 3.6, 4.5);
                ctx.strokeRect(cx + ox, baseY + oy, 3.6, 4.5);
            });

            // Door & porch flip between SE/SW faces for 0/1 vs 2/3 rotations
            ctx.fillStyle = "#9a3412";
            ctx.fillRect(cx + (rearFacing ? 5.5 : -5.5), baseY - 3.5, 4, 6.5);
            ctx.fillStyle = "#15803d";
            ctx.beginPath();
            ctx.arc(cx + (rearFacing ? 12 : -12), baseY + 2, 3.2, 0, Math.PI * 2);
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

        drawGardenPlaza(ctx, screenX, screenY) {
            const cx = screenX + TILE_WIDTH / 2;
            const cy = screenY + TILE_HEIGHT * 0.50;

            fillTileRect(ctx, screenX, screenY, 0.14, 0.14, 0.86, 0.86, "#57a85c");
            fillTileRect(ctx, screenX, screenY, 0.30, 0.30, 0.70, 0.70, "#e5e7eb");

            ctx.fillStyle = "#38bdf8";
            ctx.beginPath();
            ctx.ellipse(cx, cy + 0.5, 7, 4, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = "#e0f2fe";
            ctx.beginPath();
            ctx.arc(cx, cy - 2.5, 2, 0, Math.PI * 2);
            ctx.fill();

            const flowers = [
                [-12, -2, "#fb7185"], [12, -2, "#fbbf24"],
                [0, -8, "#f472b6"], [0, 7, "#f97316"]
            ];
            flowers.forEach(([ox, oy, col]) => {
                ctx.fillStyle = "#166534";
                ctx.beginPath();
                ctx.arc(cx + ox, cy + oy, 3.6, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = col;
                ctx.beginPath();
                ctx.arc(cx + ox, cy + oy - 1, 1.8, 0, Math.PI * 2);
                ctx.fill();
            });
        },

        // Render IsoCity tree sprite grounded with soft contact shadow
        drawTreeSprite(ctx, screenX, screenY, gridX = 0, gridY = 0) {
            const hash = tileHash(gridX, gridY);
            const scaleVar = 0.92 + hash * 0.12;
            const cx = screenX + TILE_WIDTH / 2 + (hash - 0.5) * 3;
            const cy = screenY + TILE_HEIGHT * 0.58;

            ctx.fillStyle = "rgba(0, 0, 0, 0.20)";
            ctx.beginPath();
            ctx.ellipse(cx, cy + 1.5, 13 * scaleVar, 6 * scaleVar, 0, 0, Math.PI * 2);
            ctx.fill();

            if (drawIsoSheetSprite(ctx, ISOCITY_MAIN_SPRITES.tree, screenX, screenY, gridX, gridY, true)) {
                return;
            }

            const img = images.trees;
            if (img && img.complete && img.naturalWidth > 0) {
                const destWidth = TILE_WIDTH * 0.94 * scaleVar;
                const destHeight = destWidth;
                const drawX = cx - destWidth / 2;
                const drawY = screenY + TILE_HEIGHT * 0.82 - destHeight * 0.88;
                ctx.drawImage(img, drawX, drawY, destWidth, destHeight);
            } else {
                ctx.fillStyle = "#78350f";
                ctx.fillRect(cx - 2, cy - 8, 4, 10);
                ctx.fillStyle = "#15803d";
                ctx.beginPath();
                ctx.arc(cx, cy - 14, 10 * scaleVar, 0, Math.PI * 2);
                ctx.fill();
            }
        },

        // --------------------------------------------------------------------
        // Tile Hover & Placement Preview (IsoCity Style)
        // --------------------------------------------------------------------
        drawHighlightsAndPreview(ctx) {
            if (this.hoveredTile && this.isValidTile(this.hoveredTile.x, this.hoveredTile.y)) {
                const hx = this.hoveredTile.x;
                const hy = this.hoveredTile.y;
                const tile = this.grid[hy][hx];
                const { screenX, screenY } = gridToScreen(hx, hy);

                if (this.selectedTool === "select") {
                    traceTileDiamond(ctx, screenX, screenY, 1);
                    ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
                    ctx.fill();
                    ctx.strokeStyle = "#ffffff";
                    ctx.lineWidth = 2.0;
                    ctx.stroke();
                } else if (this.selectedTool === "road") {
                    const isRemove = this.roadSubMode === "remove";
                    if (isRemove) {
                        const canRemove = tile.type === "road" && !tile.building;
                        traceTileDiamond(ctx, screenX, screenY, 1);
                        ctx.fillStyle = canRemove ? "rgba(239, 68, 68, 0.35)" : "rgba(148, 163, 184, 0.18)";
                        ctx.fill();
                        ctx.strokeStyle = canRemove ? "#ef4444" : "#9ca3af";
                        ctx.lineWidth = 2.0;
                        ctx.stroke();
                    } else {
                        const canPlace = tile.type === "grass" && !tile.building;
                        traceTileDiamond(ctx, screenX, screenY, 1);
                        ctx.fillStyle = canPlace ? "rgba(34, 197, 94, 0.32)" : "rgba(239, 68, 68, 0.32)";
                        ctx.fill();
                        ctx.strokeStyle = canPlace ? "#22c55e" : "#ef4444";
                        ctx.lineWidth = 2.0;
                        ctx.stroke();
                    }
                } else if (this.selectedTool === "move" && this.movingBuilding) {
                    const canMove = tile.type === "grass" && !tile.building;
                    traceTileDiamond(ctx, screenX, screenY, 1);
                    ctx.fillStyle = canMove ? "rgba(34, 197, 94, 0.35)" : "rgba(239, 68, 68, 0.35)";
                    ctx.fill();
                    ctx.strokeStyle = canMove ? "#22c55e" : "#ef4444";
                    ctx.lineWidth = 2.0;
                    ctx.stroke();

                    if (canMove) {
                        const mb = this.movingBuilding.building;
                        ctx.save();
                        ctx.globalAlpha = 0.65;
                        if (this.movingBuilding.isForestTree) {
                            this.drawTreeSprite(ctx, screenX, screenY, hx, hy);
                        } else {
                            this.drawBuilding(ctx, screenX, screenY, { building: mb, type: mb.toolId }, true, mb.variantId || mb.type, hx, hy);
                        }
                        ctx.restore();
                    }
                } else if (CITY_CATEGORIES[this.selectedTool]) {
                    const canPlace = tile.type === "grass" && !tile.building;
                    traceTileDiamond(ctx, screenX, screenY, 1);
                    ctx.fillStyle = canPlace ? "rgba(34, 197, 94, 0.32)" : "rgba(239, 68, 68, 0.32)";
                    ctx.fill();
                    ctx.strokeStyle = canPlace ? "#22c55e" : "#ef4444";
                    ctx.lineWidth = 2.0;
                    ctx.stroke();

                    if (canPlace) {
                        const variantId = this.getActiveVariantForTool(this.selectedTool);
                        ctx.save();
                        ctx.globalAlpha = 0.65;
                        this.drawBuilding(ctx, screenX, screenY, tile, true, variantId, hx, hy);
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
                        if (spec.toolId === "residential") {
                            b.houseStage = this.getHouseStage(b);
                            b.tier = b.houseStage;
                            b.level = b.houseStage;
                        }
                        b.name = b.name || (spec.tierNames ? spec.tierNames[b.tier - 1] : spec.name);
                        b.rotation = (typeof b.rotation === "number" && b.rotation >= 0 && b.rotation <= 3)
                            ? Math.floor(b.rotation)
                            : 0;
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

    window.renderStartSpriteGallery = function renderStartSpriteGallery() {
        const galleryCanvas = document.getElementById("start-sprite-gallery");
        if (!galleryCanvas || typeof galleryCanvas.getContext !== "function") return;
        const sheet = images.sprites_main;
        if (!sheet || !sheet.complete || !(sheet.naturalWidth > 0 || sheet.width > 0)) return;

        const cols = 4;
        const rows = 4;
        const cellSize = 108;
        const gap = 8;
        const dpr = window.devicePixelRatio || 1;
        const totalW = cols * cellSize + (cols - 1) * gap;
        const totalH = rows * cellSize + (rows - 1) * gap;

        galleryCanvas.width = totalW * dpr;
        galleryCanvas.height = totalH * dpr;
        galleryCanvas.style.width = totalW + "px";
        galleryCanvas.style.height = totalH + "px";

        const ctx = galleryCanvas.getContext("2d");
        if (!ctx) return;
        ctx.scale(dpr, dpr);
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, totalW, totalH);

        const sheetW = sheet.naturalWidth || sheet.width;
        const sheetH = sheet.naturalHeight || sheet.height;
        const sw = Math.floor(sheetW / 5);
        const sh = Math.floor(sheetH / 6);

        // Curated IsoCity showcase sprites matching Landing SpriteGallery
        const showcase = [
            ISOCITY_MAIN_SPRITES.house_small,
            ISOCITY_MAIN_SPRITES.house_medium,
            ISOCITY_MAIN_SPRITES.house_large,
            ISOCITY_MAIN_SPRITES.park_tech,
            ISOCITY_MAIN_SPRITES.commerce_cafe,
            ISOCITY_MAIN_SPRITES.commerce_t2,
            ISOCITY_MAIN_SPRITES.commerce_t3,
            ISOCITY_MAIN_SPRITES.tree,
            ISOCITY_MAIN_SPRITES.service_solar,
            ISOCITY_MAIN_SPRITES.service_water,
            ISOCITY_MAIN_SPRITES.industry_foundry,
            ISOCITY_MAIN_SPRITES.industry_t2,
            ISOCITY_MAIN_SPRITES.education_academy,
            ISOCITY_MAIN_SPRITES.education_t3,
            { sheet: "sprites_main", cols: 5, rows: 6, col: 0, row: 0, rowShift: 0 },
            { sheet: "sprites_main", cols: 5, rows: 6, col: 4, row: 0, rowShift: 0 }
        ];

        showcase.forEach((sp, idx) => {
            const c = idx % cols;
            const r = Math.floor(idx / cols);
            const x = c * (cellSize + gap);
            const y = r * (cellSize + gap);

            ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
            ctx.strokeStyle = "rgba(15, 23, 42, 0.12)";
            ctx.lineWidth = 1;
            ctx.fillRect(x, y, cellSize, cellSize);
            ctx.strokeRect(x + 0.5, y + 0.5, cellSize - 1, cellSize - 1);

            const sx = sp.col * sw;
            const sy = sp.row * sh + (sp.rowShift || 0) * sh;
            const pad = 10;
            const drawSize = cellSize - pad * 2;
            ctx.drawImage(sheet, sx, sy, sw, sh, x + pad, y + pad + 4, drawSize, drawSize);
        });
    };

})(window);
