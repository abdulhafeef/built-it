// Opening missions use the normal city inventory, recipes, buildings and save slot.
const Neighborhood = (() => {
    "use strict";

    const byId = id => document.getElementById(id);
    const hasBuilding = id => window.CityCanvas?.getPlacedVariantCount(id) > 0;
    const homes = () => window.CityCanvas?.countConnectedHouses() || 0;
    const hasPlanks = () => Supply.stored("planks")>0;
    const solved = (state, id) => state.solvedMissions.includes(id);
    const quests = [
        {
            id: "road_planner", title: "Welcome, Mayor!", icon: "🏡", variant: "house_small",
            target: 3, rewardCoins: 0, rewardXp: 40,
            getProgress: state => solved(state, "road_planner") ? Math.min(3, Math.max(1, homes())) : 0,
            topic: "Multiplication", filename: "housing.py",
            task: "Two families need cottages. Calculate the construction grant so they can move in.",
            code: "houses = 2\ncost = 50\nprint(houses * cost)",
            answer: "100", hint: "The * operator multiplies. Add the cost of one cottage to the cost of the other.",
            prize: "+100 coins", grant: 100
        },
        {
            id: "first_shift", title: "The first shift", icon: "🏭", variant: "factory_small",
            target: 2, rewardCoins: 110, rewardXp: 20,
            getProgress: state => Number(hasBuilding("factory_small")) + Number(solved(state, "first_shift")),
            topic: "Loops", filename: "sawmill.py",
            task: "The new crew cuts one log each time the loop runs. Count the logs to release the shipment.",
            code: "wood = 0\nfor shift in range(2):\n    wood += 1\nprint(wood)",
            answer: "2", hint: "range(2) gives 0 and 1. Each pass adds one log to wood.",
            prize: "+2 wood", wood: 2
        },
        {
            id: "plank_order", title: "The first order", icon: "🪵", variant: "shop_supplies",
            target: 3, rewardCoins: 120, rewardXp: 20,
            getProgress: state => Number(hasBuilding("shop_supplies")) + Number(hasPlanks()) + Number(solved(state, "plank_order")),
            topic: "Conditions", filename: "dispatch.py",
            task: "A carpenter needs one batch of planks. Check whether the batch you just packed can leave the store.",
            code: 'packed = 1\nif packed >= 1:\n    print("GO")\nelse:\n    print("WAIT")',
            answer: "GO", hint: "The >= sign means greater than or equal to. Which branch runs when the two numbers match?",
            prize: "Order verified"
        }
    ];

    const workshop = [
        {
            id: "bungalow_budget", title: "Multiple choice · Budget", topic: "Multiplication",
            filename: "bungalow_budget.py",
            task: "The carpenter needs 3 bundles of planks at 20 coins each. Which expression gives the total cost?",
            code: "bundles = 3\nprice = 20",
            options: ["bundles + price", "bundles * price", "price - bundles"],
            answer: 1,
            hint: "Count 20 coins once for each bundle.",
            explanation: "Multiplying bundles by price counts 20 coins three times, for a total of 60 coins."
        },
        {
            id: "bungalow_inspection", title: "Find the bug · Inspection", topic: "Conditions",
            filename: "inspection.py",
            task: "The inspector should approve the bungalow with at least 4 beams. Select the line that incorrectly rejects a delivery of exactly 4.",
            code: 'beams = 4\nif beams > 4:\n    print("APPROVED")\nelse:\n    print("WAIT")',
            answer: 1,
            hint: "Look for the line that compares the delivery with the minimum.",
            explanation: "Line 2 uses >, which excludes 4. Use beams >= 4 to approve deliveries of 4 or more."
        },
        {
            id: "bungalow_delivery", title: "Rearrange code · Delivery", topic: "Variables",
            filename: "delivery.py",
            task: "Put the delivery script in order. Count the bundles left after unloading two, then print the remaining count.",
            lines: ["print(bundles)", "bundles = 6", "bundles -= 2"],
            answer: "1,2,0",
            hint: "Start by giving bundles a value. Subtract before printing.",
            explanation: "Set bundles to 6 first, then subtract 2. The final line prints the 4 bundles still on the truck."
        },
        {
            id: "bungalow_tiles", title: "Typed answer · Roofing", topic: "Loops",
            filename: "roofing.py",
            task: "The roofing crew lays 4 tiles each pass. Predict the final count for the bungalow's roof.",
            code: "tiles = 0\nfor row in range(3):\n    tiles += 4\nprint(tiles)",
            answer: "12",
            hint: "range(3) runs the loop three times.",
            explanation: "Each of the three passes adds 4 tiles, so print(tiles) displays 12."
        }
    ];

    const workshopUnlocked = state => state.claimedIds.includes("plank_order");
    const workshopCompleted = state => workshop.every(q => solved(state, q.id));
    const bungalowAssignment = q => q?.id === "growing_neighborhood";

    function inProgress() {
        return !workshopUnlocked(window.CityQuestManager.state);
    }

    // Use the building's stable queue key even if the mayor has moved the store.
    function buildings(variant) {
        const sites = [];
        for (const row of window.CityCanvas.grid) {
            for (const tile of row) {
                const b = tile.building;
                if (b && (b.variantId || b.type) === variant) {
                    sites.push({ b, x: tile.x, y: tile.y, key: window.CityCanvas.getBuildingQueueKey(b, tile.x, tile.y) });
                }
            }
        }
        return sites;
    }

    let tick;
    const action = (desc, label, run) => ({ desc, label, run });

    function cityPlacement(variant) {
        window.CityCanvas.selectCatalogItem(variant, true);
        if (window.innerWidth < 760 || window.innerHeight < 530) window.CityQuestManager.state.collapsed = true;
    }

    function build(variant, desc) {
        const city = window.CityCanvas;
        const spec = city.CATALOG[variant];
        if (window.CityEngine.getCodeCoins() < spec.cost) {
            return action(desc + " Earn more coins with Python.", "Practice Python", () => Academy.fund(spec, () => cityPlacement(variant)));
        }
        if (city.guidedPlacement && city.getActiveVariantForTool(city.selectedTool) === variant) {
            return action(variant === "house_small" ? "Place cottages on gold tiles beside a road. You need three connected homes in all."
                : "Pick a gold tile beside a road for your " + spec.name + ".", "Cancel placement", () => city.setTool("select"));
        }
        return action(desc, "Place " + spec.name + " · " + spec.cost + " coins", () => cityPlacement(variant));
    }

    function craft() {
        const engine = window.CityEngine;
        const stores = buildings("shop_supplies");
        const open = site => () => engine.openProductionPanel(site.b, site.x, site.y);
        for (const site of stores) {
            const job = engine.getQueueForBuilding(site.key).find(slot => slot.itemId === "planks");
            if (!job) continue;
            const seconds = Math.ceil((job.endTimestamp - Date.now()) / 1000);
            if (seconds <= 0) {
                return action("The planks are ready. Collect them for the carpenter.", "Collect planks",
                    () => engine.collectCommercialCraft(site.key, job.uid));
            }
            tick = setTimeout(() => window.CityQuestManager.refresh(), 1000);
            return action("Your store is cutting planks. Keep building while the crew works.",
                "View queue · " + engine.formatDurationSec(seconds), open(site));
        }
        const wood = Supply.availability("wood",Supply.meta("planks").ingredients.wood);
        if (wood.missing) {
            if (!wood.site) return build("factory_small", "Rebuild the sawmill to produce more wood.");
            return action("Wood · "+wood.available+" stored, "+wood.pending+" pending, "+wood.ready+" ready.",
                "Open factory",()=>WorkshopView.source("wood",wood.qty,()=>WorkshopView.source("planks")));
        }
        const best=Supply.availability("planks").site;
        const store = stores.find(s=>s.key===best?.id) || stores[0];
        if (!store) return build("shop_supplies", "Build a store to turn wood into planks.");
        return action("Turn two wood into a batch of planks for the carpenter.", "Craft planks · 2 wood", () => {
            const result = engine.startCommercialCraft(store.key, "shop_supplies", "planks");
            if (!result.ok) {
                showToast("", "Building Supplies Store", result.reason, "Free a slot to start the order.", "🪵");
                open(store)();
            }
        });
    }

    function nextStep(q, state, ready) {
        if (q.id === "road_planner") {
            if (ready) return action("Three homes are connected. Your new neighbors need a place to work!");
            if (!solved(state, q.id)) return action("Leena · Two families are ready to move in. Can the grant cover both cottages along our first street?",
                "Solve the budget", () => openPuzzle(q));
            return build(q.variant, "Grant approved! Connect " + (3 - homes()) + (homes() === 2 ? " more home" : " more homes") + " to a road.");
        }
        if (q.id === "first_shift") {
            if (ready) return action("Your crew delivered two wood. Claim the funds to open a supplies store.");
            if (!hasBuilding(q.variant)) return build(q.variant, "Leena · My neighbors can start tomorrow. Where could we put a Small Factory to cut wood?");
            return action("The sawmill is ready. Count the logs from its first shift using a Python loop.",
                "Run the sawmill", () => openPuzzle(q));
        }
        if (ready) return action("Order verified! Claim the construction funds for your first bungalow.");
        if (!hasBuilding(q.variant)) return build(q.variant, "A carpenter needs planks. Open a Building Supplies Store near your factory.");
        if (!hasPlanks()) return craft();
        return action("The planks are packed. Check the delivery with a Python condition.", "Check the order", () => openPuzzle(q));
    }

    function refresh(q, state, ready) {
        clearTimeout(tick);
        refreshWorkshop(q, state, ready);
        const actionBtn = byId("mission-action");
        if (!actionBtn) return;
        const card = byId("city-quest-card");
        const index = quests.indexOf(q);
        card.classList.toggle("neighborhood", index >= 0);
        card.querySelector(".city-quest-kicker").textContent = index < 0 ? "Mayor’s assignment" : "First neighborhood  •  " + (index + 1) + " of 3";
        if (index < 0) {
            actionBtn.hidden = true;
            actionBtn.onclick = null;
            return;
        }
        const step = nextStep(q, state, ready);
        byId("city-quest-desc").textContent = step.desc;
        actionBtn.hidden = !step.run;
        if (step.run) {
            actionBtn.textContent = step.label;
            actionBtn.onclick = () => {
                if (window.CityQuestManager.getActiveQuest() !== q) return;
                step.run();
                window.CityQuestManager.refresh();
            };
        }
    }

    function canPlaceWorkshopBungalow(q, state, ready) {
        return workshopUnlocked(state) && workshopCompleted(state) && bungalowAssignment(q) && !ready;
    }

    function refreshWorkshop(q, state, ready) {
        const button = byId("workshop-action");
        if (!button) return;
        const unlocked = workshopUnlocked(state);
        const completed = workshop.filter(q => solved(state, q.id)).length;
        const finished = completed === workshop.length;
        const place = byId("workshop-place");
        const inAssignment = bungalowAssignment(q);
        button.hidden = !unlocked || finished || !inAssignment;
        button.textContent = "Bungalow Workshop · " + completed + "/" + workshop.length;
        place.hidden = !canPlaceWorkshopBungalow(q, state, ready);
        const practice = byId("workshop-replay");
        practice.hidden = !unlocked || (!finished && inAssignment);
        practice.textContent = finished ? "Replay Bungalow Workshop" : "Bungalow Workshop";
        if (!inAssignment) return;
        byId("city-quest-claim-btn").textContent = "Claim Reward";
        if (ready) {
            byId("city-quest-desc").textContent = "Bungalow built! Claim your reward.";
        } else if (!place.hidden && window.CityCanvas?.guidedPlacement &&
            window.CityCanvas.getActiveVariantForTool(window.CityCanvas.selectedTool) === "house_medium") {
            byId("city-quest-desc").textContent = "Pick a gold tile next to a road.";
        }
    }

    function placeWorkshopBungalow() {
        const manager = window.CityQuestManager;
        const q = manager.getActiveQuest();
        if (!canPlaceWorkshopBungalow(q, manager.state, manager.getActiveProgress(q) >= (q?.target || 1))) return;
        PythonWorkshop.close();
        const spec = window.CityCanvas.CATALOG.house_medium;
        if (!window.CityCanvas.canSpendCoins(spec.cost)) return Academy.fund(spec, placeWorkshopBungalow);
        cityPlacement("house_medium");
        manager.refresh();
    }

    function openPuzzle(q) {
        const manager = window.CityQuestManager;
        PythonWorkshop.open({
            title: q.title,
            variant: q.variant,
            puzzle: q,
            prize: () => q.prize + "  •  +10 XP",
            canAnswer: () => manager.getActiveQuest() === q && !solved(manager.state, q.id),
            onCorrect: () => {
                manager.state.solvedMissions.push(q.id);
                if (q.wood) window.CityEngine.getRawInventory().wood += q.wood;
                manager.recordCorrectAnswer();
                PythonWorkshop.close();
                const reward = window.applyPythonChallengeRewards({ baseCoins: q.grant || 0, baseXp: 10, quiet:true });
                window.AudioManager?.playSound("correct");
                showToast("reward", "Python solved", q.prize + "  •  +" + reward.earnedXp + " XP",
                    q.id === "road_planner" ? "2 × 50 gives 100 coins. Choose gold roadside plots."
                        : q.id === "first_shift" ? "Two loop passes add one log each. Claim the store funds."
                        : "One packed batch meets the minimum, so the order can go.", "✓");
                if (q.id === "road_planner" && homes() < 3) {
                    cityPlacement(q.variant);
                    manager.refresh();
                }
            }
        });
    }

    function openBungalowWorkshop(replay) {
        const manager = window.CityQuestManager;
        if (!workshopUnlocked(manager.state)) return;
        PythonWorkshop.open({
            title: "Bungalow Workshop",
            variant: "house_medium",
            puzzles: workshop,
            puzzle: replay ? workshop[0] : null,
            isSolved: q => solved(manager.state, q.id),
            prize: q => solved(manager.state, q.id) ? "Practice replay" : "+10 XP",
            canAnswer: () => workshopUnlocked(manager.state),
            onCorrect: q => {
                const first = !solved(manager.state, q.id);
                if (first) {
                    manager.state.solvedMissions.push(q.id);
                    manager.recordCorrectAnswer();
                    window.applyPythonChallengeRewards({ baseXp: 10, baseCoins: 0, fixedXp: true, quiet:true });
                    MayorLegacy.evaluate();
                }
                const active = manager.getActiveQuest();
                const canPlace = canPlaceWorkshopBungalow(active, manager.state, Boolean(manager.getActiveProgress(active)));
                return {
                    feedback: (first ? "Correct! +10 XP. " : "Correct! ") + q.explanation,
                    completion: first && workshopCompleted(manager.state) ? {
                        title: "Workshop Completed!",
                        reward: "40 XP earned",
                        message: "Your bungalow construction plans are ready!",
                        label: "Place Bungalow",
                        action: canPlace ? placeWorkshopBungalow : null
                    } : null
                };
            }
        });
    }

    function init() {
        if (!byId("workshop-action")) return;
        byId("workshop-action").onclick = () => openBungalowWorkshop(false);
        byId("workshop-replay").onclick = () => openBungalowWorkshop(workshopCompleted(window.CityQuestManager.state));
        byId("workshop-place").onclick = placeWorkshopBungalow;
    }

    return {
        quests, init, refresh, inProgress,
        workshopProgress: state => state ? workshop.filter(q => solved(state, q.id)).length : 0,
        isPuzzleId: id => quests.some(q => q.id === id) || workshop.some(q => q.id === id)
    };
})();
