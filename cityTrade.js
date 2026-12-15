// Orders reserve finished goods in the same save as the in-transit state.
const CityTrade = (() => {
    const recipe = id => window.COMMERCIAL_RECIPES?.[id];
    const engine = () => window.CityEngine;
    let order = null;
    let repetitions = 0;
    const phases = ["accepted", "dispatched", "arrived", "complete"];

    function validate(raw) {
        const saved = raw?.order;
        const items = Array.isArray(saved?.items) ? saved.items.filter(item => recipe(item?.id) &&
            Number.isInteger(item.qty) && item.qty > 0 && item.qty <= 4).slice(0, 3)
            .map(({ id, qty }) => ({ id, qty })) : [];
        const state = saved && phases.includes(saved.state) && items.length && new Set(items.map(item => item.id)).size === items.length
            ? { items, state: saved.state, isStory: Boolean(saved.isStory), origin: String(saved.origin || ""),
                destination: String(saved.destination || ""), value: Math.max(0, Math.min(500, Number(saved.value) || 0)),
                loadingChecked: Boolean(saved.loadingChecked) } : null;
        return { order: state, repetitions: Number.isSafeInteger(raw?.repetitions) ? Math.max(0, raw.repetitions) : 0 };
    }

    function setData(saved) {
        const data = validate(saved);
        order = data.order;
        repetitions = data.repetitions;
    }

    function getData() { return validate({ order, repetitions }); }
    function changed() { window.CityQuestManager?.refresh(); saveGameProgress(); }

    function accept(isStory) {
        const quest = window.CityQuestManager;
        if ((isStory && quest.getActiveQuest()?.id !== "industrial_expansion") ||
            (!isStory && !quest.state.claimedIds.includes("industrial_expansion")) ||
            (order && order.state !== "complete")) return false;
        const options = ["planks", "nails", "bricks"].filter(id => recipe(id).unlockLevel <= engine().getCityLevel());
        // Planks and nails have inputs available from the starter Small Factory.
        const items = isStory ? [{ id: "planks", qty: 2 }, { id: "nails", qty: 1 }]
            : [{ id: options[repetitions % Math.min(2, options.length)], qty: 1 + repetitions % 2 }];
        order = { isStory, items, state: "accepted", origin: "", destination: "",
            value: items.reduce((sum, item) => sum + recipe(item.id).coinValue * item.qty, 0),
            loadingChecked: !isStory };
        changed();
        return true;
    }

    function stock() {
        const finished = engine().getFinishedInventory();
        return (order?.items || []).map(item => ({ ...item, name: recipe(item.id).name,
            available: finished[item.id] || 0, missing: Math.max(0, item.qty - (finished[item.id] || 0)) }));
    }

    function ingredients(includeFinished = false, jobs = []) {
        const needed = {};
        for (const item of stock()) {
            // Crafting consumes inputs when enqueued. Pending products still need collection.
            const queued = jobs.reduce((n,job) => n + (job.itemId === item.id ? job.qty || 1 : 0), 0);
            const batches = includeFinished ? item.qty : Math.max(0, item.missing - queued);
            if (!batches) continue;
            for (const [id, qty] of Object.entries(recipe(item.id).ingredients)) {
                needed[id] = (needed[id] || 0) + qty * batches;
            }
        }
        return needed;
    }

    function sites() {
        const graph = CityRoads.get();
        const storeType = order ? recipe(order.items[0].id).storeId : "shop_supplies";
        const buildings = graph ? [...graph.sites.values()] : [];
        const stores = buildings.filter(site => site.spec.toolId === "commerce" &&
            site.spec.id === storeType);
        const customers = buildings.filter(site => ["residential", "industry", "commerce"].includes(site.spec.toolId));
        return { graph, stores, customers };
    }

    function plan() {
        if (!order) return null;
        const { graph, stores, customers } = sites();
        // A reserved shipment stays tied to its original buildings, even if either building is moved.
        if (order.state === "dispatched") {
            const path = CityRoads.route(graph, order.origin, order.destination);
            return path.length ? { path, origin: order.origin, destination: order.destination } : null;
        }
        for (const store of stores) {
            for (const customer of customers) {
                const path = CityRoads.route(graph, store.id, customer.id);
                if (path.length) return { path, origin: store.id, destination: customer.id };
            }
        }
        return null;
    }

    function openProduction(site) {
        engine().openProductionPanel(site.tile.building, site.x, site.y);
    }

    function productionAction() {
        const { graph, stores } = sites();
        const store = stores[0];
        if (!store) return { label: "Build Supplies Store", run: () => LivingChapters.place("shop_supplies") };
        const missing = stock().find(item => item.missing);
        if (!missing) return null;
        const working = stores.find(s => engine().getQueueForBuilding(s.id).some(job => job.itemId === missing.id));
        const requires = Object.entries(recipe(missing.id).ingredients);
        const missingRaw = requires.find(([id, qty]) => (engine().getRawInventory()[id] || 0) < qty);
        if (working) {
            return { queued:true, label: "View Crafting Queue", run: () => openProduction(working) };
        }
        if (!missingRaw) return { label: "Craft " + missing.name, run: () => openProduction(store) };
        const factory = [...graph.sites.values()].find(site => site.spec.toolId === "industry" &&
            engine().getFactoryAllowedMaterials(site.spec.id, site.tile.building.tier || 1).some(material => material.id === missingRaw[0]));
        if (factory) return { label: "Produce " + missingRaw[0], run: () => openProduction(factory) };
        return { label: "Build Small Factory", run: () => LivingChapters.place("factory_small") };
    }

    function reserve() {
        if (!order || order.state !== "accepted" || !order.loadingChecked || stock().some(item => item.missing)) return false;
        const delivery = plan();
        if (!delivery) return false;
        const inventory = engine().getFinishedInventory();
        order.items.forEach(({ id, qty }) => { inventory[id] -= qty; });
        Object.assign(order, { state: "dispatched", origin: delivery.origin, destination: delivery.destination });
        changed();
        return true;
    }

    function arrive() {
        if (order?.state !== "dispatched" || !plan()) return false;
        order.state = "arrived";
        const site = CityRoads.get().sites.get(order.destination);
        if (site) window.CityCanvas.spawnFloatingPopup(site.x,site.y,"✓ Delivered","#ffe293");
        window.CityCanvas.notifyUser("Delivery received",report()[0],"✓");
        changed();
        return true;
    }

    function launch() {
        const delivery = plan();
        if (order?.state !== "dispatched" || !delivery || CityLife.inJourney()) return false;
        if (!CityLife.enabled()) return arrive();
        const started = CityLife.launch(delivery.path, arrive, changed);
        if (started) window.CityQuestManager.refresh();
        return started;
    }

    function cancelShipment() {
        if (order?.state !== "dispatched") return false;
        const inventory = engine().getFinishedInventory();
        order.items.forEach(({ id, qty }) => { inventory[id] = (inventory[id] || 0) + qty; });
        order.state = "accepted";
        order.origin = "";
        order.destination = "";
        CityLife.reset();
        changed();
        return true;
    }

    function complete() {
        if (order?.state !== "arrived") return false;
        order.state = "complete";
        if (!order.isStory) {
            repetitions++;
            engine().addCodeCoins(order.value);
        }
        changed();
        return true;
    }

    function loadingCheck() {
        if (order?.state !== "accepted") return;
        order.loadingChecked = true;
        changed();
    }

    function report() {
        if (!order) return [];
        if (["arrived", "complete"].includes(order.state)) return [
            "Delivered: " + order.items.map(item => item.qty + " " + recipe(item.id).name).join(", "),
            "Catalog order value: " + order.value + " coins.",
            order.isStory ? "Story payout: 250 coins and 100 XP at chapter claim." : "Delivery payout: " + order.value + " coins · 0 XP.",
            "Crafting used raw stock. The receipt excludes historical production costs."
        ];
        const { stores, graph } = sites();
        const storeJobs = stores.flatMap(store => engine().getQueueForBuilding(store.id));
        const factoryJobs = graph ? [...graph.sites.values()].filter(site => site.spec.toolId === "industry")
            .flatMap(site => engine().getQueueForBuilding(site.id)) : [];
        if (order.state === "dispatched") return [
            "Reserved in the truck: " + stock().map(i => i.name + " × " + i.qty).join(", "),
            plan() ? "The route is open." : (!graph.sites.has(order.origin) || !graph.sites.has(order.destination))
                ? "A delivery building was removed. Return cargo to storage, then dispatch to a new address."
                : "Reconnect the original store and customer, or return the reserved cargo."
        ];
        const materials = Object.entries(ingredients(false,storeJobs)).map(([id, qty]) => {
            const available = engine().getRawInventory()[id] || 0;
            return id + " " + available + "/" + qty + " (missing " + Math.max(0, qty - available) + ")";
        });
        const jobs = queue => queue.map(job => (recipe(job.itemId)?.name || job.itemId) +
            (job.endTimestamp <= Date.now() ? " ready" : " " + Math.ceil((job.endTimestamp - Date.now()) / 1000) + "s")).join(", ");
        return [
            "Finished stock: " + stock().map(item => item.name + " " + item.available + "/" + item.qty).join(" · "),
            materials.length ? "Raw materials: " + materials.join(" · ")
                : stock().some(item => item.missing) ? "Materials committed. Collect the queued products." : "Finished stock covers this order.",
            "Store queue: " + (jobs(storeJobs) || "empty") + " · Factory queue: " + (jobs(factoryJobs) || "empty")
        ];
    }

    return { validate, getData, setData, getOrder: () => order, accept, stock, ingredients, productionAction,
        reserve, launch, arrive, cancelShipment, complete, loadingCheck, report, plan };
})();
