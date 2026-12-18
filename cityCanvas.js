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
    const GRID_SIZE = 24;

    const MIN_ZOOM = 0.115;
    const MAX_ZOOM = 2.8;
    const DEFAULT_ZOOM = 1.0;

    // Smooth Township-style road & bright lush meadow palette
    const ROAD_COLORS = {
        ASPHALT: "#617382",
        CURB_OUTER: "#9ca3af",
        CURB_INNER: "#8a929a",
        SIDEWALK: "#e3ded0",
        LANE_MARKING: "rgba(255, 255, 255, 0.90)",
        CENTER_LINE: "rgba(241, 245, 249, 0.80)",
        ROUNDABOUT_GRASS: "#5cb34a",
        ROUNDABOUT_RIM: "#4d983e"
    };

    // Multi-tone daytime meadow grass palette (deterministic, zero flicker or checkerboard)
    const GRASS_FILL = "#8bc76c";
    const GRASS_PALETTE = ["#8bc76c", "#8fc96f", "#88c569", "#8dc86d"];
    const GRASS_GRID_STROKE = "rgba(255, 255, 255, 0.30)";

    const GREY_TILE_COLORS = {
        top: "#d4d8dc",
        left: "#9ca3af",
        right: "#e2e8f0",
        stroke: "#94a3b8"
    };

    const BEACH_COLORS = {
        fill: "#ead4a3",
        wet: "#d7bc80",
        highlight: "#f3e3bd",
        curb: "#cfb073"
    };


    // Fast deterministic per-tile hash in [0, 1)
    function tileHash(x, y) {
        let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
    }

    function getGrassToneForTile(x, y) {
        const hFine = tileHash(x, y);
        const hPatch = tileHash(Math.floor(x / 2) + 19, Math.floor(y / 2) + 37);
        const mix = hFine * 0.3 + hPatch * 0.7;
        if (mix < 0.24) return GRASS_PALETTE[2];
        if (mix < 0.52) return GRASS_PALETTE[0];
        if (mix < 0.78) return GRASS_PALETTE[3];
        return GRASS_PALETTE[1];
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
    const images = { town: cityHome(3), flats: cityHome(6),
        grove:lotArt("grove"), meadow:lotArt("meadow"), garden:lotArt("garden") };
    const assetSources = {
        flats: "assets/harbor-house.png",
        sprites_main: "assets/sprites_red_water_new.webp",
        sprites_dense: "assets/sprites_red_water_new_dense.webp",
        sprites_shops: "assets/sprites_red_water_new_shops.webp",
        sprites_parks: "assets/sprites_red_water_new_parks.webp",
        sprites_services: "assets/sprites_red_water_new_services.webp",
        sprites_infra: "assets/sprites_red_water_new_services-2.webp",
        sprites_farm: "assets/sprites_red_water_new_farm.webp",
        sprites_mansions: "assets/mansion_alternates.webp",
        feed_mill_tower: "assets/feed_mill_tower.png",
        water: "assets/water.webp",
        house_small: "assets/buildings/house_small.webp",
        trees: "assets/buildings/trees.webp"
    };

    let assetsLoaded = false;
    let pendingRender = false;

    function loadAssets(onReady) {
        let loadedCount = 0;
        const total = Object.keys(assetSources).length;
        const loading=document.createElement("span");
        loading.className="island-loading";loading.role="status";
        document.body.append(loading);
        const progress=()=>{loading.textContent="Loading artwork · "+loadedCount+" / "+total;if(loadedCount===total)loading.remove();};
        progress();

        Object.entries(assetSources).forEach(([key, src]) => {
            const img = new Image();
            img.onload = () => {
                images[key] = img;
                if(key==="flats")lotVariants.delete("house_apartment_path");
                loadedCount++;progress();
                if (key === "sprites_main" && typeof window.renderStartSpriteGallery === "function") {
                    window.renderStartSpriteGallery();
                }
                // The last paint may be the only one after a reduced-motion reload.
                if (loadedCount >= total) assetsLoaded = true;
                if (onReady) onReady();
            };
            img.onerror = () => {
                console.warn(`CityCanvas: Asset ${src} failed to load, will use procedural fallback.`);
                loadedCount++;progress();
                if (loadedCount >= total) {
                    assetsLoaded = true;
                    if (onReady) onReady();
                }
            };
            img.src = src;
        });
    }

    // Measured pixel-clean IsoCity sprites across verified WebP sheets (zero slivers, flush grass anchors)
    const ISOCITY_MAIN_SPRITES = {
        festival_banner:      { sheet: "banner", cols: 1, rows: 1, col: 0, row: 0, scale: .456, bottomAnchor: 1, anchorTileY: .66 },
        // --- HOUSING ---
        house_small:          { sheet: "sprites_main",  cols: 5, rows: 6, col: 3, row: 3, scale: 0.89, rowShift: 0.2666, cropBottom: 0.2207, bottomAnchor: 1.000, anchorTileY: 0.88 },
        house_medium:         { sheet: "sprites_main",  cols: 5, rows: 6, col: 1, row: 3, scale: 0.95, rowShift: 0.2256, cropBottom: 0.1768, bottomAnchor: 1.000, anchorTileY: 0.95 },
        house_large:          { sheet: "sprites_main",  cols: 5, rows: 6, col: 2, row: 3, scale: 1.02, rowShift: 0.2432, cropBottom: 0.1973, bottomAnchor: 1.000 },
        house_townhouse:      { sheet: "town", cols: 1, rows: 1, col: 0, row: 0, scale: 0.88, bottomAnchor: 1, anchorTileY: .92 },
        house_duplex:         { sheet: "sprites_farm",  cols: 5, rows: 6, col: 0, row: 2, scale: 0.95, rowShift: 0.1563, cropBottom: 0.0479, bottomAnchor: 1.000, anchorTileY: 0.95 },
        house_apartment:      { sheet: "flats", cols: 1, rows: 1, col: 0, row: 0, scale: 0.88, bottomAnchor: 1, anchorTileY: .92 },
        house_tower:          { sheet: "sprites_main",  cols: 5, rows: 6, col: 0, row: 0, scale: 1.47, rowShift: 0.0176, cropBottom: -0.0840, bottomAnchor: 1.000, anchorTileY: 0.94 },

        // --- INDUSTRIAL FACTORIES (6 TRUE TIERS) ---
        factory_small:        { sheet: "sprites_main",     cols: 5, rows: 6, col: 1, row: 4, scale: 1.02, rowShift: 0.0800, cropBottom: 0.0917, bottomAnchor: 1.000 },
        factory_basic:        { sheet: "sprites_main",     cols: 5, rows: 6, col: 2, row: 4, scale: 1.02, rowShift: 0.1367, cropBottom: 0.1650, bottomAnchor: 1.000 },
        factory_mass:         { sheet: "sprites_main",     cols: 5, rows: 6, col: 3, row: 4, scale: 1.02, rowShift: 0.1074, cropBottom: 0.1270, bottomAnchor: 1.000 },
        factory_hightech:     { sheet: "sprites_main",     cols: 5, rows: 6, col: 4, row: 4, scale: 1.02, rowShift: 0.0986, cropBottom: 0.1152, bottomAnchor: 1.000 },
        factory_nanotech:     { sheet: "sprites_infra",    cols: 5, rows: 6, col: 4, row: 2, scale: 1.04, rowShift: 0.0000, cropBottom: 0.0412, bottomAnchor: 1.000, hOffset: 0.04 },
        factory_powered:      { sheet: "sprites_services", cols: 5, rows: 6, col: 2, row: 5, scale: 1.02, rowShift: 0.0647, cropBottom: 0.1647, bottomAnchor: 1.000 },

        // Legacy factory sprites preserved for backward-compatible rendering
        factory_bakery:       { sheet: "sprites_shops",   cols: 5, rows: 6, col: 3, row: 1, scale: 1.00, rowShift: 0.0693, cropBottom: 0.1006, bottomAnchor: 1.000 },
        factory_feed_mill:    { sheet: "sprites_farm",    cols: 5, rows: 6, col: 4, row: 2, scale: 1.02, rowShift: 0.0889, cropBottom: -0.0254, bottomAnchor: 1.000 },
        feed_mill_tower:      { sheet: "feed_mill_tower", cols: 1, rows: 1, col: 0, row: 0, scale: 1.02, rowShift: 0,      cropBottom: 0,       bottomAnchor: 1.000 },
        factory_sugar:        { sheet: "sprites_farm",  cols: 5, rows: 6, col: 0, row: 4, scale: 1.02, rowShift: 0.1016, cropBottom: 0.1182, bottomAnchor: 1.000 },
        factory_textile:      { sheet: "sprites_dense", cols: 5, rows: 6, col: 4, row: 0, scale: 1.02, rowShift: 0.0146, cropBottom: -0.0664, bottomAnchor: 1.000 },
        industry_foundry:     { sheet: "sprites_main",  cols: 5, rows: 6, col: 3, row: 4, scale: 1.02, rowShift: 0.1074, cropBottom: 0.1270, bottomAnchor: 1.000 },
        industry_t2:          { sheet: "sprites_main",  cols: 5, rows: 6, col: 4, row: 4, scale: 1.02, rowShift: 0.0986, cropBottom: 0.1152, bottomAnchor: 1.000 },
        factory_furniture:    { sheet: "sprites_main",  cols: 5, rows: 6, col: 2, row: 4, scale: 1.02, rowShift: 0.1367, cropBottom: 0.1650, bottomAnchor: 1.000 },

        // --- COMMERCIAL STORES (15 STORES) & COMMUNITY ---
        shop_supplies:        { sheet: "sprites_shops", cols: 5, rows: 6, col: 3, row: 5, scale: 1.02, rowShift: 0.0645, cropBottom: 0.1290, bottomAnchor: 1.000 },
        shop_hardware:        { sheet: "sprites_shops", cols: 5, rows: 6, col: 1, row: 0, scale: 1.02, rowShift: 0.0352, cropBottom: 0.0352, bottomAnchor: 1.000 },
        community_market:     { sheet: "sprites_shops", cols: 5, rows: 6, col: 3, row: 0, scale: 1.02, rowShift: 0.1406, cropBottom: 0.1152, bottomAnchor: 1.000 },
        shop_furniture:       { sheet: "sprites_shops", cols: 5, rows: 6, col: 3, row: 4, scale: 1.02, rowShift: 0.0323, cropBottom: 0.0470, bottomAnchor: 1.000 },
        shop_garden:          { sheet: "sprites_shops", cols: 5, rows: 6, col: 1, row: 1, scale: 1.02, rowShift: 0.0000, cropBottom: 0.0264, bottomAnchor: 1.000 },
        shop_donut:           { sheet: "sprites_shops", cols: 5, rows: 6, col: 3, row: 1, scale: 1.00, rowShift: 0.0000, cropBottom: 0.0293, bottomAnchor: 1.000 },
        shop_fashion:         { sheet: "sprites_shops", cols: 5, rows: 6, col: 0, row: 4, scale: 1.02, rowShift: 0.0381, cropBottom: 0.0557, bottomAnchor: 1.000 },
        shop_fastfood:        { sheet: "sprites_shops", cols: 5, rows: 6, col: 3, row: 2, scale: 1.02, rowShift: 0.1173, cropBottom: 0.2023, bottomAnchor: 1.000 },
        shop_appliances:      { sheet: "sprites_shops", cols: 5, rows: 6, col: 2, row: 1, scale: 1.02, rowShift: 0.0000, cropBottom: 0.0323, bottomAnchor: 1.000 },
        shop_sports:          { sheet: "sprites_shops", cols: 5, rows: 6, col: 1, row: 2, scale: 1.02, rowShift: 0.0704, cropBottom: 0.1232, bottomAnchor: 1.000 },
        shop_toy:             { sheet: "sprites_main",  cols: 5, rows: 6, col: 0, row: 4, scale: 1.02, rowShift: 0.1689, cropBottom: 0.1943, bottomAnchor: 1.000 },
        shop_restoration:     { sheet: "sprites_main",  cols: 5, rows: 6, col: 3, row: 5, scale: 1.02, rowShift: 0.0733, cropBottom: 0.0821, bottomAnchor: 1.000 },
        shop_country:         { sheet: "sprites_shops", cols: 5, rows: 6, col: 4, row: 2, scale: 1.02, rowShift: 0.0205, cropBottom: 0.0440, bottomAnchor: 1.000 },
        shop_dessert:         { sheet: "sprites_shops", cols: 5, rows: 6, col: 2, row: 2, scale: 1.02, rowShift: 0.1114, cropBottom: 0.1818, bottomAnchor: 1.000 },
        shop_vu:              { sheet: "sprites_shops", cols: 5, rows: 6, col: 0, row: 5, scale: 1.02, rowShift: 0.0968, cropBottom: 0.1672, bottomAnchor: 1.000 },
        commerce_cafe:        { sheet: "sprites_main",  cols: 5, rows: 6, col: 0, row: 4, scale: 1.02, rowShift: 0.1689, cropBottom: 0.1943, bottomAnchor: 1.000 },
        commerce_t2:          { sheet: "sprites_main",  cols: 5, rows: 6, col: 4, row: 3, scale: 1.02, rowShift: 0.1550, cropBottom: 0.1450, bottomAnchor: 1.000 },
        commerce_t3:          { sheet: "sprites_main",  cols: 5, rows: 6, col: 1, row: 0, scale: 1.02, rowShift: 0.0352, cropBottom: -0.0459, bottomAnchor: 1.000 },
        community_garage:     { sheet: "sprites_shops", cols: 5, rows: 6, col: 2, row: 4, scale: 1.02, rowShift: 0.0313, cropBottom: 0.0537, bottomAnchor: 1.000 },
        community_music:      { sheet: "sprites_shops", cols: 5, rows: 6, col: 2, row: 5, scale: 1.02, rowShift: 0.0391, cropBottom: 0.0684, bottomAnchor: 1.000 },
        community_theater:    { sheet: "sprites_shops", cols: 5, rows: 6, col: 0, row: 2, scale: 1.02, rowShift: 0.0889, cropBottom: 0.1504, bottomAnchor: 1.000 },
        service_solar:        { sheet: "sprites_main",  cols: 5, rows: 6, col: 2, row: 2, scale: 1.02, rowShift: 0.2031, cropBottom: 0.0977, bottomAnchor: 1.000 },
        service_water:        { sheet: "sprites_main",  cols: 5, rows: 6, col: 1, row: 2, scale: 1.00, rowShift: 0.1826, cropBottom: 0.0830, bottomAnchor: 0.859, anchorTileY: 0.56 },
        community_police:     { sheet: "sprites_main",  cols: 5, rows: 6, col: 3, row: 1, scale: 1.02, rowShift: 0.1982, cropBottom: 0.1562, bottomAnchor: 1.000 },
        community_fire:       { sheet: "sprites_main",  cols: 5, rows: 6, col: 3, row: 0, scale: 1.02, rowShift: 0.0850, cropBottom: 0.0625, bottomAnchor: 1.000 },
        community_hospital:   { sheet: "sprites_main",  cols: 5, rows: 6, col: 4, row: 0, scale: 1.02, rowShift: 0.1436, cropBottom: 0.1240, bottomAnchor: 1.000 },
        education_academy:    { sheet: "sprites_main",  cols: 5, rows: 6, col: 4, row: 1, scale: 1.04, rowShift: 0.2188, cropBottom: 0.1768, bottomAnchor: 1.000 },
        education_t3:         { sheet: "sprites_main",  cols: 5, rows: 6, col: 0, row: 2, scale: 1.04, rowShift: 0.2150, cropBottom: 0.2050, bottomAnchor: 1.000 },
        community_university: { sheet: "sprites_main",  cols: 5, rows: 6, col: 0, row: 2, scale: 1.04, rowShift: 0.2150, cropBottom: 0.2050, bottomAnchor: 1.000 },
        community_library:    { sheet: "sprites_main",  cols: 5, rows: 6, col: 3, row: 5, scale: 1.02, rowShift: 0.0684, cropBottom: 0.0830, bottomAnchor: 1.000 },
        community_hotel:      { sheet: "sprites_dense", cols: 5, rows: 6, col: 4, row: 3, scale: 1.02, rowShift: 0.1084, cropBottom: 0.0625, bottomAnchor: 1.000 },
        community_office:     { sheet: "sprites_main",  cols: 5, rows: 6, col: 1, row: 0, scale: 1.02, rowShift: 0.0352, cropBottom: -0.0459, bottomAnchor: 1.000 },
        community_stadium:    { sheet: "sprites_main",  cols: 5, rows: 6, col: 3, row: 2, scale: 1.04, rowShift: 0.1855, cropBottom: 0.0771, bottomAnchor: 1.000 },
        community_tv:         { sheet: "sprites_infra", cols: 5, rows: 6, col: 1, row: 1, scale: 1.02, rowShift: 0.1309, cropBottom: 0.1152, bottomAnchor: 1.000 },

        // --- DECORATIONS ---
        nature_tree:          { sheet: "sprites_main",  cols: 5, rows: 6, col: 0, row: 3, scale: 1.00, rowShift: 0.2080, cropBottom: 0.2236, bottomAnchor: 1.000, anchorTileY: 0.68 },
        tree:                 { sheet: "sprites_main",  cols: 5, rows: 6, col: 0, row: 3, scale: 1.00, rowShift: 0.2080, cropBottom: 0.2236, bottomAnchor: 1.000, anchorTileY: 0.68 },
        decor_fir:            { sheet: "grove", cols:1, rows:1, col:0, row:0, scale:1/.96, bottomAnchor:1 },
        decor_wildflowers:    { sheet: "meadow", cols:1, rows:1, col:0, row:0, scale:1/.96, bottomAnchor:1 },
        garden_plaza:         { sheet: "sprites_main",  cols: 5, rows: 6, col: 0, row: 1, scale: 1.02, rowShift: 0.2012, cropBottom: 0.1650, bottomAnchor: 1.000 },
        decor_garden_beds:    { sheet: "garden", cols:1, rows:1, col:0, row:0, scale:1/.96, bottomAnchor:1 },
        decor_playground:     { sheet: "sprites_parks", cols: 5, rows: 6, col: 3, row: 0, scale: 1.02, rowShift: 0.1553, cropBottom: 0.1357, bottomAnchor: 1.000 },
        park_tech:            { sheet: "sprites_main",  cols: 5, rows: 6, col: 1, row: 1, scale: 1.02, rowShift: 0.2686, cropBottom: 0.2295, bottomAnchor: 1.000 }
    };

    // Calibrated chimney/cooling-tower tip coordinates (fx, fy) in normalized sprite bounds (ONLY 6 smokestack buildings)
    const CHIMNEY_SMOKE_OFFSETS = {
        service_solar: [
            { fx: 0.355, fy: 0.210, scale: 1.05, warm: false },
            { fx: 0.515, fy: 0.040, scale: 1.15, warm: false }
        ],
        factory_bakery: [
            { fx: 0.720, fy: 0.255, scale: 0.75, warm: true }
        ],
        factory_sugar: [
            { fx: 0.450, fy: 0.215, scale: 0.65, warm: false },
            { fx: 0.625, fy: 0.090, scale: 0.72, warm: false }
        ],
        factory_textile: [
            { fx: 0.165, fy: 0.220, scale: 0.78, warm: false },
            { fx: 0.525, fy: 0.030, scale: 0.85, warm: false }
        ],
        factory_basic: [
            { fx: 0.445, fy: 0.055, scale: 0.78, warm: false },
            { fx: 0.505, fy: 0.105, scale: 0.76, warm: false }
        ],
        factory_mass: [
            { fx: 0.560, fy: 0.140, scale: 0.80, warm: false },
            { fx: 0.680, fy: 0.200, scale: 0.78, warm: false },
            { fx: 0.740, fy: 0.250, scale: 0.72, warm: false }
        ],
        factory_hightech: [
            { fx: 0.300, fy: 0.170, scale: 0.75, warm: false },
            { fx: 0.610, fy: 0.060, scale: 0.85, warm: false },
            { fx: 0.770, fy: 0.130, scale: 0.80, warm: false },
            { fx: 0.870, fy: 0.190, scale: 0.75, warm: false }
        ],
        industry_foundry: [
            { fx: 0.560, fy: 0.140, scale: 0.80, warm: false },
            { fx: 0.680, fy: 0.200, scale: 0.78, warm: false },
            { fx: 0.740, fy: 0.250, scale: 0.72, warm: false }
        ],
        industry_t2: [
            { fx: 0.300, fy: 0.170, scale: 0.75, warm: false },
            { fx: 0.610, fy: 0.060, scale: 0.85, warm: false },
            { fx: 0.770, fy: 0.130, scale: 0.80, warm: false },
            { fx: 0.870, fy: 0.190, scale: 0.75, warm: false }
        ],
        factory_furniture: [
            { fx: 0.445, fy: 0.055, scale: 0.78, warm: false },
            { fx: 0.505, fy: 0.105, scale: 0.76, warm: false }
        ]
    };

    function getIsoSpriteLayout(spriteSpec, screenX, screenY) {
        if (!spriteSpec) return null;
        const img = images[spriteSpec.sheet];
        if (!img || (!img.complete && !img.getContext) || !(img.naturalWidth > 0 || img.width > 0)) {
            return null;
        }

        const sheetW = img.naturalWidth || img.width;
        const sheetH = img.naturalHeight || img.height;
        const cellW = Math.floor(sheetW / spriteSpec.cols);
        const cellH = Math.floor(sheetH / spriteSpec.rows);

        const sx = Math.round(spriteSpec.col * cellW);
        const syRaw = spriteSpec.row * cellH + (spriteSpec.rowShift || 0) * cellH;
        const sy = Math.max(0, Math.round(syRaw));
        const sw = cellW;
        const shDesired = Math.round(cellH * (1 - (spriteSpec.cropBottom || 0)));
        const sh = Math.max(1, Math.min(sheetH - sy, shDesired));

        const globalScale = 0.8;
        const scaleMultiplier = (spriteSpec.scale || 1) * globalScale;
        const destWidth = TILE_WIDTH * 1.2 * scaleMultiplier;
        const aspectRatio = sh / sw;
        const destHeight = destWidth * aspectRatio;

        const drawX = screenX + TILE_WIDTH / 2 - destWidth / 2 + (spriteSpec.hOffset || 0) * TILE_WIDTH;
        const anchorFrac = spriteSpec.bottomAnchor || 0.93;
        const tileAnchorY = spriteSpec.anchorTileY !== undefined ? spriteSpec.anchorTileY : 1.0;
        const drawY = screenY + TILE_HEIGHT * tileAnchorY - destHeight * anchorFrac + (spriteSpec.vOffset || 0) * TILE_HEIGHT;

        return {
            img,
            sx, sy, sw, sh,
            drawX: Math.round(drawX),
            drawY: Math.round(drawY),
            destWidth: Math.round(destWidth),
            destHeight: Math.round(destHeight)
        };
    }

    // Bake each combination once. Catalog, hit mask, placement and inspector share the pixels.
    const lotVariants = new Map();
    function lotSprite(id, building) {
        const spec = ISOCITY_MAIN_SPRITES[id];
        const detail = id === "shop_supplies" ? "awning" : id === "factory_small" ? "freight" :
            building?.project && Projects.design(building)?.id === building.project ? building.project : null;
        if (!detail) return spec;
        const key = id+"_"+detail;
        if (lotVariants.has(key)) return lotVariants.get(key);
        const base = getIsoSpriteLayout(spec,0,0);
        if (!base) return spec;
        const canvas = document.createElement("canvas");
        const rise = Math.max(14,-base.drawY);
        canvas.width=320;
        canvas.height=(38+rise)*5;
        const ctx=canvas.getContext("2d");
        ctx.scale(5,5);
        ctx.drawImage(base.img,base.sx,base.sy,base.sw,base.sh,base.drawX,base.drawY+rise,base.destWidth,base.destHeight);
        ctx.drawImage(lotArt(detail),0,rise-14,64,52);
        images[key]=canvas;
        const combined={sheet:key,cols:1,rows:1,col:0,row:0,scale:1/.96,bottomAnchor:1};
        lotVariants.set(key,combined);
        return combined;
    }

    // Record only painted objects. Read each source crop once, on first tap.
    const masks = new WeakMap();
    let painted;
    function opaque(layout, u, v) {
        const {img,sx,sy,sw,sh} = layout;
        if (!masks.has(img)) masks.set(img,new Map());
        const cache = masks.get(img);
        const key = [sx,sy,sw,sh].join();
        if (!cache.has(key)) {
            const temp = document.createElement("canvas");
            temp.width = sw;
            temp.height = sh;
            const ctx = temp.getContext("2d");
            ctx.drawImage(img,sx,sy,sw,sh,0,0,sw,sh);
            try {
                cache.set(key,ctx.getImageData(0,0,sw,sh).data);
            } catch {
                cache.set(key,null); // file origins can prohibit pixel access
            }
        }
        return cache.get(key)?.[4*(Math.floor(v*sh)*sw+Math.floor(u*sw))+3] >= 32;
    }

    function drawIsoSheetSprite(ctx, spriteSpec, screenX, screenY, gridX, gridY, allowFlip = true, rotation = 0) {
        const layout = getIsoSpriteLayout(spriteSpec, screenX, screenY);
        if (!layout) return false;

        const rot = ((Number(rotation) || 0) % 4 + 4) % 4;
        const isFlipped = allowFlip && (rot === 1 || rot === 3);

        ctx.save();
        ctx.imageSmoothingEnabled = layout.img === images.flats;
        if(ctx.imageSmoothingEnabled)ctx.imageSmoothingQuality="high";
        if (painted) painted.push({...layout, x:gridX, y:gridY, flipped:isFlipped});
        if (isFlipped) {
            const centerX = Math.round(layout.drawX + layout.destWidth / 2);
            ctx.translate(centerX, 0);
            ctx.scale(-1, 1);
            ctx.translate(-centerX, 0);
        }
        ctx.drawImage(
            layout.img,
            layout.sx, layout.sy, layout.sw, layout.sh,
            layout.drawX, layout.drawY,
            layout.destWidth, layout.destHeight
        );
        ctx.restore();
        return true;
    }

    // ========================================================================
    // 3B. BUILDING CATALOG & ECONOMY METADATA (PHASE 2A)
    // ========================================================================
    const ROAD_BUILD_COST = 10;

    const CITY_CATEGORIES = {
        residential: { id: "residential", label: "Housing",     unlockLevel: 1, defaultVariant: "house_small",      variants: ["house_small", "house_medium", "house_townhouse", "house_large", "house_duplex", "house_apartment", "house_tower"] },
        roads:       { id: "roads",       label: "Roads",       unlockLevel: 1, defaultVariant: "road_segment",     variants: ["road_segment"] },
        industry:    { id: "industry",    label: "Factories",   unlockLevel: 1, defaultVariant: "factory_small",    variants: ["factory_small", "factory_basic", "factory_mass", "factory_hightech", "factory_nanotech", "factory_powered"] },
        commerce:    { id: "commerce",    label: "Commercial",  unlockLevel: 1, defaultVariant: "shop_supplies",    variants: ["shop_supplies", "shop_hardware", "community_market", "shop_furniture", "shop_garden", "shop_donut", "shop_fashion", "shop_fastfood", "shop_appliances", "shop_sports", "shop_toy", "shop_restoration", "shop_country", "shop_dessert", "shop_vu"] },
        services:    { id: "services",    label: "Civic",       unlockLevel: 3, defaultVariant: "service_solar",    variants: ["service_solar", "service_water", "community_police", "community_fire", "community_hospital", "community_stadium"] },
        education:   { id: "education",   label: "Education",   unlockLevel: 4, defaultVariant: "community_library",variants: ["community_library", "education_academy", "community_university", "community_tv"] },
        parks:       { id: "parks",       label: "Decorations", unlockLevel: 1, defaultVariant: "nature_tree",      variants: ["festival_banner", "nature_tree", "decor_fir", "decor_wildflowers", "decor_garden_beds", "garden_plaza", "decor_playground", "park_tech"] }
    };

    const BUILDING_CATALOG = {
        // ====================================================================
        // 1. HOUSING (Residential Tiers + Apartments)
        // ====================================================================
        house_small: {
            id: "house_small",
            toolId: "residential",
            shopTab: "houses",
            category: "Housing",
            name: "Cottage",
            subtitle: "Starter Home",
            icon: "🏠",
            unlockLevel: 1,
            cost: 50,
            quota: [3, 5],
            powerDemand: [10],
            waterDemand: [10],
            popByTier: [10],
            coinsByTier: [5],
            shortEffect: "+10 Pop • +5 🪙/10s",
            zoning: "Cozy Residential"
        },
        house_medium: {
            id: "house_medium",
            toolId: "residential",
            shopTab: "houses",
            category: "Housing",
            name: "Bungalow",
            subtitle: "Family Home",
            icon: "🏡",
            unlockLevel: 1,
            cost: 120,
            quota: [3, 5],
            powerDemand: [16],
            waterDemand: [14],
            popByTier: [25],
            coinsByTier: [14],
            shortEffect: "+25 Pop • +14 🪙/10s",
            zoning: "Suburban Residential"
        },
        house_townhouse: {
            id: "house_townhouse",
            toolId: "residential",
            shopTab: "houses",
            category: "Housing",
            name: "Townhouse",
            subtitle: "Rowhouse",
            icon: "🏘️",
            unlockLevel: 2,
            cost: 170,
            quota: [3, 5],
            powerDemand: [20],
            waterDemand: [18],
            popByTier: [38],
            coinsByTier: [20],
            shortEffect: "+38 Pop • +20 🪙/10s",
            zoning: "Town Residential"
        },
        house_large: {
            id: "house_large",
            toolId: "residential",
            shopTab: "houses",
            category: "Housing",
            name: "Victorian Villa",
            subtitle: "Heritage Estate",
            icon: "🏛️",
            unlockLevel: 2,
            cost: 220,
            quota: [3, 5],
            powerDemand: [24],
            waterDemand: [22],
            popByTier: [50],
            coinsByTier: [28],
            shortEffect: "+50 Pop • +28 🪙/10s",
            zoning: "Estate Residential"
        },
        house_duplex: {
            id: "house_duplex",
            toolId: "residential",
            shopTab: "houses",
            category: "Housing",
            name: "Duplex",
            subtitle: "Two-Family Porch Home",
            icon: "🏡",
            unlockLevel: 3,
            cost: 300,
            quota: [2, 4],
            powerDemand: [30],
            waterDemand: [26],
            popByTier: [75],
            coinsByTier: [38],
            shortEffect: "+75 Pop • +38 🪙/10s",
            zoning: "Mid-Density Housing"
        },
        house_apartment: {
            id: "house_apartment",
            toolId: "residential",
            shopTab: "houses",
            category: "Housing",
            name: "City Apartment",
            subtitle: "Harbor House",
            icon: "🏢",
            unlockLevel: 4,
            cost: 450,
            quota: [2, 4],
            powerDemand: [42],
            waterDemand: [38],
            popByTier: [130],
            coinsByTier: [58],
            shortEffect: "+130 Pop • +58 🪙/10s",
            zoning: "Urban Apartments"
        },
        house_tower: {
            id: "house_tower",
            toolId: "residential",
            shopTab: "houses",
            category: "Housing",
            name: "Grand Apartment Tower",
            subtitle: "High-Rise Condos",
            icon: "🏙️",
            unlockLevel: 5,
            cost: 680,
            quota: [2, 3],
            powerDemand: [60],
            waterDemand: [52],
            popByTier: [220],
            coinsByTier: [90],
            shortEffect: "+220 Pop • +90 🪙/10s",
            zoning: "Skyline Residential"
        },

        // ====================================================================
        // 2. INDUSTRIAL FACTORIES (6 Progressive Tiers -> Raw Materials)
        // ====================================================================
        factory_small: {
            id: "factory_small",
            toolId: "industry",
            shopTab: "factories",
            category: "Factories",
            name: "Small Factory",
            factoryTierLabel: "Small Factory",
            subtitle: "2 Slots • Metal & Wood",
            icon: "🏭",
            unlockLevel: 1,
            cost: 90,
            quota: [2, 4],
            powerDemand: [8],
            waterDemand: [6],
            goodsByTier: [1, 2, 3],
            coinsByTier: [8, 12, 18],
            shortEffect: "2 Slots • Metal & Wood • +1 📦",
            zoning: "Small Factory"
        },
        factory_basic: {
            id: "factory_basic",
            toolId: "industry",
            shopTab: "factories",
            category: "Factories",
            name: "Basic Factory",
            factoryTierLabel: "Basic Factory",
            subtitle: "3 Slots • Metal, Wood, Seeds & Minerals",
            icon: "🏗️",
            unlockLevel: 2,
            cost: 150,
            quota: [2, 4],
            powerDemand: [14],
            waterDemand: [12],
            goodsByTier: [2, 3, 4],
            coinsByTier: [12, 16, 22],
            shortEffect: "3 Slots • Metal, Wood, Seeds, Minerals",
            zoning: "Basic Factory"
        },
        factory_mass: {
            id: "factory_mass",
            toolId: "industry",
            shopTab: "factories",
            category: "Factories",
            name: "Mass Production Factory",
            factoryTierLabel: "Mass Production Factory",
            subtitle: "4 Slots • Metal, Wood, Plastic, Seeds & Minerals",
            icon: "🏢",
            unlockLevel: 3,
            cost: 220,
            quota: [2, 4],
            powerDemand: [20],
            waterDemand: [18],
            goodsByTier: [3, 4, 6],
            coinsByTier: [16, 22, 30],
            shortEffect: "4 Slots • Core & Mid-Tier Raw Mats",
            zoning: "Mass Production Factory"
        },
        factory_hightech: {
            id: "factory_hightech",
            toolId: "industry",
            shopTab: "factories",
            category: "Factories",
            name: "High-Tech Factory",
            factoryTierLabel: "High-Tech Factory",
            subtitle: "5 Slots • All 6 Raw Materials",
            icon: "⚙️",
            unlockLevel: 4,
            cost: 310,
            quota: [2, 4],
            powerDemand: [26],
            waterDemand: [22],
            goodsByTier: [4, 5, 7],
            coinsByTier: [20, 28, 36],
            shortEffect: "5 Slots • All 6 Raw Materials • 10% Faster",
            zoning: "High-Tech Factory"
        },
        factory_nanotech: {
            id: "factory_nanotech",
            toolId: "industry",
            shopTab: "factories",
            category: "Factories",
            name: "Nano-Tech Factory",
            factoryTierLabel: "Nano-Tech Factory",
            subtitle: "5 Slots • 25% Faster • All 6 Materials",
            icon: "🔬",
            unlockLevel: 5,
            cost: 420,
            quota: [2, 4],
            powerDemand: [32],
            waterDemand: [24],
            goodsByTier: [5, 7, 9],
            coinsByTier: [26, 34, 44],
            shortEffect: "5 Slots • 25% Speed Bonus • +25% XP",
            zoning: "Nano-Tech Factory"
        },
        factory_powered: {
            id: "factory_powered",
            toolId: "industry",
            shopTab: "factories",
            category: "Factories",
            name: "Powered Factory",
            factoryTierLabel: "Powered Factory",
            subtitle: "5 Slots • 30% Faster • Powered Efficiency Bonus",
            icon: "⚡",
            unlockLevel: 5,
            cost: 480,
            quota: [2, 4],
            powerDemand: [38],
            waterDemand: [28],
            goodsByTier: [6, 8, 10],
            coinsByTier: [30, 40, 52],
            shortEffect: "5 Slots • 30% Faster • +40% XP & Bonus 🪙",
            zoning: "Powered Factory"
        },

        // Legacy industrial IDs preserved quietly for backward-compatible BUILD_IT_SAVE rendering
        factory_bakery: {
            id: "factory_bakery",
            toolId: "industry",
            shopTab: "factories",
            legacyOnly: true,
            category: "Factories",
            name: "Artisan Mill (Legacy Small Factory)",
            factoryTierLabel: "Small Factory",
            icon: "🥐",
            unlockLevel: 2,
            cost: 110,
            quota: [2, 3],
            powerDemand: [12],
            waterDemand: [10],
            goodsByTier: [1, 2, 3],
            coinsByTier: [12, 18, 26],
            shortEffect: "Legacy Small Factory • Metal & Wood",
            zoning: "Small Factory"
        },
        factory_feed_mill: {
            id: "factory_feed_mill",
            toolId: "industry",
            shopTab: "factories",
            legacyOnly: true,
            category: "Factories",
            name: "Grain Windmill (Legacy Basic Factory)",
            factoryTierLabel: "Basic Factory",
            icon: "🌾",
            unlockLevel: 2,
            cost: 140,
            quota: [2, 3],
            powerDemand: [10],
            waterDemand: [12],
            goodsByTier: [2, 3, 4],
            shortEffect: "Legacy Basic Factory • Ore, Wood, Seeds, Minerals",
            zoning: "Basic Factory"
        },
        factory_sugar: {
            id: "factory_sugar",
            toolId: "industry",
            shopTab: "factories",
            legacyOnly: true,
            category: "Factories",
            name: "Refinery Plant (Legacy Mass Production)",
            factoryTierLabel: "Mass Production Factory",
            icon: "🍬",
            unlockLevel: 3,
            cost: 170,
            quota: [2, 3],
            powerDemand: [18],
            waterDemand: [16],
            goodsByTier: [2, 3, 5],
            coinsByTier: [10, 15, 22],
            shortEffect: "Legacy Mass Production Factory",
            zoning: "Mass Production Factory"
        },
        factory_textile: {
            id: "factory_textile",
            toolId: "industry",
            shopTab: "factories",
            legacyOnly: true,
            category: "Factories",
            name: "Textile Plant (Legacy High-Tech)",
            factoryTierLabel: "High-Tech Factory",
            icon: "🧵",
            unlockLevel: 3,
            cost: 210,
            quota: [2, 3],
            powerDemand: [22],
            waterDemand: [18],
            goodsByTier: [3, 5, 7],
            shortEffect: "Legacy High-Tech Factory",
            zoning: "High-Tech Factory"
        },
        industry_foundry: {
            id: "industry_foundry",
            toolId: "industry",
            shopTab: "factories",
            legacyOnly: true,
            category: "Factories",
            name: "Data Foundry (Legacy Nano-Tech)",
            factoryTierLabel: "Nano-Tech Factory",
            tierNames: ["Data Foundry", "Automated Refinery", "Quantum Fab"],
            icon: "🏭",
            unlockLevel: 4,
            cost: 240,
            quota: [2, 4],
            upgradeCosts: [240, 340],
            powerDemand: [25, 32, 40],
            waterDemand: [20, 26, 32],
            goodsByTier: [3, 5, 7],
            coinsByTier: [8, 14, 22],
            shortEffect: "Legacy Nano-Tech Factory",
            zoning: "Nano-Tech Factory"
        },
        factory_furniture: {
            id: "factory_furniture",
            toolId: "industry",
            shopTab: "factories",
            legacyOnly: true,
            category: "Factories",
            name: "Craft Foundry (Legacy Powered)",
            factoryTierLabel: "Powered Factory",
            icon: "🪑",
            unlockLevel: 4,
            cost: 280,
            quota: [2, 3],
            powerDemand: [26],
            waterDemand: [18],
            goodsByTier: [4, 6, 8],
            coinsByTier: [14, 20, 28],
            shortEffect: "Legacy Powered Factory",
            zoning: "Powered Factory"
        },

        // ====================================================================
        // 3. COMMERCIAL STORES (15 CRAFTING STORES) & COMMUNITY CIVIC BUILDINGS
        // ====================================================================
        shop_supplies: {
            id: "shop_supplies", toolId: "commerce", shopTab: "community", category: "Commercial",
            name: "Building Supplies Store", subtitle: "Nails, Planks, Bricks & Cement",
            icon: "🧱", unlockLevel: 1, cost: 110, quota: [2, 4], powerDemand: [8], waterDemand: [6],
            coinsByTier: [14], popCapBonus: 25, shortEffect: "Crafts Nails, Planks, Bricks & Cement", zoning: "Commercial Store"
        },
        shop_hardware: {
            id: "shop_hardware", toolId: "commerce", shopTab: "community", category: "Commercial",
            name: "Hardware Store", subtitle: "Hammer, Measuring Tape & Shovel",
            icon: "🛠️", unlockLevel: 2, cost: 130, quota: [2, 4], powerDemand: [10], waterDemand: [6],
            coinsByTier: [18], popCapBonus: 35, shortEffect: "Crafts Hammer, Measuring Tape & Shovel", zoning: "Commercial Store"
        },
        community_market: {
            id: "community_market", toolId: "commerce", shopTab: "community", category: "Commercial",
            name: "Farmer's Market", subtitle: "Vegetables, Flour Bag & Fruit & Berries",
            icon: "🥬", unlockLevel: 3, cost: 155, quota: [2, 4], powerDemand: [10], waterDemand: [8],
            coinsByTier: [22], popCapBonus: 45, happinessByTier: [4], shortEffect: "Crafts Vegetables, Flour Bag & Berries", zoning: "Commercial Store"
        },
        shop_furniture: {
            id: "shop_furniture", toolId: "commerce", shopTab: "community", category: "Commercial",
            name: "Furniture Store", subtitle: "Chair, Table & Cupboard",
            icon: "🪑", unlockLevel: 4, cost: 185, quota: [2, 4], powerDemand: [12], waterDemand: [8],
            coinsByTier: [26], popCapBonus: 55, happinessByTier: [3], shortEffect: "Crafts Chair, Table & Cupboard", zoning: "Commercial Store"
        },
        shop_garden: {
            id: "shop_garden", toolId: "commerce", shopTab: "community", category: "Commercial",
            name: "Gardening Supplies", subtitle: "Grass, Tree Saplings & Garden Furniture",
            icon: "🌿", unlockLevel: 5, cost: 210, quota: [2, 4], powerDemand: [10], waterDemand: [14],
            coinsByTier: [28], popCapBonus: 65, happinessByTier: [5], shortEffect: "Crafts Grass, Saplings & Garden Furniture", zoning: "Commercial Store"
        },
        shop_donut: {
            id: "shop_donut", toolId: "commerce", shopTab: "community", category: "Commercial",
            name: "Donut Shop", subtitle: "Donuts, Green Smoothie & Bread Roll",
            icon: "🍩", unlockLevel: 6, cost: 240, quota: [2, 4], powerDemand: [14], waterDemand: [10],
            coinsByTier: [32], popCapBonus: 75, happinessByTier: [5], shortEffect: "Crafts Donuts, Smoothie & Bread Roll", zoning: "Commercial Store"
        },
        shop_fashion: {
            id: "shop_fashion", toolId: "commerce", shopTab: "community", category: "Commercial",
            name: "Fashion Store", subtitle: "Cap, Shoes & Watch",
            icon: "👗", unlockLevel: 7, cost: 270, quota: [2, 4], powerDemand: [16], waterDemand: [10],
            coinsByTier: [36], popCapBonus: 90, happinessByTier: [5], shortEffect: "Crafts Cap, Shoes & Watch", zoning: "Commercial Store"
        },
        shop_fastfood: {
            id: "shop_fastfood", toolId: "commerce", shopTab: "community", category: "Commercial",
            name: "Fast Food Restaurant", subtitle: "Ice Cream Sandwich, Pizza & Burgers",
            icon: "🍔", unlockLevel: 8, cost: 300, quota: [2, 4], powerDemand: [18], waterDemand: [14],
            coinsByTier: [40], popCapBonus: 105, happinessByTier: [6], shortEffect: "Crafts Ice Cream, Pizza & Burgers", zoning: "Commercial Store"
        },
        shop_appliances: {
            id: "shop_appliances", toolId: "commerce", shopTab: "community", category: "Commercial",
            name: "Home Appliances", subtitle: "BBQ Grill, Refrigerator & Lighting System",
            icon: "🔌", unlockLevel: 9, cost: 340, quota: [2, 4], powerDemand: [22], waterDemand: [12],
            coinsByTier: [46], popCapBonus: 120, shortEffect: "Crafts BBQ Grill, Fridge & Lighting", zoning: "Commercial Store"
        },
        shop_sports: {
            id: "shop_sports", toolId: "commerce", shopTab: "community", category: "Commercial",
            name: "Sports Shop", subtitle: "Tennis Racket, Sports Drink & Football Shoes",
            icon: "🎾", unlockLevel: 10, cost: 375, quota: [2, 4], powerDemand: [18], waterDemand: [12],
            coinsByTier: [50], popCapBonus: 135, happinessByTier: [6], shortEffect: "Crafts Racket, Sports Drink & Cleats", zoning: "Commercial Store"
        },
        shop_toy: {
            id: "shop_toy", toolId: "commerce", shopTab: "community", category: "Commercial",
            name: "Toy Shop", subtitle: "Letter Blocks, Kite & Game Console",
            icon: "🧸", unlockLevel: 11, cost: 410, quota: [2, 4], powerDemand: [20], waterDemand: [12],
            coinsByTier: [54], popCapBonus: 150, happinessByTier: [7], shortEffect: "Crafts Blocks, Kite & Game Console", zoning: "Commercial Store"
        },
        shop_restoration: {
            id: "shop_restoration", toolId: "commerce", shopTab: "community", category: "Commercial",
            name: "Bureau of Restoration", subtitle: "Wrought Iron, Carved Wood & Chiseled Stone",
            icon: "🏺", unlockLevel: 12, cost: 450, quota: [2, 4], powerDemand: [22], waterDemand: [16],
            coinsByTier: [58], popCapBonus: 170, happinessByTier: [6], shortEffect: "Crafts Wrought Iron, Wood & Stone", zoning: "Heritage Craft"
        },
        shop_country: {
            id: "shop_country", toolId: "commerce", shopTab: "community", category: "Commercial",
            name: "Country Store", subtitle: "Wool Shirt, Picnic Basket & Apple Jam",
            icon: "🧺", unlockLevel: 13, cost: 490, quota: [2, 4], powerDemand: [20], waterDemand: [16],
            coinsByTier: [62], popCapBonus: 185, happinessByTier: [7], shortEffect: "Crafts Wool Shirt, Picnic & Apple Jam", zoning: "Commercial Store"
        },
        shop_dessert: {
            id: "shop_dessert", toolId: "commerce", shopTab: "community", category: "Commercial",
            name: "Dessert Shop", subtitle: "Tiramisu, Churros & Berry Cake",
            icon: "🍰", unlockLevel: 14, cost: 530, quota: [2, 4], powerDemand: [22], waterDemand: [16],
            coinsByTier: [68], popCapBonus: 205, happinessByTier: [8], shortEffect: "Crafts Tiramisu, Churros & Berry Cake", zoning: "Commercial Store"
        },
        shop_vu: {
            id: "shop_vu", toolId: "commerce", shopTab: "community", category: "Commercial",
            name: "Vu's Random Generator", subtitle: "High-Value Wildcard Synthesis & Bonus Yield",
            icon: "🧪", unlockLevel: 15, cost: 600, quota: [1, 3], powerDemand: [28], waterDemand: [20],
            coinsByTier: [85], popCapBonus: 240, happinessByTier: [8], shortEffect: "Wildcard Mixed Craft • High Coins & Bonus XP", zoning: "Experimental Store"
        },

        // Legacy commercial IDs preserved silently for saved cities
        commerce_cafe: {
            id: "commerce_cafe", toolId: "commerce", shopTab: "community", legacyOnly: true, category: "Community",
            name: "Python Café", tierNames: ["Python Café", "Code Roastery", "Skyline Hub"],
            icon: "☕", unlockLevel: 2, cost: 120, quota: [2, 4], upgradeCosts: [140, 220],
            powerDemand: [15, 20, 25], waterDemand: [10, 14, 18], goodsConsumed: [1, 1, 2], coinsPerGoods: [25, 40, 65],
            baseCoinsByTier: [6, 10, 15], popCapBonus: 25, shortEffect: "1 📦 ➔ +25 🪙 • +25 Max Pop", zoning: "Community Bistro"
        },
        community_garage: {
            id: "community_garage", toolId: "commerce", shopTab: "community", legacyOnly: true, category: "Community",
            name: "Gas & Auto Station", subtitle: "Roadside Service Bay", icon: "⛽",
            unlockLevel: 2, cost: 135, quota: [2, 3], powerDemand: [12], waterDemand: [8],
            coinsByTier: [18], popCapBonus: 30, shortEffect: "+30 Max Pop • +18 🪙/10s", zoning: "Transit Service"
        },
        service_solar: {
            id: "service_solar",
            toolId: "services",
            shopTab: "community",
            category: "Community",
            name: "Power Plant",
            tierNames: ["Power Plant", "Solar Array II", "Fusion Microgrid"],
            icon: "⚡",
            unlockLevel: 3,
            cost: 150,
            quota: [2, 4],
            upgradeCosts: [180, 270],
            powerOutput: [60, 100, 150],
            waterDemand: [5, 5, 5],
            popCapBonus: 30,
            shortEffect: "+60 MW Power ⚡ • +30 Max Pop",
            zoning: "Municipal Power"
        },
        service_water: {
            id: "service_water",
            toolId: "services",
            shopTab: "community",
            category: "Community",
            name: "Water Tower",
            tierNames: ["Water Tower", "Hydro Filter Plant", "Aquifer Spire"],
            icon: "💧",
            unlockLevel: 3,
            cost: 150,
            quota: [2, 4],
            upgradeCosts: [180, 270],
            waterOutput: [75, 120, 180],
            powerDemand: [5, 5, 5],
            popCapBonus: 30,
            shortEffect: "+75 kL Water 💧 • +30 Max Pop",
            zoning: "Municipal Waterworks"
        },
        community_police: {
            id: "community_police",
            toolId: "services",
            shopTab: "community",
            category: "Community",
            name: "Police Station",
            subtitle: "Town Safety HQ",
            icon: "🚓",
            unlockLevel: 3,
            cost: 180,
            quota: [1, 3],
            powerDemand: [12],
            waterDemand: [10],
            popCapBonus: 80,
            happinessByTier: [8],
            shortEffect: "+80 Max Pop • +8% Happy",
            zoning: "Public Safety"
        },
        community_fire: {
            id: "community_fire",
            toolId: "services",
            shopTab: "community",
            category: "Community",
            name: "Fire Station",
            subtitle: "Emergency Rescue",
            icon: "🚒",
            unlockLevel: 3,
            cost: 180,
            quota: [1, 3],
            powerDemand: [12],
            waterDemand: [14],
            popCapBonus: 80,
            happinessByTier: [8],
            shortEffect: "+80 Max Pop • +8% Happy",
            zoning: "Emergency Services"
        },
        community_music: {
            id: "community_music",
            toolId: "commerce",
            shopTab: "community",
            legacyOnly: true,
            category: "Community",
            name: "Music Store",
            subtitle: "Vinyl & Instruments",
            icon: "🎵",
            unlockLevel: 3,
            cost: 190,
            quota: [1, 2],
            powerDemand: [10],
            waterDemand: [6],
            coinsByTier: [22],
            popCapBonus: 50,
            happinessByTier: [5],
            shortEffect: "+50 Max Pop • +5% Happy • +22 🪙",
            zoning: "Township Culture"
        },
        community_theater: {
            id: "community_theater",
            toolId: "commerce",
            shopTab: "community",
            legacyOnly: true,
            category: "Community",
            name: "Cinema Theater",
            subtitle: "Historic Star Cinema",
            icon: "🎬",
            unlockLevel: 4,
            cost: 240,
            quota: [1, 2],
            powerDemand: [18],
            waterDemand: [10],
            coinsByTier: [28],
            popCapBonus: 90,
            happinessByTier: [8],
            shortEffect: "+90 Max Pop • +8% Happy • +28 🪙",
            zoning: "Entertainment"
        },
        community_hospital: {
            id: "community_hospital",
            toolId: "services",
            shopTab: "community",
            category: "Community",
            name: "City Hospital",
            subtitle: "Medical & Helipad Center",
            icon: "🏥",
            unlockLevel: 4,
            cost: 260,
            quota: [1, 3],
            powerDemand: [22],
            waterDemand: [20],
            popCapBonus: 140,
            happinessByTier: [10],
            shortEffect: "+140 Max Pop • +10% Happy",
            zoning: "Public Healthcare"
        },
        community_library: {
            id: "community_library",
            toolId: "education",
            shopTab: "community",
            category: "Community",
            name: "City Library",
            subtitle: "Classical Archives",
            icon: "📚",
            unlockLevel: 4,
            cost: 220,
            quota: [1, 2],
            powerDemand: [12],
            waterDemand: [10],
            xpBonusPctByTier: [12],
            popCapBonus: 120,
            happinessByTier: [6],
            shortEffect: "+120 Max Pop • +12% Python XP ⭐",
            zoning: "Civic Culture"
        },
        education_academy: {
            id: "education_academy",
            toolId: "education",
            shopTab: "community",
            category: "Community",
            name: "School & AI Academy",
            tierNames: ["School & AI Academy", "Neural Institute", "Turing Campus"],
            icon: "🏫",
            unlockLevel: 5,
            cost: 220,
            quota: [1, 3],
            upgradeCosts: [260, 380],
            powerDemand: [15, 20, 25],
            waterDemand: [10, 12, 15],
            xpBonusPctByTier: [20, 30, 40],
            coinsByTier: [4, 7, 12],
            popCapBonus: 140,
            shortEffect: "+140 Max Pop • +20% Python XP ⭐",
            zoning: "Public Education"
        },
        community_university: {
            id: "community_university",
            toolId: "education",
            shopTab: "community",
            category: "Community",
            name: "Grand University",
            subtitle: "Research Quad",
            icon: "🎓",
            unlockLevel: 5,
            cost: 340,
            quota: [1, 2],
            powerDemand: [20],
            waterDemand: [16],
            xpBonusPctByTier: [25],
            popCapBonus: 200,
            happinessByTier: [6],
            shortEffect: "+200 Max Pop • +25% Python XP ⭐",
            zoning: "Higher Education"
        },
        community_hotel: {
            id: "community_hotel",
            toolId: "commerce",
            shopTab: "community",
            legacyOnly: true,
            category: "Community",
            name: "City Hotel",
            subtitle: "Boutique Skyline Suites",
            icon: "🏨",
            unlockLevel: 5,
            cost: 320,
            quota: [1, 3],
            powerDemand: [24],
            waterDemand: [22],
            coinsByTier: [45],
            popCapBonus: 180,
            happinessByTier: [6],
            shortEffect: "+180 Max Pop • +45 🪙/10s",
            zoning: "Hospitality"
        },
        community_office: {
            id: "community_office",
            toolId: "commerce",
            shopTab: "community",
            legacyOnly: true,
            category: "Community",
            name: "Office Building",
            subtitle: "Tech Commerce Tower",
            icon: "🏢",
            unlockLevel: 5,
            cost: 350,
            quota: [1, 3],
            powerDemand: [28],
            waterDemand: [20],
            coinsByTier: [52],
            popCapBonus: 160,
            shortEffect: "+160 Max Pop • +52 🪙/10s",
            zoning: "Business District"
        },
        community_tv: {
            id: "community_tv",
            toolId: "education",
            shopTab: "community",
            category: "Community",
            name: "TV Tower",
            subtitle: "City Broadcast Center",
            icon: "📡",
            unlockLevel: 6,
            cost: 400,
            quota: [1, 2],
            powerDemand: [24],
            waterDemand: [10],
            xpBonusPctByTier: [15],
            popCapBonus: 250,
            happinessByTier: [8],
            shortEffect: "+250 Max Pop • +15% XP • +8% Happy",
            zoning: "Communications"
        },
        community_stadium: {
            id: "community_stadium",
            toolId: "services",
            shopTab: "community",
            category: "Community",
            name: "City Stadium",
            subtitle: "Championship Arena",
            icon: "🏟️",
            unlockLevel: 6,
            cost: 480,
            quota: [1, 2],
            powerDemand: [30],
            waterDemand: [25],
            coinsByTier: [40],
            popCapBonus: 300,
            happinessByTier: [15],
            shortEffect: "+300 Max Pop • +15% Happy • +40 🪙",
            zoning: "Civic Landmark"
        },

        // ====================================================================
        // 4. DECORATIONS (Parks, Trees & Plazas)
        // ====================================================================
        festival_banner: {
            id: "festival_banner", toolId: "parks", shopTab: "decorations", category: "Decorations",
            name: "Festival Banner", icon: "🎏", unlockLevel: 1, cost: 0, quota: [1, 1], cosmetic: true,
            shortEffect: "Living City festival keepsake", zoning: "Township Culture"
        },
        nature_tree: {
            id: "nature_tree",
            toolId: "parks",
            shopTab: "decorations",
            category: "Decorations",
            name: "Leafy Tree",
            subtitle: "Sunny Oak Tree",
            icon: "🌳",
            unlockLevel: 1,
            cost: 25,
            quota: [6, 14],
            happinessByTier: [4],
            coinsByTier: [0],
            shortEffect: "+15% Adj. Home 🪙 • +4% Happy",
            zoning: "Natural Trees"
        },
        decor_fir: {
            id: "decor_fir",
            toolId: "parks",
            shopTab: "decorations",
            category: "Decorations",
            name: "Fir & Trail Grove",
            subtitle: "Evergreen Pines",
            icon: "🌲",
            unlockLevel: 1,
            cost: 45,
            quota: [4, 10],
            happinessByTier: [6],
            coinsByTier: [0],
            shortEffect: "+15% Adj. Home 🪙 • +6% Happy",
            zoning: "Evergreen Nature"
        },
        decor_wildflowers: {
            id: "decor_wildflowers",
            toolId: "parks",
            shopTab: "decorations",
            category: "Decorations",
            name: "Wildflowers",
            subtitle: "Mixed Meadow",
            icon: "🌻",
            unlockLevel: 1,
            cost: 35,
            quota: [6, 12],
            happinessByTier: [5],
            coinsByTier: [0],
            shortEffect: "+15% Adj. Home 🪙 • +5% Happy",
            zoning: "Floral Meadow"
        },
        decor_garden_beds: {
            id: "decor_garden_beds",
            toolId: "parks",
            shopTab: "decorations",
            category: "Decorations",
            name: "Flowerbed Garden",
            subtitle: "Bench & Twin Borders",
            icon: "🌷",
            unlockLevel: 1,
            cost: 60,
            quota: [4, 8],
            happinessByTier: [7],
            coinsByTier: [2],
            shortEffect: "+15% Adj. Home 🪙 • +7% Happy",
            zoning: "Botanical Decor"
        },
        garden_plaza: {
            id: "garden_plaza",
            toolId: "parks",
            shopTab: "decorations",
            category: "Decorations",
            name: "Fountain Plaza",
            subtitle: "Civic Stone Fountain",
            icon: "⛲",
            unlockLevel: 2,
            cost: 90,
            quota: [3, 6],
            powerDemand: [2],
            waterDemand: [4],
            happinessByTier: [10],
            coinsByTier: [4],
            shortEffect: "+15% Adj. Home 🪙 • +10% Happy",
            zoning: "Park Plaza"
        },
        decor_playground: {
            id: "decor_playground",
            toolId: "parks",
            shopTab: "decorations",
            category: "Decorations",
            name: "Playground Park",
            subtitle: "Slides & Swings",
            icon: "🛝",
            unlockLevel: 2,
            cost: 120,
            quota: [2, 5],
            happinessByTier: [12],
            coinsByTier: [4],
            shortEffect: "+15% Adj. Home 🪙 • +12% Happy",
            zoning: "Family Park"
        },
        park_tech: {
            id: "park_tech",
            toolId: "parks",
            shopTab: "decorations",
            category: "Decorations",
            name: "Grand Pond Park",
            tierNames: ["Grand Pond Park", "Botanical Lagoon", "Emerald Sanctuary"],
            icon: "🏞️",
            unlockLevel: 3,
            cost: 220,
            quota: [2, 4],
            upgradeCosts: [280, 420],
            powerDemand: [5, 8, 10],
            waterDemand: [10, 14, 18],
            coinBoostPctByTier: [25, 40, 60],
            happinessByTier: [15, 22, 30],
            coinsByTier: [6, 10, 16],
            shortEffect: "+25% Area 🪙 • +15% Happy",
            zoning: "Civic Parkland"
        }
    };

    const CATEGORY_TO_VARIANT = {
        residential: "house_small",
        commerce: "shop_supplies",
        services: "service_solar",
        industry: "factory_small",
        education: "education_academy",
        parks: "nature_tree"
    };

    function resolveBuildingSpec(building) {
        if (!building) return BUILDING_CATALOG.house_small;
        const vid = building.variantId || CATEGORY_TO_VARIANT[building.type] || building.type || "house_small";
        return BUILDING_CATALOG[vid] || BUILDING_CATALOG.house_small;
    }

    function createBuildingRecord(spec, x, y, overrides = {}) {
        const s = spec || BUILDING_CATALOG.house_small;
        return Object.assign({
            id: `${s.id}_${x}_${y}_${Math.floor(tileHash(x + 1, y + 1) * 9000 + 1000)}`,
            type: s.id,
            variantId: s.id,
            toolId: s.toolId,
            name: s.name,
            category: s.category,
            tier: 1,
            level: 1,
            rotation: 0,
            status: "Active",
            x,
            y
        }, overrides);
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
        ROAD_COST: ROAD_BUILD_COST,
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
        selectedTool: "select", // "select" | "road" | "water" | "residential" | "commerce" | "services" | "industry" | "education" | "parks" | "move"
        roadSubMode: "build",   // "build" | "remove"
        waterSubMode: "build",  // "build" | "remove"
        selectedResidentialVariant: "house_small",
        selectedServiceVariant: "service_solar",
        selectedParkVariant: "nature_tree",
        selectedVariantByTool: {
            residential: "house_small",
            industry: "factory_small",
            commerce: "shop_supplies",
            services: "service_solar",
            education: "education_academy",
            parks: "nature_tree"
        },
        activeShopTab: "houses",
        shopOpen: false,
        storedBuildings: [],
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

        // Road & Water placement drag state
        isRoadDragging: false,
        isWaterDragging: false,
        placedRoadTilesInDrag: new Set(),

        // Touch state
        initialPinchDistance: null,
        initialZoom: DEFAULT_ZOOM,
        lastTouchCenter: null,

        // Preview, Smoke & Windmill Animation State
        previewRotation: 0,
        floatingPopups: [],
        popupAnimFrameId: null,
        smokeParticles: [],
        windmillAngle: 0,
        waterWavePhase: 0,
        ambientAnimFrameId: null,
        lastAmbientTime: 0,
        lastSmokeSpawnTime: 0,

        // --------------------------------------------------------------------
        // Initialization
        // --------------------------------------------------------------------
        init(containerId = "city-viewport") {
            this.container = document.getElementById(containerId);
            if (!this.container) {
                console.warn(`CityCanvas: Container #${containerId} not found.`);
                return;
            }

            if (!images.banner) {
                const sprite = images.banner = document.createElement("canvas");
                sprite.width = 112;
                sprite.height = 136;
                const context = sprite.getContext("2d");
                context.scale(4,4);
                this.drawFestivalBanner(context,0,0);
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
            this.resize();
            this.recenter();
            if (this._pendingState) {
                const pending = this._pendingState;
                this._pendingState = null;
                this.loadState(pending);
            }

            // Load assets
            loadAssets(() => {
                this.render();
                if (this.shopOpen) this.renderShopModal();
                this.startAmbientLoop();
            });

            // Event bindings
            this.bindEvents();
            document.addEventListener("visibilitychange", () => { if (!document.hidden) this.startAmbientLoop(); });

            // Setup floating build toolbar & level locks
            this.setupBuildToolbar();
            this.refreshBuildDock();

            // Initial render & ambient animations
            this.render();
            this.startAmbientLoop();

            // Test hook for automated verification
            try {
                const urlParams = new URLSearchParams(window.location.search);
                const testAction = urlParams.get("testAction");
                if (testAction === "inspect_house") {
                    this.handleTileClick(11, 12);
                } else if (testAction === "place_roads") {
                    this.setTool("road");
                    this.placeRoadAt(11, 13);
                    this.placeRoadAt(11, 14);
                    this.placeRoadAt(10, 13);
                    this.placeRoadAt(9, 13);
                } else if (testAction === "place_house") {
                    this.setTool("residential");
                    this.placeResidentialAt(13, 12);
                    this.setTool("select");
                    this.handleTileClick(13, 12);
                }
            } catch (e) {}
        },

        // --------------------------------------------------------------------
        // Grid Initialization (Spacious 24x24 Starter Island + Waterfront)
        // --------------------------------------------------------------------
        initGrid() {
            this.storedBuildings=[];
            this.guidedPlacement = false;
            this.gridSize = Math.max(GRID_SIZE, this.gridSize || GRID_SIZE);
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

            // Outer left-edge ocean waterfront (x = 0 deep-to-shallow ocean, x = 1 smooth sandy beach)
            for (let y = 0; y < this.gridSize; y++) {
                if (this.isValidTile(0, y)) this.grid[y][0].type = "water";
                if (this.isValidTile(1, y)) this.grid[y][1].type = "beach";
            }

            // Clustered coastal & perimeter greenery stored identically to player decorations (movable & removable)
            const greeneryClusters = [
                { x: 8, y: 10, variantId: "nature_tree" },
                { x: 8, y: 11, variantId: "nature_tree" },
                { x: 9, y: 9, variantId: "nature_tree" },
                { x: 14, y: 8, variantId: "nature_tree" },
                { x: 15, y: 8, variantId: "nature_tree" },
                { x: 16, y: 9, variantId: "decor_wildflowers" },
                { x: 16, y: 13, variantId: "nature_tree" },
                { x: 16, y: 14, variantId: "nature_tree" },
                { x: 9, y: 14, variantId: "nature_tree" },
                { x: 9, y: 15, variantId: "nature_tree" },
                // Coastal dune wildflowers & evergreen clusters right behind sandy beach (x = 2..3)
                { x: 2, y: 2, variantId: "decor_wildflowers" },
                { x: 2, y: 3, variantId: "nature_tree" },
                { x: 3, y: 3, variantId: "decor_wildflowers" },
                { x: 2, y: 9, variantId: "decor_fir" },
                { x: 2, y: 10, variantId: "nature_tree" },
                { x: 3, y: 10, variantId: "decor_wildflowers" },
                { x: 2, y: 15, variantId: "decor_wildflowers" },
                { x: 2, y: 16, variantId: "nature_tree" },
                { x: 3, y: 16, variantId: "decor_fir" },
                { x: 2, y: 21, variantId: "nature_tree" },
                { x: 3, y: 21, variantId: "decor_wildflowers" },
                { x: 2, y: 22, variantId: "decor_fir" },
                // North upper-left & north-east perimeter woodland
                { x: 6, y: 1, variantId: "decor_fir" },
                { x: 7, y: 1, variantId: "nature_tree" },
                { x: 8, y: 1, variantId: "decor_wildflowers" },
                { x: 7, y: 2, variantId: "decor_fir" },
                { x: 15, y: 1, variantId: "nature_tree" },
                { x: 16, y: 1, variantId: "decor_fir" },
                { x: 17, y: 1, variantId: "decor_wildflowers" },
                // East edge pine & oak groves
                { x: 21, y: 3, variantId: "decor_fir" },
                { x: 22, y: 3, variantId: "nature_tree" },
                { x: 21, y: 4, variantId: "nature_tree" },
                { x: 22, y: 4, variantId: "decor_wildflowers" },
                { x: 22, y: 11, variantId: "decor_fir" },
                { x: 22, y: 12, variantId: "nature_tree" },
                { x: 21, y: 12, variantId: "decor_wildflowers" },
                // South-east & southern border clusters
                { x: 21, y: 20, variantId: "decor_fir" },
                { x: 22, y: 20, variantId: "nature_tree" },
                { x: 20, y: 21, variantId: "nature_tree" },
                { x: 21, y: 21, variantId: "nature_tree" },
                { x: 22, y: 21, variantId: "decor_wildflowers" },
                { x: 12, y: 22, variantId: "nature_tree" },
                { x: 13, y: 22, variantId: "decor_wildflowers" },
                { x: 14, y: 22, variantId: "decor_fir" }
            ];
            greeneryClusters.forEach((item,i) => {
                if(Island.active() && (i%4===1 || i===6 || i===8))return;
                if (!this.isValidTile(item.x, item.y)) return;
                const tile = this.grid[item.y][item.x];
                const spec = BUILDING_CATALOG[item.variantId];
                if (tile.type === "grass" && !tile.building && spec) {
                    tile.type = spec.toolId;
                    tile.building = createBuildingRecord(spec, item.x, item.y, { origin: "starter" });
                }
            });

            // Central starter road corridor leaving vast open building space around city center
            // Horizontal street: (10,11) to (14,11)
            for (let x = 10; x <= 14; x++) {
                this.grid[11][x].type = "road";
            }
            // Vertical avenue connecting: (12,10) to (12,14)
            for (let y = 10; y <= 14; y++) {
                this.grid[y][12].type = "road";
            }

            // One starter residential house (house_small.webp) placed cleanly along starter road
            this.grid[12][11].type = "residential";
            this.grid[12][11].building = createBuildingRecord(BUILDING_CATALOG.house_small, 11, 12, {
                id: "house_starter_1", origin: "starter"
            });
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

        hasBeach(x, y) {
            return this.isValidTile(x, y) && this.grid[y][x].type === "beach";
        },

        hasSandBase(x, y) {
            if (!this.isValidTile(x, y)) return false;
            const t = this.grid[y][x];
            return t.type === "beach" || t.baseTerrain === "beach";
        },

        isBuildingRoadConnected(x, y) {
            return this.hasRoad(x - 1, y) || this.hasRoad(x + 1, y) || this.hasRoad(x, y - 1) || this.hasRoad(x, y + 1);
        },

        isAdjacentToTool(tx, ty, targetToolId, proposal) {
            if (!Array.isArray(this.grid) || this.grid.length === 0) return false;
            const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
            for (let i = 0; i < dirs.length; i++) {
                const nx = tx + dirs[i][0];
                const ny = ty + dirs[i][1];
                if (!this.isValidTile(nx, ny) || !this.grid[ny] || !this.grid[ny][nx]) continue;
                const b = proposal?.x === nx && proposal.y === ny ? proposal.building : this.grid[ny][nx].building;
                if (!b) continue;
                const spec = resolveBuildingSpec(b);
                if (spec.toolId === targetToolId || this.grid[ny][nx].type === targetToolId) {
                    return true;
                }
            }
            return false;
        },

        getAdjacencyBonus(building, x, y, proposal) {
            const spec = resolveBuildingSpec(building);
            if (spec.toolId === "residential" && this.isAdjacentToTool(x, y, "parks", proposal)) {
                return { pct: 15, label: "🌳 Park Adjacency (+15% 🪙)" };
            }
            if (spec.toolId === "commerce" && this.isAdjacentToTool(x, y, "industry", proposal)) {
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

        isPlayerPlacedBuilding(building) {
            if (!building) return false;
            if (building.origin) return building.origin === "player";
            // Before origin was stored, only catalog purchases had a timestamp suffix.
            return /^.+_\d+_\d+_\d{13}$/.test(building.id || "");
        },

        getPlacedVariantCount(variantId, playerOnly = false) {
            let count = 0;
            if (!Array.isArray(this.grid) || !this.grid.length) return 0;
            for (let y = 0; y < this.gridSize; y++) {
                for (let x = 0; x < this.gridSize; x++) {
                    const b = this.grid[y][x] && this.grid[y][x].building;
                    if (b && (b.variantId || b.type) === variantId && (!playerOnly || this.isPlayerPlacedBuilding(b))) count++;
                }
            }
            return count;
        },

        getBuildingQuotaInfo(variantId, cityLevel = 1) {
            const spec = BUILDING_CATALOG[variantId];
            if (!spec) return null;
            const lvl = Math.max(1, Number(cityLevel) || 1);
            const builtCount = this.getPlacedVariantCount(variantId, spec.shopTab === "decorations") + BuildingShelf.count(variantId,spec.shopTab==="decorations");
            if (spec.cosmetic) return { variantId, builtCount, maxCount: 1, remaining: Math.max(0, 1 - builtCount) };
            if (Array.isArray(spec.quota) && spec.quota.length >= 2) {
                const baseCap = spec.quota[0];
                const stepLvl = Math.max(2, (spec.unlockLevel || 1) + 2);
                const extra = lvl >= stepLvl ? (spec.quota[1] - baseCap) : 0;
                const lvlScale = lvl >= 6 ? Math.max(0, lvl - 5) : 0;
                const maxCount = Math.max(builtCount, baseCap + extra + lvlScale);
                return { variantId, builtCount, maxCount, remaining: Math.max(0, maxCount - builtCount) };
            }
            const maxCount = Math.max(builtCount, 3 + lvl);
            return { variantId, builtCount, maxCount, remaining: Math.max(0, maxCount - builtCount) };
        },

        getHouseQuotaInfo(variantId, cityLevel = 1) {
            const spec = BUILDING_CATALOG[variantId];
            if (!spec || spec.toolId !== "residential") return null;
            const lvl = Math.max(1, Number(cityLevel) || 1);
            let maxCount = 0;
            if (variantId === "house_small") maxCount = lvl >= 2 ? 5 : 3;
            else if (variantId === "house_medium") maxCount = lvl >= 3 ? 5 : 3;
            else if (variantId === "house_large") maxCount = lvl >= 4 ? 5 : 3;
            else return this.getBuildingQuotaInfo(variantId, lvl);
            const builtCount = this.getPlacedVariantCount(variantId) + BuildingShelf.count(variantId);
            return { variantId, builtCount, maxCount, remaining: Math.max(0, maxCount - builtCount) };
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

        getTechParks(proposal) {
            const parks = [];
            for (const row of this.grid) {
                for (const tile of row) {
                    const building = proposal?.x === tile.x && proposal.y === tile.y ? proposal.building : tile.building;
                    if (building && resolveBuildingSpec(building).id === "park_tech") {
                        const tier = Math.max(0, Math.min(2, (building.tier || building.level || 1) - 1));
                        const efficiency = this.isBuildingRoadConnected(tile.x, tile.y) ? 1 : 0.25;
                        parks.push({ x: tile.x, y: tile.y,
                            bonus: Math.round(BUILDING_CATALOG.park_tech.coinBoostPctByTier[tier] * efficiency) });
                    }
                }
            }
            return parks;
        },

        getParkBonusForTile(x, y, parks) {
            let bonus = 0;
            for (const park of parks) {
                const distance = Math.max(Math.abs(park.x - x), Math.abs(park.y - y));
                if (distance > 0 && distance <= 2) bonus += park.bonus;
            }
            return Math.min(120, bonus);
        },

        getBuildingStats(building, x, y, currentGoods = null, proposal = null, parks = this.getTechParks(proposal)) {
            const spec = resolveBuildingSpec(building);
            const rawTier = Math.max(1, Math.min(3, building.tier || building.level || 1));
            const pickByTier = (arr) => {
                if (!Array.isArray(arr) || arr.length === 0) return 0;
                return arr[Math.min(arr.length - 1, rawTier - 1)];
            };
            const connected = this.isBuildingRoadConnected(x, y);
            const roadEff = connected ? 1.0 : 0.25;
            const adjacency = this.getAdjacencyBonus(building, x, y, proposal);
            const parkBoostPct = spec.id !== "park_tech" ? this.getParkBonusForTile(x, y, parks) : 0;
            const totalCoinMult = 1 + (adjacency.pct + parkBoostPct) / 100;

            const powerOut = spec.powerOutput ? Math.round(pickByTier(spec.powerOutput) * roadEff) : 0;
            const waterOut = spec.waterOutput ? Math.round(pickByTier(spec.waterOutput) * roadEff) : 0;
            const powerDemand = spec.powerDemand ? pickByTier(spec.powerDemand) : 0;
            const waterDemand = spec.waterDemand ? pickByTier(spec.waterDemand) : 0;
            const pop = Island.active()?Island.occupied(building):spec.popByTier ? Math.round(pickByTier(spec.popByTier) * roadEff) : 0;

            let coinsPerTick = 0;
            let goodsDeltaPerTick = 0;
            let xpBonusPct = 0;
            let happinessBonus = 0;
            const popCapBonus = spec.popCapBonus ? Math.round(spec.popCapBonus * roadEff) : 0;

            if (Array.isArray(spec.goodsConsumed) && spec.goodsConsumed.length > 0) {
                const goodsNeeded = pickByTier(spec.goodsConsumed);
                const hasGoods = currentGoods === null || currentGoods >= goodsNeeded;
                const rawCoins = hasGoods ? pickByTier(spec.coinsPerGoods) : pickByTier(spec.baseCoinsByTier);
                coinsPerTick = Math.max(1, Math.round(rawCoins * roadEff * totalCoinMult));
                if (hasGoods && !Island.active()) {
                    goodsDeltaPerTick = -goodsNeeded;
                }
            } else if (Array.isArray(spec.goodsByTier) && spec.goodsByTier.length > 0) {
                goodsDeltaPerTick = Math.max(1, Math.round(pickByTier(spec.goodsByTier) * roadEff));
                if (spec.coinsByTier) {
                    coinsPerTick = Math.max(0, Math.round(pickByTier(spec.coinsByTier) * roadEff * totalCoinMult));
                }
            } else if (spec.coinsByTier) {
                coinsPerTick = Math.max(0, Math.round(pickByTier(spec.coinsByTier) * roadEff * totalCoinMult));
            }

            if (spec.xpBonusPctByTier) {
                xpBonusPct = Math.round(pickByTier(spec.xpBonusPctByTier) * roadEff);
            }
            if (spec.happinessByTier) {
                happinessBonus = Math.round(pickByTier(spec.happinessByTier) * roadEff);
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
                popCapBonus,
                coinsPerTick,
                goodsDeltaPerTick,
                xpBonusPct,
                happinessBonus,
                upgradeCost: null
            };
        },

        getCityStats(proposal = null) {
            let buildingCount = 0;
            let population = 0;
            let popCapBonus = 0;
            let powerCapacity = 60;
            let waterCapacity = 80;
            let powerDemand = 0;
            let waterDemand = 0;
            let coinsPerTick = 0;
            let goodsPerTick = 0;
            let goodsConsumedPerTick = 0;
            let xpBonusPct = 0;
            let normalHappiness = 70;
            let availableGoods = window.CityEngine?.getGoods() ?? 0;
            const parks = this.getTechParks(proposal);
            const rates = [];
            let upgradedCount = 0;

            for (let y = 0; y < this.gridSize; y++) {
                for (let x = 0; x < this.gridSize; x++) {
                    const b = proposal?.x === x && proposal.y === y ? proposal.building : this.grid[y][x].building;
                    if (!b) continue;
                    // Starter trees and flower beds are movable tiles, not traffic sources.
                    if (resolveBuildingSpec(b).toolId !== "parks") buildingCount++;
                    const stats = this.getBuildingStats(b, x, y, availableGoods, proposal, parks);
                    if (stats.tier > 1) upgradedCount += (stats.tier - 1);
                    population += stats.pop;
                    popCapBonus += stats.popCapBonus || 0;
                    powerCapacity += stats.powerOut;
                    waterCapacity += stats.waterOut;
                    powerDemand += stats.powerDemand;
                    waterDemand += stats.waterDemand;
                    coinsPerTick += stats.coinsPerTick;
                    rates.push({ x, y, stats, goodsProduced: 0 });
                    if (stats.goodsDeltaPerTick < 0) {
                        availableGoods += stats.goodsDeltaPerTick;
                        goodsConsumedPerTick -= stats.goodsDeltaPerTick;
                    }
                    xpBonusPct += stats.xpBonusPct;
                    normalHappiness += stats.happinessBonus;
                }
            }

            const cityLevel = (window.CityEngine && typeof window.CityEngine.getCityLevel === "function")
                ? window.CityEngine.getCityLevel()
                : 1;
            const maxPopulation = Island.active()?rates.reduce((sum,r)=>sum+(Island.rules.beds[r.stats.spec.id]||0),0):120 + (Math.max(1, cityLevel) - 1) * 40 + popCapBonus;

            const totals = { powerCapacity, powerDemand, waterCapacity, waterDemand };
            const services = window.CityEngine?.calculateServices(0, totals) || {
                ...totals, powerShortage: powerDemand > powerCapacity, waterShortage: waterDemand > waterCapacity
            };
            const roads = CityRoads.get(this);
            const coveredHomeIds = roads ? (proposal ? CityRoads.coverage(roads, proposal) : roads.cover) : new Set();
            const coveredHomes = coveredHomeIds.size;
            const coverageBonus = Math.min(6, coveredHomes);
            const happiness = CityBalance.happiness(normalHappiness + coverageBonus, services);
            const productionFactor = services.powerShortage || services.waterShortage ? 0.5 : 1;
            for (const rate of rates) {
                if (rate.stats.goodsDeltaPerTick > 0) {
                    rate.goodsProduced = Math.max(1, Math.floor(rate.stats.goodsDeltaPerTick * productionFactor));
                    if(Island.active()) rate.goodsProduced=Math.min(rate.goodsProduced,Math.max(0,Island.rules.reserve-availableGoods-goodsPerTick));
                    goodsPerTick += rate.goodsProduced;
                }
            }
            xpBonusPct = Math.min(100, xpBonusPct);

            return {
                buildingCount,
                upgradedCount,
                population,
                maxPopulation,
                popCapBonus,
                powerCapacity,
                powerDemand,
                waterCapacity,
                waterDemand,
                coinsPerTick,
                goodsPerTick,
                goodsConsumedPerTick,
                xpBonusPct,
                rates,
                services,
                happiness,
                coveredHomes,
                coveredHomeIds,
                coverageBonus,
                happinessPct: happiness.value
            };
        },

        getBuildingQueueKey(building, x, y) {
            if (building && building.id) return String(building.id);
            const specId = (building && (building.variantId || building.type)) || "building";
            return `${specId}_${x}_${y}`;
        },

        getOverviewBreakdown() {
            const counts = {
                residential: 0,
                industry: 0,
                commerce: 0,
                services: 0,
                education: 0,
                parks: 0,
                roads: 0,
                water: 0
            };
            const residentialBreakdown = {};
            const placedList = [];

            for (let y = 0; y < this.gridSize; y++) {
                for (let x = 0; x < this.gridSize; x++) {
                    const tile = this.grid[y][x];
                    if (tile.type === "road") counts.roads++;
                    else if (tile.type === "water" && x > 0) counts.water++;
                    const b = tile.building;
                    if (!b) continue;
                    const spec = resolveBuildingSpec(b);
                    if (counts[spec.toolId] !== undefined) counts[spec.toolId]++;
                    if (spec.toolId === "residential") {
                        residentialBreakdown[spec.name] = (residentialBreakdown[spec.name] || 0) + 1;
                    }
                    placedList.push({
                        x,
                        y,
                        id: this.getBuildingQueueKey(b, x, y),
                        variantId: spec.id,
                        toolId: spec.toolId,
                        name: b.name || spec.name,
                        tier: Math.max(1, Math.min(3, b.tier || b.level || 1))
                    });
                }
            }

            return {
                counts,
                residentialBreakdown,
                placedList,
                stats: this.getCityStats()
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

            // Keep the same world point under the viewport centre after rotation or resize.
            if (this.viewportSize) {
                this.camera.x += (width - this.viewportSize.width) / 2;
                this.camera.y += (height - this.viewportSize.height) / 2;
            }
            this.viewportSize = {width, height};
            this.dpr = window.devicePixelRatio || 1;
            this.canvas.width = Math.round(width * this.dpr);
            this.canvas.height = Math.round(height * this.dpr);
            this.canvas.style.width = `${width}px`;
            this.canvas.style.height = `${height}px`;

            this.clampCamera();
            this.render();
        },

        clampCamera() {
            if (!this.container) return;
            const rect = this.container.getBoundingClientRect();
            const width = rect.width || window.innerWidth || 1280;
            const height = rect.height || window.innerHeight || 720;
            const z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.camera.zoom || DEFAULT_ZOOM));
            this.camera.zoom = z;
            this.updateZoomBadge();

            const n = Math.max(GRID_SIZE, this.gridSize || GRID_SIZE);
            const worldMinX = -(n - 1) * (TILE_WIDTH / 2);
            const worldMaxX = (n - 1) * (TILE_WIDTH / 2) + TILE_WIDTH;
            const worldMinY = 0;
            const worldMaxY = n * TILE_HEIGHT + 24;

            const pad = 80;
            const minCamX = width / 2 - worldMaxX * z - pad;
            const maxCamX = width / 2 - worldMinX * z + pad;
            const minCamY = height / 2 - worldMaxY * z - pad;
            const maxCamY = height / 2 - worldMinY * z + pad;

            this.camera.x = Math.max(minCamX, Math.min(maxCamX, this.camera.x));
            this.camera.y = Math.max(minCamY, Math.min(maxCamY, this.camera.y));
        },

        // Frame the neighborhood, a selected site or the whole island.
        recenter(customZoom = null, target = null) {
            if (!this.container) return;
            const rect = this.container.getBoundingClientRect();
            const width = rect.width || window.innerWidth;
            const height = rect.height || window.innerHeight;

            const centerIdx = (this.gridSize - 1) / 2;
            const sites = this.grid.flat().filter(t => t.building && resolveBuildingSpec(t.building).toolId !== "parks");
            const mean = key => sites.reduce((n,t) => n+t[key],0) / sites.length;
            const focus = target || (sites.length > 1 ? { x: mean("x"), y: mean("y") } : { x: 12, y: 11.7 });
            const mapCenter = !target && customZoom && customZoom < .75 ? gridToScreen(centerIdx,centerIdx) : gridToScreen(focus.x,focus.y);
            // Allow for the dock beneath the most southerly occupied plot.
            const bottom = Math.max(0, ...sites.map(t => gridToScreen(t.x,t.y).screenY - mapCenter.screenY));
            const dockFit = (height * (width < 620 ? .44 : .48) - 102) / (bottom + TILE_HEIGHT + 8);
            const zoom = customZoom !== null
                ? Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, customZoom))
                : Math.max(.95, Math.min(2.35, width / 302, height / 322, dockFit));
            this.camera.zoom = zoom;
            this.camera.x = width / 2 - (mapCenter.screenX + TILE_WIDTH / 2) * zoom;
            this.camera.y = height * (width < 620 ? .56 : .52) - (mapCenter.screenY + TILE_HEIGHT / 2 - 8) * zoom;

            this.clampCamera();
            this.render();
        },

        // Zoom out comfortably to frame the entire 24x24 island
        overview() {
            if (!this.container) return;
            const rect = this.container.getBoundingClientRect();
            const width = Math.max(320, rect.width || window.innerWidth || 1280);
            const height = Math.max(320, rect.height || window.innerHeight || 720);
            const islandPixelW = this.gridSize * TILE_WIDTH;
            const islandPixelH = this.gridSize * TILE_HEIGHT + 40;
            const fitZoom = Math.min((width - 120) / islandPixelW, (height - 205) / islandPixelH);
            this.recenter(Math.max(MIN_ZOOM, Math.min(0.68, fitZoom)),{x:(this.gridSize-1)/2,y:(this.gridSize-1)/2});
        },

        updateZoomBadge() {
            const badge = document.getElementById("cam-zoom-badge");
            if (badge) {
                const pct = Math.round(this.camera.zoom * 100);
                let label = "District View";
                if (this.camera.zoom <= 0.75) label = "Overview";
                else if (this.camera.zoom >= 1.6) label = "Street Level";
                const value = window.innerWidth <= 720 ? pct + "%" : pct + "% • " + label;
                if (badge.textContent !== value) badge.textContent = value;
            }
        },

        // --------------------------------------------------------------------
        // Event Listeners (Desktop Pan/Zoom + Mobile Touch)
        // --------------------------------------------------------------------
        bindEvents() {
            if (this.eventsBound) return;
            this.eventsBound = true;

            // ResizeObserver for container resizing
            if (window.ResizeObserver && this.container) {
                const ro = new ResizeObserver(() => this.resize());
                ro.observe(this.container);
            } else window.addEventListener("resize", () => this.resize());

            // Mouse / Pointer Events
            this.canvas.addEventListener("mousedown", (e) => this.handlePointerDown(e));
            window.addEventListener("mousemove", (e) => this.handlePointerMove(e));
            window.addEventListener("mouseup", (e) => this.handlePointerUp(e));
            document.addEventListener("contextmenu",e=>{
                if(e.target.matches("canvas[data-shop-thumb],#inspector-thumb,#city-production-body canvas,#supply-info canvas,#lab canvas,#postcard")) e.preventDefault();
            });
            this.canvas.addEventListener("contextmenu", (e) => {
                e.preventDefault();
                this.cancelGesture();
                RoadPlan.cancel();
                Construction.cancel();
                if(this.selectedTool==="move")this.cancelMoveBuilding(true);
                this.dismissInspector();
                this.setTool("select");
            });
            this.canvas.addEventListener("mouseleave", () => {
                this.hoveredTile = null;
                this.render();
            });

            // Wheel Zoom
            this.canvas.addEventListener("wheel", (e) => this.handleWheel(e), { passive: false });

            // Touch Events
            this.canvas.addEventListener("touchcancel", () => this.cancelGesture());
            window.addEventListener("blur", () => this.cancelGesture());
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
                overviewBtn.addEventListener("click", () => this.overview());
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
                shopModal.addEventListener("wheel", (e) => {
                    e.stopPropagation();
                }, { passive: true });
            }

            const inspectBtn = document.getElementById("hud-inspect-btn");
            if (inspectBtn && !inspectBtn.dataset.boundInspect) {
                inspectBtn.dataset.boundInspect = "1";
                inspectBtn.addEventListener("click", () => {
                    this.closeShop();
                    this.setTool("select");
                });
            }

            const roadHudBtn = document.getElementById("hud-road-btn");
            if (roadHudBtn && !roadHudBtn.dataset.boundRoadHud) {
                roadHudBtn.dataset.boundRoadHud = "1";
                roadHudBtn.addEventListener("click", () => {
                    this.closeShop();
                    if (this.selectedTool === "road") {
                        this.setTool("select");
                    } else {
                        this.roadSubMode = "build";
                        this.setTool("road");
                    }
                });
            }

            const waterHudBtn = document.getElementById("hud-water-btn");
            if (waterHudBtn && !waterHudBtn.dataset.boundWaterHud) {
                waterHudBtn.dataset.boundWaterHud = "1";
                waterHudBtn.addEventListener("click", () => {
                    this.closeShop();
                    if (this.selectedTool === "water") {
                        this.setTool("select");
                    } else {
                        this.waterSubMode = "build";
                        this.setTool("water");
                    }
                });
            }

            const rotateHudBtn = document.getElementById("hud-rotate-btn");
            if (rotateHudBtn && !rotateHudBtn.dataset.boundRotateHud) {
                rotateHudBtn.dataset.boundRotateHud = "1";
                rotateHudBtn.addEventListener("click", () => {
                    if (CITY_CATEGORIES[this.selectedTool]) {
                        this.rotatePreview();
                    } else if (this.selectedTool === "select" && this.selectedTile && this.selectedBuilding) {
                        this.rotateBuildingAt(this.selectedTile.x, this.selectedTile.y);
                    } else {
                        this.rotatePreview();
                        this.notifyUser("Preview flipped", "Press R to flip back.", "↔");
                    }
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
                if (e.defaultPrevented || document.querySelector("dialog[open],.modal-overlay[style*='flex']")) return;
                if (e.key === "Escape") {
                    if (RoadPlan.active()) { RoadPlan.cancel(); this.cancelGesture(); return; }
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
                } else if (e.key === " " && (document.activeElement === document.body || document.activeElement === this.canvas)) {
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
                this.clampCamera();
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
            const canvasX = (e.clientX - rect.left)*this.canvas.width/(rect.width*this.dpr);
            const canvasY = (e.clientY - rect.top)*this.canvas.height/(rect.height*this.dpr);
            const worldX = (canvasX - this.camera.x) / this.camera.zoom;
            const worldY = (canvasY - this.camera.y) / this.camera.zoom;
            return { canvasX, canvasY, worldX, worldY };
        },

        hitBuilding(wx, wy) {
            for (let i = (this.painted?.length || 0)-1; i >= 0; i--) {
                const p = this.painted[i];
                const x = p.flipped ? 2*Math.round(p.drawX+p.destWidth/2)-wx : wx;
                const u = (x-p.drawX)/p.destWidth, v = (wy-p.drawY)/p.destHeight;
                if (u>=0 && u<1 && v>=0 && v<1 && opaque(p,u,v)) return p;
            }
        },

        cancelGesture() {
            if (this.isRoadDragging) RoadPlan.cancel();
            this.isPointerDown = this.isPanning = this.isRoadDragging = this.isWaterDragging = false;
            this.initialPinchDistance = null;
            this.hasPanned = true;
            this.placedRoadTilesInDrag.clear();
        },

        handlePointerDown(e) {
            if(e.button===2)return;
            if (RoadPlan.active()) return;
            if (e.button !== 0 && e.button !== 1) return;

            const { canvasX, canvasY, worldX, worldY } = this.getCanvasCoords(e);
            this.isPointerDown = true;
            this.hasPanned = false;
            this.panStartPointer = { x: canvasX, y: canvasY };
            this.panStartCamera = { x: this.camera.x, y: this.camera.y };

            const { gridX, gridY } = screenToGrid(worldX, worldY);

            // If Road or Water tool active and primary button, start drag placement or removal
            if (this.selectedTool === "road" && e.button === 0 && this.isValidTile(gridX, gridY)) {
                this.isRoadDragging = true;
                this.placedRoadTilesInDrag.clear();
                if (this.roadSubMode === "remove") {
                    this.removeRoadAt(gridX, gridY);
                } else {
                    RoadPlan.begin(gridX, gridY);
                }
            } else if (this.selectedTool === "water" && e.button === 0 && this.isValidTile(gridX, gridY)) {
                this.isWaterDragging = true;
                this.placedRoadTilesInDrag.clear();
                if (this.waterSubMode === "remove") {
                    this.removeWaterAt(gridX, gridY, true);
                } else {
                    this.placeWaterAt(gridX, gridY, true);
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
                    Construction.refreshPreview(this);
                    this.requestRender();
                }
            } else if (this.hoveredTile !== null) {
                this.hoveredTile = null;
                Construction.refreshPreview(this);
                this.requestRender();
            }

            // Drag to pan / road or water edit check
            if (this.isPointerDown) {
                const dx = canvasX - this.panStartPointer.x;
                const dy = canvasY - this.panStartPointer.y;

                if (!this.isRoadDragging && !this.isWaterDragging && (Math.abs(dx) > 4 || Math.abs(dy) > 4 || this.isPanning)) {
                    this.isPanning = true;
                    this.hasPanned = true;
                    this.camera.x = this.panStartCamera.x + dx;
                    this.camera.y = this.panStartCamera.y + dy;
                    this.clampCamera();
                    this.requestRender();
                } else if (this.isRoadDragging && this.selectedTool === "road") {
                    if (this.roadSubMode === "remove") {
                        this.removeRoadAt(gridX, gridY);
                    } else {
                        RoadPlan.add(gridX, gridY);
                    }
                } else if (this.isWaterDragging && this.selectedTool === "water" && this.isValidTile(gridX, gridY)) {
                    if (this.waterSubMode === "remove") {
                        this.removeWaterAt(gridX, gridY, false);
                    } else {
                        this.placeWaterAt(gridX, gridY, false);
                    }
                }
            }
        },

        handlePointerUp(e) {
            if(e.button===2)return;
            if (!this.isPointerDown) return;

            const {canvasX,canvasY,worldX,worldY} = this.getCanvasCoords(e);
            const {gridX,gridY} = screenToGrid(worldX, worldY);
            const drawing = this.isRoadDragging && RoadPlan.active();
            const dragged = this.isRoadDragging || this.isWaterDragging;
            const moved = this.hasPanned || Math.hypot(canvasX-this.panStartPointer.x,canvasY-this.panStartPointer.y)>6;
            this.isRoadDragging = false;
            this.cancelGesture();
            if (drawing) {
                RoadPlan.add(gridX,gridY);
                RoadPlan.release();
            } else if (e.button === 0 && !moved && !dragged) {
                const hit = this.selectedTool === "select" && (CityLife.pinAt(worldX,worldY) || this.hitBuilding(worldX,worldY));
                if (hit) this.handleTileClick(hit.x,hit.y);
                else if (this.isValidTile(gridX,gridY)) this.handleTileClick(gridX,gridY);
            }
            this.placedRoadTilesInDrag.clear();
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
                    const spec = BUILDING_CATALOG[tile.decorVariant || "nature_tree"] || BUILDING_CATALOG.nature_tree;
                    tile.type = spec.toolId;
                    tile.building = createBuildingRecord(spec, x, y);
                    delete tile.decorVariant;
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
                } else if (tile.type === "water") {
                    this.selectedBuilding = null;
                    this.showWaterInspector(x, y);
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
            } else if (this.selectedTool === "water") {
                if (this.waterSubMode === "remove") {
                    this.removeWaterAt(x, y, true);
                } else {
                    this.placeWaterAt(x, y, true);
                }
            } else if (CITY_CATEGORIES[this.selectedTool]) {
                const variantId = this.getActiveVariantForTool(this.selectedTool);
                this.placeCatalogBuildingAt(x, y, variantId);
            }
        },

        getActiveVariantForTool(toolId) {
            if (this.selectedVariantByTool && this.selectedVariantByTool[toolId]) {
                return this.selectedVariantByTool[toolId];
            }
            if (toolId === "residential") return this.selectedResidentialVariant || "house_small";
            if (toolId === "services") return this.selectedServiceVariant || "service_solar";
            if (toolId === "parks") return this.selectedParkVariant || "nature_tree";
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
            this.groundKey = null;
            this.requestRender();
            CityRoads.invalidate();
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
            if (this.shopOpen) return;
            if (e.target && typeof e.target.closest === "function" &&
                e.target.closest(".modal-overlay, .coc-shop-overlay, .coc-shop-drawer, .coc-shop-grid, .city-contextual-inspector, .building-inspect-panel")) {
                return;
            }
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

            // Keep the world position under cursor stationary within pan bounds
            this.camera.x = mouseX - worldX * newZoom;
            this.camera.y = mouseY - worldY * newZoom;
            this.camera.zoom = newZoom;
            this.clampCamera();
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
            this.clampCamera();
            this.render();
        },

        // --------------------------------------------------------------------
        // Touch Handlers for Mobile (from IsoCity CanvasIsometricGrid)
        // --------------------------------------------------------------------
        handleTouchStart(e) {
            e.preventDefault();
            if (e.touches.length === 1) {
                const {clientX,clientY} = e.touches[0];
                if (this.selectedTool === "road" && this.roadSubMode === "build") {
                    this.handlePointerDown({clientX,clientY,button:0});
                    return;
                }
                const {canvasX,canvasY} = this.getCanvasCoords(e.touches[0]);
                this.isPointerDown = true;
                this.hasPanned = false;
                this.panStartPointer = {x:canvasX,y:canvasY};
                this.panStartCamera = {...this.camera};
            } else {
                this.cancelGesture();
                if (e.touches.length !== 2) return;
                const dx = e.touches[0].clientX - e.touches[1].clientX;
                const dy = e.touches[0].clientY - e.touches[1].clientY;
                this.hasPanned = true;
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

            if (e.touches.length === 1 && this.isPointerDown) {
                this.handlePointerMove(e.touches[0]);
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
                this.clampCamera();
                this.requestRender();
            }
        },

        handleTouchEnd(e) {
            e.preventDefault(); // Suppress the compatibility mouse click after a tap.
            if (!e.touches.length && this.isPointerDown && e.changedTouches.length === 1) {
                const {clientX,clientY} = e.changedTouches[0];
                this.handlePointerUp({clientX,clientY,button:0});
            } else this.cancelGesture();
        },

        // --------------------------------------------------------------------
        // Building & Road Placement / Removal / Relocation / Upgrade
        // --------------------------------------------------------------------
        placeRoadAt(x, y) {
            if (this.selectedTool !== "road" || this.roadSubMode !== "build") return;
            if (!this.isValidTile(x, y)) return;
            this.buildRoadTiles([{x,y}]);
        },

        buildRoadTiles(tiles) {
            if (!tiles.length || tiles.some(({x,y}) => {
                const t = this.grid[y]?.[x];
                return t?.building || !["grass","beach"].includes(t?.type);
            })) return;
            const before = CityUI.disconnected();
            const households = CityRoads.get().homes.filter(h => !h.entrances.length);
            if (!this.spendCoins(ROAD_BUILD_COST*tiles.length)) {
                this.notifyUser("Road funds needed", "Earn coins in Python Academy.", "");
                return;
            }
            for (const {x,y} of tiles) {
                const tile = this.grid[y][x];
                if (tile.type === "beach") tile.baseTerrain = "beach";
                else delete tile.baseTerrain;
                tile.type = "road";
                delete tile.decorVariant;
            }
            window.AudioManager?.playSound("click");
            this.notifyCityChanged();
            const fixed = households.find(h => this.isBuildingRoadConnected(h.x,h.y));
            if (fixed) {
                this.notifyUser("Road connected","We can finally reach our front gate from the street. Thank you!","✓");
                this.spawnFloatingPopup(fixed.x,fixed.y,"Connected","#ffe293");
            }
            for (const {site,change} of before) {
                if (this.isBuildingRoadConnected(site.x,site.y)) {
                    const name = site.spec.id === "service_water" ? "Iris" : "City Engineer";
                    this.notifyUser(site.spec.name + " · " + change, name + " · That stretch of road brought us back to full strength. I’m glad we checked first.", "✓");
                    this.spawnFloatingPopup(site.x,site.y,change,"#ffe293");
                }
            }
            this.render();
        },

        removeRoadAt(x, y) {
            if (this.selectedTool !== "road" || this.roadSubMode !== "remove") return;
            if (!this.isValidTile(x, y)) return;
            const key = `${x},${y}`;
            if (this.placedRoadTilesInDrag.has(key)) return;
            this.placedRoadTilesInDrag.add(key);

            const tile = this.grid[y][x];
            if (tile.type !== "road" || tile.building) return;

            tile.type = tile.baseTerrain === "beach" ? "beach" : "grass";
            if (tile.baseTerrain) delete tile.baseTerrain;
            if (window.AudioManager) window.AudioManager.playSound("click");
            this.render();
            this.notifyCityChanged();
        },

        placeWaterAt(x, y, notifyBlocked = true) {
            if (this.selectedTool !== "water" || this.waterSubMode !== "build") return;
            if (!this.isValidTile(x, y)) return;
            const key = `${x},${y}`;
            if (this.placedRoadTilesInDrag.has(key)) return;
            this.placedRoadTilesInDrag.add(key);

            const tile = this.grid[y][x];
            if (tile.building || tile.type === "road") {
                if (notifyBlocked) {
                    this.notifyUser("Tile Occupied", "Move or store the building, or clear the road first.", "⚠️");
                }
                return;
            }
            if (tile.type === "water") return;
            if (tile.type !== "grass" && tile.type !== "beach") return;

            if (tile.type === "beach") {
                tile.baseTerrain = "beach";
            } else if (tile.baseTerrain) {
                delete tile.baseTerrain;
            }
            tile.type = "water";
            if (tile.decorVariant) delete tile.decorVariant;
            if (window.AudioManager) window.AudioManager.playSound("click");
            this.render();
            this.startAmbientLoop();
            this.notifyCityChanged();
        },

        clearCustomWaterTileAt(x, y) {
            if (!this.isValidTile(x, y)) return false;
            const tile = this.grid[y][x];
            if (!tile || tile.type !== "water" || tile.building || x === 0) return false;
            tile.type = tile.baseTerrain === "beach" ? "beach" : "grass";
            if (tile.baseTerrain) delete tile.baseTerrain;
            return true;
        },

        removeWaterAt(x, y, notifyProtected = true) {
            if (this.selectedTool !== "water" || this.waterSubMode !== "remove") return;
            if (!this.isValidTile(x, y)) return;
            const key = `${x},${y}`;
            if (this.placedRoadTilesInDrag.has(key)) return;
            this.placedRoadTilesInDrag.add(key);

            const tile = this.grid[y][x];
            if (tile.type !== "water" || tile.building) return;
            if (x === 0) {
                if (notifyProtected) {
                    this.notifyUser("Outer Ocean Border", "The outer ocean coastline frames your island!", "🌊");
                }
                return;
            }

            if (this.clearCustomWaterTileAt(x, y)) {
                if (window.AudioManager) window.AudioManager.playSound("click");
                this.render();
                this.notifyCityChanged();
            }
        },

        placeResidentialAt(x, y) {
            return this.placeCatalogBuildingAt(x, y, this.selectedResidentialVariant || "house_small");
        },

        placeCatalogBuildingAt(x, y, variantId) {
            const spec = BUILDING_CATALOG[variantId];
            if (!spec) return false;
            return Construction.request(this, spec, x, y, () => {
                if (!this.spendCoins(spec.cost)) return false;
                const tile = this.grid[y][x];
                const rot = ((Number(this.previewRotation) || 0) % 4 + 4) % 4;
                tile.type = spec.toolId;
                tile.building = createBuildingRecord(spec, x, y, {
                    id: `${spec.id}_${x}_${y}_${Date.now()}`,
                    origin: "player",
                    rotation: rot
                });

                if (window.AudioManager) window.AudioManager.playSound("build");
                this.selectedTile = { x, y };
                this.selectedBuilding = tile.building;
                if (this.guidedPlacement) {
                    const isHome = spec.toolId === "residential";
                    this.spawnFloatingPopup(x, y, isHome ? Island.active()?spec.popByTier[0]+" empty places":"+" + spec.popByTier[0] + " residents" : spec.name, "#0b6946");
                    if (variantId !== "house_small" || this.countConnectedHouses() >= 3) {
                        this.setTool("select");
                        window.CityQuestManager.state.collapsed = false;
                    }
                } else {
                    if (!this.keepBuilding) {
                        this.setTool("select");
                        this.showInspector(tile.building, x, y);
                    }
                }
                if (CityLife.enabled()) this.buildFlash = {x,y,life:.55};
                this.render();
                this.startAmbientLoop();
                this.notifyCityChanged();
                return true;
            });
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

            if(this.movingBuilding.stored)return BuildingShelf.restore(this.grid[targetY][targetX],this.movingBuilding.building);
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
            this.startAmbientLoop();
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

        removeBuildingAt(x, y) {
            if (!this.isValidTile(x, y)) return false;
            const tile = this.grid[y][x];
            if (!tile || !tile.building) return false;

            const spec = resolveBuildingSpec(tile.building);
            if(!BuildingShelf.scenery(tile.building))return BuildingShelf.store(tile);
            tile.building = null;
            tile.type = "grass";
            if (tile.decorVariant) delete tile.decorVariant;

            if (this.movingBuilding && this.movingBuilding.fromX === x && this.movingBuilding.fromY === y) {
                this.movingBuilding = null;
                this.selectedTool = "select";
                this.updateToolbarActiveState();
                this.updateDockSubbar();
            }

            if (window.AudioManager) window.AudioManager.playSound("click");
            this.dismissInspector();
            this.startAmbientLoop();
            this.notifyCityChanged();
            this.notifyUser("Removed", `${spec.name} cleared — open grass ready for building.`, "🌿");
            return true;
        },

        // --------------------------------------------------------------------
        // Floating Build Toolbar Setup & Dynamic Level Unlocks
        // --------------------------------------------------------------------
        // --------------------------------------------------------------------
        // Categorized Construction Shop & Placement Banner Controls
        // --------------------------------------------------------------------
        openShop(tabId = null) {
            CityLife.audit([]);
            const modal = document.getElementById("city-shop-modal");
            const shopBtn = document.getElementById("hud-shop-btn");
            if (!modal) return;
            this.dismissInspector();
            if (tabId) this.activeShopTab = tabId;
            BuildingShelf.sync();
            this.shopOpen = true;
            window.CityUI?.navigation();
            this.renderShopModal();
            modal.style.display = "flex";
            document.getElementById("city-shop-close")?.focus({preventScroll:true});
            document.querySelector("#city-shop-tabs .active")?.scrollIntoView({block:"nearest",inline:"nearest"});
            if (shopBtn) shopBtn.setAttribute("aria-expanded", "true");
        },

        closeShop() {
            const modal = document.getElementById("city-shop-modal");
            const shopBtn = document.getElementById("hud-shop-btn");
            this.shopOpen = false;
            window.CityUI?.navigation();
            shopBtn?.focus({preventScroll:true});
            if (modal) modal.style.display = "none";
            if (shopBtn) shopBtn.setAttribute("aria-expanded", "false");
        },

        toggleShop() {
            if (this.shopOpen) this.closeShop();
            else this.openShop();
        },

        renderShopSpriteThumb(canvas, itemId, building = null) {
            if (!canvas || typeof canvas.getContext !== "function") return;
            const ctx = canvas.getContext("2d");
            if (!ctx) return;
            const dpr = window.devicePixelRatio || 1;
            const w = Number(canvas.dataset.baseWidth ||= canvas.width);
            const h = Number(canvas.dataset.baseHeight ||= canvas.height);
            if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
                canvas.width = w * dpr;
                canvas.height = h * dpr;
                canvas.style.width = w + "px";
                canvas.style.height = h + "px";
            }
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.scale(dpr, dpr);

            const mapKey = itemId === "nature_tree" ? "tree" : itemId;
            const sp = lotSprite(mapKey,building);
            const sheet = sp ? images[sp.sheet] : null;
            if (sp && sheet && (sheet.complete || sheet.getContext) && (sheet.naturalWidth > 0 || sheet.width > 0)) {
                const sheetW = sheet.naturalWidth || sheet.width;
                const sheetH = sheet.naturalHeight || sheet.height;
                const sw = Math.floor(sheetW / sp.cols);
                const cellH = Math.floor(sheetH / sp.rows);
                const sx = Math.round(sp.col * sw);
                const sy = Math.max(0, Math.round(sp.row * cellH + (sp.rowShift || 0) * cellH));
                const sh = Math.max(1, Math.min(sheetH - sy, Math.round(cellH * (1 - (sp.cropBottom || 0)))));
                const pad = 4;
                const fit = Math.min((w - pad * 2) / sw, (h - pad * 2) / sh);
                const dw = Math.round(sw * fit);
                const dh = Math.round(sh * fit);
                const dx = Math.round((w - dw) / 2);
                const dy = Math.round((h - dh) / 2);
                ctx.imageSmoothingEnabled = true;
                if (building?.rotation % 2) { ctx.translate(w,0); ctx.scale(-1,1); }
                ctx.drawImage(sheet, sx, sy, sw, sh, dx, dy, dw, dh);
                return;
            }

            if (itemId === "house_small" && images.house_small && images.house_small.complete) {
                ctx.drawImage(images.house_small, 4, 4, w - 8, h - 8);
                return;
            }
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

            this.shopLevel = cityLevel;
            const shopTabs = [
                ["houses","Housing"], ["factories","Industry"], ["commerce","Commercial"], ["community","Utilities"],
                ["civic","Community"], ["schools","Education"], ["decorations","Parks & decorations"], ["land","Roads & landscaping"]
            ].map(([id,label]) => ({id,label}));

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
                    gridEl.scrollTop = 0;
                    const selected = tabsEl.querySelector(".active");
                    selected.focus({preventScroll:true});
                    selected.scrollIntoView({block:"nearest",inline:"nearest"});
                });
            });

            const itemsByTab = {
                houses: [
                    "house_small",
                    "house_medium",
                    "house_townhouse",
                    "house_large",
                    "house_duplex",
                    "house_apartment",
                    "house_tower"
                ],
                factories: [
                    "factory_small",
                    "factory_basic",
                    "factory_mass",
                    "factory_hightech",
                    "factory_nanotech",
                    "factory_powered"
                ],
                commerce: [
                    "shop_supplies",
                    "shop_hardware",
                    "community_market",
                    "shop_furniture",
                    "shop_garden",
                    "shop_donut",
                    "shop_fashion",
                    "shop_fastfood",
                    "shop_appliances",
                    "shop_sports",
                    "shop_toy",
                    "shop_restoration",
                    "shop_country",
                    "shop_dessert",
                    "shop_vu",
                ],
                community: ["service_solar","service_water"],
                schools: ["community_library","education_academy","community_university"],
                civic: [
                    "community_police",
                    "community_fire",
                    "community_hospital",

                    "community_tv",
                    "community_stadium"
                ],
                decorations: [
                    ...(LivingChapters.festivalEarned() ? ["festival_banner"] : []),
                    "nature_tree",
                    "decor_fir",
                    "decor_wildflowers",
                    "decor_garden_beds",
                    "garden_plaza",
                    "decor_playground",
                    "park_tech"
                ]
            };

            const waterToolCardHtml = this.activeShopTab === "land" ? `
                    <button type="button" class="ts-shop-card" data-shop-tool="road">
                        <svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="12" fill="#96c96e"/>
                            <path d="M0 47Q30 52 30 28T64 15" stroke="#eadfce" stroke-width="25" fill="none"/>
                            <path d="M0 47Q30 52 30 28T64 15" stroke="#617382" stroke-width="18" fill="none"/>
                            <path d="M0 47Q30 52 30 28T64 15" stroke="white" stroke-dasharray="5 4" fill="none"/></svg>
                        <span class="coc-shop-card-body"><strong>Roads</strong><br>${ROAD_BUILD_COST} coins per new tile. Tap once or drag to plan.</span>
                        <span class="ts-shop-buy-btn">Draw road</span>
                    </button>
                    <details class="landscape-tools"><summary>Optional scenery · Rivers &amp; ponds</summary>
                    <button type="button" class="ts-shop-card" data-shop-tool="water">
                        <svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="12" fill="#96c96e"/>
                            <path d="M10 64Q5 40 31 34T50 0" stroke="#e6d7ae" stroke-width="36" fill="none"/>
                            <path d="M10 64Q5 40 31 34T50 0" stroke="#288fc1" stroke-width="29" fill="none"/>
                            <path d="M7 48h12m12-14h9m2-18h11" stroke="#bcf2ff" stroke-width="2"/></svg>
                        <span class="coc-shop-card-body"><strong>Rivers &amp; Ponds</strong><br>Landscaping only. For supply, open Utilities.</span>
                        <span class="ts-shop-buy-btn">Paint free</span>
                    </button></details>
                ` : "";

            const rawItems = itemsByTab[this.activeShopTab] || [];
            const issues = CityUI.disconnected();
            const needs = window.CityEngine.services;
            const recommend = issues.length || needs.waterShortage || needs.powerShortage;
            gridEl.innerHTML = waterToolCardHtml + (recommend ?
                '<button class="shop-advice" type="button">! ' + (issues[0]?.text || "Review shortages before expanding") + ' · Utilities →</button>' : "") +
                rawItems.map(entry => {
                if (entry && typeof entry === "object" && entry.header) {
                    return `<div class="shop-section-divider">${entry.header}</div>`;
                }
                const spec = BUILDING_CATALOG[entry];
                if (!spec || spec.legacyOnly) return "";
                const guideGate = Island.housingGate(spec);
                const unlocked = !guideGate && cityLevel >= spec.unlockLevel;
                const canAfford = coins >= spec.cost;
                const isActive = this.selectedTool === spec.toolId && this.getActiveVariantForTool(spec.toolId) === spec.id;
                const quotaInfo = Construction.quota(this, spec, cityLevel);
                const limited = quotaInfo && !quotaInfo.remaining;
                const builtCount = quotaInfo ? quotaInfo.builtCount : this.getPlacedVariantCount(spec.id);
                const maxCount = quotaInfo ? quotaInfo.maxCount : builtCount;
                const quotaChip = `<span class="coc-shop-quota-chip">${BuildingShelf.count(spec.id)?"Owned":"Built"} ${builtCount}${quotaInfo ? "/" + maxCount : ""}</span>`;
                return `
                    <article class="catalog-entry"><button type="button" class="coc-shop-card ts-shop-card ${isActive ? "selected" : ""} ${unlocked ? "" : "locked"}" data-shop-variant="${spec.id}" data-unlock-level="${spec.unlockLevel}" ${!unlocked || limited ? "disabled" : ""}>
                        <div class="ts-shop-thumb-box">
                            <canvas class="ts-shop-thumb" width="56" height="56" data-shop-thumb="${spec.id}"></canvas>
                        </div>
                        <div class="coc-shop-card-body">
                            <div class="ts-shop-title-row">
                                <h3 class="coc-shop-card-title">${spec.name}</h3>
                                <span class="coc-shop-level-pill ${unlocked ? "unlocked" : "locked"}">${guideGate ? "Leena’s project" : unlocked ? `LVL ${spec.unlockLevel}` : `🔒 LVL ${spec.unlockLevel}`}</span>
                            </div>
                            <div class="ts-shop-meta-badges">
                                ${quotaChip}
                                ${ConstructionPermits.label(spec.id) ? `<span class="permit-status">${ConstructionPermits.label(spec.id)}</span>` : ""}
                            </div>
                            <p class="coc-shop-card-effect">${Island.active() && Island.rules.beds[spec.id] ? "Room for "+Island.rules.beds[spec.id]+" · arrives empty" : (spec.subtitle || spec.name)+" · "+Construction.shopEffects(spec).split(" · ")[0]}</p>
                        </div>
                        <div class="ts-shop-cta-col">
                            <span class="ts-shop-buy-btn ${unlocked ? (canAfford ? "" : "insufficient") : "locked"}">
                                ${guideGate ? "After shelter" : limited ? "Limit reached" : unlocked ? (isActive ? "Placing ✓" : !canAfford ? (Island.active()?"Need "+(spec.cost-coins)+" more":"Earn coins") : ConstructionPermits.requires(spec.id) ? "Permit" : "Place") : "Locked"}<br>${spec.cost} coins
                            </span>
                        </div>
                    </button>
                    <details><summary>Details</summary>${Construction.shopEffects(spec)}. Off-road output drops to 25%. Demand stays at 100%.</details></article>
                `;
            }).join("");
            const advice = gridEl.querySelector(".shop-advice");
            if (advice) advice.onclick = () => { this.closeShop(); CityUI.services(); };
            const road = gridEl.querySelector('[data-shop-tool="road"]');
            if (road) road.onclick = () => { this.closeShop(); LivingChapters.roads(); };
            gridEl.querySelectorAll("canvas[data-shop-thumb]").forEach(cv => {
                this.renderShopSpriteThumb(cv, cv.getAttribute("data-shop-thumb"));
            });

            gridEl.querySelectorAll("[data-shop-variant]").forEach(card => {
                card.addEventListener("click", () => {
                    const variantId = card.getAttribute("data-shop-variant");
                    const spec = BUILDING_CATALOG[variantId];
                    if (!spec) return;
                    const curLvl = (window.CityEngine && typeof window.CityEngine.getCityLevel === "function")
                        ? window.CityEngine.getCityLevel()
                        : 1;
                    if (curLvl < spec.unlockLevel) {
                        this.notifyUser(
                            `${spec.name} Locked`,
                            `Unlocks at City Level ${spec.unlockLevel}! Practice Python to earn XP.`,
                            "🔒"
                        );
                        return;
                    }
                    if (!this.canSpendCoins(spec.cost)) {
                        this.closeShop();
                        Academy.fund(spec, () => this.selectCatalogItem(spec.id));
                        return;
                    }
                    this.selectCatalogItem(spec.id);
                });
            });

            gridEl.querySelectorAll("[data-shop-tool=\"water\"]").forEach(card => {
                card.addEventListener("click", () => {
                    this.waterSubMode = "build";
                    this.closeShop();
                    this.setTool("water");
                });
            });
        },

        setupBuildToolbar() {
            const tools = [
                { id: "select", section: "tools", label: "Inspect", unlockLevel: 1, costText: "", svg: '<path d="M5 3l14 9-6.5 1.8L9 20z"/><path d="M13 13l5 5"/>' },
                { id: "roads", section: "tools", label: "Road", unlockLevel: 1, costText: "$10", svg: '<path d="M6 20L9 4"/><path d="M18 20L15 4"/><path d="M12 5v2"/><path d="M12 11v2"/><path d="M12 17v2"/>' },
                { id: "residential", section: "zones", label: "Residential", unlockLevel: 1, costText: "50+", svg: '<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/><path d="M9.5 21v-6h5v6"/>' },
                { id: "commerce", section: "zones", label: "Commercial", unlockLevel: 1, costText: "110+", svg: '<path d="M3 9l1.5-5h15L21 9"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 11.5V20h14v-8.5"/><path d="M9.5 20v-4.5h5V20"/>' },
                { id: "industry", section: "zones", label: "Industrial", unlockLevel: 1, costText: "90+", svg: '<path d="M3 21h18"/><path d="M4 21V10l6 4v-4l6 4V5h4v16"/><path d="M8 17h1"/><path d="M13 17h1"/>' },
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
            if (this.shopOpen && this.shopLevel !== currentLevel) this.renderShopModal();
            this.updateToolbarActiveState();
            this.updateDockSubbar();
        },

        selectCatalogItem(variantId, guided = false) {
            const spec = BUILDING_CATALOG[variantId];
            if (!spec) return;
            if (ConstructionPermits.requires(spec.id)) {
                ConstructionPermits.open(this, spec, guided);
                return;
            }
            this.selectedVariantByTool[spec.toolId] = spec.id;
            if (spec.toolId === "residential") this.selectedResidentialVariant = spec.id;
            if (spec.toolId === "services") this.selectedServiceVariant = spec.id;
            if (spec.toolId === "parks") this.selectedParkVariant = spec.id;
            this.closeShop();
            this.setTool(spec.toolId, guided);
            if (guided) this.recenter();
        },

        setTool(tool, guided = false) {
            CityLife.audit([]);
            RoadPlan.cancel();
            this.cancelGesture();
            Construction.cancel();
            CityLife.previewCoverage(null);
            const wasGuided = this.guidedPlacement;
            this.guidedPlacement = guided;
            if (tool !== "move" && this.movingBuilding) {
                this.movingBuilding = null;
            }
            this.selectedTool = tool;
            if (tool !== "road") this.roadTarget = null;
            this.isRoadDragging = false;
            this.isWaterDragging = false;
            this.placedRoadTilesInDrag.clear();
            this.updateToolbarActiveState();
            this.updateDockSubbar();

            if (tool !== "select") {
                this.dismissInspector();
            }
            if (wasGuided && !guided) window.CityQuestManager?.refresh();

            this.render();
        },

        updateToolbarActiveState() {
            window.CityUI?.navigation();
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

            const roadHudBtn = document.getElementById("hud-road-btn");
            if (roadHudBtn) {
                const isRoad = this.selectedTool === "road";
                roadHudBtn.classList.toggle("active", isRoad);
                roadHudBtn.setAttribute("aria-pressed", String(isRoad));
            }

            const waterHudBtn = document.getElementById("hud-water-btn");
            if (waterHudBtn) {
                const isWater = this.selectedTool === "water";
                waterHudBtn.classList.toggle("active", isWater);
                waterHudBtn.setAttribute("aria-pressed", String(isWater));
            }

            const shopBtn = document.getElementById("hud-shop-btn");
            if (shopBtn) {
                const isBuildingMode = this.selectedTool !== "select" && this.selectedTool !== "move" && this.selectedTool !== "road" && this.selectedTool !== "water";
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
                const labelText = buildActive ? `Tap or drag · ${ROAD_BUILD_COST} coins/tile` : "Remove Road (Free)";
                subbar.innerHTML = `
                    <div class="dock-subbar-pill coc-placing-pill" role="group" aria-label="Road Tool Mode">
                        <span class="coc-placing-text"><strong>${labelText}</strong></span>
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
            } else if (this.selectedTool === "water") {
                const buildActive = this.waterSubMode === "build";
                const removeActive = this.waterSubMode === "remove";
                const labelText = buildActive ? "Paint River / Pond (Free)" : "Remove Water (Free)";
                subbar.innerHTML = `
                    <div class="dock-subbar-pill coc-placing-pill" role="group" aria-label="Water Tool Mode">
                        <span class="coc-placing-text">🌊 Placing: <strong>${labelText}</strong></span>
                        <button type="button" id="subbar-water-build" class="dock-subbar-btn ${buildActive ? "active" : ""}" aria-pressed="${buildActive}">
                            <span>Paint Water</span>
                        </button>
                        <button type="button" id="subbar-water-remove" class="dock-subbar-btn danger ${removeActive ? "active" : ""}" aria-pressed="${removeActive}">
                            <span>Remove</span>
                        </button>
                        <button type="button" id="subbar-cancel-place" class="dock-subbar-btn cancel-move">
                            <span>✕ Cancel</span>
                        </button>
                    </div>
                `;
                subbar.style.display = "flex";

                const buildBtn = document.getElementById("subbar-water-build");
                const removeBtn = document.getElementById("subbar-water-remove");
                const cancelBtn = document.getElementById("subbar-cancel-place");
                if (buildBtn) buildBtn.addEventListener("click", () => this.setWaterSubMode("build"));
                if (removeBtn) removeBtn.addEventListener("click", () => this.setWaterSubMode("remove"));
                if (cancelBtn) cancelBtn.addEventListener("click", () => this.setTool("select"));
            } else if (this.selectedTool === "move" && this.movingBuilding) {
                const name = resolveBuildingSpec(this.movingBuilding.building).name;
                subbar.innerHTML = `
                    <div class="dock-subbar-pill move-banner coc-placing-pill">
                        <span class="move-banner-text">${this.movingBuilding.stored?"Place free":"Move"} · <strong>${name}</strong> · choose open grass</span>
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
                        <span class="coc-placing-text">${spec.icon} <strong>${spec.name}</strong>${this.guidedPlacement ? " · Pick a gold tile" : ""}</span>
                        <span class="subbar-cost-chip ${canAfford ? "" : "insufficient"}">${spec.cost} 🪙</span>
                        <label class="keep-building" ${this.guidedPlacement ? "hidden" : ""}><input type="checkbox" id="keep-building" ${this.keepBuilding ? "checked" : ""}> Keep Building</label>
                        <button type="button" id="subbar-rotate-place" class="dock-subbar-btn" title="Flip building (R)">↔ Flip (R)</button>
                        <button type="button" id="subbar-open-shop-quick" class="dock-subbar-btn" title="Switch item in Shop">Shop</button>
                        <button type="button" id="subbar-cancel-place" class="dock-subbar-btn cancel-move">✕ Cancel</button>
                    </div>
                    <div id="construction-preview" class="construction-preview"></div>
                `;
                subbar.style.display = "flex";
                Construction.refreshPreview(this);
                document.getElementById("keep-building").onchange = event => { this.keepBuilding = event.target.checked; };

                const rotateBtn = document.getElementById("subbar-rotate-place");
                const quickShop = document.getElementById("subbar-open-shop-quick");
                const cancelBtn = document.getElementById("subbar-cancel-place");
                if (rotateBtn) rotateBtn.addEventListener("click", () => this.rotatePreview());
                if (quickShop) {
                    quickShop.addEventListener("click", () => {
                        const tabMap = { residential: "houses", industry: "factories", commerce: "commerce", services: "community", education: "schools", parks: "decorations" };
                        this.openShop(spec.toolId === "services" && !["service_water","service_solar"].includes(spec.id) ? "civic" : tabMap[this.selectedTool] || "houses");
                    });
                }
                if (cancelBtn) cancelBtn.addEventListener("click", () => this.setTool("select"));
            } else {
                subbar.style.display = "none";
                subbar.innerHTML = "";
            }
            CityNotifications.placementChanged(Boolean(CITY_CATEGORIES[this.selectedTool]));
        },

        setRoadSubMode(mode) {
            if (mode !== "build" && mode !== "remove") return;
            RoadPlan.cancel();
            this.roadSubMode = mode;
            this.placedRoadTilesInDrag.clear();
            if (this.selectedTool !== "road") {
                this.setTool("road");
            } else {
                this.updateDockSubbar();
                this.render();
            }
        },

        setWaterSubMode(mode) {
            if (mode !== "build" && mode !== "remove") return;
            this.waterSubMode = mode;
            this.placedRoadTilesInDrag.clear();
            if (this.selectedTool !== "water") {
                this.setTool("water");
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
            CityLife.audit([]);
            if (!this.inspectorEl) return;

            const rate = this.getCityStats().rates.find(entry => entry.x === x && entry.y === y);
            const stats = rate?.stats || this.getBuildingStats(building, x, y, window.CityEngine?.getGoods());
            const goodsProduced = rate?.goodsProduced ?? Math.max(0, stats.goodsDeltaPerTick);
            const spec = stats.spec;

            const category = ["service_water","service_solar"].includes(spec.id) ? "Utilities" : spec.category;
            const roadText = stats.connected ? "Connected • 100%" : "No Road • 25%";
            const roadClass = stats.connected ? "text-emerald" : "text-warning";

            const outputParts = [];
            if(Island.active() && Island.house(building)) outputParts.push(stats.pop+" living here · room for "+(Island.house(building)-stats.pop)+" more");
            else if (stats.pop > 0) outputParts.push(`+${stats.pop} residents`);
            if (!Island.active() && stats.popCapBonus > 0) outputParts.push(`+${stats.popCapBonus} Max residents`);
            if (!Island.active() && stats.coinsPerTick > 0) outputParts.push(`+${stats.coinsPerTick} coins${CityBudget.unit()}`);
            if (goodsProduced > 0) outputParts.push(`+${goodsProduced} goods/10s`);
            if (stats.goodsDeltaPerTick < 0) outputParts.push(`uses ${Math.abs(stats.goodsDeltaPerTick)} goods`);
            if (stats.powerOut > 0) outputParts.push(`+${stats.powerOut} MW`);
            if (stats.waterOut > 0) outputParts.push(`+${stats.waterOut} kL`);
            if (stats.xpBonusPct > 0) outputParts.push(`+${stats.xpBonusPct}% XP ⭐`);
            if (stats.happinessBonus > 0) outputParts.push(`+${stats.happinessBonus}% Happy 😊`);
            if (spec.id === "park_tech") {
                const boost = spec.coinBoostPctByTier[Math.min(spec.coinBoostPctByTier.length - 1, stats.tier - 1)];
                outputParts.push(`+${Math.round(boost * (stats.connected ? 1 : 0.25))}% Nearby 🪙`);
            }
            const outputSummary = outputParts.join(" • ") || spec.shortEffect;
            const request = LivingChapters.issue(this.grid[y]?.[x]);
            const resident = request?.text;
            const project = Projects.unlocked() && Projects.design(building);

            const utilParts = [];
            if (stats.powerDemand > 0) utilParts.push(`-${stats.powerDemand} MW`);
            if (stats.waterDemand > 0) utilParts.push(`-${stats.waterDemand} kL`);
            const utilSummary = utilParts.join(" • ") || "Self-Sustaining";

            const isProductionBuilding = spec.toolId === "industry" || spec.toolId === "commerce";
            const queueKey = this.getBuildingQueueKey(building, x, y);
            const prodSummary = (isProductionBuilding && window.CityEngine && typeof window.CityEngine.getQueueSummaryForBuilding === "function")
                ? window.CityEngine.getQueueSummaryForBuilding(queueKey, spec.id, building.tier || building.level || 1, spec.toolId)
                : null;
            const showCoords = !(window.CityPrefs && window.CityPrefs.showTileCoords === false);
            const headerTitle = spec.name;
            const upgrade = spec.upgradeCosts?.[stats.tier - 1];
            const issue = stats.connected ? null : CityUI.disconnected().find(r => r.site.id === building.id);

            this.inspectorEl.innerHTML = `
                <div class="inspector-card isocity-tile-card">
                    <div class="inspector-header">
                        <div class="inspector-title-row">
                            <canvas width="56" height="56" id="inspector-thumb"></canvas>
                            <div>
                                <h4 class="inspector-title">${headerTitle}</h4>
                                <span class="inspector-subtitle">Tier ${stats.tier} · ${category}</span>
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
                        ${!stats.connected ? `<p>${issue?.text || "Full demand at reduced output."}</p>
                            <button id="inspect-road">Fix access</button>` :
                            request?.run ? `<button id="inspect-request">${request.label}</button>` : ""}
                        <details><summary>Details</summary>
                        <p>${spec.factoryTierLabel || category}${showCoords ? ` · Plot ${x}, ${y}` : ""}</p>
                        <div class="inspector-stat">
                            <span class="inspector-stat-label">Utilities</span>
                            <span class="inspector-stat-val">${utilSummary}</span>
                        </div>
                        ${prodSummary ? `
                        <div class="inspector-stat">
                            <span class="inspector-stat-label">${spec.toolId === "industry" ? "Factory Slots" : "Craft Queue"}</span>
                            <span class="inspector-stat-val ${prodSummary.readyCount > 0 ? "text-emerald" : ""}">${prodSummary.readyCount > 0 ? `${prodSummary.readyCount} Ready ✓` : (prodSummary.activeCount > 0 ? `${prodSummary.activeCount}/${prodSummary.maxSlots} Working` : `Idle (0/${prodSummary.maxSlots})`)}</span>
                        </div>` : ""}
                        ${stats.adjacencyBonusPct > 0 ? `
                        <div class="inspector-stat inspector-synergy-stat">
                            <span class="inspector-stat-label">Adjacency Bonus</span>
                            <span class="inspector-stat-val text-emerald">${stats.adjacencyLabel}</span>
                        </div>` : (spec.toolId === "residential" || spec.toolId === "commerce" ? `
                        <div class="inspector-stat">
                            <span class="inspector-stat-label">Adjacency Tip</span>
                            <span class="inspector-stat-val inspector-muted-tip">${spec.toolId === "residential" ? "+15% 🪙 next to Park" : "+15% 🪙 next to Industry"}</span>
                        </div>` : "")}
                        </details>
                    </div>
                    ${resident ? `<p class="resident-request">${resident}</p>` : ""}
                    <div class="inspector-actions" style="flex-wrap: wrap;">
                        ${project ? `<button id="inspect-project">${project.title}${building.project ? " · Finished" : " →"}</button>` : ""}
                        ${upgrade ? `<button id="inspect-upgrade">Upgrade · ${upgrade} coins</button>` : ""}
                        ${isProductionBuilding ? `
                        <button type="button" id="inspector-production-btn" class="inspector-action-btn produce">
                            <span>${spec.toolId === "industry" ? "Open production" : "Open crafting"}</span>
                        </button>` : ""}
                        <button type="button" id="inspector-rotate-btn" class="inspector-action-btn rotate" title="Flip building (R)">
                            <span>↔ Flip</span>
                        </button>
                        <button type="button" id="inspector-move-btn" class="inspector-action-btn move">
                            <span>Move Building</span>
                        </button>
                        <button type="button" id="inspector-store-btn" class="inspector-action-btn">Store</button>
                        ${BuildingShelf.scenery(building)?'<button type="button" id="inspector-remove-btn" class="inspector-action-btn remove">Remove decoration</button>':""}
                    </div>
                </div>
            `;

            this.inspectorEl.style.display = "block";
            this.inspectorEl.scrollTop = 0;
            CityUI.expand(false);

            if (project) document.getElementById("inspect-project").onclick = () => Projects.preview(this.grid[y][x]);
            this.renderShopSpriteThumb(document.getElementById("inspector-thumb"),spec.id,building);
            const panel = this.inspectorEl.getBoundingClientRect();
            const pos = gridToScreen(x,y);
            const cx = this.camera.x + (pos.screenX+32)*this.camera.zoom;
            const cy = this.camera.y + (pos.screenY+19)*this.camera.zoom;
            if (cx > panel.left-30*this.camera.zoom && cy > panel.top-15*this.camera.zoom) {
                if (panel.left > 280) this.camera.x += panel.left-40*this.camera.zoom-cx;
                else this.camera.y += Math.max(100,panel.top-22*this.camera.zoom)-cy;
                this.requestRender();
            }
            document.getElementById("inspect-request")?.addEventListener("click", () => {
                this.dismissInspector();
                request.run();
            });
            document.getElementById("inspect-road")?.addEventListener("click", () => CityUI.focusSite({x,y,tile:this.grid[y][x]}, "road"));
            document.getElementById("inspect-upgrade")?.addEventListener("click", () => {
                this.dismissInspector();
                window.startBuildingUpgradeCheck(x,y,building,upgrade,stats.tier+1);
            });
            const prodBtn = document.getElementById("inspector-production-btn");
            if (prodBtn) {
                prodBtn.addEventListener("click", () => {
                    if (window.CityEngine && typeof window.CityEngine.openProductionPanel === "function") {
                        window.CityEngine.openProductionPanel(building, x, y);
                    }
                });
            }

            const closeBtn = document.getElementById("inspector-close-btn");
            if (closeBtn) {
                closeBtn.addEventListener("click", () => {
                    this.dismissInspector();
                    this.canvas.focus({preventScroll:true});
                    this.render();
                });
            }

            const rotateBtn = document.getElementById("inspector-rotate-btn");
            if (rotateBtn) {
                rotateBtn.addEventListener("click", () => {
                    this.rotateBuildingAt(x, y);
                    document.getElementById("inspector-rotate-btn")?.focus({preventScroll:true});
                });
            }

            const moveBtn = document.getElementById("inspector-move-btn");
            if (moveBtn) {
                moveBtn.addEventListener("click", () => {
                    this.startMoveBuilding(building, x, y);
                });
            }

            document.getElementById("inspector-store-btn").onclick=()=>{
                const t=this.grid[y]?.[x];
                if(t?.building===building)BuildingShelf.ask(t);
            };
            const removeBtn = document.getElementById("inspector-remove-btn");
            if (removeBtn) {
                removeBtn.addEventListener("click", () => {
                    if (this.grid[y]?.[x]?.building===building && window.confirm("Remove " + spec.name + "? Construction costs will not be refunded.")) this.removeBuildingAt(x, y);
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

        showWaterInspector(x, y) {
            if (!this.inspectorEl || !this.isValidTile(x, y)) return;
            const isOuterOcean = x === 0;
            this.inspectorEl.innerHTML = `
                <div class="inspector-card isocity-tile-card">
                    <div class="inspector-header">
                        <div class="inspector-title-row">
                            <span class="inspector-icon">🌊</span>
                            <div>
                                <h4 class="inspector-title">Tile (${x}, ${y})</h4>
                                <span class="inspector-subtitle">${isOuterOcean ? "Outer Ocean Coastline" : "River / Pond Water"}</span>
                            </div>
                        </div>
                        <button type="button" class="inspector-close-btn" id="inspector-close-btn" aria-label="Close">✕</button>
                    </div>
                    <div class="inspector-body">
                        <div class="inspector-stat">
                            <span class="inspector-stat-label">Terrain</span>
                            <span class="inspector-stat-val inspector-zone-badge zone-commerce">Waterfront</span>
                        </div>
                        <div class="inspector-stat">
                            <span class="inspector-stat-label">Status</span>
                            <span class="inspector-stat-val">${isOuterOcean ? "Protected Ocean Border" : "Custom River / Pond"}</span>
                        </div>
                    </div>
                    <div class="inspector-actions" style="flex-wrap: wrap;">
                        <button type="button" id="inspector-paint-water-btn" class="inspector-action-btn move" style="background: linear-gradient(180deg, #38bdf8 0%, #0ea5e9 55%, #0284c7 100%); border-color: #bae6fd; box-shadow: 0 3px 0 #075985;">
                            <span>🌊 Paint Water</span>
                        </button>
                        ${!isOuterOcean ? `
                        <button type="button" id="inspector-remove-water-btn" class="inspector-action-btn remove"
                            style="flex: 1; height: 36px; padding: 0 10px; border: 1.5px solid #fecaca; border-radius: 11px; background: linear-gradient(180deg, #f87171 0%, #ef4444 52%, #dc2626 100%); color: #ffffff; font-family: inherit; font-size: 0.78rem; font-weight: 900; text-shadow: 0 1px 1px rgba(0, 0, 0, 0.22); cursor: pointer; box-shadow: 0 3px 0 #991b1b; white-space: nowrap;">
                            <span>Remove</span>
                        </button>` : ""}
                    </div>
                </div>
            `;
            this.inspectorEl.style.display = "block";

            const closeBtn = document.getElementById("inspector-close-btn");
            if (closeBtn) closeBtn.addEventListener("click", () => this.dismissInspector());

            const paintBtn = document.getElementById("inspector-paint-water-btn");
            if (paintBtn) {
                paintBtn.addEventListener("click", () => {
                    this.waterSubMode = "build";
                    this.setTool("water");
                });
            }

            const removeBtn = document.getElementById("inspector-remove-water-btn");
            if (removeBtn) {
                removeBtn.addEventListener("click", () => {
                    if (this.clearCustomWaterTileAt(x, y)) {
                        if (window.AudioManager) window.AudioManager.playSound("click");
                        this.dismissInspector();
                        this.notifyCityChanged();
                    }
                });
            }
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

        drawSky(ctx,width,height) {
            const ocean=ctx.createLinearGradient(0,0,width,height);
            ocean.addColorStop(0,"#167bab");
            ocean.addColorStop(1,"#39b5c8");
            ctx.fillStyle=ocean;
            ctx.fillRect(0,0,width,height);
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

            // Apply camera transform
            ctx.save();
            ctx.translate(this.camera.x, this.camera.y);
            ctx.scale(this.camera.zoom, this.camera.zoom);

            // 0. Soft island drop shadow & sculpted isometric island base skirt
            // Cache only the stationary ground at display resolution. Water and actors stay live.
            const key = [width,height,this.dpr,this.camera.x,this.camera.y,this.camera.zoom,
                this.selectedTool,this.guidedPlacement].join();
            if (key !== this.groundKey || this.groundGrid !== this.grid) {
                const layer = this.groundLayer ||= document.createElement("canvas");
                layer.width = this.canvas.width;
                layer.height = this.canvas.height;
                const ground = layer.getContext("2d");
                ground.scale(this.dpr,this.dpr);
                this.drawSky(ground,width,height);
                ground.setTransform(ctx.getTransform());
                this.objectKey=null;
                this.drawCoast(ground);
                this.waterTiles = this.drawTerrainTiles(ground);
                this.drawRoads(ground);
                this.groundGrid = this.grid;
                this.groundKey = key;
            }
            ctx.save();
            ctx.resetTransform();
            ctx.drawImage(this.groundLayer,0,0);
            ctx.restore();

            if (this.waterTiles.length) this.drawWaterPond(ctx,this.waterTiles);

            // 3. Selection highlight underneath buildings (#60a5fa)
            if(Island.active() && Island.data().firstOrder) this.drawSchoolStop(ctx);
            this.drawTileSelectionHighlight(ctx);
            CityLife.overlay(ctx, gridToScreen, TILE_WIDTH, TILE_HEIGHT);

            // 4. Depth-sorted IsoCity sprite buildings & trees
            this.drawObjectsAndBuildings(ctx);
            if (this.selectedTool === "select") CityLife.labels(ctx,this.painted,this.selectedBuilding);

            // 5. Hover, placement & move previews
            this.drawHighlightsAndPreview(ctx);
            RoadPlan.draw(ctx,gridToScreen,traceTileDiamond);

            // 5.5 Rising smoke puffs on smokestack & chimney buildings
            if (CityLife.enabled()) this.drawSmokeParticles(ctx);

            // 6. Floating economy popups (+Coins / +Goods)
            if (CityLife.enabled()) this.drawFloatingPopups(ctx);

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
                    if (tile.type === "water") color = "#0ea5e9";
                    else if (tile.type === "beach") color = "#ead4a3";
                    else if (tile.type === "road") color = "#64748b";
                    else if (tile.type === "tree") color = tile.decorVariant === "decor_wildflowers" ? "#eab308" : "#15803d";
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
            if (!CityLife.enabled() || window.CityPrefs?.floatingPopups === false) return;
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
            this.startAmbientLoop();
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
        // Ambient Animations: Chimney Smoke (6 Smokestack Buildings) & Feed Mill Blades
        // --------------------------------------------------------------------
        getChimneyTipsForTile(tile, x, y) {
            const b = tile && tile.building;
            if (!b) return [];
            let vid = b.variantId || b.type;
            if (vid === "industry_foundry" && (b.tier || b.level || 1) >= 2) {
                vid = "industry_t2";
            }
            const offsets = CHIMNEY_SMOKE_OFFSETS[vid];
            if (!offsets || offsets.length === 0) return [];

            const spec = ISOCITY_MAIN_SPRITES[vid];
            const { screenX, screenY } = gridToScreen(x, y);
            const layout = getIsoSpriteLayout(spec, screenX, screenY);
            if (!layout) return [];

            const rot = ((Number(b.rotation) || 0) % 4 + 4) % 4;
            const isFlipped = rot === 1 || rot === 3;
            return offsets.map(o => {
                const nx = isFlipped ? (1 - o.fx) : o.fx;
                return {
                    emitX: layout.drawX + layout.destWidth * nx,
                    emitY: layout.drawY + layout.destHeight * o.fy,
                    scale: o.scale || 0.8,
                    warm: Boolean(o.warm)
                };
            });
        },

        hasAmbientAnimatedBuildings() {
            if (!Array.isArray(this.grid) || this.grid.length === 0) return false;
            for (let y = 0; y < this.gridSize; y++) {
                if (!this.grid[y]) continue;
                for (let x = 0; x < this.gridSize; x++) {
                    const b = this.grid[y][x] && this.grid[y][x].building;
                    if (!b) continue;
                    const vid = b.variantId || b.type;
                    if (vid === "factory_feed_mill" || CHIMNEY_SMOKE_OFFSETS[vid]) {
                        return true;
                    }
                }
            }
            return false;
        },

        hasAnimatedWater() {
            if (!Array.isArray(this.grid) || this.grid.length === 0) return false;
            for (let y = 0; y < this.gridSize; y++) {
                if (!this.grid[y]) continue;
                for (let x = 0; x < this.gridSize; x++) {
                    if (this.grid[y][x] && this.grid[y][x].type === "water") {
                        return true;
                    }
                }
            }
            return false;
        },

        startAmbientLoop() {
            if (!CityLife.enabled() || this.ambientAnimFrameId !== null || document.hidden) return;
            const reduced = matchMedia("(prefers-reduced-motion: reduce)");
            if (reduced.matches) return;
            this.lastAmbientTime = performance.now();
            const tick = (now) => {
                if (!CityLife.enabled() || document.hidden || reduced.matches || !this.canvas?.isConnected) {
                    this.ambientAnimFrameId = null;
                    return;
                }
                const delta = now - this.lastAmbientTime;
                if (delta >= (CityLife.getMode() === "low" ? 95 : 38)) {
                    const dt = Math.min(.075, delta / 1000);
                    this.lastAmbientTime = now;
                    this.updateAmbientAnimations(CityLife.getMode() === "low" ? dt * .4 : dt, now);
                    CityLife.update(dt, this);
                    this.render();
                }
                this.ambientAnimFrameId = requestAnimationFrame(tick);
            };
            this.ambientAnimFrameId = requestAnimationFrame(tick);
        },

        updateAmbientAnimations(dt, now = Date.now()) {
            // Relaxed continuous rotation for Feed Mill sails & gentle ocean shoreline surf
            this.windmillAngle = ((this.windmillAngle || 0) + dt * 0.78) % (Math.PI * 2);
            this.waterWavePhase = ((this.waterWavePhase || 0) + dt * 1.45) % (Math.PI * 2);

            if (this.buildFlash && (this.buildFlash.life -= dt) <= 0) this.buildFlash = null;
            // Advance & fade existing smoke puffs
            for (let i = this.smokeParticles.length - 1; i >= 0; i--) {
                const p = this.smokeParticles[i];
                p.age += dt;
                if (p.age >= p.life) {
                    this.smokeParticles.splice(i, 1);
                    continue;
                }
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                p.r += p.grow * dt;
            }

            // Spawn fresh rising puffs strictly at calibrated smokestack/chimney tips
            if (Array.isArray(this.grid) && (!this.lastSmokeSpawnTime || (now - this.lastSmokeSpawnTime) >= 420)) {
                this.lastSmokeSpawnTime = now;
                for (let y = 0; y < this.gridSize; y++) {
                    if (!this.grid[y]) continue;
                    for (let x = 0; x < this.gridSize; x++) {
                        const tile = this.grid[y][x];
                        if (!tile || !tile.building) continue;
                        const tips = this.getChimneyTipsForTile(tile, x, y);
                        for (let t = 0; t < tips.length; t++) {
                            if (this.smokeParticles.length >= 36) break;
                            const tip = tips[t];
                            const jitterX = (Math.random() - 0.5) * 1.4;
                            this.smokeParticles.push({
                                x: tip.emitX + jitterX,
                                y: tip.emitY,
                                vx: 4.2 + Math.random() * 2.8,
                                vy: -(9.5 + Math.random() * 4.5),
                                r: 1.5 * tip.scale,
                                grow: 2.3 * tip.scale,
                                age: 0,
                                life: 2.0 + Math.random() * 0.55,
                                alpha: 0.36,
                                warm: tip.warm
                            });
                        }
                    }
                }
            }
        },

        drawSmokeParticles(ctx) {
            if (!this.smokeParticles || this.smokeParticles.length === 0) return;
            ctx.save();
            for (let i = 0; i < this.smokeParticles.length; i++) {
                const p = this.smokeParticles[i];
                const t = Math.max(0, Math.min(1, p.age / p.life));
                const fade = (t < 0.15 ? (t / 0.15) : (1 - (t - 0.15) / 0.85));
                const a = Math.max(0, p.alpha * fade * (1 - 0.25 * t));
                if (a <= 0.01) continue;
                ctx.fillStyle = p.warm
                    ? `rgba(255, 245, 238, ${a.toFixed(3)})`
                    : `rgba(236, 242, 248, ${a.toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        },

        drawFeedMillBlades(ctx, screenX, screenY, tx, ty, rot = 0, isPreview = false) {
            const towerSpec = ISOCITY_MAIN_SPRITES.feed_mill_tower;
            const layout = getIsoSpriteLayout(towerSpec, screenX, screenY);
            if (!layout) return;

            const isFlipped = (rot === 1 || rot === 3);
            const hubFx = isFlipped ? (1 - 0.391) : 0.391;
            const hubFy = 0.297;
            const hubX = layout.drawX + layout.destWidth * hubFx;
            const hubY = layout.drawY + layout.destHeight * hubFy;

            // Basis vectors matching isometric sail plane angle from sprites_farm (c4, r2)
            const s = layout.destWidth / 409;
            const flipSign = isFlipped ? -1 : 1;
            const e1x = flipSign * 67 * s;
            const e1y = -59 * s;
            const e2x = flipSign * 63 * s;
            const e2y = 107 * s;

            const phaseOffset = ((tx * 1.1 + ty * 0.7) % (Math.PI * 2));
            const baseTheta = isPreview ? 0.35 : ((this.windmillAngle || 0) + phaseOffset);

            ctx.save();
            for (let i = 0; i < 4; i++) {
                const ang = baseTheta + i * (Math.PI / 2);
                const cA = Math.cos(ang);
                const sA = Math.sin(ang);
                const tipX = cA * e1x + sA * e2x;
                const tipY = cA * e1y + sA * e2y;

                // Perpendicular lattice width vector inside blade plane
                const cP = Math.cos(ang + Math.PI / 2);
                const sP = Math.sin(ang + Math.PI / 2);
                const wX = (cP * e1x + sP * e2x) * 0.145;
                const wY = (cP * e1y + sP * e2y) * 0.145;

                const s0 = 0.24;
                const s1 = 0.96;
                const pA = { x: hubX + tipX * s0, y: hubY + tipY * s0 };
                const pB = { x: hubX + tipX * s1, y: hubY + tipY * s1 };
                const pC = { x: pB.x + wX, y: pB.y + wY };
                const pD = { x: pA.x + wX, y: pA.y + wY };

                // Warm linen canvas lattice sail panel
                ctx.fillStyle = "rgba(248, 240, 222, 0.88)";
                ctx.beginPath();
                ctx.moveTo(pA.x, pA.y);
                ctx.lineTo(pB.x, pB.y);
                ctx.lineTo(pC.x, pC.y);
                ctx.lineTo(pD.x, pD.y);
                ctx.closePath();
                ctx.fill();

                // Lattice wood cross-ribs
                ctx.strokeStyle = "#7c4a26";
                ctx.lineWidth = Math.max(0.7, 3.2 * s);
                ctx.stroke();

                ctx.beginPath();
                for (let step = 1; step <= 4; step++) {
                    const u = s0 + (s1 - s0) * (step / 5);
                    const rx0 = hubX + tipX * u;
                    const ry0 = hubY + tipY * u;
                    ctx.moveTo(rx0, ry0);
                    ctx.lineTo(rx0 + wX, ry0 + wY);
                }
                // Center lengthwise lattice bar
                ctx.moveTo(pA.x + wX * 0.5, pA.y + wY * 0.5);
                ctx.lineTo(pB.x + wX * 0.5, pB.y + wY * 0.5);
                ctx.lineWidth = Math.max(0.55, 2.2 * s);
                ctx.stroke();

                // Main heavy wooden sail spar from hub center to tip
                ctx.strokeStyle = "#4e2d16";
                ctx.lineWidth = Math.max(1.1, 5.2 * s);
                ctx.beginPath();
                ctx.moveTo(hubX, hubY);
                ctx.lineTo(hubX + tipX, hubY + tipY);
                ctx.stroke();
            }

            // Wooden & iron windmill axle hub cap
            const hubR = Math.max(1.8, 8.5 * s);
            ctx.fillStyle = "#4e2d16";
            ctx.beginPath();
            ctx.arc(hubX, hubY, hubR, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#b45309";
            ctx.beginPath();
            ctx.arc(hubX, hubY, hubR * 0.52, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        },

        // --------------------------------------------------------------------
        // Expand the four coastlines outward only. Playable terrain draws over the inner edge.
        drawCoast(ctx) {
            const a=this.gridSize*TILE_WIDTH/2,b=this.gridSize*TILE_HEIGHT/2;
            const corners=[[0,-1],[1,0],[0,1],[-1,0]];
            ctx.save();
            ctx.translate(TILE_WIDTH/2,b);
            ctx.scale(1,b/a);
            const angle=Math.PI/4;
            for(let i=0;i<96;i++){
                const x=Math.sin(i*17.4)*a*1.8,y=Math.cos(i*78.1)*a*1.8;
                ctx.fillStyle="#acefeb60";
                ctx.fillRect(x,y,9+i%7*3,2);
            }
            for(const [pad,color] of [[155,"#249fbf"],[98,"#3ac2cb"],[55,"#66dcd4"],[32,"#b5f5df"],[26,"#ffedbb"],[8,"#a2cf71"]]){
                ctx.beginPath();
                for(let j=0;j<4;j++){
                    const [x,y]=corners[j],[u,v]=corners[(j+1)%4];
                    for(let k=0;k<64;k++){
                        const t=k/64,w=k+64*j;
                        // The protected x=0 water strip already supplies this side’s shallows.
                        const inlet=j===3&&pad<55?Math.min(1,k/4,(64-k)/4)*92:0;
                        const radius=a+pad-inlet+(1+.018*pad)*(10+6*Math.sin(.42*w)+4*Math.sin(.91*w));
                        ctx.lineTo((x+(u-x)*t)*radius,(y+(v-y)*t)*radius);
                    }
                }
                ctx.closePath();ctx.fillStyle=color;ctx.fill();
                if(pad===55){ctx.setLineDash([18,29,6,16]);ctx.strokeStyle="#e1fffab3";ctx.lineWidth=3;ctx.stroke();}
            }
            for(let j=0;j<4;j++){
                ctx.rotate(2*angle);
                for(const t of [.21+.06*j,.78]){
                    const x=t*(a+69),y=(t-1)*(a+69);
                    for(const [dx,dy,r] of [[0,0,10],[14,6,6],[-9,13,4]]){
                        ctx.beginPath();ctx.ellipse(x+dx,y+dy,r,r*.8,0,0,Math.PI*2);
                        ctx.fillStyle="#577782";ctx.fill();ctx.fillStyle="#9fb2a3";ctx.fillRect(x+dx-r*.6,y+dy-r*.6,r,3);
                    }
                }
            }
            ctx.restore();
        },

        drawGrassDetails(ctx, x, y, screenX, screenY) {
            const h = tileHash(x * 7 + 13, y * 11 + 29);
            const h2 = tileHash(x * 17 + 5, y * 23 + 41);

            if (h < .088) {
                const pt = tileUV(screenX,screenY,.45,.6);
                for (let i=0; i<4; i++) {
                    const px=pt.x+Math.sin(h2*10+i)*6, py=pt.y+Math.cos(i*2)*3;
                    ctx.fillStyle = "#508b3970";
                    ctx.fillRect(px,py,1,2);
                    ctx.fillStyle = i%2 ? "#fff3aec4" : "#fffceaab";
                    ctx.beginPath();
                    ctx.arc(px,py,.85,0,2*Math.PI);
                    ctx.fill();
                }
            } else if (h < 0.23) {
                const pt = tileUV(screenX, screenY, 0.30 + h2 * 0.40, 0.30 + (1 - h2) * 0.40);
                ctx.fillStyle = (x + y) % 2 === 0 ? "rgba(152, 228, 118, 0.14)" : "rgba(44, 114, 34, 0.09)";
                ctx.beginPath();
                ctx.ellipse(pt.x, pt.y, 7 + h2 * 3.5, 3.6 + h2 * 1.8, 0, 0, Math.PI * 2);
                ctx.fill();
            }

            if (h > 0.68 && !this.hasWater(x - 1, y) && !this.hasWater(x, y - 1)) {
                const u = 0.24 + h2 * 0.52;
                const v = 0.24 + ((h * 13) % 1) * 0.52;
                const bPt = tileUV(screenX, screenY, u, v);
                ctx.save();
                ctx.strokeStyle = "rgba(42, 108, 36, 0.22)";
                ctx.lineWidth = 0.9;
                ctx.lineCap = "round";
                ctx.beginPath();
                ctx.moveTo(bPt.x - 1.4, bPt.y);
                ctx.lineTo(bPt.x - 2.6, bPt.y - 2.6);
                ctx.moveTo(bPt.x, bPt.y);
                ctx.lineTo(bPt.x + 0.1, bPt.y - 3.5);
                ctx.moveTo(bPt.x + 1.5, bPt.y);
                ctx.lineTo(bPt.x + 2.7, bPt.y - 2.4);
                ctx.stroke();
                ctx.restore();
            }
        },

        crossShore(ctx,x,y,u0,v0,u1,v1){
            // Project onto the normal to keep adjacent diamond gradients continuous.
            const p=tileUV(x,y,u0,v0), q=tileUV(x,y,u1,v1);
            const nx=(u0===u1?-1:1)*TILE_HEIGHT, ny=TILE_WIDTH;
            const d=((q.x-p.x)*nx+(q.y-p.y)*ny)/(nx*nx+ny*ny);
            return ctx.createLinearGradient(p.x,p.y,p.x+d*nx,p.y+d*ny);
        },

        drawBeachTile(ctx, x, y, screenX, screenY, grassTone) {
            const sandGrad = this.crossShore(ctx,screenX,screenY,0,.5,1,.5);
            sandGrad.addColorStop(0, BEACH_COLORS.wet);
            sandGrad.addColorStop(0.28, BEACH_COLORS.fill);
            sandGrad.addColorStop(0.72, BEACH_COLORS.highlight);
            sandGrad.addColorStop(1, BEACH_COLORS.fill);

            // Fill and seal subpixel seam with the exact same gradient so adjacent beach tiles show ZERO grid outlines
            traceTileDiamond(ctx, screenX, screenY);
            ctx.fillStyle = sandGrad;
            ctx.fill();
            ctx.strokeStyle = sandGrad;
            ctx.lineWidth = 1.05;
            ctx.stroke();

            ctx.save();
            traceTileDiamond(ctx, screenX, screenY);
            ctx.clip();

            // Smooth feathered grass-to-sand blend along landward neighbors (no jagged stair-step seams)
            const isLand = (nx, ny) => this.isValidTile(nx, ny) && !this.hasWater(nx, ny) && !this.hasSandBase(nx, ny);
            const blendEdge = (nx, ny, u0, v0, u1, v1, gStartU, gStartV, gEndU, gEndV) => {
                const edgeGrass = this.isValidTile(nx, ny) ? getGrassToneForTile(nx, ny) : grassTone;
                const grad = this.crossShore(ctx,screenX,screenY,gStartU,gStartV,gEndU,gEndV);
                grad.addColorStop(0, edgeGrass);
                grad.addColorStop(0.45, "rgba(92, 179, 74, 0.58)");
                grad.addColorStop(1, "rgba(92, 179, 74, 0)");
                fillTileRect(ctx, screenX, screenY, u0, v0, u1, v1, grad);
            };

            if (isLand(x - 1, y)) blendEdge(x - 1, y, 0, 0, 0.46, 1, 0, 0.5, 0.46, 0.5);
            if (isLand(x, y - 1)) blendEdge(x, y - 1, 0, 0, 1, 0.46, 0.5, 0, 0.5, 0.46);
            if (isLand(x + 1, y)) blendEdge(x + 1, y, 0.52, 0, 1, 1, 1, 0.5, 0.52, 0.5);
            if (isLand(x, y + 1)) blendEdge(x, y + 1, 0, 0.52, 1, 1, 0.5, 1, 0.5, 0.52);

            // Subtle warm sand grain texture speckles
            for (let i = 0; i < 4; i++) {
                const sh = tileHash(x * 19 + i * 7, y * 29 + i * 11);
                const sh2 = tileHash(x * 31 + i * 3, y * 13 + i * 17);
                const pt = tileUV(screenX, screenY, 0.22 + sh * 0.46, 0.20 + sh2 * 0.60);
                ctx.fillStyle = i % 2 === 0 ? "rgba(176, 138, 82, 0.18)" : "rgba(255, 250, 232, 0.24)";
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, 1.05, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.restore();
        },

        drawTerrainTiles(ctx) {
            const isPlacementMode = this.selectedTool === "road" || this.selectedTool === "water" || this.selectedTool === "move" || Boolean(CITY_CATEGORIES[this.selectedTool]);
            const waterTiles = [];

            for (let y = 0; y < this.gridSize; y++) {
                for (let x = 0; x < this.gridSize; x++) {
                    const tile = this.grid[y][x];
                    const { screenX, screenY } = gridToScreen(x, y);

                    if (tile.type === "water") {
                        waterTiles.push({ tile, x, y, screenX, screenY });
                        continue;
                    }

                    const grassTone = getGrassToneForTile(x, y);
                    if (tile.type === "beach" || (tile.type === "road" && tile.baseTerrain === "beach")) {
                        this.drawBeachTile(ctx, x, y, screenX, screenY, grassTone);
                        if (isPlacementMode && tile.type === "beach" && !tile.building && (this.selectedTool === "road" || this.selectedTool === "water")) {
                            traceTileDiamond(ctx, screenX, screenY);
                            ctx.strokeStyle = GRASS_GRID_STROKE;
                            ctx.lineWidth = 0.85;
                            ctx.stroke();
                        }
                        continue;
                    }

                    traceTileDiamond(ctx, screenX, screenY);
                    ctx.fillStyle = grassTone;
                    ctx.fill();

                    // Hide grid overlay during normal view; reveal soft placement grid ONLY in build/move/road mode
                    if (isPlacementMode && tile.type === "grass" && !tile.building) {
                        ctx.strokeStyle = GRASS_GRID_STROKE;
                        ctx.lineWidth = 0.85;
                        ctx.stroke();
                    } else {
                        // Seal subpixel tile seam cleanly with matching per-tile grass tone
                        ctx.strokeStyle = grassTone;
                        ctx.lineWidth = 0.75;
                        ctx.stroke();
                    }

                    if (tile.type === "grass" && !tile.building) {
                        this.drawGrassDetails(ctx, x, y, screenX, screenY);

                    }
                }
            }

            return waterTiles;
        },

        // Seamless Ocean Waterfront & Connected River/Pond Rendering (zero interior grid seams)
        drawWaterPond(ctx, waterTiles) {
            const waterImage = images.water;
            const hasTex = Boolean(waterImage && waterImage.complete && (waterImage.naturalWidth > 0 || waterImage.width > 0));
            const w = TILE_WIDTH;
            const h = TILE_HEIGHT;
            const wavePhase = this.waterWavePhase || 0;

            // Clip ocean/pond fills to map perimeter so blending never spills outside island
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
                const wN = this.hasWater(x - 1, y);
                const wE = this.hasWater(x, y - 1);
                const wS = this.hasWater(x + 1, y);
                const wW = this.hasWater(x, y + 1);
                const adjCount = (wN ? 1 : 0) + (wE ? 1 : 0) + (wS ? 1 : 0) + (wW ? 1 : 0);

                // 1. Continuous water fill: outer ocean column x=0 fades deep->turquoise toward shore; inland rivers/ponds share one unified smooth color field
                if (x === 0) {
                    const oceanGrad = this.crossShore(ctx,screenX,screenY,0,.5,1,.5);
                    oceanGrad.addColorStop(0, "#62d9d2");
                    oceanGrad.addColorStop(0.55, "#72dfd3");
                    oceanGrad.addColorStop(1, this.hasWater(1, y) ? "#1994ca" : "#b5f5df");
                    traceTileDiamond(ctx, screenX, screenY);
                    ctx.fillStyle = oceanGrad;
                    ctx.fill();
                    ctx.strokeStyle = oceanGrad;
                    ctx.lineWidth = 1.25;
                    ctx.stroke();
                } else {
                    const riverColor = "#1994ca";
                    traceTileDiamond(ctx, screenX, screenY);
                    ctx.fillStyle = riverColor;
                    ctx.fill();
                    // Identical stroke color seals HTML5 subpixel diamond seam cleanly with zero visible grid lines
                    ctx.strokeStyle = riverColor;
                    ctx.lineWidth = 1.35;
                    ctx.stroke();
                }

                // 2. Subtle crisp water surface texture & gentle animated ripple arc inside tile centers
                if (hasTex) {
                    const imgW = waterImage.naturalWidth || waterImage.width;
                    const imgH = waterImage.naturalHeight || waterImage.height;
                    const seedX = ((x * 7919 + y * 6271) % 1000) / 1000;
                    const seedY = ((x * 4177 + y * 9311) % 1000) / 1000;
                    const cropScale = 0.35;
                    const cropW = imgW * cropScale;
                    const cropH = imgH * cropScale;
                    const srcX = seedX * (imgW - cropW);
                    const srcY = seedY * (imgH - cropH);
                    const aspectRatio = cropH / cropW;

                    ctx.save();
                    traceTileDiamond(ctx, screenX, screenY);
                    ctx.clip();
                    const destW = w * (adjCount >= 2 ? 1.18 : 1.12);
                    const destH = destW * aspectRatio;
                    ctx.globalAlpha = 0.14;
                    ctx.drawImage(waterImage, srcX, srcY, cropW, cropH, screenX + w / 2 - destW / 2, screenY + h / 2 - destH / 2, destW, destH);
                    ctx.restore();
                }

                if (this.camera.zoom >= 0.45) {
                    const rippleHash = tileHash(x * 13 + 7, y * 19 + 3);
                    if (rippleHash > 0.32) {
                        const sway = Math.sin(wavePhase + x * 0.7 + y * 0.55) * 1.3;
                        const rc = tileUV(screenX, screenY, 0.36 + (rippleHash - 0.32) * 0.35, 0.42 + (tileHash(x, y) - 0.5) * 0.25);
                        ctx.strokeStyle = "rgba(224, 249, 255, 0.32)";
                        ctx.lineWidth = 0.95;
                        ctx.lineCap = "round";
                        ctx.beginPath();
                        ctx.moveTo(rc.x - 4.5 + sway, rc.y);
                        ctx.quadraticCurveTo(rc.x + sway, rc.y - 1.5, rc.x + 4.5 + sway, rc.y + 0.3);
                        ctx.stroke();
                    }
                }
            });

            // 3. Shoreline Edges ONLY Along Water-Meets-Sand or Water-Meets-Grass (never between connected water tiles!)
            if (this.camera.zoom >= 0.25) {
                waterTiles.forEach(item => {
                    const { x, y, screenX, screenY } = item;
                    const landN = this.isValidTile(x - 1, y) && !this.hasWater(x - 1, y);
                    const landE = this.isValidTile(x, y - 1) && !this.hasWater(x, y - 1);
                    const landS = this.isValidTile(x + 1, y) && !this.hasWater(x + 1, y);
                    const landW = this.isValidTile(x, y + 1) && !this.hasWater(x, y + 1);

                    const drawShoreRim = (nx, ny, u0, v0, u1, v1, su0, sv0, su1, sv1, foamInU, foamInV, ph0, ph1) => {
                        const neighborIsBeach = this.hasSandBase(nx, ny);
                        const sA = tileUV(screenX, screenY, (su0 + su1) * 0.5, (sv0 + sv1) * 0.5);

                        if (neighborIsBeach) {
                            // Coastal beach edge: wet sand blend + continuous gentle animated surf curve
                            const depth = 0.08;
                            const w0 = Math.sin(wavePhase + ph0) * 0.015;
                            const w1 = Math.sin(wavePhase + ph1) * 0.015;
                            const wMid = Math.sin(wavePhase + (ph0 + ph1) * 0.5) * 0.015;
                            const sB = tileUV(screenX, screenY, (su0 + su1) * 0.5 + foamInU * (depth + 0.08), (sv0 + sv1) * 0.5 + foamInV * (depth + 0.08));
                            const foamGrad = ctx.createLinearGradient(sA.x, sA.y, sB.x, sB.y);
                            foamGrad.addColorStop(0, BEACH_COLORS.wet);
                            foamGrad.addColorStop(0.45, "rgba(255, 255, 255, 0.62)");
                            foamGrad.addColorStop(1, "rgba(224, 249, 255, 0)");
                            fillTileRect(ctx, screenX, screenY, Math.min(u0, u1), Math.min(v0, v1), Math.max(u0, u1), Math.max(v0, v1), foamGrad);

                            const pStart = tileUV(screenX, screenY, su0 + foamInU * (depth + 0.025 + w0), sv0 + foamInV * (depth + 0.025 + w0));
                            const pCtrl = tileUV(screenX, screenY, (su0 + su1) * 0.5 + foamInU * (depth + 0.032 + wMid), (sv0 + sv1) * 0.5 + foamInV * (depth + 0.032 + wMid));
                            const pEnd = tileUV(screenX, screenY, su1 + foamInU * (depth + 0.025 + w1), sv1 + foamInV * (depth + 0.025 + w1));

                            ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
                            ctx.lineWidth = 1.2;
                            ctx.lineCap = "round";
                            ctx.beginPath();
                            ctx.moveTo(pStart.x, pStart.y);
                            ctx.quadraticCurveTo(pCtrl.x, pCtrl.y, pEnd.x, pEnd.y);
                            ctx.stroke();
                        } else {
                            // Natural river/pond bank where water meets grass: soft shallow turquoise + clean mossy-grass bank edge
                            const sB = tileUV(screenX, screenY, (su0 + su1) * 0.5 + foamInU * 0.14, (sv0 + sv1) * 0.5 + foamInV * 0.14);
                            const bankGrad = ctx.createLinearGradient(sA.x, sA.y, sB.x, sB.y);
                            bankGrad.addColorStop(0, "rgba(186, 230, 253, 0.42)");
                            bankGrad.addColorStop(0.55, "rgba(56, 189, 248, 0.20)");
                            bankGrad.addColorStop(1, "rgba(25, 148, 202, 0)");
                            fillTileRect(ctx, screenX, screenY, Math.min(u0, u1), Math.min(v0, v1), Math.max(u0, u1), Math.max(v0, v1), bankGrad);

                            const bStart = tileUV(screenX, screenY, su0, sv0);
                            const bEnd = tileUV(screenX, screenY, su1, sv1);
                            ctx.strokeStyle = "rgba(42, 108, 36, 0.34)";
                            ctx.lineWidth = 1.3;
                            ctx.lineCap = "round";
                            ctx.beginPath();
                            ctx.moveTo(bStart.x, bStart.y);
                            ctx.lineTo(bEnd.x, bEnd.y);
                            ctx.stroke();
                        }
                    };

                    if (landN) drawShoreRim(x - 1, y, 0, 0, 0.18, 1, 0, 0, 0, 1, 1, 0, y * 0.55, (y + 1) * 0.55);
                    if (landE) drawShoreRim(x, y - 1, 0, 0, 1, 0.18, 0, 0, 1, 0, 0, 1, x * 0.55, (x + 1) * 0.55);
                    if (landS) drawShoreRim(x + 1, y, 0.82, 0, 1, 1, 1, 0, 1, 1, -1, 0, y * 0.55, (y + 1) * 0.55);
                    if (landW) drawShoreRim(x, y + 1, 0, 0.82, 1, 1, 0, 1, 1, 1, 0, -1, x * 0.55, (x + 1) * 0.55);
                });
            }

            ctx.restore();
        },

        // --------------------------------------------------------------------
        // Township-Style Two-Pass Smooth Rounded Road Renderer
        // --------------------------------------------------------------------
        drawRoads(ctx) {
            const roadTiles = [];
            for (let y = 0; y < this.gridSize; y++) {
                for (let x = 0; x < this.gridSize; x++) {
                    if (this.grid[y][x].type === "road") {
                        roadTiles.push({ x, y });
                    }
                }
            }
            if (roadTiles.length === 0) return;

            // Join every fully paved square, including overlaps in long parallel runs.
            // A loop around an unpaved tile must leave the actual plot untouched.
            const joins = [];
            const interior = new Set();
            const degree = (x,y) => Number(this.hasRoad(x-1,y))+Number(this.hasRoad(x+1,y))+
                Number(this.hasRoad(x,y-1))+Number(this.hasRoad(x,y+1));
            for (const {x,y} of roadTiles) {
                if (!this.hasRoad(x+1,y) || !this.hasRoad(x,y+1) || !this.hasRoad(x+1,y+1)) continue;
                joins.push({x,y});
                for (const dx of [0,1]) for (const dy of [0,1]) interior.add((x+dx)+","+(y+dy));
            }

            ctx.save();
            // Project unit tile space (u, v) cleanly into 2:1 / 0.60 isometric screen space
            ctx.transform(TILE_WIDTH / 2, TILE_HEIGHT / 2, -TILE_WIDTH / 2, TILE_HEIGHT / 2, TILE_WIDTH / 2, 0);

            // Keep through streets and junctions marked. Quiet residential frontages
            // share the same connected curb geometry, with a grass-toned verge.
            const local = (x,y) => {
                const adjacent = [this.grid[y]?.[x-1],this.grid[y]?.[x+1],this.grid[y-1]?.[x],this.grid[y+1]?.[x]];
                const residential = adjacent.some(t => t?.type === "residential") ||
                    [[1,1],[1,-1],[-1,1],[-1,-1]].some(([dx,dy]) => this.grid[y+dy]?.[x+dx]?.type === "residential");
                return residential &&
                    adjacent.filter(t => t?.type === "road").length < 3 &&
                    !adjacent.some(t => ["commerce","industry","services"].includes(t?.type));
            };
            const traceNetworkPaths = (localOnly = false) => {
                ctx.beginPath();
                for (let i = 0; i < roadTiles.length; i++) {
                    const { x, y } = roadTiles[i];
                    if (localOnly && !local(x,y)) continue;
                    const cx = x + 0.5;
                    const cy = y + 0.5;
                    const n = this.hasRoad(x - 1, y);
                    const e = this.hasRoad(x, y - 1);
                    const s = this.hasRoad(x + 1, y);
                    const w = this.hasRoad(x, y + 1);
                    const conn = (n ? 1 : 0) + (e ? 1 : 0) + (s ? 1 : 0) + (w ? 1 : 0);

                    if (conn === 0) {
                        ctx.moveTo(cx - 0.005, cy);
                        ctx.lineTo(cx + 0.005, cy);
                        continue;
                    }

                    if (conn === 2 && !(n && s) && !(e && w)) {
                        const m1 = n ? { u: x, v: cy } : { u: x + 1, v: cy };
                        const m2 = e ? { u: cx, v: y } : { u: cx, v: y + 1 };
                        ctx.moveTo(m1.u, m1.v);
                        ctx.quadraticCurveTo(cx, cy, m2.u, m2.v);
                        continue;
                    }

                    if (n) { ctx.moveTo(cx, cy); ctx.lineTo(x, cy); }
                    if (s) { ctx.moveTo(cx, cy); ctx.lineTo(x + 1, cy); }
                    if (e) { ctx.moveTo(cx, cy); ctx.lineTo(cx, y); }
                    if (w) { ctx.moveTo(cx, cy); ctx.lineTo(cx, y + 1); }

                    // Smooth inner-corner arcs wherever two perpendicular arms meet at a junction
                    if (n && e) { ctx.moveTo(x, cy); ctx.quadraticCurveTo(cx, cy, cx, y); }
                    if (e && s) { ctx.moveTo(cx, y); ctx.quadraticCurveTo(cx, cy, x + 1, cy); }
                    if (s && w) { ctx.moveTo(x + 1, cy); ctx.quadraticCurveTo(cx, cy, cx, y + 1); }
                    if (w && n) { ctx.moveTo(cx, y + 1); ctx.quadraticCurveTo(cx, cy, x, cy); }
                }
            };

            ctx.lineCap = "round";
            ctx.lineJoin = "round";

            // ================================================================
            // PASS 1: Warm Concrete Sidewalk & Rounded Curb Base (zero notches)
            // ================================================================
            traceNetworkPaths();
            ctx.strokeStyle = ROAD_COLORS.CURB_OUTER;
            ctx.lineWidth = 0.84;
            ctx.stroke();

            traceNetworkPaths();
            ctx.strokeStyle = ROAD_COLORS.SIDEWALK;
            ctx.lineWidth = 0.78;
            ctx.stroke();

            traceNetworkPaths(true);
            ctx.strokeStyle = "#c8d7ad";
            ctx.lineWidth = .76;
            ctx.stroke();
            // Asphalt and markings follow the same road graph as deliveries.
            // ================================================================
            traceNetworkPaths();
            ctx.strokeStyle = ROAD_COLORS.CURB_INNER;
            ctx.lineWidth = 0.55;
            ctx.stroke();

            traceNetworkPaths();
            ctx.strokeStyle = ROAD_COLORS.ASPHALT;
            ctx.lineWidth = 0.50;
            ctx.stroke();

            ctx.fillStyle = ROAD_COLORS.ASPHALT;
            for (const {x,y} of joins) ctx.fillRect(x+.5,y+.5,1,1);

            // Dashed centerlines on straight segments & curves, plus crosswalks at T/4-way junctions
            if (this.camera.zoom >= 0.48) {
                for (let i = 0; i < roadTiles.length; i++) {
                    const { x, y } = roadTiles[i];
                    const cx = x + 0.5;
                    const cy = y + 0.5;
                    const n = this.hasRoad(x - 1, y);
                    const e = this.hasRoad(x, y - 1);
                    const s = this.hasRoad(x + 1, y);
                    const w = this.hasRoad(x, y + 1);
                    const conn = (n ? 1 : 0) + (e ? 1 : 0) + (s ? 1 : 0) + (w ? 1 : 0);
                    const joined = interior.has(x+","+y);
                    // Cross only external approaches, never the shared edge of two junctions.
                    if (conn >= 3) {
                        const approach = (a,b) => degree(a,b) < 3 && !interior.has(a+","+b);
                        ctx.fillStyle = ROAD_COLORS.LANE_MARKING;
                        const offsets = [-0.18, -0.075, 0.03, 0.135];
                        offsets.forEach(off => {
                            if (n && approach(x-1,y)) ctx.fillRect(x + 0.04, cy + off, 0.11, 0.055);
                            if (s && approach(x+1,y)) ctx.fillRect(x + 0.85, cy + off, 0.11, 0.055);
                            if (e && approach(x,y-1)) ctx.fillRect(cx + off, y + 0.04, 0.055, 0.11);
                            if (w && approach(x,y+1)) ctx.fillRect(cx + off, y + 0.85, 0.055, 0.11);
                        });
                        continue;
                    }

                    if (joined) continue;

                    ctx.save();
                    ctx.strokeStyle = ROAD_COLORS.CENTER_LINE;
                    ctx.lineWidth = 0.044;
                    ctx.setLineDash([0.13, 0.12]);
                    ctx.beginPath();

                    if (n && s && !e && !w) {
                        ctx.moveTo(x + 0.04, cy);
                        ctx.lineTo(x + 0.96, cy);
                    } else if (e && w && !n && !s) {
                        ctx.moveTo(cx, y + 0.04);
                        ctx.lineTo(cx, y + 0.96);
                    } else if (conn === 2 && !(n && s) && !(e && w)) {
                        const m1 = n ? { u: x, v: cy } : { u: x + 1, v: cy };
                        const m2 = e ? { u: cx, v: y } : { u: cx, v: y + 1 };
                        ctx.moveTo(m1.u, m1.v);
                        ctx.quadraticCurveTo(cx, cy, m2.u, m2.v);
                    } else if (conn === 1) {
                        if (n) { ctx.moveTo(x + 0.04, cy); ctx.lineTo(cx, cy); }
                        if (s) { ctx.moveTo(cx, cy); ctx.lineTo(x + 0.96, cy); }
                        if (e) { ctx.moveTo(cx, y + 0.04); ctx.lineTo(cx, cy); }
                        if (w) { ctx.moveTo(cx, cy); ctx.lineTo(cx, y + 0.96); }
                    }
                    ctx.stroke();
                    ctx.restore();
                }

            }
            // Broken lane dividers leave every graph edge turnable. Skip squares
            // with competing through directions and mark those as shared junctions.
            const squares=new Set(joins.map(p=>p.x+","+p.y));
            const pair=(x,y)=>squares.has(x+","+y);
            ctx.lineWidth=.042;
            for(const {x,y} of joins){
                const east=pair(x-1,y)||pair(x+1,y),south=pair(x,y-1)||pair(x,y+1);
                ctx.save();ctx.translate(x+1,y+1);
                if(east!==south){
                    if(south)ctx.rotate(Math.PI/2);
                    ctx.fillStyle="#f7d58d";
                    for(const offset of [-.066,.03])ctx.fillRect(-.35,offset,.7,.036);
                    ctx.fillStyle="#e9f2ff";
                    for(const side of [-.49,.46])ctx.fillRect(-.23,side,.46,.03);
                }else{
                    ctx.strokeStyle="#b6c6ce";
                    for(const i of [0,1,2,3]){
                        ctx.rotate(Math.PI/2);
                        ctx.beginPath();ctx.moveTo(.16,.31);ctx.lineTo(.31,.31);ctx.lineTo(.31,.16);ctx.stroke();
                    }
                }
                ctx.restore();
            }
            ctx.restore();
        },

        // A roadside landmark, never an obstacle to route finding.
        drawSchoolStop(ctx) {
            const site=this.grid[14]?.[12]?.type==="road"?this.grid[14][12]:this.grid.flat().find(t=>t.type==="road");
            if(!site)return;
            const {screenX,screenY}=gridToScreen(site.x,site.y);
            ctx.save();
            ctx.translate(screenX+45,screenY+27);
            const face=(color,...points)=>{
                ctx.fillStyle=color;ctx.beginPath();
                for(const [x,y] of points)ctx.lineTo(x,y);
                ctx.closePath();ctx.fill();
            };
            face("#33485a55",[-11,2],[3,-6],[12,-1],[-2,8]);
            face("#a0e1dc",[-8,-6],[4,-13],[4,-3],[-8,4]);
            ctx.fillStyle="#244861";
            for(const [x,y] of [[-8,4],[4,-3],[9,0]])ctx.fillRect(x,y-11,1.25,12);
            face("#aa5827",[-7,1],[4,-5],[7,-3],[-4,3]);
            face("#bf6b25",[-11,-7],[4,-16],[12,-11],[12,-9],[-3,0],[-11,-5]);
            face("#ffcb54",[-11,-7],[4,-16],[12,-11],[-3,-2]);
            ctx.fillStyle="#244861";ctx.fillRect(-12,-6,1.2,12);
            ctx.fillStyle="#1c5a85";ctx.fillRect(-15,-9,7,7);
            ctx.fillStyle="white";ctx.fillRect(-14,-8,5,3);ctx.fillRect(-14,-4,1,1);ctx.fillRect(-10,-4,1,1);
            ctx.restore();
        },

        drawRoadTile() {
            // Two-pass road rendering handled cleanly in drawRoads(ctx)
        },

        // --------------------------------------------------------------------
        // Grounded Tile Selection Highlight (Strictly Underneath Buildings)
        // --------------------------------------------------------------------
        drawTileSelectionHighlight(ctx) {
            if (this.guidedPlacement) {
                for (const row of this.grid) {
                    for (const {x,y,type,building} of row) {
                        if (type !== "grass" || building || !this.isBuildingRoadConnected(x,y)) continue;
                        const {screenX,screenY} = gridToScreen(x,y);
                        ctx.save();
                        traceTileDiamond(ctx, screenX, screenY, 2);
                        ctx.fillStyle = "#ffd153";
                        ctx.fill();
                        ctx.lineWidth = 1.7;
                        ctx.strokeStyle = "#fff9d9";
                        ctx.stroke();
                        ctx.fillStyle = "#83431a";
                        const cx = screenX + TILE_WIDTH / 2, cy = screenY + TILE_HEIGHT / 2;
                        ctx.fillRect(cx - 5, cy - 1, 10, 2);
                        ctx.fillRect(cx - 1, cy - 5, 2, 10);
                        ctx.restore();
                    }
                }
            }
            if (this.roadTarget && this.selectedTool === "road") {
                const {x,y} = this.roadTarget;
                for (const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]) {
                    const cell = this.grid[y+dy]?.[x+dx];
                    if (cell?.type !== "grass" || cell.building) continue;
                    const p = gridToScreen(cell.x,cell.y);
                    traceTileDiamond(ctx,p.screenX,p.screenY,2);
                    ctx.fillStyle = "#ffda5780"; ctx.fill();
                    ctx.strokeStyle = "#fffaaf"; ctx.lineWidth = 1.4; ctx.stroke();
                }
            }
            if (this.selectedTile && this.isValidTile(this.selectedTile.x, this.selectedTile.y)) {
                const { screenX, screenY } = gridToScreen(this.selectedTile.x, this.selectedTile.y);

                traceTileDiamond(ctx, screenX, screenY, 0.5);
                ctx.fillStyle = "rgba(100, 200, 255, 0.11)";
                ctx.fill();

                ctx.strokeStyle = "#fff0a4";
                ctx.lineWidth = 1.6;
                ctx.stroke();
            }

            if (this.selectedTool === "move" && this.movingBuilding && !this.movingBuilding.stored) {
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

            // A crowded stationary neighborhood is expensive to composite on every
            // smoke frame. Do not flatten moving equipment or courier depth order.
            const actors=CityLife.drawItems();
            const cache=assetsLoaded && renderQueue.length>60 && !actors.length &&
                this.canvas.width*this.canvas.height<=4000000 &&
                !renderQueue.some(item=>item.tile.building?.variantId==="factory_feed_mill");
            const scene=ctx;
            const composite=()=>{
                scene.save();
                scene.resetTransform();
                scene.drawImage(this.objectLayer,0,0);
                scene.restore();
            };
            if (cache) {
                const now=Date.now();
                const state=renderQueue.map(({x,y,tile})=>{
                    const b=tile.building;
                    const jobs=window.CityEngine?.productionQueues?.[b?.id];
                    return [x,y,b?.id,b?.variantId || b?.type || tile.decorVariant,b?.rotation,b?.tier,b?.project,
                        jobs?.length,jobs?.filter(job=>job.endTimestamp<=now).length];
                });
                const key=JSON.stringify([state,this.selectedTile,this.selectedBuilding?.id,CityLife.auditing()]);
                if (key===this.objectKey) return composite();
                this.objectKey=key;
                const layer=this.objectLayer ||= document.createElement("canvas");
                if (layer.width!==this.canvas.width) layer.width=this.canvas.width;
                if (layer.height!==this.canvas.height) layer.height=this.canvas.height;
                ctx=layer.getContext("2d");
                ctx.resetTransform();
                ctx.clearRect(0,0,layer.width,layer.height);
                ctx.setTransform(scene.getTransform());
            } else this.objectKey=null;
            renderQueue.push(...actors);
            renderQueue.sort((a, b) => {
                if (a.depth !== b.depth) return a.depth - b.depth;
                return a.y - b.y;
            });

            painted = [];
            renderQueue.forEach(item => {
                const { screenX, screenY } = gridToScreen(item.x, item.y);
                if (item.type === "city_actor") {
                    CityLife.draw(ctx, screenX, screenY, item.agent, TILE_WIDTH, TILE_HEIGHT);
                } else if (item.type === "building") {
                    this.drawBuilding(ctx, screenX, screenY, item.tile, false, null, item.x, item.y);
                } else if (item.type === "tree") {
                    const dv = (item.tile && item.tile.decorVariant) || "nature_tree";
                    this.drawTreeSprite(ctx, screenX, screenY, item.x, item.y, dv);
                }
            });
            this.painted = painted;
            painted = null;
            const picked = this.selectedBuilding && this.painted.find(p =>
                p.x === this.selectedTile?.x && p.y === this.selectedTile?.y);
            if (picked && this.selectedTool === "select" && !CityLife.auditing()) {
                ctx.save();
                ctx.translate(picked.drawX + picked.destWidth/2, picked.drawY);
                ctx.fillStyle = "#ffd86a";
                ctx.strokeStyle = "#193951";
                ctx.lineWidth = 1.3;
                ctx.beginPath();
                ctx.moveTo(-6,-9);
                ctx.lineTo(0,-2);
                ctx.lineTo(6,-9);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                ctx.restore();
            }
            if (cache) composite();
        },

        // Soft diamond-clipped contact shadow directly under placed buildings & foliage (never bleeds over adjacent roads)
        drawGroundedContactShadow(ctx, screenX, screenY, opts = {}) {
            const intensity = opts.intensity !== undefined ? opts.intensity : 1.0;
            if (intensity <= 0) return;
            const scale = opts.scale || 1.0;
            const cx = screenX + TILE_WIDTH * 0.5 + 1.8;
            const cy = screenY + TILE_HEIGHT * 0.62 + 1.0;

            ctx.save();
            traceTileDiamond(ctx, screenX, screenY, 0.8);
            ctx.clip();

            ctx.fillStyle = `rgba(15, 35, 15, ${(0.08 * intensity).toFixed(3)})`;
            ctx.beginPath();
            ctx.ellipse(cx + 1.2, cy + 0.8, 22.5 * scale, 11.8 * scale, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = `rgba(15, 35, 15, ${(0.18 * intensity).toFixed(3)})`;
            ctx.beginPath();
            ctx.ellipse(cx, cy, 15.8 * scale, 8.2 * scale, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.restore();
        },

        // Unified IsoCity illustrated sprite building renderer (ZERO procedural polygon buildings)
        drawFestivalBanner(ctx, x, y) {
            ctx.save();
            ctx.translate(x, y);
            ctx.fillStyle = "#76573c";
            ctx.fillRect(0, 2, 2, 31);
            ctx.fillRect(26, 2, 2, 31);
            ctx.strokeStyle = "#f1d5a0";
            ctx.beginPath();
            ctx.moveTo(1, 3);
            ctx.quadraticCurveTo(14, 11, 27, 3);
            ctx.stroke();
            for (const [i, color] of ["#ef7255", "#e4b84c", "#409cce", "#7ab67c"].entries()) {
                ctx.fillStyle = color;
                const base = i * 6 + 3;
                const drop = i === 1 || i === 2 ? 7 : 5;
                ctx.beginPath();
                ctx.moveTo(base, drop);
                ctx.lineTo(base + 6, drop);
                ctx.lineTo(base + 3, drop + 8);
                ctx.fill();
            }
            ctx.restore();
        },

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

            // Pick IsoCity sprite sheet key for current building + tier
            let spriteKey = variantId;
            if (variantId === "nature_tree") {
                this.drawTreeSprite(ctx, screenX, screenY, tx, ty, "nature_tree", isPreview, rot);
                return;
            }
            if (!isPreview) {
                const flatDecor = variantId === "decor_wildflowers" || variantId === "decor_garden_beds";
                this.drawGroundedContactShadow(ctx, screenX, screenY, { intensity: flatDecor ? 0.42 : 1.0 });
            }
            if (variantId === "factory_feed_mill") {
                const towerImg = images.feed_mill_tower;
                if (towerImg && towerImg.complete && (towerImg.naturalWidth > 0 || towerImg.width > 0)) {
                    drawIsoSheetSprite(ctx, ISOCITY_MAIN_SPRITES.feed_mill_tower, screenX, screenY, tx, ty, true, rot);
                    this.drawFeedMillBlades(ctx, screenX, screenY, tx, ty, rot, isPreview);
                    if (!isPreview && building) {
                        this.drawBuildingProductionBadge(ctx, screenX, screenY, building, tx, ty);
                    }
                    return;
                }
            }
            if (variantId === "commerce_cafe") spriteKey = tier === 3 ? "commerce_t3" : (tier === 2 ? "commerce_t2" : "commerce_cafe");
            if (variantId === "industry_foundry" && tier >= 2) spriteKey = "industry_t2";
            if (variantId === "education_academy" && tier === 3) spriteKey = "education_t3";

            const spriteSpec = lotSprite(spriteKey,building) || ISOCITY_MAIN_SPRITES.house_small;
            if (drawIsoSheetSprite(ctx, spriteSpec, screenX, screenY, tx, ty, true, rot)) {
                if (!isPreview && building) {
                    this.drawBuildingProductionBadge(ctx, screenX, screenY, building, tx, ty);
                }
                return;
            }

            // Fallback single-building WebP asset when multi-sheet sprites are still loading
            if (variantId === "house_small" && images.house_small && images.house_small.complete && (images.house_small.naturalWidth > 0 || images.house_small.width > 0)) {
                const cx = screenX + TILE_WIDTH / 2;
                const destWidth = TILE_WIDTH * 1.18;
                const destHeight = destWidth;
                const drawX = cx - destWidth / 2;
                const drawY = screenY + TILE_HEIGHT - destHeight * 0.887;
                ctx.save();
                if (rot === 1 || rot === 3) {
                    ctx.translate(Math.round(cx), 0);
                    ctx.scale(-1, 1);
                    ctx.translate(-Math.round(cx), 0);
                }
                ctx.drawImage(images.house_small, drawX, drawY, destWidth, destHeight);
                ctx.restore();
            }
        },

        // Legacy alias preserved for compatibility
        drawHouseSprite(ctx, screenX, screenY, tile, isPreview = false) {
            return this.drawBuilding(ctx, screenX, screenY, tile, isPreview, "house_small");
        },

        drawBuildingProductionBadge(ctx, screenX, screenY, building, tx, ty) {
            if (!window.CityEngine || typeof window.CityEngine.getQueueSummaryForBuilding !== "function") return;
            const spec = resolveBuildingSpec(building);
            if (spec.toolId !== "industry" && spec.toolId !== "commerce") return;
            const key = this.getBuildingQueueKey(building, tx, ty);
            const summary = Supply.queue({id:key,spec,tile:{building}});
            this.queueReady ||= new WeakMap();
            const prev = this.queueReady.get(building);
            this.queueReady.set(building,summary?.readyCount || 0);
            if (summary?.readyCount > prev) this.spawnFloatingPopup(tx,ty,"Ready to collect","#ffe293");
            if (!summary || (summary.readyCount === 0 && summary.activeCount === 0)) return;

            const isReady = summary.readyCount > 0;
            const cx = screenX + TILE_WIDTH * 0.5;
            if (this.selectedBuilding === building || CityLife.auditing()) return;
            const cy = (painted?.at(-1)?.drawY ?? screenY)-10;
            const label = isReady ? `✓ ${summary.readyCount}` : `⏳ ${summary.activeCount}`;

            ctx.save();
            ctx.font = "800 10px ui-sans-serif, system-ui, sans-serif";
            const textW = ctx.measureText(label).width;
            const pillW = Math.max(28, textW + 12);
            const pillH = 16;
            const rx = Math.round(cx - pillW / 2);
            const ry = Math.round(cy - pillH / 2);

            ctx.fillStyle = isReady ? "#16a34a" : "#0284c7";
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(rx, ry, pillW, pillH, 8);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = "#ffffff";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(label, cx, cy + 0.5);
            ctx.restore();
        },

        // Render IsoCity illustrated tree & coastal foliage sprites grounded with soft contact shadow
        drawTreeSprite(ctx, screenX, screenY, gridX = 0, gridY = 0, decorVariant = "nature_tree", isPreview = false, rotation = 0) {
            const hash = tileHash(gridX, gridY);
            const scaleVar = 0.92 + hash * 0.12;
            const spriteKey = (decorVariant && decorVariant !== "nature_tree" && ISOCITY_MAIN_SPRITES[decorVariant])
                ? decorVariant
                : "tree";

            if (!isPreview) {
                const shadowIntensity = spriteKey === "decor_wildflowers" ? 0.42 : 0.90;
                this.drawGroundedContactShadow(ctx, screenX, screenY, { intensity: shadowIntensity, scale: scaleVar });
            }

            if (drawIsoSheetSprite(ctx, ISOCITY_MAIN_SPRITES[spriteKey], screenX, screenY, gridX, gridY, true, rotation)) {
                return;
            }

            const cx = screenX + TILE_WIDTH / 2 + (hash - 0.5) * 3;
            const img = images.trees;
            if (img && img.complete && img.naturalWidth > 0) {
                const destWidth = TILE_WIDTH * 0.94 * scaleVar;
                const destHeight = destWidth;
                const drawX = cx - destWidth / 2;
                const drawY = screenY + TILE_HEIGHT * 0.82 - destHeight * 0.88;
                ctx.drawImage(img, drawX, drawY, destWidth, destHeight);
            }
        },

        // --------------------------------------------------------------------
        // Tile Hover & Placement Preview (IsoCity Style)
        // --------------------------------------------------------------------
        drawHighlightsAndPreview(ctx) {
            if (this.buildFlash && CityLife.enabled()) {
                const {x,y,life} = this.buildFlash;
                const p = gridToScreen(x,y);
                ctx.save();
                ctx.globalAlpha = life * 1.6;
                traceTileDiamond(ctx,p.screenX,p.screenY,life*12-5);
                ctx.strokeStyle = "#fff7b5";
                ctx.lineWidth = 2;
                ctx.stroke();
                ctx.restore();
            }
            if (this.hoveredTile && this.isValidTile(this.hoveredTile.x, this.hoveredTile.y)) {
                const hx = this.hoveredTile.x;
                const hy = this.hoveredTile.y;
                const tile = this.grid[hy][hx];
                const { screenX, screenY } = gridToScreen(hx, hy);

                if (this.selectedTool === "select") {
                    traceTileDiamond(ctx, screenX, screenY, 3);
                    ctx.fillStyle = "#e4fff31f";
                    ctx.fill();
                    ctx.strokeStyle = "#25665566";
                    ctx.lineWidth = .8;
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
                        const canPlace = tile.type !== "water" && !tile.building;
                        traceTileDiamond(ctx, screenX, screenY, 1);
                        ctx.fillStyle = canPlace ? "rgba(34, 197, 94, 0.32)" : "rgba(239, 68, 68, 0.32)";
                        ctx.fill();
                        ctx.strokeStyle = canPlace ? "#22c55e" : "#ef4444";
                        ctx.lineWidth = 2.0;
                        ctx.stroke();
                    }
                } else if (this.selectedTool === "water") {
                    const isRemove = this.waterSubMode === "remove";
                    if (isRemove) {
                        const canRemove = tile.type === "water" && hx > 0 && !tile.building;
                        traceTileDiamond(ctx, screenX, screenY, 1);
                        ctx.fillStyle = canRemove ? "rgba(239, 68, 68, 0.35)" : "rgba(148, 163, 184, 0.18)";
                        ctx.fill();
                        ctx.strokeStyle = canRemove ? "#ef4444" : "#9ca3af";
                        ctx.lineWidth = 2.0;
                        ctx.stroke();
                    } else {
                        const canPlace = (tile.type === "grass" || tile.type === "beach") && !tile.building;
                        traceTileDiamond(ctx, screenX, screenY, 1);
                        ctx.fillStyle = canPlace ? "rgba(56, 189, 248, 0.36)" : "rgba(239, 68, 68, 0.32)";
                        ctx.fill();
                        ctx.strokeStyle = canPlace ? "#0ea5e9" : "#ef4444";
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
                        this.drawBuilding(ctx, screenX, screenY, { building: mb, type: mb.toolId }, true, mb.variantId || mb.type, hx, hy);
                        ctx.restore();
                    }
                } else if (CITY_CATEGORIES[this.selectedTool]) {
                    const canPlace = tile.type === "grass" && !tile.building &&
                        (!this.guidedPlacement || this.isBuildingRoadConnected(hx, hy));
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
                storedBuildings: this.storedBuildings.map(b=>({...b})),
                grid: this.grid.map(row => row.map(tile => {
                    const out = {
                        x: tile.x,
                        y: tile.y,
                        type: tile.type,
                        building: tile.building ? Object.assign({}, tile.building) : null
                    };
                    if (tile.decorVariant) out.decorVariant = tile.decorVariant;
                    if (tile.baseTerrain) out.baseTerrain = tile.baseTerrain;
                    return out;
                })),
                camera: {
                    x: this.camera.x,
                    y: this.camera.y,
                    zoom: this.camera.zoom,
                    ...this.viewportSize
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
            this.storedBuildings=(state.storedBuildings||[]).map(b=>({...b}));
            let migratedFromSmallerGrid = false;
            if (Array.isArray(state.grid) && state.grid.length > 0) {
                const oldRows = state.grid.length;
                const oldCols = Array.isArray(state.grid[0]) ? state.grid[0].length : oldRows;
                const declaredSize = Number(state.gridSize) || oldRows;
                const targetSize = Math.max(GRID_SIZE, declaredSize, oldRows, oldCols);
                migratedFromSmallerGrid = oldRows < targetSize || oldCols < targetSize || declaredSize < targetSize;

                this.gridSize = targetSize;
                this.grid = Array.from({ length: targetSize }, (_, y) =>
                    Array.from({ length: targetSize }, (__, x) => ({
                        x,
                        y,
                        type: "grass",
                        building: null,
                        elevation: 0
                    }))
                );

                const offsetX = Math.max(0, Math.floor((targetSize - oldCols) / 2));
                const offsetY = Math.max(0, Math.floor((targetSize - oldRows) / 2));

                for (let sy = 0; sy < oldRows; sy++) {
                    const row = state.grid[sy];
                    if (!Array.isArray(row)) continue;
                    for (let sx = 0; sx < row.length; sx++) {
                        const tile = row[sx];
                        if (!tile) continue;
                        const dx = sx + offsetX;
                        const dy = sy + offsetY;
                        if (!this.isValidTile(dx, dy)) continue;

                        // Clear legacy inland/corner starter water patch when migrating older smaller grids so no puddle sits stranded near center
                        let normalizedType = tile.type || "grass";
                        if (migratedFromSmallerGrid && normalizedType === "water" && !tile.building && sx <= 2 && sy >= 7 && sy <= 13) {
                            normalizedType = "grass";
                        }

                        const normalized = {
                            x: dx,
                            y: dy,
                            type: normalizedType,
                            building: null,
                            elevation: tile.elevation || 0
                        };
                        if (tile.baseTerrain) {
                            normalized.baseTerrain = tile.baseTerrain;
                        }
                        if (tile.building && typeof tile.building === "object") {
                            const b = Object.assign({}, tile.building);
                            const spec = resolveBuildingSpec(b);
                            // Preserve the original queue key when migrating an unnumbered site.
                            b.id = this.getBuildingQueueKey(b,sx,sy);
                            b.variantId = b.variantId || spec.id;
                            b.type = b.type || spec.id;
                            b.toolId = b.toolId || spec.toolId;
                            b.category = b.category || spec.category;
                            b.tier = Math.max(1, Math.min(3, b.tier || b.level || 1));
                            b.level = b.tier;
                            b.name = b.name || (spec.tierNames ? spec.tierNames[b.tier - 1] : spec.name);
                            b.rotation = (typeof b.rotation === "number" && b.rotation >= 0 && b.rotation <= 3)
                                ? Math.floor(b.rotation)
                                : 0;
                            b.x = dx;
                            b.y = dy;
                            normalized.building = b;
                        } else if (normalizedType === "tree") {
                            const spec = BUILDING_CATALOG[tile.decorVariant || "nature_tree"] || BUILDING_CATALOG.nature_tree;
                            normalized.type = spec.toolId;
                            normalized.building = createBuildingRecord(spec, dx, dy);
                        }
                        this.grid[dy][dx] = normalized;
                    }
                }

                // Frame outer left border (x=0 ocean, x=1 sandy beach) cleanly when migrating smaller saves
                if (migratedFromSmallerGrid) {
                    for (let y = 0; y < targetSize; y++) {
                        if (!this.grid[y][0].building && this.grid[y][0].type === "grass") this.grid[y][0].type = "water";
                        if (!this.grid[y][1].building && this.grid[y][1].type === "grass") this.grid[y][1].type = "beach";
                    }
                } else if (targetSize >= 24) {
                    // Upgrade untouched 24x24 double-column starter waterfront (x=0..1 water, x=2 beach) -> outer-edge x=0 ocean, x=1 beach
                    let isPrevCoastLayout = true;
                    for (let y = 0; y < targetSize; y++) {
                        if (this.grid[y][0].type !== "water" || this.grid[y][1].type !== "water" || this.grid[y][2].type !== "beach" || this.grid[y][2].building) {
                            isPrevCoastLayout = false;
                            break;
                        }
                    }
                    if (isPrevCoastLayout) {
                        for (let y = 0; y < targetSize; y++) {
                            this.grid[y][1].type = "beach";
                            this.grid[y][2].type = "grass";
                        }
                    }
                }
            }
            if (migratedFromSmallerGrid) {
                this.recenter();
            } else if (state.camera) {
                const {x, y, zoom, width, height} = state.camera;
                if (Number.isFinite(x)) this.camera.x = x + (Number.isFinite(width) ? (this.viewportSize.width - width)/2 : 0);
                if (Number.isFinite(y)) this.camera.y = y + (Number.isFinite(height) ? (this.viewportSize.height - height)/2 : 0);
                if (Number.isFinite(zoom)) this.camera.zoom = zoom;
                this.clampCamera();
            }
            this.refreshBuildDock();
            this.render();
            this.startAmbientLoop();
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
            { sheet: "sprites_main", cols: 5, rows: 6, col: 1, row: 3, rowShift: 0.10 },
            { sheet: "sprites_main", cols: 5, rows: 6, col: 2, row: 3, rowShift: 0.10 },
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
