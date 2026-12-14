"use strict";

const opening = prerequisites.concat("powering_up");
const existingTrophies = ["first_build", "neighborhood_founder", "industrial_pioneer", "first_delivery",
    "python_apprentice", "bungalow_architect", "power_engineer", "growing_community", "rising_city"];
let visualFixture;

const system = (game, name) => game.win.eval(name);
function mission(game, text) {
    const chosen = [...game.get("living-actions").querySelectorAll("button")].find(btn => btn.textContent.includes(text));
    if (!chosen) throw new Error("Missing mission action: " + text + " · " + game.get("living-actions").textContent);
    chosen.click();
}
function answer(game, value) {
    game.get("mission-answer").value = value;
    submit(game);
}
function nextMission(game) { game.get("workshop-place-from-dialog").click(); }
function claim(game, coins, xp) {
    const beforeCoins = game.engine.getCodeCoins();
    const beforeXp = game.win.totalXp;
    const result = game.quests.claimActiveQuest();
    assert(result && game.engine.getCodeCoins() === beforeCoins + coins && game.win.totalXp === beforeXp + xp,
        "Claim gives exactly " + coins + " coins and " + xp + " XP");
    assert(game.quests.claimActiveQuest() === null, "Claim cannot pay twice");
}

async function fixture() {
    const fresh = await loadCity();
    fresh.win.saveGameProgress();
    const seed = currentSave();
    seed.checkpointXp = seed.totalXp = 456;
    seed.codeCoins = 15500;
    seed.cityQuestState = { claimedIds: opening, solvedMissions: neighborhoodPuzzles.concat(bungalowPuzzles, powerPuzzles), collapsed: false };
    seed.cityCrisisState = { activeCrisisId: "syntax_outbreak", resolvedCount: 0 };
    const game = await loadCity(seed);
    for (const id of ["house_small", "house_small", "house_medium", "factory_small", "shop_supplies", "service_solar"]) {
        if (!build(game, id)) throw new Error("Could not build " + id);
    }
    const healthy = currentSave();
    for (const id of ["house_duplex", "house_apartment"]) {
        const tile = roadside(game);
        tile.type = "residential";
        tile.building = { id: id + "_" + tile.x + "_" + tile.y + "_" + Date.now(), variantId: id, tier: 1 };
    }
    game.city.notifyCityChanged();
    game.win.saveGameProgress();
    const save = currentSave();
    save.codeCoins = 12754;
    save.unlockedAchievements = existingTrophies;
    save.mayorLegacy = { pinnedGoal: "growing_community", completedGoals: ["growing_community"] };
    return { healthy, save };
}

async function testWaterAndBudget(save, healthy) {
    let game = await loadCity({ ...healthy, codeCoins: 0 });
    mission(game, "Audit Water Use");
    assert(game.get("living-notes").textContent.includes("We have water today"), "Healthy cities get planning dialogue");
    answer(game, "61"); nextMission(game);
    mission(game, "Fix the Calculation");
    assert(game.get("mission-task").textContent.includes("spare capacity"), "Healthy diagnosis teaches reserve instead of inventing an outage");
    game.get("mission-close").click();
    assert(game.engine.getCodeCoins() === 0, "Old coin balance is preserved on migration");

    game = await loadCity(save);
    const stats = game.city.getCityStats();
    const budget = system(game, "CityBudget");
    const report = budget.breakdown(stats);
    assert(game.engine.getCityLevel() === 4 && game.win.totalXp === 456 && game.engine.getCodeCoins() === 12754 &&
        stats.population === 260 && stats.services.powerDemand === 134 && stats.services.powerCapacity === 120 &&
        stats.services.waterDemand === 125 && stats.services.waterCapacity === 80 &&
        stats.happinessPct === 76 && game.win.unlockedAchievements.size === 9 &&
        currentSave().mayorLegacy.completedGoals.length === 1 && game.crises.state.activeCrisisId === "syntax_outbreak",
        "The migrated fixture matches the 260-resident city with both shortages, nine trophies, one goal and Syntax Outbreak");
    assert(report.gross === 149 && report.collected === 113 && report.expenses === 15 && report.net === 98 &&
        stats.goodsPerTick === 1, "Financial cycle collects 98 net coins from 149 gross; goods remain separate");
    game.get("chapter-map-btn").click();
    assert(game.get("chapter-map-list").children.length === 6 &&
        game.get("chapter-map-list").textContent.includes("Current"), "Chapter map displays six chapters and highlights the current story");
    game.get("chapter-map").close();
    game.get("living-goals-btn").click();
    assert(game.get("living-goals").open && game.quests.getActiveQuest().id === "water_for_everyone",
        "Existing goals stay accessible while Chapter 3 has assignment priority");
    game.get("living-goals").close();

    budget.setData(95000);
    game.win.saveGameProgress();
    game = await loadCity();
    assert(currentSave().budgetProgress >= 95000 && game.engine.processEconomyTick().coinsEarned === 0,
        "Partial active collection progress survives reload without paying early");
    system(game, "CityBudget").setData(120000);
    assert(game.engine.processEconomyTick().coinsEarned === 98 && game.engine.getCodeCoins() === 12852,
        "A full financial cycle pays exact net revenue once");
    game = await loadCity();
    assert(game.engine.processEconomyTick().coinsEarned === 0 && game.engine.getCodeCoins() === 12852,
        "A reload cannot pay the same cycle again");

    mission(game, "Audit Water Use");
    game.get("mission-hint").click();
    assert(game.get("mission-feedback").textContent.includes("sum()"), "Beginner list exercise includes an actionable hint");
    answer(game, "80");
    assert(game.get("mission-feedback").textContent.includes("Try again"), "Wrong audit answer leaves progress unchanged");
    answer(game, "125"); nextMission(game);
    game = await loadCity();
    mission(game, "Fix the Calculation");
    choose(game, 3); choose(game, 1, "workshop-repair");
    submit(game); nextMission(game);
    assert(game.get("living-notes").textContent.includes("14 MW short") &&
        game.get("living-notes").textContent.includes("45 kL short"), "Recovery shows both live deficits");
    const low = game.engine.economy.codeCoins;
    game.engine.economy.codeCoins = 0;
    game.quests.refresh();
    mission(game, "Earn Coins");
    assert(game.win.CityChallengeSession.mode === "practice", "Low funds lead to immediate Python coin practice");
    assert(game.get("mission-dialog").open && game.get("mission-close").getBoundingClientRect().width > 0,
        "The active Academy dialog exposes a close control");
    game.get("mission-close").click();
    game.engine.economy.codeCoins = low;
    game.quests.refresh();
    assert(build(game, "service_water") && build(game, "service_solar"), "Either-first construction works with the existing Water Tower and Power Plant");
    mission(game, "Confirm Both Utilities");
    mission(game, "Verify the Grid");
    assert(game.get("living-notes").textContent.includes("Before:") &&
        game.get("living-notes").textContent.includes("Thank you"), "Verified utilities show a before reading and resident thanks");
    claim(game, 150, 60);
    assert(game.crises.state.activeCrisisId === "syntax_outbreak", "Water chapter preserves the active independent crisis");
    return game;
}

function testStreets(game) {
    mission(game, "Record Connections");
    mission(game, "Debug the Signal");
    choose(game, 3); choose(game, 0, "workshop-repair"); submit(game); nextMission(game);
    mission(game, "Learn the Route Algorithm");
    choose(game, 1); submit(game); nextMission(game);
    mission(game, "Choose Route");
    const roads = system(game, "CityRoads");
    const graph = roads.get();
    const from = [...graph.sites.values()].find(site => site.spec.id === "shop_supplies");
    const to = graph.homes.find(home => roads.route(graph, from.id, home.id).length > 1);
    game.get("route-from").value = from.id;
    game.get("route-to").value = from.id;
    game.get("route-apply").click();
    assert(game.get("route-feedback").textContent.includes("No road route"), "Invalid route gives correction without advancing");
    game.get("route-to").value = to.id;
    game.get("route-apply").click();
    const path = roads.route(graph, from.id, to.id);
    assert(path.length > 1 && path.every((point, index) => !index ||
        Math.abs(point.x - path[index - 1].x) + Math.abs(point.y - path[index - 1].y) === 1),
        "Route follows real adjacent road connections");

    const life = system(game, "CityLife");
    life.update(.05, game.city);
    const moving = life.drawItems();
    life.update(.12, game.city);
    assert(!moving.length && !life.drawItems().length, "No ambient cars or pedestrians on idle roads");
    life.festival(true);
    assert(!life.drawItems().length, "Festival has no oversized figures");
    life.festival(false);
    assert(!life.launch([path[0], path[0]], () => {}), "A journey cannot jump between invalid road links");
    mission(game, "Start Test Journey");
    life.update(.1, game.city);
    const courier = life.drawItems()[0];
    assert(life.inJourney() && life.drawItems().length === 1 && courier.agent.from === path[0] &&
        courier.agent.to === path[1] && (courier.x !== path[0].x || courier.y !== path[0].y),
        "Only the test courier moves along the selected road");
    const blocked = game.city.grid[path[1].y][path[1].x];
    blocked.type = "grass";
    game.city.notifyCityChanged();
    life.update(.05, game.city);
    assert(!life.inJourney(), "Updating roads interrupts stale journeys instead of traveling across grass");
    blocked.type = "road";
    game.city.notifyCityChanged();
    game.get("city-life-mode").value = "off";
    game.get("city-life-mode").dispatchEvent(new game.win.Event("change"));
    mission(game, "Confirm Journey");
    assert(life.drawItems().length === 0 && currentSave().cityLifeMode === "off",
        "Animation opt-out is persisted and immediate journey completion still advances");
    claim(game, 180, 70);
}

async function testHealthAndTrade(game) {
    mission(game, "Record Resident Request");
    mission(game, "Write the Coverage Rule");
    answer(game, "<="); nextMission(game);
    mission(game, "Show Coverage");
    const graph = system(game, "CityRoads").get();
    assert(graph.cover.size === 0, "Homes are underserved before a road-connected hospital exists");
    const plot = roadside(game);
    const forecast = system(game, "Construction").project(game.city, game.city.CATALOG.community_hospital, plot.x, plot.y);
    assert(forecast.after.coveredHomes > 0, "Roadside hospital preview forecasts served homes");
    assert(build(game, "community_hospital") && game.city.getCityStats().coveredHomes === forecast.after.coveredHomes,
        "Actual hospital coverage agrees with the placement forecast");
    game = await loadCity();
    mission(game, "Use Existing Hospital");
    mission(game, "Verify Coverage");
    claim(game, 200, 80);

    mission(game, "Accept Supplies Contract");
    mission(game, "Check Stock with Python");
    answer(game, "FALSE"); nextMission(game);
    mission(game, "Check the Loading Script");
    order(game, ["packed = 0", "for box in range(3):", "    packed += 1", "print(packed)"]);
    submit(game); nextMission(game);
    const trade = system(game, "CityTrade");
    assert(trade.stock().some(item => item.missing) && !trade.reserve(), "Missing materials cannot start a delivery");
    const sites = system(game, "CityRoads").get().sites;
    const factory = [...sites.values()].find(site => site.spec.id === "factory_small");
    const store = [...sites.values()].find(site => site.spec.id === "shop_supplies");
    while ((game.engine.getRawInventory().wood || 0) < 4) {
        const result = game.engine.startFactoryProduction(factory.id, factory.spec.id, "wood");
        if (!result.ok) throw new Error(result.reason);
        result.slot.endTimestamp = Date.now() - 1;
        game.engine.collectFactoryProduction(factory.id, result.slot.uid);
    }
    for (const material of ["planks", "planks", "nails"]) {
        const result = game.engine.startCommercialCraft(store.id, store.spec.id, material);
        if (!result.ok) throw new Error(result.reason);
        if (material === "nails") {
            assert(trade.report().some(line=>line.includes("Materials committed")) && !trade.reserve(),
                "Queued products do not demand a second set of materials or become deliverable before collection");
        }
        result.slot.endTimestamp = Date.now() - 1;
        game.engine.collectCommercialCraft(store.id, result.slot.uid);
    }
    mission(game, "Check Finished Stock");
    const plankStock = game.engine.getFinishedInventory().planks;
    assert(trade.reserve() && !trade.reserve() && game.engine.getFinishedInventory().planks === plankStock - 2,
        "Dispatch reserves finished inventory exactly once");
    game = await loadCity();
    const restored = system(game, "CityTrade");
    assert(restored.getOrder().state === "dispatched" && (game.engine.getFinishedInventory().planks || 0) === plankStock - 2,
        "Reserved cargo and pending delivery survive reload");
    mission(game, "Return Reserved Cargo");
    assert(game.engine.getFinishedInventory().planks === plankStock && !restored.cancelShipment(),
        "Cancellation returns the exact cargo once");
    mission(game, "Reserve Goods & Dispatch");
    mission(game, "Review Arrival");
    mission(game, "Record Receipt");
    claim(game, 250, 100);
    assert(game.crises.state.activeCrisisId === "syntax_outbreak" && game.win.unlockedAchievements.has("supply_chain_expert"),
        "Completing all six chapters preserves the unrelated crisis and awards the trade trophy");
    game.get("living-festival-btn").click();
    game.get("festival-skip").click();
    assert(game.win.unlockedAchievements.has("city_festival") && currentSave().livingChapters.festival &&
        !system(game, "LivingChapters").finishFestival(), "Festival may be skipped and grants its permanent cosmetics only once");
    game.city.openShop("decorations");
    assert(game.get("city-shop-grid").querySelector('[data-shop-variant="festival_banner"]'),
        "Festival Banner appears in the existing decoration shop");
    game.city.closeShop();
    game = await loadCity();
    assert(game.get("living-festival-btn").hidden && game.win.unlockedAchievements.has("city_festival") &&
        !game.get("living-trade-btn").hidden && !game.get("mayor-goals").hidden, "After reload, repeat contracts and Mayor's Goals stay available");
    game.get("living-trade-btn").click();
    game.get("trade-actions").querySelector("button").click();
    assert(!system(game, "CityTrade").accept(false) && game.get("trade-report").textContent.includes("Finished stock"),
        "Repeat contract opens with stock requirements and cannot be spammed");
}

async function freshCampaign() {
    frame?.remove();
    frame = null;
    saves.clear();
    const game = await loadCity();
    await testBungalow(game);
    // The early claim path includes Growing Neighborhood, Python Apprentice and Open for Business.
    for (const id of ["growing_neighborhood", "python_apprentice", "open_for_business"]) {
        assert(game.quests.getActiveQuest().id === id && game.quests.claimActiveQuest(), "Fresh campaign claims " + id);
    }
    game.get("power-action").click();
    const totals = game.engine.services;
    answer(game, String(Math.abs(totals.powerDemand - totals.powerCapacity)));
    game.get("workshop-next").click();
    choose(game, 1); choose(game, 1, "workshop-repair");
    submit(game); game.get("workshop-next").click();
    order(game, ["total_mw = 0", "for generator in range(3):", "    total_mw += 20", "print(total_mw)"]);
    submit(game);
    game.get("workshop-place-from-dialog").click();
    const plot = roadside(game);
    game.city.handleTileClick(plot.x, plot.y);
    acceptConstruction(game);
    claim(game, 300, 100);
    assert(game.quests.getActiveQuest().id === "water_for_everyone", "Fresh Chapter 2 completion opens Water for Everyone");
    mission(game, "Audit Water Use");
    answer(game, String(game.engine.services.waterDemand)); nextMission(game);
    mission(game, "Fix the Calculation");
    choose(game, 3); choose(game, 1, "workshop-repair"); submit(game); nextMission(game);
    mission(game, "Confirm Both Utilities");
    mission(game, "Verify the Grid");
    claim(game, 150, 60);
    testStreets(game);
    game.crises.triggerCrisis("syntax_outbreak", { force: true });
    await testHealthAndTrade(game);
    const records = currentSave().challengeCredit;
    const types = {audit_water_use:"output",diagnose_water_capacity:"bug",repair_traffic_signal:"bug",
        select_delivery_route:"mcq",calculate_health_coverage:"code-choice",check_material_stock:"output",
        manufacture_contract_goods:"code-builder",power_diagnosis:"calculation",power_generators:"code-builder",
        bungalow_inspection:"bug",bungalow_delivery:"code-builder",bungalow_tiles:"output"};
    assert(Object.entries(types).every(([id,type])=>records.filter(r => r.id === "workshop:"+id && r.solved && r.type === type).length === 1),
        "Individual campaign exercises record the correct format once through all six chapters");
    assert(currentSave().livingChapters.festival, "A fresh city can play continuously from Welcome, Mayor! through the City Festival");
}

async function runLivingTests() {
    await prepareTestPage();
    const { save, healthy } = await fixture();
    visualFixture = save;
    let game = await testWaterAndBudget(save, healthy);
    testStreets(game);
    await testHealthAndTrade(game);
    game = await loadCity(save, { width: 390, height: 740 });
    game.get("chapter-map-btn").click();
    const map = game.get("chapter-map").getBoundingClientRect();
    assert(map.width <= 390 && map.height <= 740, "Chapter Map fits a mobile viewport");
    await freshCampaign();
    assert(browserErrors.length === 0, ["No unexpected JavaScript or console errors", ...browserErrors].join(" · "));
    output.textContent += "LIVING TESTS COMPLETE: " + checks + " PASSED";
}

if (document.currentScript.dataset.autorun !== "false") runLivingTests().catch(error => { output.textContent += "FAIL " + (error.stack || error.message); });
