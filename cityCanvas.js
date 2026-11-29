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
    // 4. MAIN CITY CANVAS ENGINE
    // ========================================================================
    const CityCanvas = {
        container: null,
        canvas: null,
        ctx: null,
        inspectorEl: null,
        dpr: 1,

        gridSize: GRID_SIZE,
        grid: [],

        camera: {
            x: 0,
            y: 0,
            zoom: DEFAULT_ZOOM
        },

        // Interaction state
        selectedTool: "select", // "select" | "road" | "residential" | "move"
        roadSubMode: "build",   // "build" | "remove"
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

            // Initialize grid
            this.initGrid();

            // Load assets
            loadAssets(() => {
                this.render();
            });

            // Setup dimensions & camera
            this.resize();
            this.recenter();

            // Event bindings
            this.bindEvents();

            // Setup floating build toolbar
            this.setupBuildToolbar();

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
                name: "Pioneer Cottage",
                category: "Residential",
                level: 1,
                status: "Occupied • Active",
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
                    } else {
                        this.dismissInspector();
                        this.setTool("select");
                    }
                } else if (e.key === " " && document.activeElement === document.body) {
                    e.preventDefault();
                    this.recenter();
                }
            });

            // Right-click cancels building move mode safely
            this.canvas.addEventListener("contextmenu", (e) => {
                if (this.selectedTool === "move") {
                    e.preventDefault();
                    this.cancelMoveBuilding(true);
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
            if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;

            // Right-click exits move mode safely without panning or losing the building
            if (e.button === 2 && this.selectedTool === "move") {
                e.preventDefault();
                this.cancelMoveBuilding(true);
                return;
            }

            const { canvasX, canvasY, worldX, worldY } = this.getCanvasCoords(e);
            this.isPointerDown = true;
            this.hasPanned = false;
            this.panStartPointer = { x: canvasX, y: canvasY };
            this.panStartCamera = { x: this.camera.x, y: this.camera.y };

            const { gridX, gridY } = screenToGrid(worldX, worldY);

            // If Road tool active and primary button, start road drag placement/removal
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

            // Drag to pan check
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
                    // Placing or removing road tiles along dragged path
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

            // If this was a clean primary click without significant drag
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
                    // Fallback for residential without building object
                    this.selectedBuilding = {
                        id: `res_${x}_${y}`,
                        type: "house_small",
                        name: "Residential Cottage",
                        category: "Residential",
                        level: 1,
                        status: "Occupied • Active",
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
            } else if (this.selectedTool === "residential") {
                this.placeResidentialAt(x, y);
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
        // Building & Road Placement
        // --------------------------------------------------------------------
        placeRoadAt(x, y) {
            if (!this.isValidTile(x, y)) return;
            const key = `${x},${y}`;
            if (this.placedRoadTilesInDrag.has(key)) return;
            this.placedRoadTilesInDrag.add(key);

            const tile = this.grid[y][x];
            // Cannot place road over water or residential
            if (tile.type === "water" || tile.building) return;

            tile.type = "road";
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

            tile.type = "grass";
            this.render();
        },

        placeResidentialAt(x, y) {
            if (!this.isValidTile(x, y)) return;
            const tile = this.grid[y][x];

            // Only place on open grass land
            if (tile.type !== "grass" || tile.building) {
                return;
            }

            const buildingId = `res_${x}_${y}_${Date.now()}`;
            tile.type = "residential";
            tile.building = {
                id: buildingId,
                type: "house_small",
                name: "Cozy Residence",
                category: "Residential",
                level: 1,
                status: "Occupied • Active",
                x,
                y
            };

            this.selectedTile = { x, y };
            this.selectedBuilding = tile.building;
            this.showInspector(tile.building, x, y);
            this.render();
        },

        // --------------------------------------------------------------------
        // Building Movement (Relocate)
        // --------------------------------------------------------------------
        startMoveBuilding(building, x, y) {
            if (!building || !this.isValidTile(x, y)) return;

            // Ensure building reference exists on source tile
            const sourceTile = this.grid[y][x];
            const buildingRef = sourceTile.building || building;
            if (!sourceTile.building) {
                sourceTile.building = buildingRef;
            }

            this.movingBuilding = {
                building: buildingRef,
                fromX: x,
                fromY: y
            };
            this.selectedTool = "move";
            this.selectedTile = { x, y };
            this.selectedBuilding = buildingRef;

            if (this.inspectorEl) {
                this.inspectorEl.style.display = "none";
            }

            this.updateToolbarActiveState();
            this.updateDockSubbar();
            this.render();
        },

        completeMoveBuilding(targetX, targetY) {
            if (!this.movingBuilding || !this.isValidTile(targetX, targetY)) return;

            const { building, fromX, fromY } = this.movingBuilding;
            const destTile = this.grid[targetY][targetX];

            // Only relocate onto open grass tiles (excluding occupied/road/water/tree)
            if (destTile.type !== "grass" || destTile.building) {
                return;
            }

            // Free old tile
            if (this.isValidTile(fromX, fromY)) {
                this.grid[fromY][fromX].type = "grass";
                this.grid[fromY][fromX].building = null;
            }

            // Occupy new tile while preserving building identity, level, and state
            building.x = targetX;
            building.y = targetY;
            destTile.type = "residential";
            destTile.building = building;

            this.movingBuilding = null;
            this.selectedTool = "select";
            this.selectedTile = { x: targetX, y: targetY };
            this.selectedBuilding = building;

            this.updateToolbarActiveState();
            this.updateDockSubbar();
            this.showInspector(building, targetX, targetY);
            this.render();
        },

        cancelMoveBuilding(reopenInspector = true) {
            if (!this.movingBuilding) return;

            const { building, fromX, fromY } = this.movingBuilding;
            this.movingBuilding = null;
            this.selectedTool = "select";

            this.updateToolbarActiveState();
            this.updateDockSubbar();

            if (reopenInspector && this.isValidTile(fromX, fromY)) {
                this.selectedTile = { x: fromX, y: fromY };
                this.selectedBuilding = building;
                this.showInspector(building, fromX, fromY);
            } else {
                this.selectedTile = null;
                this.selectedBuilding = null;
            }

            this.render();
        },

        // --------------------------------------------------------------------
        // Floating Build Toolbar & Sub-Bar Setup
        // --------------------------------------------------------------------
        setupBuildToolbar() {
            const toolbar = document.getElementById("city-build-toolbar");
            if (!toolbar) return;

            // Clear previous toolbar and rebuild with crisp uniform 20x20 SVGs
            toolbar.innerHTML = "";

            const tools = [
                {
                    id: "select",
                    label: "Inspect",
                    active: true,
                    enabled: true,
                    svg: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3l14 9-6.5 1.8L9 20z"/><path d="M13 13l5 5"/></svg>`
                },
                {
                    id: "residential",
                    label: "Residential",
                    active: false,
                    enabled: true,
                    svg: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/><path d="M9.5 21v-6h5v6"/></svg>`
                },
                {
                    id: "roads",
                    label: "Roads",
                    active: false,
                    enabled: true,
                    svg: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 20L9 4"/><path d="M18 20L15 4"/><path d="M12 5v2"/><path d="M12 11v2"/><path d="M12 17v2"/></svg>`
                },
                {
                    id: "industry",
                    label: "Industry",
                    active: false,
                    enabled: false,
                    svg: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M4 21V10l6 4v-4l6 4V5h4v16"/><path d="M8 17h1"/><path d="M13 17h1"/></svg>`
                },
                {
                    id: "commerce",
                    label: "Commerce",
                    active: false,
                    enabled: false,
                    svg: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l1.5-5h15L21 9"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 11.5V20h14v-8.5"/><path d="M9.5 20v-4.5h5V20"/></svg>`
                },
                {
                    id: "services",
                    label: "Services",
                    active: false,
                    enabled: false,
                    svg: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L4 14h7l-1 8 10-12h-7z"/></svg>`
                },
                {
                    id: "education",
                    label: "Education",
                    active: false,
                    enabled: false,
                    svg: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/><path d="M22 10v6"/></svg>`
                },
                {
                    id: "parks",
                    label: "Parks/Landmarks",
                    active: false,
                    enabled: false,
                    svg: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21v-5"/><path d="M7 16h10l-3-5h2l-4-6-4 6h2z"/></svg>`
                }
            ];

            tools.forEach(t => {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = `build-tool-btn ${t.active ? "active" : ""} ${!t.enabled ? "disabled" : ""}`;
                btn.setAttribute("data-tool-id", t.id);
                btn.title = t.enabled ? `${t.label} Tool` : `${t.label} (Coming Soon)`;
                if (!t.enabled) btn.setAttribute("aria-disabled", "true");

                btn.innerHTML = `
                    <span class="tool-icon" aria-hidden="true">${t.svg}</span>
                    <span class="tool-label">${t.label}</span>
                    ${!t.enabled ? '<span class="tool-future-badge">SOON</span>' : ""}
                `;

                if (t.enabled) {
                    btn.addEventListener("click", () => {
                        this.setTool(t.id === "roads" ? "road" : t.id);
                    });
                }

                toolbar.appendChild(btn);
            });

            this.updateDockSubbar();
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
                subbar.innerHTML = `
                    <div class="dock-subbar-pill">
                        <button type="button" id="road-mode-build-btn" class="dock-subbar-btn ${this.roadSubMode === "build" ? "active" : ""}" data-road-mode="build">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
                            <span>Build Road</span>
                        </button>
                        <button type="button" id="road-mode-remove-btn" class="dock-subbar-btn danger ${this.roadSubMode === "remove" ? "active" : ""}" data-road-mode="remove">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/></svg>
                            <span>Remove Road</span>
                        </button>
                    </div>
                `;
                subbar.style.display = "flex";

                const buildBtn = document.getElementById("road-mode-build-btn");
                const removeBtn = document.getElementById("road-mode-remove-btn");
                if (buildBtn) buildBtn.addEventListener("click", () => this.setRoadSubMode("build"));
                if (removeBtn) removeBtn.addEventListener("click", () => this.setRoadSubMode("remove"));
            } else if (this.selectedTool === "move" && this.movingBuilding) {
                const name = this.movingBuilding.building?.name || "Building";
                subbar.innerHTML = `
                    <div class="dock-subbar-pill move-banner">
                        <span class="dock-subbar-status">Relocating <strong>${name}</strong> &bull; Click an emerald grass tile</span>
                        <button type="button" id="city-cancel-move-btn" class="dock-subbar-btn cancel-move">
                            <span>Cancel Move</span>
                        </button>
                    </div>
                `;
                subbar.style.display = "flex";

                const cancelBtn = document.getElementById("city-cancel-move-btn");
                if (cancelBtn) cancelBtn.addEventListener("click", () => this.cancelMoveBuilding(true));
            } else {
                subbar.style.display = "none";
                subbar.innerHTML = "";
            }
        },

        setRoadSubMode(mode) {
            this.roadSubMode = mode === "remove" ? "remove" : "build";
            this.placedRoadTilesInDrag.clear();
            this.updateDockSubbar();
            this.render();
        },

        setTool(tool) {
            if (tool !== "move") {
                this.movingBuilding = null;
            }
            if (tool === "road" && this.selectedTool !== "road") {
                this.roadSubMode = "build";
            }
            this.placedRoadTilesInDrag.clear();

            this.selectedTool = tool;
            this.updateToolbarActiveState();
            this.updateDockSubbar();

            // If switching away from select/move, dismiss inspector
            if (tool !== "select" && tool !== "move") {
                this.dismissInspector();
            }

            this.render();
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

            this.inspectorEl.innerHTML = `
                <div class="inspector-card">
                    <div class="inspector-header">
                        <div class="inspector-title-row">
                            <span class="inspector-icon">🏠</span>
                            <div>
                                <h4 class="inspector-title">${building.name || "Cozy Residence"}</h4>
                                <span class="inspector-subtitle">RESIDENTIAL • TILE (${x}, ${y})</span>
                            </div>
                        </div>
                        <button type="button" class="inspector-close-btn" id="inspector-close-btn" aria-label="Close">✕</button>
                    </div>
                    <div class="inspector-body">
                        <div class="inspector-stat">
                            <span class="inspector-stat-label">Level</span>
                            <span class="inspector-stat-val">Level ${building.level || 1}</span>
                        </div>
                        <div class="inspector-stat">
                            <span class="inspector-stat-label">Status</span>
                            <span class="inspector-stat-val text-emerald">${building.status || "Active • Occupied"}</span>
                        </div>
                        <div class="inspector-stat">
                            <span class="inspector-stat-label">Zoning</span>
                            <span class="inspector-stat-val">Low-Density Urban</span>
                        </div>
                    </div>
                    <div class="inspector-actions">
                        <button type="button" class="inspector-action-btn" id="inspector-move-btn">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <path d="M5 9l-3 3 3 3"/><path d="M9 5l3-3 3 3"/><path d="M15 19l-3 3-3-3"/><path d="M19 9l3 3-3 3"/>
                                <path d="M2 12h20"/><path d="M12 2v20"/>
                            </svg>
                            <span>Move / Relocate</span>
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
                moveBtn.addEventListener("click", () => this.startMoveBuilding(building, x, y));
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

            // 4. Draw Depth-Sorted Objects & Buildings
            this.drawObjectsAndBuildings(ctx);

            // 5. Draw Tile Highlights & Placement Preview
            this.drawHighlightsAndPreview(ctx);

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
        // Base Diamond Terrain, Grass Variation & Seamless Natural Pond
        // --------------------------------------------------------------------
        drawTerrainTiles(ctx) {
            const isPlacementMode =
                this.selectedTool === "residential" ||
                this.selectedTool === "road" ||
                this.selectedTool === "move";
            const waterTiles = [];

            for (let y = 0; y < this.gridSize; y++) {
                for (let x = 0; x < this.gridSize; x++) {
                    const tile = this.grid[y][x];
                    const { screenX, screenY } = gridToScreen(x, y);

                    // Deterministic organic grass variation
                    const hash = tileHash(x, y);
                    const grassFill = GRASS_SHADES[Math.floor(hash * GRASS_SHADES.length)];

                    traceTileDiamond(ctx, screenX, screenY);
                    ctx.fillStyle = grassFill;
                    ctx.fill();

                    // Micro-overlap stroke in grass color to avoid subpixel seams
                    ctx.strokeStyle = grassFill;
                    ctx.lineWidth = 0.5;
                    ctx.stroke();

                    if (tile.type === "water") {
                        waterTiles.push({ x, y, screenX, screenY, hash });
                        continue;
                    }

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

                    // Soft lawn-blended pad under houses instead of harsh grey square
                    if (tile.type === "residential" || tile.building) {
                        fillTileRect(ctx, screenX, screenY, 0.16, 0.16, 0.84, 0.84, "rgba(235, 241, 232, 0.38)");
                        fillTileRect(ctx, screenX, screenY, 0.21, 0.21, 0.79, 0.79, "rgba(226, 232, 240, 0.42)");
                    }

                    // Grid lines: barely perceptible in Inspect mode, crisp in Placement/Move mode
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

        // Continuous seamless pond renderer (shorelines ONLY along grass borders)
        drawWaterPond(ctx, waterTiles) {
            const bank = 0.10;
            const rim = 0.035;
            const waterDrop = 2.2;
            const seamOverlap = 0.015;

            // Compute shared world-space bounds so water gradient flows seamlessly across tiles
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            waterTiles.forEach(({ screenX, screenY }) => {
                if (screenX < minX) minX = screenX;
                if (screenY < minY) minY = screenY;
                if (screenX + TILE_WIDTH > maxX) maxX = screenX + TILE_WIDTH;
                if (screenY + TILE_HEIGHT > maxY) maxY = screenY + TILE_HEIGHT;
            });

            const pondGrad = ctx.createLinearGradient(
                minX + (maxX - minX) * 0.22,
                minY + waterDrop,
                minX + (maxX - minX) * 0.80,
                maxY + waterDrop
            );
            pondGrad.addColorStop(0, "#22d3ee");
            pondGrad.addColorStop(0.45, "#0ea5e9");
            pondGrad.addColorStop(1, "#0369a1");

            // Pass 1: Recessed grassy/earthen shoreline rim ONLY along non-water borders
            waterTiles.forEach(({ x, y, screenX, screenY }) => {
                const wN = this.hasWater(x - 1, y);
                const wE = this.hasWater(x, y - 1);
                const wS = this.hasWater(x + 1, y);
                const wW = this.hasWater(x, y + 1);

                const u0 = wN ? 0 : bank;
                const v0 = wE ? 0 : bank;
                const u1 = wS ? 1 : 1 - bank;
                const v1 = wW ? 1 : 1 - bank;

                // Soft earthy shoreline rim along grass borders
                if (!wN) fillTileRect(ctx, screenX, screenY, bank - rim, v0, bank, v1, "rgba(122, 102, 68, 0.65)");
                if (!wE) fillTileRect(ctx, screenX, screenY, u0, bank - rim, u1, bank, "rgba(122, 102, 68, 0.65)");
                if (!wS) fillTileRect(ctx, screenX, screenY, 1 - bank, v0, 1 - bank + rim, v1, "rgba(122, 102, 68, 0.55)");
                if (!wW) fillTileRect(ctx, screenX, screenY, u0, 1 - bank, u1, 1 - bank + rim, "rgba(122, 102, 68, 0.55)");

                // Outer corner rim fillets
                if (!wN && !wE) fillTileRect(ctx, screenX, screenY, bank - rim, bank - rim, bank, bank, "rgba(122, 102, 68, 0.65)");
                if (!wE && !wS) fillTileRect(ctx, screenX, screenY, 1 - bank, bank - rim, 1 - bank + rim, bank, "rgba(122, 102, 68, 0.6)");
                if (!wS && !wW) fillTileRect(ctx, screenX, screenY, 1 - bank, 1 - bank, 1 - bank + rim, 1 - bank + rim, "rgba(122, 102, 68, 0.55)");
                if (!wW && !wN) fillTileRect(ctx, screenX, screenY, bank - rim, 1 - bank, bank, 1 - bank + rim, "rgba(122, 102, 68, 0.6)");

                // Recessed bank walls visible along top-left pond shores
                if (!wN) {
                    const a = tileUV(screenX, screenY, u0, v0);
                    const b = tileUV(screenX, screenY, u0, v1);
                    ctx.fillStyle = "#6c5838";
                    ctx.beginPath();
                    ctx.moveTo(a.x, a.y);
                    ctx.lineTo(b.x, b.y);
                    ctx.lineTo(b.x, b.y + waterDrop);
                    ctx.lineTo(a.x, a.y + waterDrop);
                    ctx.closePath();
                    ctx.fill();
                }
                if (!wE) {
                    const a = tileUV(screenX, screenY, u0, v0);
                    const b = tileUV(screenX, screenY, u1, v0);
                    ctx.fillStyle = "#866e49";
                    ctx.beginPath();
                    ctx.moveTo(a.x, a.y);
                    ctx.lineTo(b.x, b.y);
                    ctx.lineTo(b.x, b.y + waterDrop);
                    ctx.lineTo(a.x, a.y + waterDrop);
                    ctx.closePath();
                    ctx.fill();
                }
            });

            // Pass 2: Continuous recessed water surface using shared world-space gradient
            waterTiles.forEach(({ x, y, screenX, screenY }) => {
                const wN = this.hasWater(x - 1, y);
                const wE = this.hasWater(x, y - 1);
                const wS = this.hasWater(x + 1, y);
                const wW = this.hasWater(x, y + 1);

                const u0 = wN ? -seamOverlap : bank;
                const v0 = wE ? -seamOverlap : bank;
                const u1 = wS ? 1 + seamOverlap : 1 - bank;
                const v1 = wW ? 1 + seamOverlap : 1 - bank;

                fillTileRect(ctx, screenX, screenY, u0, v0, u1, v1, pondGrad, waterDrop);

                // Subtle deep-center shading away from shorelines
                if (wN || wE || wS || wW) {
                    const du0 = wN ? -seamOverlap : 0.24;
                    const dv0 = wE ? -seamOverlap : 0.24;
                    const du1 = wS ? 1 + seamOverlap : 0.76;
                    const dv1 = wW ? 1 + seamOverlap : 0.76;
                    fillTileRect(ctx, screenX, screenY, du0, dv0, du1, dv1, "rgba(3, 105, 161, 0.16)", waterDrop);
                }
            });

            // Pass 3: Gentle light water-shimmer lines
            waterTiles.forEach(({ screenX, screenY, hash }) => {
                const s1 = tileUV(screenX, screenY, 0.35 + hash * 0.14, 0.36 + hash * 0.12, waterDrop);
                const s2 = tileUV(screenX, screenY, 0.56 - hash * 0.10, 0.64 - hash * 0.08, waterDrop);
                ctx.strokeStyle = "rgba(224, 242, 254, 0.50)";
                ctx.lineWidth = 1.1;
                ctx.lineCap = "round";
                ctx.beginPath();
                ctx.moveTo(s1.x - 5, s1.y);
                ctx.lineTo(s1.x + 4, s1.y);
                ctx.moveTo(s2.x - 3.5, s2.y);
                ctx.lineTo(s2.x + 3.5, s2.y);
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
                    this.drawHouseSprite(ctx, screenX, screenY, item.tile);
                } else if (item.type === "tree") {
                    this.drawTreeSprite(ctx, screenX, screenY, item.x, item.y);
                }
            });
        },

        // Render house_small.webp grounded with daytime shadows on isometric tile
        drawHouseSprite(ctx, screenX, screenY, tile, isPreview = false) {
            const cx = screenX + TILE_WIDTH / 2;
            const cy = screenY + TILE_HEIGHT * 0.56;

            if (!isPreview) {
                // Directional cast shadow (top-left sun -> down-right cast)
                ctx.fillStyle = "rgba(15, 23, 42, 0.14)";
                ctx.beginPath();
                ctx.ellipse(cx + 6, cy + 4, 24, 12, 0.12, 0, Math.PI * 2);
                ctx.fill();

                // Grounded contact shadow beneath cottage base
                ctx.fillStyle = "rgba(15, 23, 42, 0.20)";
                ctx.beginPath();
                ctx.ellipse(cx, cy + 2, 20, 10, 0, 0, Math.PI * 2);
                ctx.fill();
            }

            const img = images.house_small;

            if (img && img.complete && img.naturalWidth > 0) {
                // Proportionally scaled so cottage sits squarely inside its diamond
                const destWidth = TILE_WIDTH * 1.18;
                const destHeight = destWidth; // 2048x2048 is 1:1

                const drawX = cx - destWidth / 2;
                const drawY = screenY + TILE_HEIGHT * 0.85 - destHeight * 0.887;

                ctx.drawImage(img, drawX, drawY, destWidth, destHeight);
            } else {
                // Fallback procedural isometric building
                this.drawProceduralHouse(ctx, screenX, screenY);
            }
        },

        // Fallback procedural building if sprite is not yet loaded
        drawProceduralHouse(ctx, screenX, screenY) {
            const w = TILE_WIDTH;
            const h = TILE_HEIGHT;
            const cx = screenX + w / 2;
            const cy = screenY + h / 2;
            const bHeight = 28;

            // Walls (Left & Right faces)
            ctx.fillStyle = "#e2e8f0";
            ctx.beginPath();
            ctx.moveTo(screenX + w * 0.22, cy);
            ctx.lineTo(cx, cy + h * 0.34);
            ctx.lineTo(cx, cy + h * 0.34 - bHeight);
            ctx.lineTo(screenX + w * 0.22, cy - bHeight);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = "#cbd5e1";
            ctx.beginPath();
            ctx.moveTo(cx, cy + h * 0.34);
            ctx.lineTo(screenX + w * 0.78, cy);
            ctx.lineTo(screenX + w * 0.78, cy - bHeight);
            ctx.lineTo(cx, cy + h * 0.34 - bHeight);
            ctx.closePath();
            ctx.fill();

            // Roof
            ctx.fillStyle = "#ef4444";
            ctx.beginPath();
            ctx.moveTo(cx, cy - bHeight - 12);
            ctx.lineTo(screenX + w * 0.8, cy - bHeight);
            ctx.lineTo(cx, cy + h * 0.35 - bHeight);
            ctx.lineTo(screenX + w * 0.2, cy - bHeight);
            ctx.closePath();
            ctx.fill();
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
        // Tile Highlights, Hover, & Placement Preview
        // --------------------------------------------------------------------
        drawHighlightsAndPreview(ctx) {
            // 1. Selected Building / Tile Highlight Ring (Bright Sky-Blue Glow)
            if (this.selectedTile && this.isValidTile(this.selectedTile.x, this.selectedTile.y)) {
                const { screenX, screenY } = gridToScreen(this.selectedTile.x, this.selectedTile.y);

                traceTileDiamond(ctx, screenX, screenY, 1.2);
                ctx.fillStyle = "rgba(14, 165, 233, 0.18)";
                ctx.fill();

                // Soft outer halo stroke
                ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
                ctx.lineWidth = 4.5;
                ctx.stroke();

                // Crisp sky-blue selection outline
                ctx.strokeStyle = "#0ea5e9";
                ctx.lineWidth = 2.1;
                ctx.stroke();
            }

            // 2. Hovered Tile & Placement / Move / Road Edit Preview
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
                    if (this.roadSubMode === "remove") {
                        const canRemove = tile.type === "road" && !tile.building;
                        traceTileDiamond(ctx, screenX, screenY, 1);
                        ctx.fillStyle = canRemove ? "rgba(239, 68, 68, 0.30)" : "rgba(239, 68, 68, 0.10)";
                        ctx.fill();

                        ctx.strokeStyle = canRemove ? "rgba(239, 68, 68, 0.34)" : "rgba(239, 68, 68, 0.18)";
                        ctx.lineWidth = 4.5;
                        ctx.stroke();

                        ctx.strokeStyle = canRemove ? "#ef4444" : "rgba(239, 68, 68, 0.50)";
                        ctx.lineWidth = canRemove ? 2.2 : 1.4;
                        ctx.stroke();
                    } else {
                        const canPlace = tile.type !== "water" && !tile.building;
                        traceTileDiamond(ctx, screenX, screenY, 1);
                        ctx.fillStyle = canPlace ? "rgba(16, 185, 129, 0.24)" : "rgba(239, 68, 68, 0.24)";
                        ctx.fill();

                        ctx.strokeStyle = canPlace ? "rgba(16, 185, 129, 0.32)" : "rgba(239, 68, 68, 0.30)";
                        ctx.lineWidth = 4.5;
                        ctx.stroke();

                        ctx.strokeStyle = canPlace ? "#10b981" : "#ef4444";
                        ctx.lineWidth = 2.0;
                        ctx.stroke();
                    }
                } else if (this.selectedTool === "residential") {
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

                    // Semi-transparent ghost preview of house_small
                    if (canPlace && images.house_small && images.house_small.complete) {
                        ctx.save();
                        ctx.globalAlpha = 0.65;
                        this.drawHouseSprite(ctx, screenX, screenY, tile, true);
                        ctx.restore();
                    }
                } else if (this.selectedTool === "move" && this.movingBuilding) {
                    const canMove = tile.type === "grass" && !tile.building;
                    traceTileDiamond(ctx, screenX, screenY, 1);
                    ctx.fillStyle = canMove ? "rgba(16, 185, 129, 0.26)" : "rgba(239, 68, 68, 0.26)";
                    ctx.fill();

                    ctx.strokeStyle = canMove ? "rgba(16, 185, 129, 0.34)" : "rgba(239, 68, 68, 0.32)";
                    ctx.lineWidth = 4.5;
                    ctx.stroke();

                    ctx.strokeStyle = canMove ? "#10b981" : "#ef4444";
                    ctx.lineWidth = 2.2;
                    ctx.stroke();

                    // Ghost preview of the relocated building on valid grass tiles
                    if (canMove) {
                        ctx.save();
                        ctx.globalAlpha = 0.68;
                        this.drawHouseSprite(ctx, screenX, screenY, tile, true);
                        ctx.restore();
                    }
                }
            }
        },

        // --------------------------------------------------------------------
        // Public State Serialization
        // --------------------------------------------------------------------
        getState() {
            return {
                gridSize: this.gridSize,
                grid: this.grid.map(row => row.map(tile => ({
                    x: tile.x,
                    y: tile.y,
                    type: tile.type,
                    building: tile.building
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
            if (state.gridSize && state.grid) {
                this.gridSize = state.gridSize;
                this.grid = state.grid;
            }
            if (state.camera) {
                this.camera.x = state.camera.x ?? this.camera.x;
                this.camera.y = state.camera.y ?? this.camera.y;
                this.camera.zoom = state.camera.zoom ?? this.camera.zoom;
            }
            this.render();
        }
    };

    window.CityCanvas = CityCanvas;

})(window);
