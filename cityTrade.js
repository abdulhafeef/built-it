// Orders reserve finished goods in the same save as the in-transit state.
const CityTrade = (() => {
    const recipe = id => window.COMMERCIAL_RECIPES?.[id];
    const engine = () => window.CityEngine;
    let order = null;
    let repetitions = 0;
    const storyItems = [{id:"planks",qty:2},{id:"nails",qty:1}];
    const bundle = {goods:5, premium:5};
    function storyNeeds() {
        const active = CityQuestManager.getActiveQuest()?.id;
        if (active === "plank_order") return [{id:"planks",qty:1}];
        if (order?.isStory && order.state === "accepted") return order.items;
        return active === "industrial_expansion" && !order ? storyItems : [];
    }
    const phases = ["accepted", "dispatched", "arrived", "complete"];

    function validate(raw) {
        const saved = raw?.order;
        const items = Array.isArray(saved?.items) ? saved.items.filter(item => recipe(item?.id) &&
            Number.isInteger(item.qty) && item.qty > 0 && item.qty <= 4).slice(0, 3)
            .map(({ id, qty }) => ({ id, qty })) : [];
        const state = saved && phases.includes(saved.state) && items.length && new Set(items.map(item => item.id)).size === items.length
            ? { items, state: saved.state, isStory: Boolean(saved.isStory), origin: String(saved.origin || ""),
                destination: String(saved.destination || ""), value: Math.max(0, Math.min(4 * Math.max(...Object.values(COMMERCIAL_RECIPES).map(r=>r.coinValue)), Number(saved.value) || 0)),
                crates: !saved.isStory && saved.crates === bundle.goods ? bundle.goods : 0,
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

    // Dispatch, return and payment each have one durable state transition.
    function commitCargo(change) {
        const e=engine(), stock=e.getFinishedInventory();
        const previous={...order}, oldCount=repetitions, coins=e.getCodeCoins(), goods=e.getGoods();
        const balances=order.items.map(i=>stock[i.id]);
        change(e,stock);
        if (!saveGameProgress()) {
            order=previous;
            repetitions=oldCount;
            e.economy.codeCoins=coins;
            e.economy.goods=goods;
            order.items.forEach((i,index)=>{
                if (balances[index]===undefined) delete stock[i.id];
                else stock[i.id]=balances[index];
            });
            CityCanvas.notifyUser("Delivery paused","Couldn’t save this change. Try again.","!");
            return false;
        }
        e.updateHUD();
        return true;
    }

    function offers() {
        const result = [];
        if (!CityQuestManager.state.claimedIds.includes("industrial_expansion")) return result;
        const level = Supply.level();
        for (const item of Object.values(COMMERCIAL_RECIPES)) {
            if (item.unlockLevel > level || COMMERCIAL_STORE_PROFILES[item.storeId].unlockLevel > level) continue;
            const route = plan({items:[item]});
            if (!route || CityRoads.get().sites.get(route.origin).spec.unlockLevel>level) continue;
            // Try a smaller shipment when only one batch can be supplied.
            for (let qty=1 + repetitions % 2; qty>0; qty--) {
                const items = [{id:item.id,qty}];
                let cost = 0;
                for (const [id,n] of Object.entries(Supply.ingredients(items))) {
                    const a = Supply.availability(id,n), mat = Supply.meta(id);
                    if (a.remaining && (!a.site || mat.unlockLevel > level)) cost = Infinity;
                    else cost += Math.ceil(a.remaining/mat.batchQty)*mat.coinCost;
                }
                if (cost > engine().getCodeCoins()) continue;
                result.push({items,value:item.coinValue*qty,route});
                break;
            }
        }
        const start = repetitions % (result.length || 1);
        return result.slice(start).concat(result.slice(0,start));
    }

    function replaceOrder(next) {
        const previous=order;
        order=next;
        if (!saveGameProgress()) {
            order=previous;
            CityCanvas.notifyUser("Order unchanged","Couldn’t save this order. Try again.","!");
            return false;
        }
        CityQuestManager.refresh();
        return true;
    }

    function accept(isStory, offer = null, extra = false) {
        if (order && order.state !== "complete") return false;
        if(Island.active() && (isStory?Island.level()!==13:Island.level()<15))return false;
        if (isStory && !Island.active() && (CityQuestManager.getActiveQuest()?.id !== "industrial_expansion" ||
            LivingChapters.progress("industrial_expansion") !== 0)) return false;
        const options = isStory ? [] : offers();
        const choice = offer ? options.find(o=>JSON.stringify(o.items) === JSON.stringify(offer.items) &&
            o.route.origin===offer.route.origin && o.route.destination===offer.route.destination) : options[0];
        if (!isStory && !choice) return false;
        const items = isStory ? storyItems.map(item=>({...item})) : choice.items;
        return replaceOrder({ isStory, items, state:"accepted", origin:choice?.route.origin || "", destination:choice?.route.destination || "",
            value: items.reduce((sum,item)=>sum+recipe(item.id).coinValue*item.qty,0),
            loadingChecked: !isStory, crates:!isStory && extra ? bundle.goods : 0 });
    }

    function change() {
        if (order?.isStory || order?.state !== "accepted") return false;
        return replaceOrder(null);
    }

    function stock() {
        return (order?.items || []).map(({id,qty})=>({...Supply.availability(id,qty),name:recipe(id).name}));
    }

    function ingredients(fromScratch = false) {
        return Supply.ingredients(order?.items || [],fromScratch);
    }

    function sites(deal = order) {
        const graph = CityRoads.get();
        const storeType = deal ? recipe(deal.items[0].id).storeId : "shop_supplies";
        const buildings = graph ? [...graph.sites.values()] : [];
        const stores = buildings.filter(site => site.spec.toolId === "commerce" &&
            engine().getCommercialStoreIdForBuilding(site.spec.id) === storeType);
        const customers = buildings.filter(site => ["residential", "industry", "commerce"].includes(site.spec.toolId));
        return { graph, stores, customers };
    }

    function plan(deal = order) {
        if (!deal) return null;
        const { graph, stores, customers } = sites(deal);
        // A reserved shipment stays tied to its original buildings, even if either building is moved.
        if (deal.state === "dispatched" || (deal.origin && deal.destination && deal.state==="accepted")) {
            if (!stores.some(s=>s.id===order.origin) || !customers.some(s=>s.id===order.destination)) return null;
            const path = CityRoads.route(graph, order.origin, order.destination);
            return path.length ? { path, origin: order.origin, destination: order.destination } : null;
        }
        for (const store of stores) {
            for (const customer of customers) {
                if (customer.id === store.id) continue;
                const path = CityRoads.route(graph, store.id, customer.id);
                if (path.length) return { path, origin: store.id, destination: customer.id };
            }
        }
        return null;
    }

    function productionAction() {
        const missing = stock().find(i=>i.missing);
        if (!missing) {
            const first=order?.items[0];
            if (first && !Supply.availability(first.id).site) return {
                label:"Find "+Supply.facility(first.id).name,run:()=>WorkshopView.source(first.id)
            };
            return null;
        }
        const open = a => WorkshopView.source(a.id,a.qty);
        if (!missing.site) return {label:"Find "+Supply.facility(missing.id).name,run:()=>open(missing)};
        if (!missing.remaining || missing.ready)
            return {queued:true,label:"View Crafting Queue",run:()=>open(missing)};
        for (const [id,n] of Object.entries(recipe(missing.id).ingredients)) {
            const a = Supply.availability(id,n);
            if (!a.missing) continue;
            const queued = !a.remaining || a.ready>0;
            const label = queued ? "View queue · " : a.site ? "Produce "+a.remaining+" " : "Find "+Supply.facility(id).name+" · ";
            return {queued,label:label+Supply.meta(id).name,run:()=>WorkshopView.source(id,n,()=>open(missing))};
        }
        return {label:"Craft "+missing.name,run:()=>open(missing)};
    }

    function exercise() {
        const target = stock().find(i=>i.remaining);
        if (!target) return null;
        const [id,n] = Object.entries(recipe(target.id).ingredients)[0];
        const amount = target.remaining*n;
        const puzzle = {topic:"Arithmetic",filename:"shopping.py",
            task:"How many "+Supply.meta(id).name+" does the remaining "+target.name+" work require before checking raw stock?",
            code:"needed = "+target.qty+"\navailable = "+(target.available+target.ready+target.pending)+
                "\nbatches = max(0, needed - available)\nprint(batches * "+n+")",
            answer:String(amount),hint:"Count stored and queued products first. Multiply only the remaining batches."};
        return {label:"Try Python · "+target.name,run:()=>PythonWorkshop.open({
            practiceOnly:true,title:"Plan the shopping list",variant:recipe(target.id).storeId,puzzle,
            prize:()=>"Optional practice · No reward",canAnswer:()=>true,
            onCorrect:()=>({feedback:"Correct!",completion:{title:amount+" "+Supply.meta(id).name+" for that snapshot",
                message:"That covers "+target.remaining+" more batches. Return to check current supplies.",
                label:"Refresh shopping list",action:()=>{
                    PythonWorkshop.close();
                    CityQuestManager.refresh();
                    if (order?.isStory) CityUI.expand(true);
                    else document.getElementById("living-trade-btn").click();
                }}})
        })};
    }

    function reserve() {
        if (!order || order.state !== "accepted" || !order.loadingChecked || stock().some(item => item.missing)) return false;
        const delivery = plan();
        if (!delivery || engine().getGoods()<order.crates) return false;
        return commitCargo((e,inventory)=>{
            e.economy.goods -= order.crates;
            order.items.forEach(({id,qty})=>{inventory[id]-=qty;});
            Object.assign(order,{state:"dispatched",origin:delivery.origin,destination:delivery.destination});
        });
    }

    function arrive() {
        if (order?.state !== "dispatched" || !plan()) return false;
        if (!commitCargo(()=>{order.state="arrived";})) return false;
        const site = CityRoads.get().sites.get(order.destination);
        if (site) window.CityCanvas.spawnFloatingPopup(site.x,site.y,"✓ Delivered","#ffe293");
        window.CityCanvas.notifyUser("Delivery received",report()[0],"✓");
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
        const saved=commitCargo((e,inventory)=>{
            order.items.forEach(({id,qty})=>{inventory[id]=(inventory[id]||0)+qty;});
            e.economy.goods += order.crates;
            order.state="accepted";
            order.origin="";
            order.destination="";
        });
        if (saved) {
            CityLife.reset();
            window.CityQuestManager.refresh();
        }
        return saved;
    }

    function complete() {
        if (order?.state !== "arrived") return false;
        return commitCargo(e=>{
            order.state="complete";
            if (!order.isStory) {
                repetitions++;
                e.economy.codeCoins=e.getCodeCoins()+payout();
            }
        });
    }

    function loadingCheck() {
        if (order?.state !== "accepted") return;
        order.loadingChecked = true;
        changed();
    }

    const payout = () => order.value + (order.crates ? bundle.premium : 0);
    const cargo = () => order.items.map(i=>recipe(i.id).name+" × "+i.qty).join(", ")+
        (order.crates ? " + "+order.crates+" General Goods" : "");

    function nextBatch() {
        const a=stock().find(item=>item.remaining);
        if (!a) return "";
        const r=recipe(a.id);
        const parts=Object.entries(r.ingredients);
        if (parts.length!==1 || !a.site || engine().getQueueForBuilding(a.site.id).length) return "";
        const [id,n]=parts[0], raw=Supply.availability(id,n);
        if (!raw.remaining || raw.pending || raw.ready || !raw.site) return "";
        const mat=Supply.meta(id), count=Math.ceil(raw.remaining/mat.batchQty);
        if (raw.sources[0].free<count) return "";
        const seconds=engine().materialDuration(mat,engine().getFactoryProfile(raw.site.spec.id));
        return "Next batch · Make "+count+" "+mat.name+(count>1?" in parallel":"")+" ("+seconds+"s), collect, craft "+
            r.name+" ("+r.durationSec+"s), then collect. "+(seconds+r.durationSec)+"s of work plus your actions.";
    }

    function report() {
        if (!order) return [];
        if (["arrived", "complete"].includes(order.state)) return [
            "Delivered: " + cargo(),
            "Catalog order value: " + order.value + " coins.",
            order.isStory ? Island.active()?"Confirm the island plan for your "+Island.rules.grant+"-coin learning grant.":"Story payout: 250 coins and 100 XP at chapter claim." : "Delivery payout: " + payout() + " coins · 0 XP.",
            "Crafting used raw stock. The receipt excludes historical production costs."
        ];
        const { stores, graph } = sites();
        const storeJobs = stores.flatMap(store => engine().getQueueForBuilding(store.id));
        const factoryJobs = graph ? [...graph.sites.values()].filter(site => site.spec.toolId === "industry")
            .flatMap(site => engine().getQueueForBuilding(site.id)) : [];
        if (order.state === "dispatched") return [
            "Reserved in the truck: " + cargo(),
            plan() ? "The route is open." : (!graph.sites.has(order.origin) || !graph.sites.has(order.destination))
                ? "A delivery building was removed. Return cargo to storage, then dispatch to a new address."
                : "Reconnect the original store and customer, or return the reserved cargo."
        ];
        const materials = Object.entries(ingredients()).map(([id, qty]) => {
            const a = Supply.availability(id,qty);
            return Supply.meta(id).name+" "+a.available+"/"+qty+" stored · "+a.pending+" pending · "+a.ready+" ready · "+a.remaining+" to make";
        });
        const guide=nextBatch();
        const jobs = queue => queue.map(job => (recipe(job.itemId)?.name || job.itemId) +
            (job.endTimestamp <= Date.now() ? " ready" : " " + Math.ceil((job.endTimestamp - Date.now()) / 1000) + "s")).join(", ");
        return [
            "Finished stock: " + stock().map(item => item.name + " " + item.available + "/" + item.qty+" stored · "+item.pending+" pending · "+item.ready+" ready").join(" · "),
            ...(order.isStory ? ["From scratch · "+Object.entries(ingredients(true)).map(([id,n])=>n+" "+Supply.meta(id).name).join(" + ")] :
                ["Dispatch "+cargo()+" · Catalog "+order.value+" coins · Receipt "+payout()+" coins."]),
            materials.length ? "Raw materials: " + materials.join(" · ")
                : stock().some(item => item.missing) ? "Materials committed. Collect the queued products." : "Finished stock covers this order.",
            ...(guide ? [guide] : []),
            "Store queue: " + (jobs(storeJobs) || "empty") + " · Factory queue: " + (jobs(factoryJobs) || "empty")
        ];
    }

    return { storyItems, storyNeeds, exercise, change, offers, cargo, bundle, validate, getData, setData, getOrder: () => order, accept, stock, ingredients, productionAction,
        reserve, launch, arrive, cancelShipment, complete, loadingCheck, report, plan };
})();
