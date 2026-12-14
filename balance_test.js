"use strict";

let visualFixture;
const claimedStory = prerequisites.concat("powering_up");
const earnedTrophies = ["first_build", "neighborhood_founder", "industrial_pioneer", "first_delivery",
    "python_apprentice", "bungalow_architect", "power_engineer", "growing_community", "rising_city"];

async function seedBalanceCity() {
    const fresh = await loadCity();
    fresh.win.saveGameProgress();
    const seed = currentSave();
    seed.totalXp = seed.checkpointXp = 456;
    seed.codeCoins = 4000;
    const game = await loadCity(seed);
    for (const variant of ["house_small", "house_small", "house_medium", "factory_small", "shop_supplies", "service_solar"]) {
        if (!build(game, variant)) throw new Error("Could not build baseline fixture: " + variant);
    }
    game.win.saveGameProgress();
    const baseline = currentSave();
    baseline.cityQuestState = { claimedIds: claimedStory, solvedMissions:
        neighborhoodPuzzles.concat(bungalowPuzzles, powerPuzzles), collapsed: false };
    baseline.cityCrisisState = { activeCrisisId: "traffic_jam", resolvedCount: 0 };
    // The old save predates permit tracking. Use the actual catalog variant and the old placement record shape.
    const owned = structuredClone(baseline);
    const tile = roadside(game);
    tile.type = "residential";
    tile.building = { variantId: "house_duplex", tier: 1, id: "house_duplex_" + tile.x + "_" + tile.y + "_" + Date.now() };
    owned.cityCanvasState = game.city.getState();
    owned.unlockedAchievements = earnedTrophies;
    owned.mayorLegacy = { pinnedGoal: "growing_community", completedGoals: ["growing_community"] };
    delete owned.constructionPermits;
    return { baseline, owned };
}

function answerPermit(game, value) {
    game.get("mission-answer").value = value;
    game.get("mission-form").requestSubmit(game.get("mission-check"));
}

async function checkOwnedCity(owned) {
    let game = await loadCity(owned);
    const stats = game.city.getCityStats();
    assert(game.engine.getCityLevel() === 4 && game.win.totalXp === 456 && stats.population === 130 &&
        stats.services.powerDemand === 92 && stats.services.powerCapacity === 120 &&
        stats.services.waterDemand === 87 && stats.services.waterCapacity === 80 &&
        game.win.unlockedAchievements.size === 9 && currentSave().mayorLegacy.completedGoals.length === 1,
        "Isolated fixture matches Level 4, 456 XP, 130 residents, 92/120 MW, 87/80 kL, 9 earned trophies and 1/3 goals");
    assert(currentSave().constructionPermits.includes("house_duplex"), "An owned Duplex automatically grants its permit");
    assert(stats.happiness.normal === 100 && stats.happinessPct === 88 && game.get("stats-happiness").textContent === "88%",
        "Capped happiness loses 12 points during water shortage");
    assert(game.get("hud-utility-warnings").textContent.includes("Water short by 7 kL") &&
        game.get("hud-crisis-alert").textContent.includes("Traffic Jam"), "Water shortage and traffic crisis appear independently");
    game.get("living-goals-btn").click();
    assert(game.get("standalone-goal-bar").value === 100 &&
        game.get("standalone-goal-progress").textContent.includes("Current population: 130") &&
        !game.get("standalone-goal-progress").textContent.includes("130 / 75"), "Completed goal displays target, live count and capped progress");
    game.get("mayor-view-honors").click();
    assert(!game.get("mayor-goal-honors").hidden, "View Recognition opens the completed goal honors");
    game.get("living-goals").close();
    const traffic = game.crises.state.activeCrisisId;
    assert(build(game, "service_water") && game.city.getCityStats().happinessPct === 100 &&
        game.get("stats-happiness").textContent === "100%", "A Water Tower restores normal happiness immediately");
    assert(game.crises.state.activeCrisisId === traffic &&
        currentSave().mayorLegacy.completedGoals.includes("reliable_grid"), "Utility recovery completes Reliable Grid and preserves Traffic Jam");
    const rates = game.city.getCityStats();
    const tick = game.engine.processEconomyTick();
    assert(tick.coinsEarned === 0 && tick.goodsProduced === rates.goodsPerTick &&
        tick.goodsConsumed === rates.goodsConsumedPerTick, "Goods match the forecast while coins wait for the financial cycle");
    game = await loadCity();
    assert(game.win.unlockedAchievements.size === 9 && currentSave().constructionPermits.includes("house_duplex"),
        "Reload preserves trophies and owned permits");
}

async function checkPurchases(baseline) {
    let game = await loadCity(baseline);
    const coins = game.engine.getCodeCoins();
    game.city.selectCatalogItem("house_duplex");
    assert(game.get("mission-dialog").open, "A new Duplex requires a permit");
    game.get("mission-close").click();
    assert(game.engine.getCodeCoins() === coins && game.city.getPlacedVariantCount("house_duplex") === 0,
        "Cancelling a permit changes neither coins nor city layout");
    game.city.selectCatalogItem("house_duplex");
    answerPermit(game, "74");
    assert(game.get("mission-feedback").textContent.startsWith("Try again"), "Wrong permit answer provides a retry");
    answerPermit(game, "75");
    assert(!game.get("mission-dialog").open && game.city.selectedTool === "residential" &&
        game.engine.getCodeCoins() === coins && game.win.totalXp === 456, "Approved permit enters placement without cost or XP");
    const permitRecord = currentSave().challengeCredit.find(r => r.id === "workshop:permit_house_duplex");
    assert(permitRecord?.solved && !permitRecord.firstCorrect && permitRecord.type === "output",
        "Permit retry keeps the initial mistake and records one solved prediction");
    const tile = roadside(game);
    const result = game.win.eval("Construction").project(game.city, game.city.CATALOG.house_duplex, tile.x, tile.y);
    assert(result.population.join() === "55,130" && result.utilities[0].after === "92/120" &&
        result.utilities[1].after === "87/80" && !tile.building, "Non-mutating connected forecast matches the actual Duplex design");
    game.city.handleTileClick(tile.x, tile.y);
    game.city.handleTileClick(tile.x, tile.y);
    assert(game.get("construction-warning").open && game.engine.getCodeCoins() === coins,
        "Rapid placement clicks cannot buy while awaiting confirmation");
    assert(game.get("construction-warning-details").textContent.includes("7 kL"), "Confirmation names the exact projected shortage");
    game.get("construction-cancel").click();
    assert(!tile.building && game.engine.getCodeCoins() === coins, "Cancelling construction never charges");
    game.city.handleTileClick(tile.x, tile.y);
    game.get("construction-review").click();
    assert(game.city.activeShopTab === "community" && game.engine.getCodeCoins() === coins,
        "Review Utilities opens the Community shop without charging");
    game.city.selectCatalogItem("house_duplex");
    assert(!game.get("mission-dialog").open, "Approved permit is reused");
    game.city.handleTileClick(tile.x, tile.y);
    game.get("construction-confirm").click();
    game.get("construction-confirm").click();
    const actual = game.city.getCityStats();
    assert(game.engine.getCodeCoins() === coins - 300 && game.city.selectedTool === "select" &&
        actual.population === result.after.population && actual.happinessPct === result.after.happinessPct &&
        actual.services.waterDemand === result.after.services.waterDemand && actual.coinsPerTick === result.after.coinsPerTick,
        "Single confirmed purchase charges once, returns to Inspect and matches the preview");
    game = await loadCity();
    assert(build(game, "house_duplex"), "Reload keeps the permit and allows a second legal Duplex");
    const quotaCoins = game.engine.getCodeCoins();
    const quotaTile = roadside(game);
    game.city.selectCatalogItem("house_duplex");
    game.city.handleTileClick(quotaTile.x, quotaTile.y);
    assert(game.city.getPlacedVariantCount("house_duplex") === 2 && quotaCoins === game.engine.getCodeCoins() &&
        !game.get("construction-warning").open, "Placement path enforces the catalog quota");
    game.city.selectCatalogItem("house_apartment");
    assert(game.get("mission-title").textContent.includes("Apartment"), "City Apartment has its own permit");
    answerPermit(game, "FITS");
    assert(currentSave().constructionPermits.includes("house_apartment") && game.engine.getCodeCoins() === quotaCoins,
        "Conditional permit is saved without charging");
    const towerSave = currentSave();
    towerSave.totalXp = towerSave.checkpointXp = 510;
    game = await loadCity(towerSave);
    game.city.selectCatalogItem("house_tower");
    answerPermit(game, "220");
    assert(currentSave().constructionPermits.includes("house_tower"), "Tower loop permit is supported at its catalog level");
    game.city.selectCatalogItem("nature_tree");
    game.get("keep-building").click();
    const plot = roadside(game);
    game.city.handleTileClick(plot.x, plot.y);
    assert(game.city.selectedTool === "parks", "Keep Building preserves repeat placement when enabled");
}

async function checkCombinedMilestones(baseline) {
    const game = await loadCity({ ...baseline, unlockedAchievements: earnedTrophies.slice(0, 7) });
    assert(build(game, "house_medium") && game.city.getCityStats().population === 80,
        "A single eligible purchase reaches the housing target with healthy utilities");
    const notice = game.get("toast-container");
    assert(notice.children.length === 1 && notice.textContent.includes("1 trophy unlocked and 2 goals completed") &&
        typeof notice.querySelector(".toast-action")?.onclick === "function" &&
        currentSave().mayorLegacy.completedGoals.length === 2,
        "One city action consolidates its new trophy and both goals with a Trophy Room link");
}

async function checkInterface(baseline) {
    const game = await loadCity(baseline);
    const view = game.win;
    assert(view.eval("CityBalance.happiness(140,{powerShortage:true,waterShortage:true}).value") === 76 &&
        view.eval("CityBalance.happiness(30,{powerShortage:true,waterShortage:true}).value") === 25,
        "Two shortages apply 24 points and respect the minimum");
    const coverage = view.eval("ChallengeCredit");
    coverage.record("test:bug", "bug", false);
    coverage.record("test:bug", "bug", true);
    coverage.record("test:bug", "bug", true);
    assert(coverage.totals().correct.bug === 1 && coverage.totals().attempts.bug === 1 &&
        coverage.totals().firstCorrect.bug === 0, "Repeated answers add one credit and preserve first-attempt accuracy");
    coverage.record("test:bug", "bug", false, true);
    assert(coverage.totals().correct.bug === 1 && !coverage.totals().attempts.bug,
        "A wrong legacy answer does not erase city credit or count separately for accuracy");
    coverage.record("test:bug", "bug", true, true);
    assert(coverage.totals().correct.bug === 0,
        "A legacy success and a city success on the same exercise count only once");
    const container = game.get("toast-container");
    const notify = view.eval("CityNotifications");
    notify.enqueue("info", "Ordinary", "A message", "");
    notify.enqueue("info", "Ordinary", "A message", "");
    notify.enqueue("warning", "Warning", "Check utilities", "");
    assert(container.children.length === 1, "Queued notices expose one card at a time");
    // Finish prior fixture notices and verify that the warning overtakes queued ordinary messages.
    const shown = [];
    for (let step = 0; step < 8 && container.firstElementChild; step++) {
        shown.push(container.querySelector(".toast-tag").textContent);
        container.querySelector(".toast-dismiss").click();
        await new Promise(resolve => setTimeout(resolve, 220));
    }
    assert(shown.filter(tag => tag === "Ordinary").length === 1 &&
        shown.indexOf("Warning") < shown.indexOf("Ordinary"), "Warning priority and duplicate suppression work");
    game.get("hud-achievements-btn").click();
    game.get("ach-card-perfect_builder").querySelector("summary").click();
    assert(game.get("ach-card-perfect_builder").querySelector("details").open &&
        game.get("ach-card-perfect_builder").textContent.includes("Original Python World"),
        "Exact legacy trophy requirements are expandable and labelled");
    const house = game.get("ach-card-first_build").querySelector("path").getAttribute("d");
    const factory = game.get("ach-card-industrial_pioneer").querySelector("path").getAttribute("d");
    assert(house !== factory && game.get("achievements-count-badge").textContent === game.get("hud-achievements-count").textContent,
        "Distinct trophy artwork and synchronized counts");
}

async function runBalanceTests() {
    await prepareTestPage();
    const { baseline, owned } = await seedBalanceCity();
    visualFixture = owned;
    await checkOwnedCity(owned);
    await checkPurchases(baseline);
    await checkInterface(baseline);
    await checkCombinedMilestones(baseline);
    assert(browserErrors.length === 0, ["No unexpected console or JavaScript errors", ...browserErrors].join(" · "));
    output.textContent += "BALANCE TESTS COMPLETE: " + checks + " PASSED";
}

runBalanceTests().catch(error => { output.textContent += "FAIL " + (error.stack || error.message); });
