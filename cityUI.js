// One navigation surface. Existing quest handlers still own every transition.
window.CityUI = (() => {
    const el = id => document.getElementById(id);
    const menu = el("city-menu");
    const city = () => window.CityCanvas;
    const engine = () => window.CityEngine;
    let section, expanded = false, lastObjective;
    const icons = {
        build: "M3 20h18M6 20V8h12v12M4 8l8-5 8 5M10 20v-6h4v6M3 8h18",
        code: "M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16",
        map: "M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6-12v15",
        city: "M2 21h20M4 21V9h6v12m0-12V3h7v18m0-8h4v8M7 12v1m6-6v1m0 3v1m0 3v1",
        target: "M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 2v5m0 10v5M2 12h5m10 0h5",
        coins: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M15 8h-4a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H9m3-10v2m0 8v2",
        box: "M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M8 5l9 5v4",
        smile: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 14q4 5 8 0M9 9v1m6-1v1",
        settings: "M4 6h8m4 0h4M4 12h3m4 0h9M4 18h10m4 0h2M16 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0"
    };

    function navigation() {
        const active = menu.open ? (section === "python-menu" ? "nav-python" : section === "missions-menu" ? "nav-missions" : "nav-city")
            : city()?.shopOpen || !["select","move",undefined].includes(city()?.selectedTool) ? "hud-shop-btn"
            : expanded ? "nav-missions" : "";
        for (const node of el("dock").querySelectorAll("button")) {
            node.setAttribute("aria-pressed",String(node.id === active));
        }
    }

    function overview(stats) {
        const s = stats.services;
        const issue = disconnected(stats)[0];
        const set = (id,value,warn=false) => {
            el(id).querySelector("small").textContent = value;
            el(id).classList.toggle("alert",warn);
        };
        set("menu-budget",CityBudget.display(stats));
        set("menu-stock",engine().getGoods()+" in stock · "+Supply.flow(stats));
        set("menu-services",stats.happinessPct + "% happy · " + stats.coveredHomes + " homes covered");
        for (const [key,unit] of [["power","MW"],["water","kL"]]) {
            const used=s[key+"Demand"], cap=s[key+"Capacity"];
            set("overview-"+key,used+"/"+cap+" "+unit+" · "+CityBalance.utility(used,cap,unit).text,used>cap);
        }
        el("overview-access").hidden = !issue;
        if (issue) el("overview-access").textContent = issue.site.spec.name+" · "+issue.change+" · Fix road access";
        CityBudget.countdown();
    }

    function show(id, title) {
        city().dismissInspector();
        section = id;
        el("menu-title").textContent = title;
        menu.querySelectorAll(":scope > section").forEach(node => node.hidden = node.id !== id);
        if (!menu.open) menu.showModal();
        menu.scrollTop = 0;
        navigation();
        if (section === "city-menu-links") overview(city().getCityStats());
    }

    function expand(value) {
        expanded = value;
        navigation();
        el("city-quest-card").style.display = value ? "block" : "none";
        el("city-quest-card").classList.toggle("collapsed", !value);
        el("tracker").classList.toggle("expanded", value);
        el("city-quest-pill-btn").setAttribute("aria-expanded", String(value));
        el("city-quest-toggle").textContent = "×";
    }

    function track(quest, ready) {
        const chapter = LIVING_CHAPTERS.find(c => c.id === quest?.id);
        const key = quest?.id + ":" + (chapter ? LivingChapters.progress(chapter.id) : ready);
        if (key !== lastObjective || (!quest && el("mayor-goal-feedback").textContent)) expanded = false;
        lastObjective = key;
        const action = el("tracker-action");
        const milestone = ["python_apprentice", "open_for_business"].includes(quest?.id);
        const title = el("city-quest-title").textContent;
        el("tracker-title").textContent = title;
        const detail = ready ? (milestone ? el("city-quest-desc").textContent : "Complete · " + el("city-quest-reward").textContent)
            : chapter ? el("living-objective").textContent : el("city-quest-desc").textContent;
        el("tracker-detail").textContent = !ready && quest?.id === "road_planner" && el("mission-action").textContent === "Solve the budget"
            ? "Calculate the grant for two cottages." : !ready && quest === PoweringUp.quest
                ? el("power-demand").textContent+" needed · "+el("power-capacity").textContent+" available" : detail;
        el("mission-brief").textContent = title + " · " + detail;
        const button = ready ? el("city-quest-claim-btn") : chapter ? el("living-actions").querySelector("button")
            : quest === PoweringUp.quest ? el("power-action")
            : ["mission-action","workshop-action","workshop-place"].map(el).find(b => !b.hidden);
        if (milestone && !ready) {
            const build = quest.id === "open_for_business" && engine().getCityLevel() >= 2;
            action.textContent = build ? "Browse commercial" : "Practice Python";
            action.onclick = () => build ? city().openShop("commerce") : Academy.start();
        } else if (button && quest) {
            action.textContent = ready && milestone && !CityQuestManager.canCollectCertificates() ? (quest.id === "python_apprentice" ? "Collect certificate" : "Open for business") : button.textContent;
            action.onclick = () => { expand(false); button.click(); };
        } else {
            action.textContent = el("living-festival-btn").hidden ? "Mayor’s Goals" : "City Festival";
            action.onclick = () => el(el("living-festival-btn").hidden ? "living-goals-btn" : "living-festival-btn").click();
        }
        if(action.textContent==="Learn the Route Algorithm")action.textContent="Find Milo’s shortest route";
        el("mission-now").hidden=!quest;
        el("mission-now").textContent=action.textContent;
        el("mission-now").onclick=()=>action.click();
        el("view-current").textContent=chapter ? "Read "+chapter.speaker.split(" · ")[0]+"’s story" : "Assignment details";
        expand(expanded);
    }

    function add(parent, text, run) {
        const node = document.createElement(run ? "button" : "p");
        node.textContent = text;
        if (run) node.onclick = run;
        parent.append(node);
    }

    function focusSite(site, mode) {
        city().setTool("select");
        city().recenter(1.85, site);
        city().selectedTile = { x: site.x, y: site.y };
        city().selectedBuilding = site.tile.building;
        if (mode === "move") city().startMoveBuilding(site.tile.building,site.x,site.y);
        else if (mode === "road") {
            if (!city().canSpendCoins(city().ROAD_COST)) return Academy.fund({cost:city().ROAD_COST,name:"Road"}, () => focusSite(site,"road"));
            LivingChapters.roads();
            city().roadTarget = site;
            city().render();
        }
        else city().showInspector(site.tile.building, site.x, site.y);
        city().render();
    }

    function disconnected(stats = city().getCityStats()) {
        return stats.rates.filter(r => !r.stats.connected && (r.stats.waterOut || r.stats.powerOut)).map(r => {
            const { spec, tier, powerOut, waterOut, roadEffPct } = r.stats;
            const site = CityRoads.get().sites.get(city().grid[r.y][r.x].building.id);
            const values = waterOut ? spec.waterOutput : spec.powerOutput;
            const full = values[Math.min(tier - 1,values.length - 1)];
            const output = waterOut || powerOut;
            const unit = waterOut ? " kL" : " MW";
            return { site, id: spec.id, change: output+" → "+full+unit, text: spec.name + " at " + roadEffPct + "% · " + output + " → " + full +
                unit + ". Connect a road to gain " + (full-output) + unit + ". Demand stays unchanged." };
        }).filter(d => d.site);
    }

    function utilityReport(panel, stats) {
        const s = stats.services;
        const {normal,penalty}=stats.happiness;
        const details=WorkshopView.node(panel,"details","");
        WorkshopView.node(details,"summary",stats.happinessPct+"% happiness"+(penalty ? " · −"+penalty+" from utilities" : " · No utility penalty"));
        add(details,"Base "+normal+"% − "+penalty/12+" shortages × 12 points = "+stats.happinessPct+"% (minimum 25%). Syntax Outbreak is separate.");
        const limited=disconnected(stats);
        for (const [label,key,unit,id] of [["Power","power","MW","service_solar"],["Water","water","kL","service_water"]]) {
            const used=s[key+"Demand"], cap=s[key+"Capacity"];
            const status=CityBalance.utility(used,cap,unit);
            const offline=limited.some(d=>d.id===id);
            const box=WorkshopView.node(panel,"section","","meter "+status.tone);
            WorkshopView.node(box,"strong",label+" · "+status.text);
            const meter=WorkshopView.node(box,"progress","");
            meter.max=Math.max(used,cap,1);
            meter.value=used;
            meter.setAttribute("aria-label",label+" demand");
            meter.setAttribute("aria-valuetext",used+" of "+cap+" "+unit);
            WorkshopView.node(box,"small",used+" demand / "+cap+" capacity in "+unit+
                (!cap?" · Offline":offline?" · Road-limited":status.shortage?" · Undersupplied":""));
        }
        for (const { site, text } of disconnected(stats)) {
            add(panel,text);
            add(panel,"Show " + site.spec.name, () => focusSite(site));
            const open = [[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy]) => city().grid[site.y+dy]?.[site.x+dx]?.type === "grass");
            if (open) add(panel, "Connect Road · " + city().ROAD_COST + " coins per tile", () => focusSite(site, "road"));
            add(panel,"Move Building · Free", () => focusSite(site, "move"));
        }
        const compare=WorkshopView.node(panel,"details","");
        WorkshopView.node(compare,"summary","Compare upgrades and new utilities");
        const forecast = s => "Power "+s.powerDemand+"/"+s.powerCapacity+" MW · Water "+s.waterDemand+"/"+s.waterCapacity+" kL";
        const plot=city().grid.flat().find(t=>t.type==="grass" && !t.building && city().isBuildingRoadConnected(t.x,t.y));
        for (const id of ["service_solar","service_water"]) {
            const spec=city().CATALOG[id];
            for (const site of CityRoads.get().sites.values()) {
                if (site.spec.id!==id) continue;
                const b=site.tile.building, price=spec.upgradeCosts[b.tier-1];
                if (!price) continue;
                const next=city().getCityStats({x:site.x,y:site.y,building:{...b,tier:b.tier+1}});
                add(compare,"Upgrade "+spec.name+" ("+site.x+", "+site.y+") · "+price+" coins\n"+forecast(next.services));
                add(compare,city().canSpendCoins(price)?"Inspect upgrade":"Review funding",()=>focusSite(site));
            }
            const reason=Construction.eligibility(city(),spec);
            add(compare,"New "+spec.name+" · "+spec.cost+" coins\n"+(reason || (plot ?
                "Roadside example · "+forecast(Construction.project(city(),spec,plot.x,plot.y).after.services) : "Check access on an open plot.")));
            if (!reason) add(compare,"Preview "+spec.name+" placement",()=>city().selectCatalogItem(id,true));
        }
        add(panel,"Browse Utilities", () => city().openShop("community"));
        add(panel,"Healthcare · " + stats.coveredHomes + " homes within " + CityRoads.range + " road steps", LivingChapters.showCoverage);
    }

    function inventory(panel) {
        if(Island.active()) Projects.request(panel);
        const stats = city().getCityStats();
        add(panel,"General goods · "+engine().getGoods()+" in stock\nAutomatic output every 10s · +"+stats.goodsPerTick+" made · −"+stats.goodsConsumedPerTick+" used · "+Supply.flow(stats)+
            (Island.active()?"\nProject and delivery supplies. Automatic output pauses at 15. Each collected product adds one separately.":"\nSome stores use Goods for revenue. Recipes use raw materials. Collecting a product adds one Good once."));
        add(panel,"Reserved cargo · "+(CityTrade.getOrder()?.state==="dispatched" ? CityTrade.cargo()+" · Held separately" : "No shipment in transit"));
        Projects.link(panel);
        for (const site of CityRoads.get().sites.values()) {
            if (["industry","commerce"].includes(site.spec.toolId)) add(panel,site.spec.name + " · Open queue", () =>
                WorkshopView.openSite(site,null,()=>details("inventory")));
        }
        const browse = id => WorkshopView.listItem(id,()=>{WorkshopView.close();details("inventory");});
        for (const [name,catalog] of [["Raw materials",RAW_MATERIALS],["Crafted products",COMMERCIAL_RECIPES]]) {
            const list = document.createElement("details");
            const entries = Object.values(catalog);
            const have = entries.filter(m=>Supply.stored(m.id));
            WorkshopView.node(list,"summary",name+" · "+(have.map(m=>m.name+" × "+Supply.stored(m.id)).join(", ") || "None stored")+" · Browse");
            const locked=WorkshopView.node(list,"details","");
            WorkshopView.node(locked,"summary","Later unlocks");
            for (const item of [...have,...entries.filter(m=>!have.includes(m))]) {
                const future=Island.active()&&item.unlockLevel>Supply.level()&&!Supply.stored(item.id);
                add(future?locked:list,item.name+" · "+(future?"Level "+item.unlockLevel:Supply.stored(item.id))+" · "+(item.ingredients?"Uses":"Makes"),()=>browse(item.id));
            }
            if(locked.children.length===1)locked.remove();else list.append(locked);
            panel.append(list);
        }
    }

    function refreshDetails(stats) {
        if (menu.open && section === "city-menu-links") overview(stats);
        if (!menu.open || section !== "city-details") return;
        const panel = el(section);
        const index = [...panel.querySelectorAll("button,summary")].indexOf(document.activeElement);
        const open = [...panel.querySelectorAll("details")].map(d=>d.open);
        panel.replaceChildren();
        if (panel.dataset.kind === "inventory") inventory(panel);
        else utilityReport(panel,stats);
        panel.querySelectorAll("details").forEach((d,i)=>d.open=Boolean(open[i]));
        if (index >= 0) panel.querySelectorAll("button,summary")[index]?.focus({preventScroll:true});
    }

    function details(kind) {
        el("city-details").replaceChildren();
        el("city-details").dataset.kind = kind;
        show("city-details", kind === "inventory" ? "Inventory" : "Utilities & satisfaction");
        refreshDetails(city().getCityStats());
    }
    const services = () => details("services");

    function init() {
        document.querySelectorAll("[data-icon]").forEach(btn => btn.insertAdjacentHTML("afterbegin",
            '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[btn.dataset.icon]+'"/></svg>'));
        menu.addEventListener("keydown", e => e.stopPropagation());
        menu.addEventListener("click", e => {
            const btn = e.target.closest("section button");
            if (btn && menu.open) menu.close();
        },true);
        menu.addEventListener("close", navigation);
        navigation();
        el("overview-water").onclick = el("overview-power").onclick = el("overview-access").onclick = services;
        el("details-back").onclick = () => show("city-menu-links","City");
        el("nav-city").onclick = () => show("city-menu-links","City");
        el("nav-missions").onclick = () => {
            const list = el("request-list");
            list.replaceChildren();
            const chapter=LivingChapters.active();
            if (!Island.active() && chapter?.number===3 && LivingChapters.progress(chapter.id)<=1) add(list,"Show water use",LivingChapters.markAudit);
            Projects.link(list);
            if (CityBudget.active() && (!Island.active() || Island.level()>=5)) {
                for (const item of LivingChapters.requests()) {
                    add(list,item.text);
                    add(list,item.label,item.run);
                }
            }
            show("missions-menu","Missions");
        };
        el("nav-python").onclick = () => { Academy.render(); show("python-menu","Python Academy"); };
        el("menu-budget").onclick = CityBudget.open;
        el("menu-stock").onclick = el("hud-goods-status").onclick = () => details("inventory");
        el("menu-services").onclick = el("hud-utility-warnings").onclick = services;
        el("menu-stats").onclick = openHallOfRecords;
        el("menu-settings").onclick = openNewGameModal;
        el("view-current").onclick = () => expand(true);
        el("city-quest-pill-btn").onclick = () => expand(!expanded);
        el("city-quest-toggle").onclick = () => expand(false);
        el("tracker").addEventListener("click", e => {
            if (e.target.closest("#living-actions button, #city-quest-claim-btn")) expand(false);
        });
        el("hud-shop-btn").addEventListener("click", () => expand(false));
        document.addEventListener("keydown", e => {
            if (document.querySelector("dialog[open]")) return;
            if (e.key === "Escape") expand(false);
        });
    }
    return {init, navigation, track, expand, services, disconnected, refreshDetails, source:WorkshopView.source, focusSite};
})();
