// Powering Up owns the assignment gates and coordinates the workshop, grid and construction.
const PoweringUp = (() => {
    "use strict";

    const byId = id => document.getElementById(id);
    const plant = "service_solar";
    const puzzleIds = ["power_diagnosis", "power_controller", "power_generators"];
    const isSolved = (state, id) => state.solvedMissions.includes(id);
    const approved = state => puzzleIds.every(id => isSolved(state, id));
    const canReplay = state => approved(state) || state.claimedIds.includes(quest.id);
    const active = () => window.CityQuestManager?.getActiveQuest() === quest;
    const spec = () => window.CityCanvas?.CATALOG[plant];
    let observing = false;

    function grid() {
        const services = window.CityEngine.services;
        return { demand: services.powerDemand, capacity: services.powerCapacity };
    }

    function cleanReading(reading) {
        if (!reading || ![reading.demand, reading.capacity].every(n => Number.isSafeInteger(n) && n >= 0)) return null;
        return { demand: reading.demand, capacity: reading.capacity };
    }

    function cleanProgress(saved) {
        const baseline = cleanReading(saved?.baseline);
        return {
            baseline,
            outage: cleanReading(saved?.outage),
            celebrated: Boolean(baseline && saved.celebrated)
        };
    }

    function hasPlant() {
        return window.CityCanvas?.getPlacedVariantCount(plant) > 0 ||
            Object.values(window.CityEngine.buildings).some(b =>
                b.urbanRole?.serviceOutput?.type === "power" &&
                (b.status === "completed" || b.currentStage >= b.totalStages));
    }

    function stable({ demand, capacity }) {
        return demand <= capacity;
    }

    function canClaim(state, reading) {
        return approved(state) && hasPlant() && stable(reading);
    }

    const quest = {
        id: "powering_up", icon: "⚡", title: "Powering Up", target: 2,
        rewardCoins: 300, rewardXp: 100, fixedXp: true,
        getProgress(state) {
            if (canClaim(state, grid())) return 2;
            return Number(approved(state) || window.CityEngine.getCityLevel() >= (spec()?.unlockLevel ?? 3));
        }
    };

    function isPlacing() {
        const city = window.CityCanvas;
        return city.guidedPlacement && city.getActiveVariantForTool(city.selectedTool) === plant;
    }

    function constructionMessage() {
        const engine = window.CityEngine;
        if (engine.getCityLevel() < spec().unlockLevel) {
            return "The Power Plant unlocks at City Level " + spec().unlockLevel + ". Practice Python to earn XP.";
        }
        if (engine.getCodeCoins() < spec().cost) {
            return "A Power Plant costs " + spec().cost + " coins. You have " + engine.getCodeCoins() + ". Practice Python to earn the difference.";
        }
        return "";
    }

    function placePlant() {
        const manager = window.CityQuestManager;
        if (!active() || !approved(manager.state) || canClaim(manager.state, grid())) return;
        const message = constructionMessage();
        if (message) {
            if (byId("mission-dialog").open) {
                PythonWorkshop.showFeedback(message);
                const practice = byId("workshop-place-from-dialog");
                practice.textContent = "Practice Python";
                practice.onclick = () => { PythonWorkshop.close(); Academy.fund(spec(),placePlant); };
            }
            manager.refresh();
            return;
        }
        PythonWorkshop.close();
        if (window.innerWidth < 760 || window.innerHeight < 530) manager.state.collapsed = true;
        window.CityCanvas.selectCatalogItem(plant, true);
        manager.refresh();
    }

    function openWorkshop(replay = false) {
        const manager = window.CityQuestManager;
        const state = manager.state;
        if (replay ? !canReplay(state) : !active()) return;
        if (!state.poweringUp.baseline) {
            state.poweringUp.baseline = grid();
            window.saveGameProgress();
        }
        const puzzles = makePowerChallenges(state.poweringUp.baseline || grid());
        PythonWorkshop.open({
            title: "Engineering Workshop",
            variant: plant,
            puzzles,
            puzzle: replay ? puzzles[0] : null,
            isSolved: q => isSolved(manager.state, q.id),
            prize: q => isSolved(manager.state, q.id) ? "Practice replay" :
                puzzleIds.filter(id => isSolved(manager.state, id)).length + "/" + puzzleIds.length + " complete",
            canAnswer: () => manager.state === state && (replay ? canReplay(state) : active()),
            onCorrect: q => {
                if (isSolved(state, q.id)) return {};
                state.solvedMissions.push(q.id);
                manager.refresh();
                observe();
                window.saveGameProgress();
                if (replay || !approved(state)) return {};
                const ready = canClaim(state, grid());
                const issue = !ready && window.CityUI?.disconnected().find(item => item.id === plant);
                if (issue) return {completion:{
                    title: "Engineering plans approved!", message: issue.text, label: "Reconnect Power Plant",
                    action: () => { PythonWorkshop.close(); CityUI.services(); }
                }};
                return {
                    completion: {
                        title: "Engineering plans approved!",
                        message: ready ? "Your existing power plant meets the city's demand. The grid is ready for inspection."
                            : "Your new power plant is ready for construction.",
                        label: ready ? "View Grid Report" : "Place Power Plant",
                        action: ready ? PythonWorkshop.close : placePlant
                    }
                };
            }
        });
    }

    function observe() {
        if (!observing || !active()) return;
        const state = window.CityQuestManager.state;
        const progress = state.poweringUp;
        const reading = grid();
        if (progress.baseline && stable(progress.baseline) && !stable(reading) && !progress.outage) {
            progress.outage = reading;
            window.saveGameProgress();
        }
        if (!canClaim(state, reading)) return;
        const resolvedCrisis = window.CityCrisisManager.finishChapterGridCrisis();
        const before = progress.outage || progress.baseline;
        if (progress.celebrated || !before || stable(before)) {
            if (resolvedCrisis) window.saveGameProgress();
            return;
        }
        progress.celebrated = true;
        const indicator = byId("hud-power-status");
        if (indicator) {
            indicator.classList.add("power-restored");
            indicator.addEventListener("animationend", () => indicator.classList.remove("power-restored"), { once: true });
        }
        window.showToast("achievement", "Power restored!", "The grid now meets the city's electricity demand.",
            "“Thanks for keeping the lights on!” — City residents", "⚡");
        window.saveGameProgress();
    }

    function refresh(q, state) {
        const panel = byId("power-chapter");
        if (!panel) return;
        const visible = q === quest;
        panel.hidden = !visible;
        byId("city-quest-card").classList.toggle("power-assignment", visible);
        byId("power-workshop-replay").hidden = !canReplay(state);
        byId("workshop-practice").hidden = byId("workshop-replay").hidden && byId("power-workshop-replay").hidden;
        if (!visible) return;

        const reading = grid();
        const ready = canClaim(state, reading);
        const shortage = !stable(reading);
        const completed = puzzleIds.filter(id => isSolved(state, id)).length;
        const plans = completed === puzzleIds.length;
        const placing = isPlacing();
        const owned = hasPlant();
        const message = plans && !ready ? constructionMessage() : "";
        const baseline = state.poweringUp.outage || state.poweringUp.baseline;
        byId("city-quest-card").querySelector(".city-quest-kicker").textContent = "Chapter 2 · City Engineer";
        byId("city-quest-desc").textContent = ready ? "The grid can serve every building. Claim your reward."
            : shortage ? "The saws slowed down just as the lights came on. Can you check the two meters before we test the controller?"
            : "Mayor, we have enough power today. Let's check our reserve before the city grows.";
        byId("power-demand").textContent = reading.demand + " MW";
        byId("power-capacity").textContent = reading.capacity + " MW";
        const balance = reading.capacity - reading.demand;
        byId("power-balance").textContent = balance === 0 ? "Demand met exactly" :
            Math.abs(balance) + (shortage ? " MW shortage" : " MW surplus");
        byId("power-balance").classList.toggle("power-shortage", shortage);
        byId("power-workshop-progress").textContent = "Engineering Workshop · " + completed + "/" + puzzleIds.length;
        byId("power-preview").hidden = !plans || ready;
        if (plans && !ready) {
            const output = spec().powerOutput[0];
            const capacity = window.CityEngine.previewPowerCapacity(output);
            byId("power-preview").textContent = spec().cost + " coins · +" + output + " MW at the plant · " +
                capacity + " MW projected grid capacity" +
                (capacity < reading.demand ? " (" + (reading.demand - capacity) + " MW still short)" : "");
        }
        byId("power-instructions").textContent = ready ? "“Thanks for keeping the lights on!” — City residents"
            : placing ? "Pick a gold tile next to a road."
            : message || (plans && owned ? "Your plant is already online. Upgrade it, reduce demand, or add capacity if needed." : "");
        byId("power-report").hidden = !ready || !baseline;
        if (ready && baseline) {
            byId("power-before").textContent = baseline.demand + " MW demand / " + baseline.capacity + " MW capacity";
            byId("power-after").textContent = reading.demand + " MW demand / " + reading.capacity + " MW capacity";
        }
        const action = byId("power-action");
        action.hidden = ready;
        action.textContent = !plans ? (completed ? "Continue Engineering Workshop" : "Open Engineering Workshop")
            : placing ? "Cancel Placement" : message ? "Practice Python" : "Place Power Plant";
        action.onclick = !plans ? () => openWorkshop() : placing ? () => window.CityCanvas.setTool("select")
            : message ? () => Academy.fund(spec(), placePlant) : placePlant;
        if (plans && !ready && !placing && owned && window.CityUI) {
            const issue = CityUI.disconnected().find(item => item.id === "service_solar");
            if (issue) {
                action.textContent = "Reconnect Power Plant";
                action.onclick = CityUI.services;
                byId("power-instructions").textContent = issue.text;
            }
        }
        if (ready) byId("city-quest-claim-btn").textContent = "Claim Reward";
    }

    function init() {
        const replay = byId("power-workshop-replay");
        if (replay) replay.onclick = () => openWorkshop(true);
    }

    function startObserving() {
        observing = true;
        observe();
    }

    function openFromCrisis() {
        const manager = window.CityQuestManager;
        manager.state.collapsed = false;
        manager.refresh();
        if (!approved(manager.state)) openWorkshop();
        else window.CityUI?.expand(true);
    }

    return { quest, active, cleanProgress, init, refresh, observe, startObserving, openFromCrisis, isPuzzleId: id => puzzleIds.includes(id) };
})();
