// City-facing chapter map, mission cards, route editor and post-story activities.
const LivingChapterView = (() => {
    const byId = id => document.getElementById(id);
    const action = (label, run) => ({ label, run });
    const button = ({ label, run }, primary = false) => {
        const node = document.createElement("button");
        node.type = "button";
        node.textContent = label;
        if (primary) node.className = "quest-claim-btn";
        node.onclick = run;
        return node;
    };

    function list(node, lines) {
        node.replaceChildren(...lines.map(line => {
            const item = document.createElement("li");
            item.textContent = line;
            return item;
        }));
    }

    function render(quest) {
        const panel = byId("living-chapter");
        if (!panel) return;
        const chapter = quest && LIVING_CHAPTERS.find(item => item.id === quest.id);
        panel.hidden = !chapter;
        byId("city-quest-card").classList.toggle("living-assignment", Boolean(chapter));
        byId("living-goals-btn").hidden = !CityBudget.active();
        byId("living-trade-btn").hidden = !window.CityQuestManager.state.claimedIds.includes("industrial_expansion");
        byId("living-festival-btn").hidden = !LivingChapters.festivalEligible() || LivingChapters.festivalEarned();
        if (byId("living-trade").open) renderTrade();
        const network = CityRoads.get();
        CityLife.requestPins(CityBudget.active() && network ? LivingChapters.requests() : []);
        if (chapter?.number !== 3 || LivingChapters.progress(chapter.id)>1) CityLife.audit([]);
        if (!chapter || !window.CityCanvas?.grid?.length) return;
        const step = LivingChapters.progress(chapter.id);
        const current = chapter.missions[Math.min(step, chapter.missions.length - 1)];
        byId("city-quest-card").querySelector(".city-quest-kicker").textContent = "Chapter " + chapter.number + " · " + chapter.speaker;
        byId("city-quest-desc").textContent = current.reason;
        byId("living-objective").textContent = LivingChapters.title(chapter,step);
        byId("living-story").textContent = LivingChapters.story(chapter,step);
        const details = LivingChapters.describe(chapter);
        const upcoming = chapter.missions[step + 1];
        const notes = [current.reason,...details.notes];
        if (upcoming) notes.push("Next · " + LivingChapters.title(chapter,step+1));
        list(byId("living-notes"), notes);
        byId("living-actions").replaceChildren(...details.actions.map((item, i) => button(item, i === 0)));
        if (chapter.number === 4 && step === 3 && !CityLife.inJourney()) CityLife.route(LivingChapters.routePath());
        if (step === chapter.missions.length && window.CityQuestManager.getActiveProgress(quest) >= quest.target) {
            byId("city-quest-claim-btn").textContent = "Claim Chapter Reward";
        }
    }

    function openMap() {
        const manager = window.CityQuestManager;
        const claimed = new Set(manager.state.claimedIds);
        const active = manager.getActiveQuest()?.id;
        const content = byId("chapter-map-list");
        content.replaceChildren(...CHAPTER_MAP.map(entry => {
            const done = entry.ids.filter(id => claimed.has(id)).length;
            const status = done === entry.ids.length ? "Completed" : entry.ids.includes(active) ? "Current" : "Locked";
            const card = document.createElement("article");
            const heading = entry.number + ". " + entry.title;
            const step = entry.number > 2 ? LivingChapters.progress(entry.id) + "/" + entry.missions.length
                : done + "/" + entry.ids.length;
            const facts = document.createElement("ul");
            list(facts, [entry.description, "Python: " + entry.concepts, "Rewards: " + entry.rewards]);
            const section = document.createElement("details");
            const summary = document.createElement("summary");
            summary.textContent = heading+" · "+status+" · "+step;
            section.append(summary,facts);
            section.open = status === "Current";
            card.append(section);
            if (section.open) {
                card.setAttribute("aria-current","step");
                const objective = document.createElement("p");
                objective.textContent = byId("tracker-detail").textContent+" · "+byId("tracker-action").textContent;
                summary.after(objective);
            } else if (status === "Locked") {
                const hint = document.createElement("small");
                hint.textContent = "Claim "+CHAPTER_MAP[entry.number-2].title+" to unlock.";
                card.append(hint);
            }
            if (status === "Current") card.append(button(action("Open Assignment", () => {
                byId("chapter-map").close();
                manager.state.collapsed = false;
                manager.refresh();
                window.CityUI?.expand(true);
            }), true));
            return card;
        }));
        byId("chapter-map").showModal();
        content.querySelector("[aria-current] summary")?.focus();
    }

    function openRoute() {
        const graph = CityRoads.get();
        const selected = LivingChapters.routeSelection();
        const sites = [...graph.sites.values()].filter(site => ["residential", "commerce", "industry", "services"].includes(site.spec.toolId));
        for (const [name, value] of [["from", selected.from], ["to", selected.to]]) {
            const select = byId("route-" + name);
            select.replaceChildren(...sites.map(site => new Option(
                site.spec.name + " (" + site.x + ", " + site.y + ")" + (site.entrances.length ? "" : " · no road"), site.id
            )));
            if (value && graph.sites.has(value)) select.value = value;
        }
        if (!selected.to && sites.length > 1) byId("route-to").selectedIndex = 1;
        byId("route-feedback").textContent = sites.length < 2 ? "Place two buildings to plan a journey." : "";
        byId("living-route").showModal();
    }

    function previewDelivery() {
        const plan = CityTrade.plan();
        if (!plan) return;
        CityLife.route(plan.path);
        window.CityCanvas.render();
    }

    function deliveryActions() {
        const order = CityTrade.getOrder();
        if (!order) return [];
        const actions = [];
        const reopen = callback => () => {
            if (byId("living-trade").open) byId("living-trade").close();
            callback();
        };
        if (order.state === "accepted") {
            const production = CityTrade.productionAction();
            if (production) actions.push(action(production.label, reopen(production.run)));
            else if (order.crates > CityEngine.getGoods()) actions.push(action("Restock General Goods",reopen(()=>document.getElementById("hud-goods-status").click())));
            else if (CityTrade.plan()) actions.push(action("Reserve Goods & Dispatch", reopen(() => {
                if (CityTrade.reserve()) {
                    previewDelivery();
                    CityTrade.launch();
                }
            })));
            else if (order.origin && (!CityRoads.get().sites.has(order.origin) || !CityRoads.get().sites.has(order.destination)))
                actions.push(action("Address removed · Choose another order",CityTrade.change));
            else {
                const store = Supply.facility(order.items[0].id);
                actions.push(Supply.availability(order.items[0].id).site ?
                    action("Connect Store and Customer", reopen(LivingChapters.roads)) :
                    action("Find "+store.name,reopen(()=>WorkshopView.source(order.items[0].id))));
            }
            const practice = CityTrade.exercise();
            if (practice) actions.push(action(practice.label,reopen(practice.run)));
            if (!order.isStory && !actions.some(a=>a.run===CityTrade.change)) actions.push(action("Change order · No reward",()=>{
                offerIndex++;
                CityTrade.change();
            }));
        }
        if (order.state === "dispatched") {
            if (CityLife.inJourney()) actions.push(action("Finish Delivery", CityLife.finish));
            else if (CityTrade.plan()) actions.push(
                action(CityLife.enabled() ? "Resume Truck Journey" : "Finish Journey", reopen(() => {
                    previewDelivery();
                    CityTrade.launch();
                })),
                action("Complete Without Animation", () => { if (!CityLife.finish()) CityTrade.arrive(); })
            );
            else actions.push(action("Reconnect Route", reopen(LivingChapters.roads)));
            actions.push(action("Return Reserved Cargo", CityTrade.cancelShipment));
        }
        return actions;
    }

    let offerIndex = 0, extra = false;
    function renderTrade() {
        const order = CityTrade.getOrder();
        list(byId("trade-report"), order ? CityTrade.report() : ["Take a local delivery contract. Finished goods are reserved at dispatch."]);
        const actions = deliveryActions();
        if (order?.state === "arrived") actions.unshift(action("Collect Delivery Payment", CityTrade.complete));
        if (!order || order.state === "complete") {
            const choices = CityTrade.offers();
            const offer = choices[offerIndex % choices.length];
            const report = byId("trade-report");
            if (offer) {
                const {id,qty} = offer.items[0], bundle = CityTrade.bundle;
                const sites = CityRoads.get().sites;
                const address = id => {
                    const site=sites.get(id);
                    return site.spec.name+" ("+site.x+", "+site.y+")";
                };
                WorkshopView.node(report,"li",qty+" "+Supply.meta(id).name+" · "+offer.value+" coins · "+
                    address(offer.route.origin)+" → "+address(offer.route.destination));
                const label = WorkshopView.node(WorkshopView.node(report,"li",""),"label",
                    " Optional supply crate · "+bundle.goods+" General Goods for +"+bundle.premium+" coins");
                const check = document.createElement("input");
                check.type="checkbox";
                check.checked=extra;
                check.onchange=()=>{extra=check.checked;renderTrade();report.querySelector("input").focus();};
                label.prepend(check);
                actions.push(action("Accept · "+(offer.value+(extra?bundle.premium:0))+" coins on receipt",()=>{
                    const include = extra;
                    extra=false;
                    if (!CityTrade.accept(false,offer,include)) renderTrade();
                }));
                if (choices.length>1) actions.push(action("Next offer",()=>{offerIndex++;extra=false;renderTrade();}));
            } else {
                WorkshopView.node(report,"li","Connect a shop to a different customer by road. Check materials, factories and production costs.");
                actions.push(action("Review inventory",()=>{byId("living-trade").close();byId("hud-goods-status").click();}));
            }
        }
        byId("trade-actions").replaceChildren(...actions.map((item, i) => button(item, i === 0)));
    }

    function openFestival() {
        if (!LivingChapters.festivalEligible() || LivingChapters.festivalEarned()) return;
        const stats = window.CityCanvas.getCityStats();
        const modal = byId("living-festival");
        list(byId("festival-summary"), [
            (stats.population + window.CityEngine.getLegacyPopulation()) + " residents · " + window.CityEngine.getCityLevel() + " city level",
            "Six story chapters completed · " + unlockedAchievements.size + " trophies collected",
            "Leena, Milo, Nadia and Tariq: Thanks for keeping the city growing!",
            "A Festival Banner is now available in Decorations after the celebration."
        ]);
        CityLife.festival(true);
        CityLife.update(0, window.CityCanvas);
        window.CityCanvas.startAmbientLoop();
        window.CityCanvas.render();
        modal.showModal();
    }

    function init() {
        if (!byId("chapter-map-btn")) return;
        byId("chapter-map-btn").onclick = openMap;
        byId("living-goals-btn").onclick = () => MayorGoalsPanel.openStandalone();
        byId("living-trade-btn").onclick = () => { extra=false; offerIndex=0; renderTrade(); byId("living-trade").showModal(); };
        byId("living-festival-btn").onclick = openFestival;
        byId("route-apply").onclick = () => {
            if (!LivingChapters.storeRoute(byId("route-from").value, byId("route-to").value)) {
                byId("route-feedback").textContent = "No road route between these buildings. Connect both entrances to the same network.";
                return;
            }
            byId("living-route").close();
        };
        byId("route-roads").onclick = () => {
            byId("living-route").close();
            LivingChapters.roads();
        };
        const festival = byId("living-festival");
        const finish = celebrate => {
            festival.close();
            LivingChapters.finishFestival(celebrate);
            window.CityQuestManager.refresh();
        };
        byId("festival-finish").onclick = () => finish(true);
        byId("festival-skip").onclick = () => finish(false);
        festival.addEventListener("cancel", event => { event.preventDefault(); finish(false); });
        byId("city-life-mode").onchange = event => {
            CityLife.setMode(event.target.value);
            window.CityQuestManager.refresh();
            window.CityCanvas.startAmbientLoop();
            window.CityCanvas.render();
            saveGameProgress();
        };
        document.querySelectorAll(".living-dialog").forEach(dialog =>
            dialog.addEventListener("keydown", event => event.stopPropagation()));
    }

    return { render, init, openRoute, deliveryActions, renderTrade };
})();
