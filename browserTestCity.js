"use strict";

const output = document.getElementById("test-output");
const saves = new Map();
const saveKey = "BUILD_IT_SAVE";
const prerequisites = ["road_planner", "first_shift", "plank_order", "growing_neighborhood", "python_apprentice", "open_for_business"];
const neighborhoodPuzzles = prerequisites.slice(0, 3);
const bungalowPuzzles = ["bungalow_budget", "bungalow_inspection", "bungalow_delivery", "bungalow_tiles"];
const powerPuzzles = ["power_diagnosis", "power_controller", "power_generators"];

let page;
let frame;
let checks = 0;
const browserErrors = [];

function assert(condition, description) {
    if (!condition) throw new Error(description);
    checks++;
    output.textContent += "PASS " + description + "\n";
}

// Keep test writes in memory, with a new game instance on every reload.
window.reportBrowserError = message => browserErrors.push(String(message));
window.chapterTestStorage = {
    getItem: key => saves.get(key) ?? null,
    setItem: (key, value) => saves.set(key, String(value)),
    removeItem: key => saves.delete(key)
};

async function loadCity(save, { width = 1024, height = 680 } = {}) {
    frame?.remove();
    if (save) saves.set(saveKey, JSON.stringify(save));
    frame = document.createElement("iframe");
    frame.title = "Isolated test city";
    frame.width = width;
    frame.height = height;
    frame.srcdoc = page;
    const loaded = new Promise(resolve => frame.addEventListener("load", resolve, { once: true }));
    document.body.append(frame);
    await loaded;
    const win = frame.contentWindow;
    if (!win.CityCanvas?.canvas) throw new Error("The game did not initialize");
    // Steps advance the economy explicitly so wall-clock income cannot affect assertions.
    win.clearInterval(win.CityEngine.economyTickTimer);
    return {
        win,
        city: win.CityCanvas,
        engine: win.CityEngine,
        quests: win.CityQuestManager,
        crises: win.CityCrisisManager,
        get: id => win.document.getElementById(id)
    };
}

function currentSave() {
    return JSON.parse(saves.get(saveKey));
}

function submit(game) {
    game.get("mission-form").requestSubmit(game.get("mission-check"));
}

function choose(game, index, name = "workshop-option") {
    game.get("workshop-controls").querySelectorAll('input[name="' + name + '"]')[index].click();
}

function next(game, count) {
    assert(!game.get("workshop-next").hidden && game.get("mission-prize").textContent.includes(count),
        "Correct answer shows Next Challenge and " + count);
    game.get("workshop-next").click();
}

function order(game, target) {
    const rows = game.get("workshop-controls").querySelector("ol");
    target.forEach((text, index) => {
        let current = Array.from(rows.children).findIndex(row => row.querySelector("code").textContent === text);
        while (current > index) {
            rows.children[current].querySelector("button").click();
            current--;
        }
    });
}

function roadside(game, valid = true) {
    return game.city.grid.flat().find(tile => tile.type === "grass" && !tile.building &&
        game.city.isBuildingRoadConnected(tile.x, tile.y) === valid);
}

function acceptConstruction(game) {
    if (game.get("construction-warning").open) game.get("construction-confirm").click();
}

function build(game, variant) {
    const tile = roadside(game);
    game.city.selectCatalogItem(variant, true);
    game.city.handleTileClick(tile.x, tile.y);
    acceptConstruction(game);
    return tile.building?.variantId === variant;
}

async function prepareTestPage() {
    const html = await (await fetch("index.html")).text();
    page = html.replace("<head>", `<head><script>
        window.legacyFixture = true;
        addEventListener("error", event => {
            if (event.message) parent.reportBrowserError(event.message);
        });
        addEventListener("unhandledrejection", event => parent.reportBrowserError(event.reason));
        const consoleError = console.error;
        console.error = (...args) => {
            parent.reportBrowserError(args.join(" "));
            consoleError.apply(console, args);
        };
        for (const method of ["getItem", "setItem", "removeItem"]) {
            const original = Storage.prototype[method];
            Storage.prototype[method] = function (...args) {
                if (this === localStorage) return parent.chapterTestStorage[method](...args);
                return original.apply(this, args);
            };
        }
    <\/script>`);
}
