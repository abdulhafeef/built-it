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

function assert(condition, description) {
    if (!condition) throw new Error(description);
    checks++;
    output.textContent += "PASS " + description + "\n";
}

// Keep test writes in memory, with a new game instance on every reload.
window.chapterTestStorage = {
    getItem: key => saves.get(key) ?? null,
    setItem: (key, value) => saves.set(key, String(value)),
    removeItem: key => saves.delete(key)
};

async function loadCity(save) {
    if (save) saves.set(saveKey, JSON.stringify(save));
    frame?.remove();
    frame = document.createElement("iframe");
    frame.title = "Isolated test city";
    frame.width = "1024";
    frame.height = "680";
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

function build(game, variant) {
    const tile = roadside(game);
    game.city.selectCatalogItem(variant, true);
    game.city.handleTileClick(tile.x, tile.y);
    return tile.building?.variantId === variant;
}

function chapterState(solvedMissions = neighborhoodPuzzles.concat(bungalowPuzzles)) {
    return { currentIndex: 6, claimedIds: prerequisites, solvedMissions, pythonCorrectCount: 7 };
}

async function testBungalow(game) {
    game.quests.reset();
    assert(game.quests.getActiveQuest().id === "road_planner" && game.get("workshop-action").hidden,
        "New cities still start with Welcome, Mayor!");
    game.get("mission-action").click();
    game.get("mission-answer").value = "100";
    submit(game);
    assert(game.quests.state.solvedMissions.includes("road_planner") && game.city.guidedPlacement,
        "The original typed housing puzzle still unlocks guided placement");
    assert(build(game, "house_small") && build(game, "house_small"), "Two cottages can still be placed beside the road");
    game.get("city-quest-claim-btn").click();
    assert(game.quests.getActiveQuest().id === "first_shift" && build(game, "factory_small"),
        "The housing reward still opens The first shift");
    game.get("mission-action").click();
    game.get("mission-answer").value = "2";
    submit(game);
    assert(game.engine.getRawInventory().wood >= 2 && game.quests.getActiveProgress(game.quests.getActiveQuest()) === 2,
        "The first shift still grants wood and completes its objectives");
    game.get("city-quest-claim-btn").click();
    assert(game.quests.getActiveQuest().id === "plank_order" && build(game, "shop_supplies"),
        "The first shift still opens The first order and the supplies store can be placed");
    game.get("mission-action").click();
    const productionTile = game.city.grid.flat().find(tile => tile.building?.variantId === "shop_supplies");
    const queue = game.engine.getQueueForBuilding(game.city.getBuildingQueueKey(productionTile.building, productionTile.x, productionTile.y));
    queue.find(job => job.itemId === "planks").endTimestamp = Date.now() - 1;
    game.quests.refresh();
    game.get("mission-action").click();
    game.get("mission-action").click();
    game.get("mission-answer").value = "go";
    submit(game);
    game.get("city-quest-claim-btn").click();
    assert(game.quests.getActiveQuest().id === "growing_neighborhood" && !game.get("workshop-action").hidden,
        "Crafting, collecting and checking the first order still unlocks Bungalow Workshop");
    game.city.setTool("select");
    const xp = game.win.totalXp;
    game.get("workshop-action").click();
    choose(game, 1);
    submit(game);
    next(game, "1/4");
    choose(game, 1);
    submit(game);
    next(game, "2/4");
    order(game, ["bundles = 6", "bundles -= 2", "print(bundles)"]);
    submit(game);
    next(game, "3/4");
    game.get("mission-answer").value = "12";
    submit(game);
    assert(game.get("mission-title").textContent === "Workshop Completed!" && game.win.totalXp === xp + 40,
        "All bungalow exercises still lead to the 40 XP celebration");
    game.get("workshop-place-from-dialog").click();
    const tile = roadside(game);
    game.city.handleTileClick(tile.x, tile.y);
    assert(tile.building?.variantId === "house_medium" && game.get("city-quest-claim-btn").style.display !== "none",
        "Bungalow workshop still leads to placement and Claim Reward");
}

async function testPowerChapter(save) {
    let game = await loadCity(save);
    assert(game.engine.getCityLevel() === 4 && game.city.getCityStats().population === 55 && game.win.totalXp === 356 &&
        game.get("city-quest-progress").textContent === "1 / 2" && game.get("power-balance").textContent === "2 MW shortage",
        "An existing level 4, 55-population save opens Powering Up at 356 XP and 62/60 MW");
    assert(game.get("power-demand").textContent === "62 MW" && game.get("power-capacity").textContent === "60 MW" &&
        !game.get("city-quest-card").contains(game.get("workshop-replay")) && !game.get("workshop-practice").hidden,
        "The engineer shows live power values and Bungalow replay lives in Workshop Practice");
    game.crises.openModal();
    assert(game.get("mission-dialog").open && game.get("mission-title").textContent === "Engineering Workshop" &&
        game.win.CityChallengeSession === null, "An existing grid overload opens the engineering workshop");
    game.get("mission-hint").click();
    assert(game.get("mission-feedback").textContent.includes("Subtract"), "Diagnosis offers a subtraction hint");
    game.get("mission-answer").value = "10";
    submit(game);
    assert(game.get("mission-feedback").textContent.startsWith("Try again") && game.get("workshop-next").hidden,
        "An incorrect diagnosis can be retried");
    const code = game.get("mission-code").textContent;
    const temporaryTile = roadside(game);
    assert(build(game, "house_small"), "City demand can change during the workshop");
    assert(game.get("power-demand").textContent === "72 MW" && game.get("mission-code").textContent === code,
        "Live demand updates while challenge values stay fixed");
    game.get("mission-answer").value = "2";
    submit(game);
    next(game, "1/3");
    game.get("mission-close").click();
    temporaryTile.type = "grass";
    temporaryTile.building = null;
    game.city.notifyCityChanged();
    game = await loadCity();
    game.get("power-action").click();
    assert(game.get("workshop-challenge").value === "power_controller" && game.win.totalXp === 356,
        "Reload resumes the next exercise with unchanged XP");
    choose(game, 1);
    choose(game, 0, "workshop-repair");
    submit(game);
    assert(game.get("mission-feedback").textContent.startsWith("Try again"), "An incorrect replacement condition is rejected");
    choose(game, 1, "workshop-repair");
    submit(game);
    next(game, "2/3");
    submit(game);
    assert(game.get("mission-feedback").textContent.startsWith("Try again"), "Unordered generator code is rejected");
    order(game, ["total_mw = 0", "for generator in range(3):", "    total_mw += 20", "print(total_mw)"]);
    submit(game);
    assert(game.get("mission-title").textContent === "Engineering plans approved!" &&
        game.get("workshop-plans").textContent === "Your new power plant is ready for construction." &&
        game.get("power-preview").textContent.includes("120 MW projected grid capacity"),
        "Finishing all three exercises approves the plans and previews actual capacity");
    assert(game.win.totalXp === 356 && game.city.getPlacedVariantCount("service_solar") === 0,
        "Approval awards no XP and never auto-builds a plant");
    game.engine.economy.codeCoins = 100;
    game.engine.updateHUD();
    game.get("workshop-place-from-dialog").click();
    assert(!game.city.guidedPlacement && game.engine.getCodeCoins() === 100 &&
        game.get("mission-feedback").textContent.includes("150 coins"), "Unaffordable construction explains the cost without placing or charging");
    game.get("mission-close").click();
    assert(game.get("power-action").textContent === "Practice Python", "The assignment offers coin practice when funds are low");
    game.engine.economy.codeCoins = 250;
    game.engine.updateHUD();
    game.win.saveGameProgress();
    game = await loadCity();
    game.get("power-action").click();
    assert(game.city.guidedPlacement && game.city.selectedServiceVariant === "service_solar", "Saved plans resume in Power Plant placement mode");
    game.get("power-action").click();
    assert(!game.city.guidedPlacement && game.engine.getCodeCoins() === 250 && game.get("power-action").textContent === "Place Power Plant",
        "Cancelling placement spends nothing and keeps the plans ready");
    game.get("power-action").click();
    const ctx = game.city.ctx;
    const fill = ctx.fill;
    let gold = 0;
    ctx.fill = function (...args) {
        if (this.fillStyle === "#ffd153") gold++;
        return fill.apply(this, args);
    };
    game.city.render();
    ctx.fill = fill;
    assert(gold > 0, "Placement highlights available roadside tiles in gold");
    const invalid = roadside(game, false);
    game.city.handleTileClick(invalid.x, invalid.y);
    assert(!invalid.building && game.engine.getCodeCoins() === 250 &&
        game.get("city-quest-claim-btn").style.display === "none", "Invalid plots spend nothing and leave Claim Reward disabled");
    const valid = roadside(game);
    game.city.handleTileClick(valid.x, valid.y);
    assert(valid.building?.variantId === "service_solar" && game.engine.getCodeCoins() === 100 &&
        game.get("power-capacity").textContent === "120 MW", "Valid construction deducts exactly the catalog cost and supplies 60 MW");
    assert(!game.get("power-report").hidden && game.get("power-before").textContent.includes("62 MW demand / 60 MW") &&
        game.get("power-after").textContent.includes("62 MW demand / 120 MW") &&
        game.get("power-instructions").textContent.includes("Thanks") && game.get("hud-power-status").classList.contains("power-restored"),
        "Actual stability animates the HUD and shows before/after readings and a resident thank-you");
    assert(!game.crises.getActiveCrisis() && game.crises.state.resolvedCount === 1 && game.win.totalXp === 356,
        "The linked grid overload clears without the separate crisis reward");
    game = await loadCity();
    assert(!game.get("hud-power-status").classList.contains("power-restored") && game.get("power-report").hidden === false,
        "Reload preserves the grid report without repeating the celebration");
    game.engine.getXpBonusMultiplier = () => 2;
    game.get("city-quest-claim-btn").click();
    assert(game.win.totalXp === 456 && game.engine.getCodeCoins() === 400, "Claim grants exactly 300 coins and 100 XP");
    game.get("city-quest-claim-btn").click();
    game = await loadCity();
    game.get("power-workshop-replay").click();
    game.get("mission-answer").value = "2";
    submit(game);
    assert(game.win.totalXp === 456 && game.engine.getCodeCoins() === 400 && game.quests.claimActiveQuest() === null,
        "Repeated claim clicks, reload and replay leave the reward unchanged");
}

async function testExistingPlant(save) {
    let game = await loadCity({ ...save, cityCrisisState: { activeCrisisId: "traffic_jam" } });
    assert(build(game, "service_solar"), "Existing-plant fixture uses the actual catalog building");
    game.get("power-action").click();
    assert(game.get("mission-task").textContent.includes("maintenance"), "A city with spare power uses a maintenance diagnosis");
    game.get("mission-answer").value = "58";
    submit(game);
    next(game, "1/3");
    choose(game, 1);
    choose(game, 1, "workshop-repair");
    submit(game);
    next(game, "2/3");
    order(game, ["total_mw = 0", "for generator in range(3):", "    total_mw += 20", "print(total_mw)"]);
    submit(game);
    assert(game.get("workshop-place-from-dialog").textContent === "View Grid Report" && !game.city.guidedPlacement &&
        !game.get("hud-power-status").classList.contains("power-restored"), "A sufficient existing plant can be certified without construction or a false restoration");
    game.get("workshop-place-from-dialog").click();
    assert(game.crises.getActiveCrisis().id === "traffic_jam", "Certification leaves an active traffic crisis alone");
    game.crises.openModal();
    assert(game.win.CityChallengeSession.crisisId === "traffic_jam", "Traffic still opens its own rescue questions");
    game.get("challenge-modal-close").click();
    game.get("city-quest-claim-btn").click();
    assert(game.crises.getActiveCrisis().id === "traffic_jam" && game.city.getPlacedVariantCount("service_solar") === 1,
        "Claim preserves the traffic crisis and existing plant");

    game = await loadCity({
        ...save,
        cityQuestState: { ...chapterState(neighborhoodPuzzles.concat(bungalowPuzzles, powerPuzzles)),
            poweringUp: { baseline: { demand: 62, capacity: 60 } } },
        cityCrisisState: { activeCrisisId: "syntax_outbreak" }
    });
    game.win.triggerCityCrisis("grid_overload");
    assert(game.crises.getActiveCrisis().id === "syntax_outbreak", "A Chapter 2 grid trigger cannot replace an active syntax crisis");
    for (let i = 0; i < 7; i++) build(game, "house_small");
    assert(game.get("power-preview").textContent.includes("still short"), "Capacity preview warns when one plant will not meet demand");
    game.get("power-action").click();
    const tile = roadside(game);
    game.city.handleTileClick(tile.x, tile.y);
    assert(game.engine.services.powerShortage && game.get("city-quest-claim-btn").style.display === "none" &&
        game.get("power-report").hidden && game.crises.getActiveCrisis().id === "syntax_outbreak",
        "One plant does not falsely restore an oversized grid or clear an unrelated crisis");
    assert(build(game, "service_solar") && !game.engine.services.powerShortage &&
        game.crises.getActiveCrisis().id === "syntax_outbreak", "Added capacity restores the real grid while keeping the syntax crisis");

    game = await loadCity({
        ...save,
        cityQuestState: { ...chapterState(), claimedIds: prerequisites.concat("powering_up") }
    });
    assert(!game.quests.getActiveQuest() && !game.get("power-workshop-replay").hidden,
        "A save with the old Powering Up reward already claimed can practice the new workshop");
    game.get("power-workshop-replay").click();
    game.get("mission-answer").value = "2";
    submit(game);
    assert(game.win.totalXp === 356 && game.engine.getCodeCoins() === 1800 && !game.quests.claimActiveQuest(),
        "Practice on an old completed save cannot unlock another chapter reward");

    game = await loadCity({ ...save, cityCrisisState: {
        ticksSinceLastCrisis: 18, triggeredMilestones: ["m_6_buildings", "m_level_2"]
    } });
    assert(!game.crises.checkMilestones(), "The grid milestone skips its separate rescue during the active chapter");
    assert(game.crises.onEconomyTick()?.id === "syntax_outbreak",
        "Automatic crisis selection still permits non-grid crises during the chapter");
}

async function run() {
    const html = await (await fetch("index.html")).text();
    page = html.replace("<head>", `<head><script>
        for (const method of ["getItem", "setItem", "removeItem"]) {
            const original = Storage.prototype[method];
            Storage.prototype[method] = function (...args) {
                if (this === localStorage) return parent.chapterTestStorage[method](...args);
                return original.apply(this, args);
            };
        }
    <\/script>`);
    const fresh = await loadCity();
    fresh.win.saveGameProgress();
    const setup = currentSave();
    setup.totalXp = setup.checkpointXp = 356;
    setup.codeCoins = 3000;
    setup.cityQuestState = chapterState();
    let fixture = await loadCity(setup);
    for (const variant of ["house_small", "house_small", "house_medium", "shop_supplies", "shop_supplies"]) {
        if (!build(fixture, variant)) throw new Error("Could not seed the existing city");
    }
    fixture.win.saveGameProgress();
    const save = currentSave();
    save.cityQuestState = chapterState();
    save.codeCoins = 1800;
    save.cityCrisisState = { activeCrisisId: "grid_overload" };
    await testPowerChapter(save);
    await testExistingPlant(save);
    saves.clear();
    fixture = await loadCity();
    await testBungalow(fixture);
    output.textContent += "CHAPTER TESTS COMPLETE: " + checks + " PASSED";
    document.title = "Chapter Gameplay Tests Passed";
}

run().catch(error => {
    output.textContent += "FAIL " + (error.stack || error.message);
    document.title = "Chapter Gameplay Tests Failed";
});
