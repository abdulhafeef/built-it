// Inventory is spendable stock. A queued batch has already paid for its inputs.
// Dispatch moves stock out of inventory, so cargo must never be subtracted again.
const Supply = (() => {
    const engine = () => window.CityEngine;
    const meta = id => RAW_MATERIALS[id] || COMMERCIAL_RECIPES[id];
    const level = () => engine().getCityLevel();
    const stored = id => id === "goods" ? engine().getGoods() :
        (RAW_MATERIALS[id] ? engine().getRawInventory() : engine().getFinishedInventory())[id] || 0;

    function makes(spec, id) {
        return RAW_MATERIALS[id] ? spec.toolId === "industry" && engine().isMaterialAllowedInFactory(spec.id,id)
            : spec.toolId === "commerce" && engine().getCommercialStoreIdForBuilding(spec.id) === meta(id).storeId;
    }

    function queue(site) {
        return engine().getQueueSummaryForBuilding(site.id,site.spec.id,site.tile.building.tier,site.spec.toolId);
    }

    function availability(id, qty = 1) {
        const available = stored(id);
        const sources = [];
        let ready = 0, pending = 0;
        for (const site of CityRoads.get()?.sites.values() || []) {
            if (!makes(site.spec,id)) continue;
            const q = queue(site);
            const jobs = q.slots.filter(job => job.itemId === id);
            for (const job of jobs) {
                if (job.ready) ready += job.qty;
                else pending += job.qty;
            }
            sources.push({site, jobs, free:q.maxSlots-q.slots.length});
        }
        const missing = Math.max(0,qty-available);
        const remaining = Math.max(0,missing-ready-pending);
        const score = source => source.jobs.some(job => job.ready) ? 4 :
            remaining && source.free > 0 ? 3 : source.jobs.length ? 2 : source.free > 0 ? 1 : 0;
        sources.sort((a,b) => score(b)-score(a) || b.free-a.free);
        return {id,qty,available,ready,pending,missing,remaining,site:sources[0]?.site,sources};
    }

    function ingredients(items, fromScratch = false) {
        const totals = {};
        for (const {id,qty} of items) {
            const count = fromScratch ? qty : availability(id,qty).remaining;
            if (count) for (const [key,n] of Object.entries(meta(id).ingredients)) {
                totals[key] = (totals[key] || 0) + n*count;
            }
        }
        return totals;
    }

    function facility(id) {
        const catalog = CityCanvas.CATALOG;
        const keys = RAW_MATERIALS[id] ? Object.keys(FACTORY_PROFILES) : [meta(id).storeId];
        return keys.map(key => catalog[key]).filter(spec => spec && makes(spec,id))
            .sort((a,b) => a.unlockLevel-b.unlockLevel || a.cost-b.cost)[0];
    }

    function flow(stats = CityCanvas.getCityStats()) {
        const net = stats.goodsPerTick-(stats.goodsConsumedPerTick || 0);
        return (net >= 0 ? "+" : "") + net + " net / 10s";
    }

    function storyWarning(items) {
        const needs = CityTrade.storyNeeds();
        return items.flatMap(({id,qty}) => {
            const need = needs.find(item => item.id === id);
            return need ? [meta(id).name+" · "+(stored(id)-qty)+" left, story needs "+need.qty] : [];
        }).join("\n");
    }

    function inputWarning(product) {
        const needs=CityTrade.storyNeeds();
        if (!needs.length) return "";
        const target=needs.find(i=>i.id===product.id);
        if (target && availability(target.id,target.qty).remaining) return "";
        const required=ingredients(needs);
        return Object.entries(product.ingredients).flatMap(([id,n])=>{
            if (!required[id]) return [];
            const after=stored(id)-n;
            return after < required[id] ? [meta(id).name+" · "+after+" left, story needs "+required[id]] : [];
        }).join("\n");
    }

    return {inputWarning,stored, meta, makes, queue, availability, ingredients, facility, level, flow, storyWarning};
})();

// Small, keyboard-accessible detail sheets shared by inventory and production.
const WorkshopView = (() => {
    const el = id => document.getElementById(id);
    const engine = () => window.CityEngine;
    const {meta,stored,availability,facility} = Supply;
    const dialog = el("supply-info");
    const close = () => dialog.close();
    function node(parent, tag, text, style = "") {
        const n = document.createElement(tag);
        n.className = style;
        n.textContent = text;
        parent.append(n);
        return n;
    }
    const line = (parent,text,style) => node(parent,"p",text,style);
    function button(parent,text,run,style) {
        const b = node(parent,"button",text,style);
        b.type = "button";
        b.onclick = run;
        return b;
    }
    function sheet(title,back = close) {
        dialog.replaceChildren();
        const top = node(dialog,"header","","supply-row");
        button(top,"‹ Back",back);
        node(top,"h3",title).id = "supply-title";
        if (!dialog.open) dialog.showModal();
        dialog.scrollTop = 0;
        top.firstChild.focus();
        return dialog;
    }
    dialog.addEventListener("keydown",e => e.stopPropagation());
    el("city-production-modal").addEventListener("keydown",event=>{
        if (event.key!=="Tab") return;
        const controls=[...event.currentTarget.querySelectorAll("button:enabled,summary")].filter(n=>n.getClientRects().length);
        if (event.shiftKey && document.activeElement===controls[0]) {
            event.preventDefault();
            controls.at(-1)?.focus();
        } else if (!event.shiftKey && document.activeElement===controls.at(-1)) {
            event.preventDefault();
            controls[0]?.focus();
        }
    });

    function openSite(site,focus,back) {
        close();
        const e = engine();
        e.openProductionPanel(site.tile.building,site.x,site.y);
        const b = el("production-back");
        if (!e._activeProductionContext) return;
        e._activeProductionContext.back = back;
        b.hidden = !back;
        b.onclick = () => { e.closeProductionPanel(); back?.(); };
        const target = focus && el("city-production-body").querySelector('[data-item="'+focus+'"]');
        if (target && Island.needsOrder() && ["wood","planks"].includes(focus)){
            const body=el("city-production-body");
            body.scrollTop=0;
            body.querySelector(".shelter-tip button, .supply-row button:not(:disabled)")?.focus({preventScroll:true});
        }else if (target) {
            target.focus({preventScroll:true});
            target.scrollIntoView({block:"nearest",behavior:"instant"});
        }
    }

    function source(id,qty = 1,back) {
        const {site} = availability(id,qty);
        engine().closeProductionPanel();
        if (site) return openSite(site,id,back);
        const spec = facility(id);
        if(BuildingShelf.count(spec.id))return BuildingShelf.list(spec.id);
        CityCanvas.openShop(spec.toolId === "industry" ? "factories" : "commerce");
        const leave = () => { close(); CityCanvas.closeShop(); };
        const panel = sheet("Make "+meta(id).name,() => { leave(); back?.(); });
        const problem = Construction.eligibility(CityCanvas,spec);
        line(panel,spec.name+" · Level "+spec.unlockLevel+" · "+spec.cost+" coins","lead");
        line(panel,meta(id).name+" unlocks at level "+meta(id).unlockLevel+". "+Construction.shopEffects(spec));
        if (ConstructionPermits.requires(spec.id)) line(panel,"Complete the building permit before placement.");
        const plot = CityCanvas.grid.flat().find(t => t.type === "grass" && !t.building && CityCanvas.isBuildingRoadConnected(t.x,t.y));
        if (plot) line(panel,"Roadside example · "+Construction.project(CityCanvas,spec,plot.x,plot.y).utilities
            .map(u => u.label+" "+u.after+" "+u.unit).join(" · ")+". Check your plot before paying.");
        if (problem) line(panel,problem,"caution");
        if (!problem) button(panel,"Preview placement",() => { leave(); CityCanvas.selectCatalogItem(spec.id,true); },"go");
        else if (Supply.level() >= spec.unlockLevel && !CityCanvas.canSpendCoins(spec.cost))
            button(panel,"Earn coins",() => { leave(); Academy.fund(spec,()=>source(id,qty,back)); });
        button(panel,"Browse Build",close);
    }

    function listItem(id,back) {
        const item = meta(id), product = Boolean(item.ingredients);
        const info = sheet(item.name+" · "+(product ? "Uses" : "Makes"),back);
        const a = availability(id);
        line(info,"In stock "+a.available+" · "+a.pending+" pending · "+a.ready+" ready","lead");
        line(info,facility(id).name+" · Level "+item.unlockLevel+" · "+item.durationSec+"s base · "+item.xpReward+" base XP on collection");
        if (!product) line(info,"Make "+item.batchQty+" · "+(item.coinCost ? item.coinCost+" coins" : "Free"));
        if (product) {
            line(info,"Sell one for "+item.coinValue+" coins. Collecting adds one General Good once.");
            const needs = CityTrade.storyItems.find(i => i.id === id);
            const order = CityTrade.getOrder();
            if (order?.state === "accepted" && order.items.some(i => i.id === id)) line(info,"Needed for the accepted delivery.");
            else if (order?.state==="dispatched" && order.items.some(i=>i.id===id)) line(info,"The shipment is already reserved. Any stock here is separate.");
            else if (CityTrade.offers().some(o=>o.items[0].id===id)) line(info,"Available through the Trade Desk in City.");
            else if (needs && !CityQuestManager.state.claimedIds.includes("industrial_expansion")) line(info,"Chapter 6 will request "+needs.qty+" "+item.name+".");
            for (const [key,n] of Object.entries(item.ingredients))
                button(info,meta(key).name+" · "+stored(key)+"/"+n+" →",()=>source(key,n,()=>listItem(id,back)));
            const project = Projects.forItem(id);
            if (project) button(info,project.title+" · "+(Projects.unlocked()?"View project":"Claim The first order to unlock"),()=>{ engine().closeProductionPanel(); Projects.list(project); });
        } else {
            for (const r of Object.values(COMMERCIAL_RECIPES).filter(r=>r.ingredients[id]))
                button(info,r.name+" · "+r.ingredients[id]+" "+item.name+" · Level "+r.unlockLevel,()=>listItem(r.id,()=>listItem(id,back)));
        }
        button(info,a.site ? "Open "+a.site.spec.name : "Find "+facility(id).name,()=>source(id,1,back),"go");
    }

    // Silhouettes with distinct cut edges for milled timber, nails and masonry.
    function icon(parent,id) {
        const paths = {
            nails:'<path d="M5 6h13v4h-4l-2 18-3-18H5zM18 3h11v4h-4l-2 16-2-16h-3z" fill="#8eb0c0" stroke="#365068"/>',
            planks:'<path d="M2 18l18-9 10 5v5l-18 10-10-5zM2 11l18-9 10 5v5l-18 10-10-5z" fill="#cc803a" stroke="#864821"/><path d="M2 11l18-9 10 5-18 10z" fill="#ffcf82"/><path d="M8 11l12-6m-9 9 13-7" stroke="#b46b33"/>',
            bricks:'<path d="M2 12L20 3l10 6v11l-18 9-10-6z" fill="#c35836"/><path d="M2 12L20 3l10 6-18 10z" fill="#fa9765"/><path d="M12 19v10" stroke="#833628"/>'
        };
        const n = node(parent,"span","","part-icon");
        n.setAttribute("aria-hidden","true");
        if (paths[id]) n.innerHTML = '<svg viewBox="0 0 32 32">'+paths[id]+'</svg>';
        else n.textContent = meta(id)?.icon || "□";
    }

    function render(e,tick) {
        const c = e._activeProductionContext, body = el("city-production-body");
        const site = CityRoads.get()?.sites.get(c?.queueKey);
        if (!site || site.tile.building?.id !== c.queueKey) return e.closeProductionPanel();
        const shop = c.toolId === "commerce";
        const live = () => e._activeProductionContext === c && site.tile.building?.id === c.queueKey &&
            CityCanvas.grid[site.y]?.[site.x] === site.tile;
        const q = Supply.queue(site);
        const full = q.slots.length >= q.maxSlots;
        const timer = slot => (slot.started ? "" : "Queued · ")+e.formatDurationSec(slot.remainingSec);
        const signature = JSON.stringify([q.slots.map(s=>[s.uid,s.ready]),e.getRawInventory(),e.getFinishedInventory(),Supply.level(),
            ...Object.values(RAW_MATERIALS).map(m=>m.coinCost<=e.getCodeCoins()),
            ...(shop ? Object.values(RAW_MATERIALS).map(m=>availability(m.id).ready) : [])]);
        if (tick && c.signature === signature) {
            body.querySelectorAll("[data-timer]").forEach(n => {
                const slot = q.slots[n.dataset.timer];
                n.textContent = timer(slot);
                n.nextSibling.value = slot.progressPct;
            });
            body.querySelector(".flow").textContent = flowText();
            return;
        }

        const scroll = body.scrollTop;
        const rawOpen = Boolean(c.signature && body.querySelector("details")?.open);
        const controls = "button,summary";
        const activeIndex = [...body.querySelectorAll(controls)].indexOf(document.activeElement);
        c.signature = signature;
        const active = document.activeElement;
        const focus = active.closest("[data-item],[data-slot]");
        const attr = active.getAttributeNames().find(k=>k.startsWith("data-"));
        body.replaceChildren();
        if(Island.needsOrder()){
            Island.track();
            const instruction = node(body,"div","","shelter-tip");
            node(instruction,"strong","School shelter · 2 Wood → 1 batch of Planks");
            line(instruction,Island.orderTip());
            const wood=availability("wood",2), planks=availability("planks");
            if(!shop && c.variantId==="factory_small"){
                const count=Math.min(q.maxSlots-q.slots.length,wood.remaining);
                if(count>0 && planks.remaining){
                    const queueWood=button(instruction,"Start "+count+" Wood"+(count===2?" together":""),()=>{
                        if(!live()||!queueWood.isConnected||!availability("planks").remaining)return;
                        for(let n=0;n<count && availability("wood",2).remaining;n++){
                            const result=e.startFactoryProduction(site.id,c.variantId,"wood",c.tier);
                            if(!result.ok){line(instruction,result.reason,"caution");break;}
                        }
                        render(e);
                    },"go");
                }else if((wood.available>=2||!planks.remaining)&&!planks.available){
                    button(instruction,"Open Building Supplies",()=>source("planks",1,()=>Island.open()),"go");
                }
            }
            if(shop && c.variantId==="shop_supplies" && wood.available>=2 && planks.remaining && !full){
                button(instruction,"Craft shelter planks",()=>body.querySelector('[data-craft-id="planks"]')?.click(),"go");
            }
            if(planks.available)button(instruction,"Return to Leena",()=>{e.closeProductionPanel();Island.open();},"go");
        }else if(Island.active()) Projects.request(body);
        el("city-production-title").textContent = site.spec.name;
        el("city-production-badge").textContent = q.maxSlots+(shop ? " sequential positions" : " parallel slots")+" · City level "+Supply.level();
        function flowText() {
            const stats = CityCanvas.getCityStats();
            if(Island.active() && stored("goods")>=Island.rules.reserve)
                return "Supplies · "+stored("goods")+" in stock. Automatic supply pauses at "+Island.rules.reserve+". You can still make materials.";
            return "General Goods · "+stored("goods")+" in stock\nCity every 10s · "+stats.goodsPerTick+" produced · "+stats.goodsConsumedPerTick+" used · "+Supply.flow(stats);
        }
        const strip = node(body,"section","","output-strip");
        const canvas = node(strip,"canvas","");
        canvas.width = canvas.height = 76;
        CityCanvas.renderShopSpriteThumb(canvas,c.variantId);
        const desc = node(strip,"div","");
        node(desc,"strong","Automatic output");
        line(desc,flowText(),"flow");
        const head = node(body,"div","","supply-row");
        node(head,"strong",shop ? "Craft in sequence" : "Produce materials");
        const collect = slot => shop ? e.collectCommercialCraft(site.id,slot.uid) : e.collectFactoryProduction(site.id,slot.uid);
        button(head,"Collect ready · "+q.readyCount,()=>{
            if (!live() || !head.isConnected) return;
            q.slots.filter(s=>s.ready).forEach(collect);
            render(e);
        },"go").disabled = !q.readyCount;
        const slots = node(body,"div","","work-slots");
        const catalog = node(body,"div","","work-catalog");
        for (let i=0;i<q.maxSlots;i++) {
            const slot = q.slots[i];
            const cell = node(slots,"div","","work-slot"+(slot?.ready ? " ready" : ""));
            cell.dataset.slot = i;
            cell.tabIndex = -1;
            if (!slot) {
                button(cell,"+ "+(shop ? "Queue " : "Slot ")+(i+1),()=>catalog.firstChild.focus(),"vacant");
                continue;
            }
            icon(cell,slot.itemId);
            node(cell,"strong",meta(slot.itemId).name);
            if (slot.ready) button(cell,"Collect",()=>{if (live() && cell.isConnected) {collect(slot);render(e);}},"go").dataset.collectUid = slot.uid;
            else {
                line(cell,timer(slot),"production-slot-timer").dataset.timer = i;
                const progress = node(cell,"progress","");
                progress.max = 100;
                progress.value = slot.progressPct;
                progress.setAttribute("aria-label",meta(slot.itemId).name);
            }
        }
        const profile = e.getFactoryProfile(site.spec.id,c.tier);
        const items = shop ? e.getRecipesForStore(site.spec.id) : e.getFactoryAllowedMaterials(site.spec.id,c.tier);
        const raw = node(body,"details","");
        raw.open=Boolean(rawOpen);
        node(raw,"summary","Raw materials · Separate from General Goods");
        for (const m of Object.values(RAW_MATERIALS)) button(raw,m.name+" · "+stored(m.id),()=>listItem(m.id));
        body.insertBefore(raw,catalog);
        for (const item of items) {
            const id = item.id, have = stored(id);
            const card = node(catalog,"article","","batch");
            card.tabIndex = -1;
            card.dataset.item = id;
            const name = node(card,"div","","supply-row");
            icon(name,id);
            node(name,"strong",item.name);
            button(name,shop?"Uses":"Makes",()=>listItem(id)).dataset.more = id;
            line(card,"In stock "+have,"stock");
            const duration = shop ? item.durationSec : e.materialDuration(item,profile);
            line(card,duration+"s · "+(Island.active()?(shop?"Collect to use or sell":"Collect for crafting"):item.xpReward+" base XP on collection"));
            if (!shop && profile.efficiencyBonusPct) line(card,"Factory bonus · "+profile.efficiencyBonusPct+"% XP"+
                (profile.poweredCoinBonus?" · +"+profile.poweredCoinBonus+" coins":""));
            const locked = item.unlockLevel > Supply.level();
            if (!locked && item.coinCost > e.getCodeCoins()) {
                button(card,"Earn "+(item.coinCost-e.getCodeCoins())+" more coins",()=>{
                    e.closeProductionPanel();
                    Academy.fund({cost:item.coinCost,name:item.name},()=>source(id,1,c.back));
                });
            }
            let missing = false;
            if (shop) {
                for (const [key,n] of Object.entries(item.ingredients)) {
                    const a = availability(key,n);
                    if (a.missing) {
                        missing = true;
                        const back = () => {
                            const current = CityRoads.get().sites.get(site.id);
                            if (current) openSite(current,id,c.back);
                        };
                        button(card,"Need "+a.missing+" more "+meta(key).name+" to craft "+(have?"another batch":"one batch")+
                            (a.ready || a.pending ? " · "+a.ready+" ready, "+a.pending+" pending" : " → "+(a.site?.spec || facility(key)).name),
                            ()=>source(key,n,back),"need").dataset.source = key;
                    } else line(card,"Uses "+n+" "+meta(key).name+" · "+a.available+" stored");
                }
            }
            const actions = node(card,"div","","batch-actions");
            const cost = item.coinCost || 0;
            const start = button(actions,locked ? "Level "+item.unlockLevel : full ? "Queue full" :
                shop ? "Craft 1" : "Make "+item.batchQty+" · "+(cost ? cost+" coins" : "Free"),()=>{
                if (!card.isConnected || !live()) return;
                const result = shop ? e.startCommercialCraft(site.id,c.variantId,id) : e.startFactoryProduction(site.id,c.variantId,id,c.tier);
                if (!result.ok) return line(card,result.reason,"caution");
                render(e);
            },"go");
            start.dataset[shop ? "craftId" : "produceId"] = id;
            start.disabled = full || locked || missing || cost>e.getCodeCoins();
            if (shop) {
                const sale = button(actions,"Sell 1 · +"+item.coinValue+" coins",()=>{
                    if (!card.isConnected || !live()) return;
                    const result = e.sellFinishedGood(id);
                    if (result.ok) render(e);
                    else if (result.reason!=="Cancelled.") line(card,result.reason,"caution");
                });
                sale.disabled = !have;
                sale.dataset.sellId = id;
                if (item.yieldsBonusItem) line(card,"Bonus · "+item.bonusCoinsOnCollect+" coins and a surprise product with its Goods credit.");
            }
        }
        line(body,shop ? "Ingredients are used when queued. Each batch collected adds 1 General Good once. Selling pays coins only." :
            "This factory makes "+items.map(m=>m.name).join(", ")+". City level alone cannot add materials here.","work-note");
        if (focus) {
            const group = [...body.querySelectorAll("[data-item],[data-slot]")].find(n=>n.dataset.item===focus.dataset.item && n.dataset.slot===focus.dataset.slot);
            const match=[...group?.querySelectorAll("button:enabled") || []].find(n=>attr && n.getAttribute(attr)===active.getAttribute(attr));
            (match || group)?.focus({preventScroll:true});
        } else if (activeIndex>=0) body.querySelectorAll(controls)[activeIndex]?.focus({preventScroll:true});
        body.scrollTop = scroll;
    }
    return {render,source,listItem,openSite,sheet,button,line,node,close};
})();
