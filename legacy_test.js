"use strict";

const storyTrophies = ["first_build", "neighborhood_founder", "industrial_pioneer", "first_delivery",
    "python_apprentice", "bungalow_architect", "power_engineer"];
const allClaimed = prerequisites.concat("powering_up");

function countAt(game, id) {
    return game.get(id).textContent.trim();
}

function openTrophies(game) {
    const dock = game.get("nav-city");
    dock.focus();
    dock.click();
    const opener = game.get("hud-achievements-btn");
    opener.focus();
    opener.click();
    return game.get("achievements-screen");
}

function setStatus(game, status) {
    game.get("trophy-status").querySelector('[data-status="' + status + '"]').click();
}

function pin(game, goal) {
    if (game.get("mayor-goal-picker").hidden) game.get("mayor-goal-change").click();
    game.get("mayor-goal-select").value = goal;
    game.get("mayor-goal-pin").click();
}

function toastCount(game, label) {
    return [...game.win.document.querySelectorAll(".toast-tag")].filter(tag => tag.textContent.includes(label)).length;
}

async function testFreshCity() {
    const game = await loadCity();
    assert(game.win.unlockedAchievements.size === 0 && game.win.unlockedRewards.size === 0,
        "Fresh city starts without trophies or rewards");
    const starter = game.city.grid.flat().find(tile => tile.building?.id === "house_starter_1");
    const destination = roadside(game);
    game.city.startMoveBuilding(starter.building, starter.x, starter.y);
    game.city.handleTileClick(destination.x, destination.y);
    assert(!game.win.unlockedAchievements.has("first_build") && destination.building.origin === "starter",
        "Moving the starter cottage does not unlock First Build");
    const tree = game.city.grid.flat().find(tile => tile.building?.variantId === "nature_tree");
    const original = tree.building;
    const newTile = roadside(game);
    game.city.startMoveBuilding(original, tree.x, tree.y);
    game.city.handleTileClick(newTile.x, newTile.y);
    assert(!game.win.unlockedAchievements.has("first_build") && newTile.building === original,
        "Moving starter scenery does not unlock First Build");
    const xp = game.win.totalXp || 0;
    assert(build(game, "house_small") && game.win.unlockedAchievements.has("first_build") &&
        game.win.unlockedRewards.has("build_spark") && countAt(game, "hud-achievements-count").startsWith("1/"),
        "A successful player building unlocks First Build, keeps its reward, and updates the HUD");
    const built = game.city.grid.flat().find(tile => tile.building?.origin === "player");
    const target = roadside(game);
    game.city.startMoveBuilding(built.building, built.x, built.y);
    game.city.handleTileClick(target.x, target.y);
    assert(game.win.unlockedAchievements.size === 1 && toastCount(game, "ACHIEVEMENT UNLOCKED") === 1 &&
        (game.win.totalXp || 0) === xp, "Moving a player building does not duplicate unlocks or award XP");
}

async function makeExistingSave() {
    frame?.remove(); // Finish pagehide autosave before creating a new isolated city.
    saves.clear();
    const fresh = await loadCity();
    fresh.win.saveGameProgress();
    const seed = currentSave();
    seed.totalXp = seed.checkpointXp = 456;
    seed.codeCoins = 3500;
    const game = await loadCity(seed);
    for (const variant of ["house_small", "house_small", "house_medium", "factory_small", "shop_supplies", "service_solar"]) {
        if (!build(game, variant)) throw new Error("Could not build fixture: " + variant);
    }
    game.win.saveGameProgress();
    const save = currentSave();
    for (const row of save.cityCanvasState.grid) {
        for (const tile of row) {
            if (tile.building) delete tile.building.origin;
        }
    }
    delete save.mayorLegacy;
    save.unlockedAchievements = [];
    save.unlockedRewards = [];
    save.cityQuestState = {
        claimedIds: allClaimed,
        solvedMissions: neighborhoodPuzzles.concat(bungalowPuzzles, powerPuzzles),
        pythonCorrectCount: 7,
        collapsed: false
    };
    save.cityCrisisState = { resolvedCount: 0 };
    return save;
}

async function testExistingCity(save) {
    let game = await loadCity(save, { width: 1366, height: 768 });
    const stats = game.city.getCityStats();
    assert(game.engine.getCityLevel() === 4 && game.win.totalXp === 456 && stats.population === 55 &&
        game.engine.services.powerDemand === 62 && game.engine.services.powerCapacity === 120 &&
        game.engine.services.waterDemand === 61 && game.engine.services.waterCapacity === 80 &&
        game.quests.state.claimedIds.length === 7, "Existing fixture matches the requested city exactly");
    assert(storyTrophies.every(id => game.win.unlockedAchievements.has(id)) &&
        game.win.unlockedAchievements.size === storyTrophies.length,
        "Existing city earns the seven evidenced trophies and no unearned population or crisis trophies");
    assert(toastCount(game, "Welcome back, Mayor!") === 1 && toastCount(game, "ACHIEVEMENT UNLOCKED") === 0,
        "Retroactive trophies use one welcome summary");
    assert(game.engine.getCodeCoins() === save.codeCoins && game.win.totalXp === save.totalXp,
        "Retroactive trophies preserve coins and XP");

    const total = game.win.ACHIEVEMENTS.length;
    const label = storyTrophies.length + "/" + total;
    const room = openTrophies(game);
    assert(room.open && game.get("achievements-count-badge").textContent === label &&
        countAt(game, "hud-achievements-count") === label && countAt(game, "home-achievements-badge") === label &&
        game.get("trophy-total-progress").max === total &&
        game.get("trophy-total-progress").value === storyTrophies.length,
        "HUD, home and Trophy Room share the live catalog count");
    assert(game.get("trophy-recent-list").children.length === 5 && !game.get("ach-card-secret_last_spark"),
        "Recent collection is populated and the locked secret is absent");
    assert(game.get("ach-card-rising_city").querySelector("progress").value === 55 &&
        game.get("ach-card-rising_city").textContent.includes("Reach a city population of 100."),
        "Locked population cards disclose exact requirements and measured progress");
    setStatus(game, "unlocked");
    assert(game.get("world-achievements-grid").children.length === storyTrophies.length,
        "Unlocked filter shows only earned trophies");
    setStatus(game, "locked");
    const category = game.get("trophy-category");
    category.value = "Special Achievements";
    category.dispatchEvent(new game.win.Event("change"));
    assert(game.get("world-achievements-grid").children.length === 3 && game.get("ach-card-crisis_hero") &&
        !game.get("ach-card-secret_last_spark"),
        "Category and lock-state filters work together");
    room.dispatchEvent(new game.win.Event("cancel", { cancelable: true }));
    assert(!room.open && !game.get("city-menu").open && game.win.document.activeElement === game.get("nav-city"),
        "Escape closes the room and restores focus to the visible City dock opener");
    game.win.openHallOfRecords();
    assert(game.get("hall-of-records-modal").querySelector("[data-achievement-count]").textContent === label,
        "Hall of Records uses the same dynamic count");
    game.win.closeHallOfRecords();

    game = await loadCity();
    assert(game.win.unlockedAchievements.size === storyTrophies.length && toastCount(game, "Welcome back, Mayor!") === 0,
        "Trophies persist after refresh without a duplicate welcome summary");
    assert(game.win.unlockedRewards.has("build_spark"), "Retroactive First Build preserves the existing cosmetic reward");
    game.get("workshop-practice").open = true;
    game.get("workshop-replay").click();
    choose(game, 1);
    submit(game);
    assert(game.win.unlockedAchievements.size === storyTrophies.length && game.win.totalXp === save.totalXp &&
        toastCount(game, "ACHIEVEMENT UNLOCKED") === 0, "Bungalow replay cannot repeat an achievement or reward");
    game.get("mission-close").click();
    return game;
}

async function testGoals(game) {
    const openGoals = () => { if (!game.get("living-goals").open) game.get("living-goals-btn").click(); };
    openGoals();
    assert(!game.get("mayor-goals").hidden && game.get("city-quest-title").textContent === "Water for Everyone",
        "Mayor's Goals are offered separately while the new story is active");
    pin(game, "green_neighborhood");
    assert(countAt(game, "standalone-goal-progress").startsWith("0 / 3"), "Starter scenery is excluded from the decoration goal");
    const funds = game.engine.getCodeCoins();
    game.get("mayor-goal-action").click();
    assert(game.city.activeShopTab === "decorations" && game.engine.getCodeCoins() === funds,
        "Decoration action opens the shop without spending coins");
    game.city.closeShop();
    await new Promise(resolve => setTimeout(resolve, 30));
    openGoals();
    game.get("living-goals").close();
    assert(build(game, "nature_tree"), "Player can place a catalog decoration");
    openGoals();
    assert(countAt(game, "standalone-goal-progress").startsWith("1 / 3"),
        "Player-placed decoration counts towards the goal");
    game.get("living-goals").close();
    const tree = game.city.grid.flat().find(tile => tile.building?.variantId === "nature_tree" && tile.building.origin === "player");
    const target = roadside(game);
    game.city.startMoveBuilding(tree.building, tree.x, tree.y);
    game.city.handleTileClick(target.x, target.y);
    openGoals();
    assert(countAt(game, "standalone-goal-progress").startsWith("1 / 3"), "Decoration movement does not increase the count");
    pin(game, "growing_community");
    assert(countAt(game, "standalone-goal-progress") === "55 / 75 residents", "Housing goal tracks live population");
    game.get("mayor-goal-action").click();
    assert(game.city.activeShopTab === "houses", "Housing action opens the Housing tab");
    game.city.closeShop();
    await new Promise(resolve => setTimeout(resolve, 30));
    openGoals();
    pin(game, "green_neighborhood");
    assert(countAt(game, "standalone-goal-progress").startsWith("1 / 3"), "Goal switching retains prior progress");
    game.get("living-goals").close();
    const decorated = build(game, "decor_fir") && build(game, "decor_wildflowers");
    openGoals();
    assert(decorated &&
        countAt(game, "mayor-goal-feedback").includes("Green City Ribbon"), "Goal completion awards its cosmetic citation");
    assert(currentSave().mayorLegacy.completedGoals.includes("green_neighborhood"), "Goal completion is saved");
    openGoals();
    pin(game, "reliable_grid");
    assert(countAt(game, "standalone-goal-progress").includes("61 / 80 kL"), "Reliable Grid displays both utility readings");
    game.get("living-goals").close();
    assert(build(game, "house_small") && build(game, "house_small") &&
        game.win.unlockedAchievements.has("growing_community") &&
        !currentSave().mayorLegacy.completedGoals.includes("reliable_grid"),
        "75 residents unlock Growing Community while a water shortage blocks Reliable Grid");
    openGoals();
    game.get("mayor-goal-action").click();
    assert(game.city.activeShopTab === "community", "Utility shortage opens the Community shop tab");
    game.city.closeShop();
    await new Promise(resolve => setTimeout(resolve, 30));
    openGoals();
    game.get("living-goals").close();
    const supplied = build(game, "service_water");
    openGoals();
    assert(supplied && currentSave().mayorLegacy.completedGoals.includes("reliable_grid") &&
        countAt(game, "mayor-goal-feedback").includes("Utility Service Seal"),
        "Reliable Grid completes when both utilities meet demand");
    game.get("living-goals").close();
    assert(build(game, "house_medium") && game.win.unlockedAchievements.has("rising_city"),
        "Rising City unlocks at 100 residents");
    assert(game.win.totalXp === 456 && game.engine.getCodeCoins() === funds - 25 - game.city.CATALOG.decor_fir.cost -
        game.city.CATALOG.decor_wildflowers.cost - 100 - game.city.CATALOG.service_water.cost - 120,
        "Goal completion pays no XP or coins");
    game = await loadCity();
    openGoals();
    assert(countAt(game, "living-goals-title") === "Reliable Grid" && countAt(game, "mayor-goal-feedback").includes("Utility Service Seal") &&
        currentSave().mayorLegacy.completedGoals.length === 3, "Pinned and completed goals survive refresh");
    game.get("mayor-goal-change").click();
    assert(!game.get("mayor-goal-honors").hidden && game.get("mayor-goal-honors").children.length === 3,
        "Goal picker displays the earned cosmetic ribbons after refresh");
    game.get("mayor-goal-change").click();

    game.get("living-goals").close();
    await new Promise(resolve => setTimeout(resolve, 30));
    const chain = game.win.eval("CITY_QUEST_CHAIN");
    const expanded = chain.splice(7);
    chain.push({ id: "future_test", title: "Future Story Test", desc: "A new story assignment.", icon: "", target: 1,
        rewardCoins: 0, rewardXp: 0, getProgress: () => 0 });
    game.quests.refresh();
    assert(game.get("mayor-goals").hidden && countAt(game, "city-quest-title") === "Future Story Test",
        "A future quest takes priority over the pinned goal");
    assert(currentSave().mayorLegacy.pinnedGoal === "reliable_grid", "Story priority preserves saved goal selection");
    chain.pop();
    game.quests.refresh();
    assert(!game.get("mayor-goals").hidden && countAt(game, "city-quest-title") === "Reliable Grid",
        "Pinned goal returns when no story quest is active");
    chain.push(...expanded);
    game.quests.refresh();

    game.crises.triggerCrisis("traffic_jam");
    assert(!game.win.unlockedAchievements.has("crisis_hero"), "An active crisis alone does not unlock Crisis Hero");
    game.crises.resolveActiveCrisis("traffic_jam");
    assert(game.win.unlockedAchievements.has("crisis_hero") && game.crises.state.resolvedCount === 1,
        "A resolved crisis unlocks Crisis Hero exactly once");
    game.crises.resolveActiveCrisis("traffic_jam");
    assert(game.crises.state.resolvedCount === 1 && game.win.unlockedAchievements.size === 10,
        "Repeated crisis resolution cannot duplicate the record or trophy");
}

async function testMigrationAndSatisfiedGoals(save) {
    saves.delete("built_it_achievement_version");
    saves.set("built_it_unlocked_achievements", JSON.stringify(["boss_slayer"]));
    saves.set("built_it_unlocked_rewards", JSON.stringify(["boss_slayer_aura"]));
    const game = await loadCity({
        ...save, unlockedAchievements: ["daily_architect", "secret_last_spark"], unlockedRewards: ["daily_architect_spark"]
    });
    assert(["daily_architect", "secret_last_spark", "boss_slayer"].every(id => game.win.unlockedAchievements.has(id)) &&
        ["daily_architect_spark", "boss_slayer_aura", "last_spark_effect"].every(id => game.win.unlockedRewards.has(id)) &&
        game.win.document.body.classList.contains("effect-boss-aura") && saves.has("built_it_unlocked_rewards"),
        "Existing achievements, separate legacy keys and cosmetic effects survive migration");
    openTrophies(game);
    assert(game.get("ach-card-secret_last_spark"), "An earned secret trophy appears in the collection");
    game.get("achievements-modal-close").click();

    const expanded = currentSave();
    for (const variant of ["nature_tree", "decor_fir", "decor_wildflowers", "house_small", "house_small", "service_water"]) {
        if (!build(game, variant)) throw new Error("Could not build satisfied-goals fixture: " + variant);
    }
    expanded.cityCanvasState = currentSave().cityCanvasState;
    delete expanded.mayorLegacy;
    const restored = await loadCity(expanded);
    assert(currentSave().mayorLegacy.completedGoals.length === 3 && toastCount(restored, "Welcome back, Mayor!") === 1,
        "Older saves with already satisfied goals receive completion recognition on load");
    const saved = currentSave();
    const oldRoadPlanner = { ...saved, cityQuestState: { claimedIds: ["road_planner"], pythonCorrectCount: 3 },
        unlockedAchievements: [], unlockedRewards: [] };
    const migrated = await loadCity(oldRoadPlanner);
    assert(!migrated.win.unlockedAchievements.has("industrial_pioneer") &&
        !migrated.win.unlockedAchievements.has("first_delivery") && !migrated.win.unlockedAchievements.has("neighborhood_founder"),
        "Automatically skipped legacy missions do not invent story trophies");
}

async function testViewports() {
    for (const [width, height] of [[1366, 768], [1920, 1080], [390, 740], [320, 430]]) {
        const game = await loadCity(null, { width, height });
        const room = openTrophies(game);
        const scroller = room.querySelector(".trophy-content");
        const close = game.get("achievements-modal-close").getBoundingClientRect();
        const back = game.get("achievements-back-btn").getBoundingClientRect();
        const bounds = room.getBoundingClientRect();
        scroller.scrollTop = scroller.scrollHeight;
        const last = game.get("world-achievements-grid").lastElementChild.getBoundingClientRect();
        const content = scroller.getBoundingClientRect();
        assert(room.open && bounds.width <= width && bounds.height <= height && close.top >= 0 && back.bottom <= height &&
            scroller.scrollWidth <= scroller.clientWidth + 1 && last.bottom <= content.bottom + 1,
            "Trophy Room fits and all cards are reachable at " + width + "×" + height);
        game.get("achievements-back-btn").click();
        assert(!room.open, "Return to City closes the room at " + width + "×" + height);
    }
}

async function runLegacyTests() {
    await prepareTestPage();
    await testFreshCity();
    const save = await makeExistingSave();
    const city = await testExistingCity(save);
    await testGoals(city);
    await testMigrationAndSatisfiedGoals(save);
    await testViewports();
    const newRun = await loadCity(save);
    newRun.win.resetWorldProgressForNewRun();
    assert(storyTrophies.every(id => newRun.win.unlockedAchievements.has(id)) &&
        newRun.win.unlockedRewards.has("build_spark") && newRun.quests.getActiveQuest().id === "road_planner",
        "Starting a new city keeps trophies and cosmetics while resetting story progress");
    assert(browserErrors.length === 0, ["No unexpected JavaScript or console errors", ...browserErrors].join(" · "));
    output.textContent += "LEGACY TESTS COMPLETE: " + checks + " PASSED";
    document.title = "Mayor's Legacy Tests Passed";
}

runLegacyTests().catch(error => {
    output.textContent += "FAIL " + (error.stack || error.message);
    document.title = "Mayor's Legacy Tests Failed";
});
