// Persisted goals and event-driven city achievement evaluation.
const MayorLegacy = (() => {
    "use strict";

    const byId = id => document.getElementById(id);
    const validGoal = id => MAYOR_GOALS.some(goal => goal.id === id);
    const validAchievement = id => ACHIEVEMENTS.some(achievement => achievement.id === id);
    const cleanIds = (ids, valid) => Array.isArray(ids) ? [...new Set(ids.filter(valid))] : [];
    const blankCity = () => ({
        population: 0, powerDemand: 0, powerCapacity: 0, waterDemand: 0, waterCapacity: 0,
        buildings: 0, decorations: 0
    });
    let city = blankCity();
    let data = validate();
    let started = false;
    const newlyEarned = new Set();

    function validate(saved) {
        return {
            pinnedGoal: validGoal(saved?.pinnedGoal) ? saved.pinnedGoal : null,
            completedGoals: cleanIds(saved?.completedGoals, validGoal),
            recentAchievements: cleanIds(saved?.recentAchievements, validAchievement).slice(0, 5)
        };
    }

    function setData(saved) {
        data = validate(saved);
        MayorGoalsPanel.reset();
    }

    function resetCity(clearTrophies = false) {
        setData(clearTrophies ? null : { recentAchievements: data.recentAchievements });
        if (clearTrophies) newlyEarned.clear();
        city = blankCity();
    }

    function scanLayout() {
        city.buildings = 0;
        city.decorations = 0;
        const canvas = window.CityCanvas;
        if (!canvas?.grid) return;
        for (const row of canvas.grid) {
            for (const tile of row) {
                const b = tile.building;
                if (!canvas.isPlayerPlacedBuilding(b)) continue;
                if (canvas.CATALOG[b.variantId || b.type]?.shopTab === "decorations") city.decorations++;
                else city.buildings++;
            }
        }
    }

    function getAchievementFacts() {
        const quest = window.CityQuestManager?.state;
        const claimed = new Set(quest?.claimedIds);
        const solved = new Set(quest?.solvedMissions);
        // Old Road Planner saves were advanced past the two newer story missions.
        // Their claimed IDs alone do not prove those missions were played.
        const storyComplete = id => claimed.has(id) && solved.has(id);
        return {
            ...city,
            claimed,
            firstBuild: city.buildings > 0 || Boolean(completedLevels[0]) ||
                Object.values(window.CityEngine?.buildings || {}).some(b => !b.isCivic && b.status === "completed"),
            firstShift: storyComplete("first_shift"),
            firstOrder: storyComplete("plank_order"),
            neighborhoodCount: Neighborhood.quests.filter(q => storyComplete(q.id)).length,
            bungalowCount: Neighborhood.workshopProgress(quest),
            resolvedCrises: window.CityCrisisManager?.state.resolvedCount || 0
        };
    }

    function recordAchievement(id) {
        data.recentAchievements = [id, ...data.recentAchievements.filter(previous => previous !== id)].slice(0, 5);
        newlyEarned.add(id);
    }

    function evaluate({ restored = false } = {}) {
        if (!started) return;
        const facts = getAchievementFacts();
        const eligible = [];
        for (const achievement of ACHIEVEMENTS) {
            if (!achievement.measure || unlockedAchievements.has(achievement.id)) continue;
            const [value, target] = achievement.measure(facts);
            if (value >= target) eligible.push(achievement);
        }
        const goalsEarned = [];
        if (CityBudget.active() || !window.CityQuestManager.getActiveQuest()) {
            for (const goal of MAYOR_GOALS) {
                const [value, target] = goal.progress(city);
                if (value < target || data.completedGoals.includes(goal.id)) continue;
                data.completedGoals.push(goal.id);
                goalsEarned.push(goal);
            }
        }
        const combined = eligible.length + goalsEarned.length > 1;
        const earned = eligible.filter(achievement =>
            unlockAchievement(achievement.id, { quiet: restored || combined, defer: true }));
        if ((restored || combined) && (earned.length || goalsEarned.length)) {
            const summary = [];
            if (earned.length) summary.push(earned.length + (earned.length === 1 ? " trophy unlocked" : " trophies unlocked"));
            if (goalsEarned.length) summary.push(goalsEarned.length + (goalsEarned.length === 1 ? " goal completed" : " goals completed"));
            CityNotifications.enqueue("achievement", restored ? "Welcome back, Mayor!" : "City milestone reached!",
                summary.join(" and "), goalsEarned.map(goal => goal.recognition).join(" · "), openAchievements);
        } else if (goalsEarned.length) {
            showToast("achievement", "Mayor's Goals", "Goal complete",
                goalsEarned.map(goal => goal.recognition).join(" · "), "🏅");
        }
        if (earned.length || goalsEarned.length) {
            renderAchievementsGrid();
            saveGameProgress();
        } else if (byId("achievements-screen")?.open) {
            renderAchievementsGrid();
        }
        MayorGoalsPanel.render();
    }

    function updateCity(population, services, layoutChanged = false) {
        const changed = city.population !== population || city.powerDemand !== services.powerDemand ||
            city.powerCapacity !== services.powerCapacity || city.waterDemand !== services.waterDemand ||
            city.waterCapacity !== services.waterCapacity;
        if (changed || layoutChanged) {
            if (layoutChanged && started) scanLayout();
            Object.assign(city, { population, powerDemand: services.powerDemand, powerCapacity: services.powerCapacity,
                waterDemand: services.waterDemand, waterCapacity: services.waterCapacity });
            evaluate();
        }
    }

    function start() {
        scanLayout();
        started = true;
        evaluate({ restored: true });
    }

    function pinGoal(id) {
        if ((window.CityQuestManager.getActiveQuest() && !CityBudget.active()) || !validGoal(id)) return false;
        data.pinnedGoal = id;
        saveGameProgress();
        return true;
    }

    return {
        validate, setData, resetCity, start, evaluate, updateCity, getAchievementFacts, pinGoal,
        recordAchievement, getCity: () => ({ ...city }), getData: () => validate(data), recent: () => data.recentAchievements.slice(),
        consumeAnimation: id => newlyEarned.delete(id)
    };
})();
