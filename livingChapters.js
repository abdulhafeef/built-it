// The story uses the existing quest claim path. Only intermediate evidence is stored here.
const LivingChapters = (() => {
    const byId = id => document.getElementById(id);
    const city = () => window.CityCanvas;
    const engine = () => window.CityEngine;
    const manager = () => window.CityQuestManager;
    const action = (label, run) => ({ label, run });
    const utility = () => ({ ...engine().services });
    const stable = () => !engine().services.powerShortage && !engine().services.waterShortage;
    let data = validate();

    function validate(raw) {
        const steps = {};
        for (const chapter of LIVING_CHAPTERS) {
            const n = raw?.steps?.[chapter.id];
            steps[chapter.id] = Number.isInteger(n) ? Math.max(0, Math.min(chapter.missions.length, n)) : 0;
        }
        const before = raw?.waterBefore;
        const readings = ["powerDemand", "powerCapacity", "waterDemand", "waterCapacity"];
        return {
            steps, waterBefore: before && readings.every(key => Number.isSafeInteger(before[key]) && before[key] >= 0)
                ? Object.fromEntries(readings.map(key => [key, before[key]])) : null,
            from: typeof raw?.from === "string" ? raw.from.slice(0, 120) : "",
            to: typeof raw?.to === "string" ? raw.to.slice(0, 120) : "",
            healthPilot: Boolean(raw?.healthPilot),
            routeLesson: Boolean(raw?.routeLesson),
            festival: Boolean(raw?.festival)
        };
    }

    const byChapter = new Map(LIVING_CHAPTERS.map(chapter => [chapter.id, chapter]));
    const progress = id => data.steps[id] || 0;
    function active() { return byChapter.get(manager()?.getActiveQuest()?.id); }
    const quests = LIVING_CHAPTERS.map(chapter => ({
        id: chapter.id, icon: chapter.icon, title: chapter.title, desc: chapter.description,
        target: chapter.missions.length, fixedXp: true, rewardXp: chapter.rewardXp, rewardCoins: chapter.rewardCoins,
        getProgress() {
            const done = progress(chapter.id);
            if (done !== chapter.missions.length) return done;
            if (chapter.number === 3 && !stable()) return done - 1;
            if (chapter.number === 5 && !coverageReady()) return done - 1;
            return done;
        }
    }));

    function advance(id, expected) {
        if (active()?.id !== id || progress(id) !== expected || expected >= byChapter.get(id).missions.length) return false;
        data.steps[id]++;
        manager().refresh();
        saveGameProgress();
        return true;
    }


    function roads() {
        if (!city().canSpendCoins(city().ROAD_COST)) { Academy.fund({cost:city().ROAD_COST, name:"Road"}, roads); return; }
        city().setTool("road");
        city().setRoadSubMode("build");
        if (window.innerWidth < 760) manager().state.collapsed = true;
        manager().refresh();
    }

    function place(variant) {
        const spec = city().CATALOG[variant];
        const problem = Construction.eligibility(city(), spec);
        if (problem) {
            const existing = [...(CityRoads.get()?.sites.values() || [])].find(site => site.spec.id === variant);
            if (existing && city().canSpendCoins(spec.cost)) {
                city().setTool("select");
                city().handleTileClick(existing.x, existing.y);
                return;
            }
            Academy.fund(spec, () => place(variant));
            return;
        }
        if (window.innerWidth < 760 || window.innerHeight < 510) manager().state.collapsed = true;
        city().selectCatalogItem(variant, true);
        manager().refresh();
    }

    function quiz(chapter, step, puzzle, variant, after = () => advance(chapter.id, step)) {
        PythonWorkshop.open({
            title: chapter.missions[step].title, variant,
            puzzle: { ...puzzle, id: chapter.missions[step].id },
            prize: () => "+1 mission step",
            canAnswer: () => active()?.id === chapter.id && progress(chapter.id) === step,
            onCorrect: () => {
                after();
                return { feedback: "Correct. " + puzzle.explanation,
                completion: { title: "Objective complete", message: "Your report is ready for " + chapter.speaker.split(" · ")[0] + ".",
                    label: "Continue Assignment", action: PythonWorkshop.close } };
            }
        });
    }

    function waterGroups() {
        const stats = city().getCityStats();
        const groups = { Housing: 0, Workplaces: 0, Services: 0, Other: 0 };
        for (const { stats: site } of stats.rates) {
            const kind = site.spec.toolId;
            const group = kind === "residential" ? "Housing" : ["industry", "commerce"].includes(kind) ? "Workplaces"
                : kind === "services" ? "Services" : "Other";
            groups[group] += site.waterDemand;
        }
        groups.Other += stats.services.waterDemand - stats.waterDemand;
        return groups;
    }

    function utilityReport(reading) {
        const gap = (demand, capacity, unit) => demand > capacity ? " (" + (demand - capacity) + " " + unit + " short)" : "";
        return "Power " + reading.powerDemand + "/" + reading.powerCapacity + " MW" +
            gap(reading.powerDemand, reading.powerCapacity, "MW") + " · Water " + reading.waterDemand + "/" + reading.waterCapacity +
            " kL" + gap(reading.waterDemand, reading.waterCapacity, "kL");
    }

    function utilityActions() {
        if (stable()) return [];
        const utilities = [];
        if (engine().services.waterShortage) utilities.push("service_water");
        if (engine().services.powerShortage) utilities.push("service_solar");
        const access = CityUI.disconnected().filter(item => utilities.includes(item.id));
        return [...access.map(item => action("Reconnect " + item.site.spec.name, CityUI.services)),
            ...utilities.filter(id => !access.some(item => item.id === id)).map(id => {
            const spec = city().CATALOG[id];
            const issue = Construction.eligibility(city(), spec);
            return action(!city().canSpendCoins(spec.cost) ? "Earn Coins for " + spec.name
                : issue ? "Review " + spec.name : "Place " + spec.name + " · " + spec.cost + " coins", () => place(id));
        }), action("Open Civic Utilities", () => city().openShop("community"))];
    }

    function water(chapter, step) {
        const live = utility();
        const groups = waterGroups();
        const notes = [live.waterShortage
            ? "Leena · Resident: Water demand is above supply. Can you check where the water goes?"
            : "Leena · Resident: We have water today. Check what the city can handle before more homes open.", utilityReport(live)];
        if (step === 0) {
            notes.push(Object.entries(groups).map(([key, value]) => key + " " + value + " kL").join(" · "));
            return { notes, actions: [action("Audit Water Use", () => {
                if (!data.waterBefore) {
                    data.waterBefore = utility();
                    saveGameProgress();
                }
                quiz(chapter, step, LivingLessons.consumption(waterGroups()), "service_water");
            })] };
        }
        if (step === 1) return { notes, actions: [action("Fix the Calculation", () => {
            const now = utility();
            quiz(chapter, step, LivingLessons.shortage(now.waterDemand, now.waterCapacity), "service_water");
        })] };
        notes.push(...CityUI.disconnected().map(r => r.text));
        if (data.waterBefore) notes.push("Before: " + utilityReport(data.waterBefore));
        if (step === 2) {
            notes.push("Roadside Water Tower: +" + city().CATALOG.service_water.waterOutput[0] + " kL, uses " +
                city().CATALOG.service_water.powerDemand[0] + " MW. Power Plant: +" + city().CATALOG.service_solar.powerOutput[0] +
                " MW, uses " + city().CATALOG.service_solar.waterDemand[0] + " kL.");
        }
        if (!stable()) return { notes, actions: utilityActions() };
        if (step >= 3) notes.push("Leena: Thank you! Both utilities can serve the neighborhood.");
        return { notes, actions: step >= 4 ? [] : [action(step === 2 ? "Confirm Both Utilities" : "Verify the Grid", () => {
            if (!stable() || !advance(chapter.id, step)) return;
            if (step === 3) {
                const before = data.waterBefore;
                const restored = before && (before.waterDemand > before.waterCapacity || before.powerDemand > before.powerCapacity);
                const indicator = byId("hud-water-status");
                if (indicator) {
                    indicator.classList.add("water-verified");
                    indicator.addEventListener("animationend", () => indicator.classList.remove("water-verified"), { once: true });
                }
                showToast("achievement", restored ? "Utilities restored" : "Capacity verified", "Leena thanks the city crew", utilityReport(utility()), "💧");
            }
        })] };
    }

    function routePath() { return CityRoads.route(CityRoads.get(), data.from, data.to); }

    function streets(chapter, step) {
        const graph = CityRoads.get();
        const nearby = graph?.homes.filter(site => site.entrances.length).length || 0;
        const jobs = graph ? [...graph.sites.values()].filter(site => ["industry", "commerce"].includes(site.spec.toolId) && site.entrances.length).length : 0;
        const notes = [nearby + " road-connected homes · " + jobs + " road-connected workplaces"];
        const next = () => advance(chapter.id, step);
        if (step === 0) return { notes, actions: [action("Record Connections", next)] };
        if (step === 1) return { notes, actions: [action("Debug the Signal", () =>
            quiz(chapter, step, LivingLessons.signal(jobs > nearby ? ["red", "green", "red", "red"] : ["green", "red", "green"]),
                "shop_supplies"))] };
        const path = routePath();
        if (step === 2 && !data.routeLesson) return { notes, actions: [action("Learn the Route Algorithm", () =>
            quiz(chapter, step, LivingLessons.algorithm(), "shop_supplies", () => {
                data.routeLesson = true;
                manager().refresh();
                saveGameProgress();
            }))] };
        if (step === 2) return { notes, actions: [action("Choose Route", () => LivingChapterView.openRoute(chapter))] };
        if (step >= 4) return { notes: [...notes, "Test journey complete. The trade desk can reuse the road network."], actions: [] };
        if (!path.length) return { notes: [...notes, "The selected buildings need a shared road network."],
            actions: [action("Repair Roads", roads), action("Choose Another Route", () => LivingChapterView.openRoute(chapter))] };
        const finish = () => { if (routePath().length) next(); };
        if (CityLife.inJourney()) return { notes: [...notes, "Test van in transit."], actions: [action("Finish Test Journey", CityLife.finish)] };
        return { notes: [...notes, "Test route: " + path.length + " road tiles."], actions: [
            action(CityLife.enabled() ? "Start Test Journey" : "Confirm Journey", () => {
                if (!CityLife.enabled()) finish();
                else if (CityLife.launch(routePath(), finish, () => manager().refresh())) manager().refresh();
            }),
            action("Complete Without Animation", () => { if (!CityLife.finish()) finish(); }),
            action("Change Route", () => LivingChapterView.openRoute(chapter))
        ] };
    }

    function storeRoute(from, to) {
        const chapter = active();
        if (chapter?.number !== 4) return false;
        const path = CityRoads.route(CityRoads.get(), from, to);
        if (!path.length) return false;
        data.from = from;
        data.to = to;
        CityLife.route(path);
        city().render();
        if (!advance(chapter.id, 2)) saveGameProgress();
        manager().refresh();
        return true;
    }

    function healthcareFacts() {
        const graph = CityRoads.get();
        return {
            graph, served: graph?.cover.size || 0,
            target: Math.max(1, Math.min(3, graph?.homes.length || 0)),
            hospitals: graph?.hospitals.length || 0
        };
    }

    function coverageReady() {
        const facts = healthcareFacts();
        return facts.served >= (data.healthPilot ? 1 : facts.target);
    }

    function showCoverage(show = true) {
        const facts = healthcareFacts();
        CityLife.mark(show && facts.graph ? facts.graph.homes.map(home =>
            ({ x: home.x, y: home.y, covered: facts.graph.cover.has(home.id) })) : []);
        city().render();
    }

    function health(chapter, step) {
        const { hospitals, served, target } = healthcareFacts();
        const notes = [served + "/" + target + " target homes served · " + CityRoads.range + " road steps from a hospital."];
        const next = () => advance(chapter.id, step);
        if (step === 0) return { notes: [...notes, "Amara · Resident: A short road route to a hospital would help our neighborhood."],
            actions: [action("Record Resident Request", next)] };
        if (step === 1) return { notes, actions: [action("Write the Coverage Rule", () =>
            quiz(chapter, step, LivingLessons.coverage(served ? CityRoads.range : CityRoads.range + 1, CityRoads.range), "community_hospital"))] };
        if (step === 2) return { notes, actions: [action("Show Coverage", () => { showCoverage(); next(); })] };
        if (step === 3 && hospitals) return { notes, actions: [action("Use Existing Hospital", next)] };
        if (!hospitals) {
            const spec = city().CATALOG.community_hospital;
            return { notes, actions: [action(city().canSpendCoins(spec.cost) ? "Place City Hospital · " + spec.cost + " coins" : "Earn Coins for a Hospital",
                () => place(spec.id))] };
        }
        if (coverageReady()) return { notes, actions: step >= 5 ? [] : [action("Verify Coverage", next), action("Show Coverage", () => showCoverage())] };
        const actions = [action("Connect Nearby Roads", roads), action("Show Coverage", () => showCoverage()),
            action("Move Hospital Closer", () => {
                const hospital = healthcareFacts().graph.hospitals[0];
                city().startMoveBuilding(hospital.tile.building, hospital.x, hospital.y);
                if (window.innerWidth < 760) manager().state.collapsed = true;
                manager().refresh();
            })];
        if (served) actions.push(action("Verify First Served Home", () => {
            data.healthPilot = true;
            if (!next()) { manager().refresh(); saveGameProgress(); }
        }));
        return { notes: [...notes, "Green homes are covered. Gold homes need a shorter or connected route."], actions };
    }

    function trade(chapter, step) {
        const order = CityTrade.getOrder();
        const notes = CityTrade.report();
        const actions = [];
        if (step === 0) actions.push(action("Accept Supplies Contract", () => {
            if (CityTrade.accept(true) || CityTrade.getOrder()?.isStory) advance(chapter.id, step);
        }));
        if (step === 1) actions.push(action("Check Stock with Python", () => {
            const need = CityTrade.ingredients(true);
            const stock = engine().getRawInventory();
            quiz(chapter, step, LivingLessons.inventory(Object.fromEntries(Object.keys(need).map(id => [id, stock[id] || 0])), need),
                "shop_supplies");
        }));
        if (step === 2) {
            const production = CityTrade.productionAction();
            const queued = production?.queued;
            if (production && !queued) actions.push(production);
            if (order && !order.loadingChecked) actions.push(action("Check the Loading Script", () =>
                quiz(chapter, step, LivingLessons.loading(order.items.reduce((sum, item) => sum + item.qty, 0)), "shop_supplies",
                    () => CityTrade.loadingCheck())));
            if (queued) actions.push(production);
            if (!production && order?.loadingChecked) actions.push(action("Check Finished Stock", () => advance(chapter.id, step)));
        }
        if (step === 3) {
            actions.push(...LivingChapterView.deliveryActions());
            if (order?.state === "arrived") actions.unshift(action("Review Arrival", () => advance(chapter.id, step)));
        }
        if (step === 4) actions.push(action("Record Receipt", () => {
            if (CityTrade.complete() || CityTrade.getOrder()?.state === "complete") advance(chapter.id, step);
        }));
        return { notes, actions };
    }

    function describe(chapter) {
        const step = progress(chapter.id);
        return [water, streets, health, trade][chapter.number - 3](chapter, step);
    }

    function resident(tile) {
        if (!tile?.building || city().CATALOG[tile.building.variantId]?.toolId !== "residential" ||
            !CityBudget.active()) return "";
        const graph = CityRoads.get();
        const home = graph?.sites.get(tile.building.id);
        const covered = graph?.cover.has(tile.building.id);
        const resident = ["Leena", "Amara", "Jonah", "Sofia"][(tile.x + tile.y) % 4];
        const request = !home?.entrances.length ? "Could you connect our home to a road?"
            : engine().services.waterShortage ? "Can you help improve our water supply?"
            : !covered ? "Could we have a shorter road route to a hospital?"
            : "Thanks for giving our neighborhood road access and nearby care.";
        const distance = graph?.distances.get(home?.id);
        return resident + " · " + request + (distance == null ? " No hospital route." :
            " Hospital distance " + distance + " / " + CityRoads.range + " road steps.");
    }

    function festivalEligible() {
        return LIVING_CHAPTERS.every(chapter => manager()?.state.claimedIds.includes(chapter.id));
    }

    function finishFestival(celebrate = false) {
        if (!festivalEligible() || data.festival) return false;
        data.festival = true;
        CityLife.festival(celebrate && CityLife.enabled(), 6);
        MayorLegacy.evaluate();
        saveGameProgress();
        city().render();
        return true;
    }

    function chapterClaimed(quest) {
        if (!byChapter.has(quest.id)) return;
        CityLife.route([]);
        CityLife.mark([]);
        city()?.render();
    }

    return { quests, active, describe, progress, place, roads, storeRoute, routePath, showCoverage, chapterClaimed,
        resident, festivalEligible, finishFestival, validate, getData: () => validate(data),
        setData: value => { data = validate(value); CityLife.reset(); },
        festivalEarned: () => data.festival, routeSelection: () => ({ from: data.from, to: data.to }) };
})();
