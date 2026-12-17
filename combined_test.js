"use strict";

const find = (parent,text) => [...parent.querySelectorAll("button")].find(b=>b.textContent.includes(text));
const tileOf = (g,id) => g.city.grid.flat().find(t=>t.building?.variantId===id);
const stockOf = g => [g.engine.getGoods(),g.engine.getRawInventory().wood,
    g.engine.getFinishedInventory().planks||0,g.engine.getFinishedInventory().nails||0].join();
const openPanel = (g,id) => {
    const t=tileOf(g,id);
    g.engine.openProductionPanel(t.building,t.x,t.y);
    return g.get("city-production-body");
};

async function neighborhoodFixture() {
    const {save}=await fixture();
    const grid=save.cityCanvasState.grid;
    const factory=grid.flat().find(t=>t.building?.variantId==="factory_small");
    Object.assign(grid[9][14],{type:"industry",building:factory.building});
    Object.assign(factory,{type:"grass",building:null});
    function add(x,y,type,variantId) {
        Object.assign(grid[y][x],{type,building:{id:"new_"+variantId,variantId,tier:1,toolId:type}});
    }
    add(10,10,"residential","house_townhouse");
    add(11,13,"residential","house_small");
    add(15,13,"services","service_water");
    add(8,14,"parks","decor_garden_beds");
    grid[12][15].type="road";
    save.livingChapters.steps.water_for_everyone=1;
    Object.assign(save.cityState,{rawInventory:{},finishedInventory:{nails:1,planks:1},productionQueues:{}});
    return {...save,codeCoins:23031,totalXp:531,checkpointXp:531,goods:432};
}

async function productionTests(seed) {
    let g=await loadCity(seed,{width:320,height:430});
    const {city,engine,get}=g, supply=system(g,"Supply"), s=city.getCityStats();
    assert(s.population===298 && engine.getCityLevel()===5 && s.powerDemand===159 && s.powerCapacity===120 &&
        s.waterDemand===143 && s.waterCapacity===155 && s.happinessPct===88,"Level 5 shortage fixture");
    const recipes=Object.values(engine.COMMERCIAL_RECIPES);
    assert(recipes.length===45 && Object.keys(engine.COMMERCIAL_STORE_PROFILES).length===15,"Production registry coverage");
    for (const rec of recipes) {
        assert(supply.facility(rec.id)?.id===rec.storeId && engine.getRecipesForStore(rec.storeId).includes(rec) &&
            Object.entries(rec.ingredients).every(([key,n])=>engine.RAW_MATERIALS[key] && n>0 &&
                supply.makes(supply.facility(key),key)),"Recipe and producer · "+rec.name);
    }
    assert(engine.resolveFactoryId("factory_feed_mill")==="factory_basic" &&
        engine.getCommercialStoreIdForBuilding("community_garage")==="shop_hardware","Legacy producer aliases resolve");
    const shop=tileOf(g,"shop_supplies").building, factory=tileOf(g,"factory_small").building;
    const body=openPanel(g,"shop_supplies");
    assert(stockOf(g)==="432,0,1,1" && body.querySelector('[data-craft-id="planks"]').disabled &&
        !engine.startCommercialCraft(shop.id,shop.variantId,"planks").ok,"General Goods cannot replace Wood");
    body.querySelector('[data-source="minerals"]').click();
    assert(get("supply-info").textContent.includes("Basic Factory") &&
        !get("supply-info").textContent.includes("Small Factory"),"Missing Minerals identifies a capable factory");
    get("supply-info").querySelector("button").click();
    body.querySelector('[data-source="wood"]').click();
    const start=()=>body.querySelector('[data-produce-id="wood"]').click();
    const xp=g.win.totalXp;
    start();start();
    const jobs=engine.getQueueForBuilding(factory.id);
    assert(jobs.length===2 && jobs.every(j=>j.durationSec===20) && jobs[1].startTimestamp<jobs[0].endTimestamp &&
        !engine.startFactoryProduction(factory.id,factory.variantId,"wood").ok,"Two parallel 20s slots with enforced capacity");
    for (const j of jobs) j.endTimestamp=Date.now()-1;
    engine.renderProductionPanel(true);
    const bulk=find(body,"Collect ready");
    bulk.click();bulk.click();
    g.win.document.dispatchEvent(new g.win.Event("visibilitychange"));
    assert(stockOf(g)==="432,2,1,1" && g.win.totalXp===xp+16,"Bulk collection credits exactly two Wood and base XP once");
    get("production-back").click();
    body.querySelector('[data-craft-id="planks"]').click();
    assert(stockOf(g)==="432,0,1,1" && engine.getQueueForBuilding(shop.id)[0]?.durationSec===25,"Back returns to the 25s Planks recipe");
    engine.rawInventory.metal=2;
    const next=engine.startCommercialCraft(shop.id,shop.variantId,"nails");
    const queue=engine.getQueueForBuilding(shop.id);
    assert(next.ok && next.slot.startTimestamp===queue[0].endTimestamp,"Store queue is sequential");
    queue[0].endTimestamp=Date.now()-1;
    engine.renderProductionPanel(true);
    const collect=body.querySelector("[data-collect-uid]");
    collect.click();collect.click();
    g=await loadCity();
    assert(stockOf(g)==="433,0,2,1" && g.engine.getQueueForBuilding(shop.id).length===1 && g.win.totalXp===xp+32,
        "Collection bonus and remaining queue survive reload without duplication");
    g=await loadCity(seed);
    const coins=g.engine.getCodeCoins(), sale=openPanel(g,"shop_supplies");
    for (const id of ["planks","nails"]) sale.querySelector('[data-sell-id="'+id+'"]').click();
    assert(stockOf(g)==="432,0,0,0" && g.engine.getCodeCoins()===coins+78,"Separate sale proceeds with no ingredients");
    g.engine.closeProductionPanel();
    system(g,"Projects").preview(tileOf(g,"house_small"));
    assert(find(g.get("supply-info"),"Review costs").disabled,"Sold batches cannot also fund a bench");
}

async function projectTests(seed) {
    let g=await loadCity(seed);
    let info=g.get("supply-info");
    const home=tileOf(g,"house_small");
    g.city.handleTileClick(home.x,home.y);
    g.get("inspect-project").click();
    find(info,"Pin this").click();
    find(info,"Review costs").click();
    find(info,"Cancel").click();
    assert(stockOf(g)==="432,0,1,1" && !home.building.project,"Preview, pin and cancel spend nothing");
    g=await loadCity();
    const projects=system(g,"Projects"), t=projects.pinned();
    assert(t.building.id===home.building.id,"One pinned address persists");
    info=g.get("supply-info");
    projects.preview(t);
    find(info,"Review costs").click();
    const submit=find(info,"Confirm improvement");
    const storage=system(g,"SafeStorage"), write=storage.setItem;
    storage.setItem=()=>false;
    submit.click();
    assert(stockOf(g)==="432,0,1,1" && !t.building.project && t.building.projectPinned,"Failed save restores balances and pin");
    storage.setItem=write;
    submit.click();submit.click();
    assert(stockOf(g)==="427,0,0,0" && t.building.project==="bench" && !projects.pinned() &&
        g.win.totalXp===531,"Confirmed bench consumes exactly once without extra XP");
    const city=g.city,b=t.building,destination=roadside(g);
    city.rotateBuildingAt(t.x,t.y);
    city.startMoveBuilding(b,t.x,t.y);
    city.completeMoveBuilding(destination.x,destination.y);
    g=await loadCity();
    const moved=g.city.grid[destination.y][destination.x];
    assert(moved.building.project==="bench" && moved.building.rotation%2===1 && moved.building.id===b.id,"Moved, flipped bench survives reload");
    g.city.removeBuildingAt(moved.x,moved.y);
    g.city.selectCatalogItem("house_small",true);
    g.city.handleTileClick(moved.x,moved.y);
    acceptConstruction(g);
    assert(moved.building && !moved.building.project && moved.building.id!==b.id,"New occupant inherits no improvement");
    for (const [id,item,key] of [["house_townhouse","bricks","path"],["decor_garden_beds","tree_saplings","court"]]) {
        const tile=tileOf(g,id);
        g.engine.finishedInventory[item]=1;
        system(g,"Projects").preview(tile);
        find(g.get("supply-info"),"Review costs").click();
        find(g.get("supply-info"),"Confirm improvement").click();
        assert(tile.building.project===key && !g.engine.finishedInventory[item],"Exact cost and site for "+key);
    }
}

async function tradeTests(seed) {
    const chapter=structuredClone(seed);
    chapter.cityQuestState.claimedIds.push("water_for_everyone","streets_in_motion","healthy_community");
    let g=await loadCity(chapter), trade=system(g,"CityTrade");
    mission(g,"Accept Supplies Contract");
    assert(!trade.getOrder().crates && trade.ingredients().wood===2 && !trade.ingredients().metal &&
        trade.ingredients(true).wood===4 && trade.ingredients(true).metal===2,"Shopping list separates remaining needs from full recipe");
    assert(trade.report().some(s=>s.includes("20s") && s.includes("25s") && s.includes("45s")),"Parallel plus sequential starter timing");
    const e=g.engine;
    let warning;
    g.win.confirm=text=>{warning=text;return false;};
    assert(!e.sellFinishedGood("planks").ok && warning.includes("0 left") && stockOf(g)==="432,0,1,1","Story stock sale can be cancelled");
    system(g,"Projects").preview(tileOf(g,"house_small"));
    const info=g.get("supply-info");
    find(info,"Review costs").click();
    assert(info.textContent.includes("story needs 2") && info.textContent.includes("story needs 1"),"Project warns about both story products");
    info.close();
    const f=tileOf(g,"factory_small").building, store=tileOf(g,"shop_supplies").building;
    const exercise=trade.exercise();
    exercise.run();
    const snapshot=g.get("mission-code").textContent;
    for (let i=0;i<2;i++) e.startFactoryProduction(f.id,f.variantId,"wood");
    assert(trade.productionAction().queued,"Raw guidance goes to the existing queue");
    for (const job of [...e.getQueueForBuilding(f.id)]) {
        job.endTimestamp=Date.now()-1;
        e.collectFactoryProduction(f.id,job.uid);
    }
    const craft=e.startCommercialCraft(store.id,store.variantId,"planks");
    assert(g.get("mission-code").textContent===snapshot && !trade.exercise(),"Optional arithmetic freezes while the live list changes");
    answer(g,"2");nextMission(g);
    assert(!Object.keys(trade.ingredients()).length && trade.productionAction().queued && !trade.reserve(),"Queued stock never spends inputs twice");
    craft.slot.endTimestamp=Date.now()-1;
    e.collectCommercialCraft(store.id,craft.slot.uid);
    trade.loadingCheck();
    assert(!trade.productionAction() && trade.reserve() && !trade.reserve() && stockOf(g)==="433,0,0,0","Stored goods cover the story shipment without re-crafting");
    const coins=e.getCodeCoins();
    assert(trade.arrive() && trade.complete() && !trade.complete() && coins===e.getCodeCoins(),"Story receipt leaves payment to chapter claim");
    chapter.cityQuestState.claimedIds.push("industrial_expansion");
    g=await loadCity(chapter);
    trade=system(g,"CityTrade");
    const products=()=>trade.offers().map(o=>o.items[0].id);
    assert(!products().includes("bricks") && products().includes("planks"),"No impossible Bricks contract");
    const t=roadside(g);
    Object.assign(t,{type:"industry",building:{id:"basic",variantId:"factory_basic",tier:1}});
    g.city.notifyCityChanged();
    assert(products().includes("bricks") && system(g,"Supply").availability("minerals").site.id==="basic","Basic Factory makes Bricks feasible");
    g.engine.economy.codeCoins=19;
    assert(!products().includes("bricks"),"Insufficient production funds exclude an order");
    g.engine.economy.codeCoins=1000;
    const hardware=roadside(g);
    Object.assign(hardware,{type:"commerce",building:{id:"tools",variantId:"shop_hardware",tier:1}});
    g.city.notifyCityChanged();
    assert(products().includes("hammer") && trade.offers().every(o=>o.route.path.length && o.route.origin!==o.route.destination),
        "Another connected shop contributes real orders and a distinct customer");
    const pick=id=>trade.offers().find(o=>o.items[0].id===id);
    assert(trade.accept(false,pick("bricks")) && trade.change() && g.engine.getCodeCoins()===1000,"Change before dispatch gives no reward");
    const budget=()=>system(g,"CityBudget").breakdown(g.city.getCityStats()).net;
    const before=budget();
    const storage=system(g,"SafeStorage"), saveItem=storage.setItem;
    g.get("living-trade-btn").click();
    const checkbox=g.get("trade-report").querySelector("input");
    assert(!checkbox.checked,"Extra crate starts unchecked");
    checkbox.click();
    assert(g.get("trade-actions").textContent.includes("41 coins"),"Extra crate confirmation shows the full delivery proceeds");
    g.get("living-trade").close();
    assert(trade.accept(false,pick("planks"),true) && stockOf(g)==="432,0,1,1","Accepting the bundle spends nothing");
    storage.setItem=()=>false;
    assert(!trade.reserve() && stockOf(g)==="432,0,1,1" && trade.getOrder().state==="accepted","Failed dispatch saves leave no orphan reservation");
    storage.setItem=saveItem;
    assert(trade.reserve() &&
        !trade.reserve() && stockOf(g)==="427,0,0,1","Only dispatch reserves one Planks and five Goods");
    g=await loadCity();
    trade=system(g,"CityTrade");
    assert(trade.getOrder().crates===5 && stockOf(g)==="427,0,0,1" && budget()===before,"Cargo and budget reconcile on reload");
    const origin=tileOf(g,"shop_supplies"), original=origin.building;
    const road=system(g,"CityRoads").get().sites.get(original.id).entrances;
    for (const r of road) g.city.grid[r.y][r.x].type="grass";
    g.city.notifyCityChanged();
    assert(!trade.plan() && !trade.arrive() && stockOf(g)==="427,0,0,1","Broken route protects all reserved cargo");
    for (const r of road) g.city.grid[r.y][r.x].type="road";
    origin.building=null;
    g.city.notifyCityChanged();
    assert(!trade.arrive() && trade.report().join(" ").includes("removed") && trade.cancelShipment() &&
        !trade.cancelShipment() && stockOf(g)==="432,0,1,1","Absent origin blocks delivery and returns both inventories once");
    origin.building=original;
    g.city.notifyCityChanged();
    assert(trade.reserve() && trade.arrive() && trade.complete() && !trade.complete() && g.engine.getCodeCoins()===1047 &&
        trade.getData().repetitions===1,"Premium pays exactly five above catalog once");
    const regular=pick("nails");
    assert(trade.accept(false,regular) && !trade.getOrder().crates,"Standard offer remains available without a bundle");
    const legacy=trade.getData();
    delete legacy.order.crates;
    trade.setData(legacy);
    g.engine.finishedInventory.nails=regular.items[0].qty;
    assert(trade.reserve() && trade.arrive() && trade.complete() && g.engine.getGoods()===427 &&
        g.engine.getCodeCoins()===1047+regular.value,"Legacy contracts keep catalog payment and spend no Goods");
}

async function interfaceTests(seed) {
    const g=await loadCity(seed), {get,city}=g, life=system(g,"CityLife");
    for (const id of ["nav-python","nav-city","nav-missions","hud-shop-btn"]) {
        mission(g,"Show water use");
        assert(life.auditing() && !get("water-legend").hidden,"Water legend visible before "+id);
        get(id).click();
        assert(!life.auditing() && get("water-legend").hidden,"No audit leak through "+id);
        if (id==="nav-missions") {
            get("chapter-map-btn").click();
            assert(get("chapter-map-list").children.length===6 && !life.auditing(),"Six-stop map keeps audit hidden");
            get("chapter-map").close();
        }
        get("city-menu").close();
        city.closeShop();
    }
    mission(g,"Show water use");
    get("water-legend").querySelector("button").click();
    assert(!life.auditing(),"Done clears the map independently of lesson progress");
    mission(g,"Fix the Calculation");
    const frozen=get("mission-code").textContent;
    get("mission-close").click();
    const plant=tileOf(g,"service_solar");
    plant.building.tier=2;
    city.notifyCityChanged();
    assert(city.getCityStats().happinessPct===100,"Adequate supply restores happiness");
    mission(g,"Fix the Calculation");
    assert(get("mission-code").textContent===frozen && !life.auditing(),"Reopening the exercise retains its snapshot");
    get("mission-close").click();
    const ctx=g.win.document.createElement("canvas").getContext("2d");
    ctx.canvas.width=400;
    ctx.canvas.height=400;
    for (const z of [1,1.7,2.4]) {
        city.camera.zoom=z;
        ctx.setTransform(z,0,0,z,200-32*z,200-13*19.2*z);
        for (let mask=0;mask<16;mask++) {
            city.grid[6][6].type="road";
            [[5,6],[6,5],[7,6],[6,7]].forEach(([x,y],i)=>city.grid[y][x].type=mask & (1<<i)?"road":"grass");
            ctx.clearRect(-300,0,600,600);
            city.drawRoads(ctx);
            assert(ctx.getImageData(200,200,1,1).data[3]>0,"Road center paved for mask "+mask+" at "+z);
        }
        for (let x=6;x<9;x++) for (let y=6;y<8;y++) city.grid[y][x].type="road";
        ctx.clearRect(-300,0,600,600);
        city.drawRoads(ctx);
        const color=(x,y)=>ctx.getImageData(Math.round(200+x*z),Math.round(200+y*z),1,1).data.join();
        assert(color(0,0)===color(0,19.2) && color(0,0)===color(32,38.4),"Two adjoining blocks share one asphalt surface at "+z);
        assert(city.grid[6][6].type==="road","All 16 neighbor masks render without map changes at "+z);
    }
}

async function recoveryTests(seed) {
    const copy=structuredClone(seed);
    const factory=copy.cityCanvasState.grid[9][14].building;
    delete factory.id;
    const key="factory_small_14_9";
    copy.cityState.productionQueues[key]=[{uid:"legacy",mode:"factory",itemId:"wood",qty:1,
        startTimestamp:Date.now()-5000,endTimestamp:Date.now()+60000,durationSec:65}];
    let g=await loadCity(copy);
    assert(tileOf(g,"factory_small").building.id===key && system(g,"Supply").availability("wood").pending===1,
        "Missing legacy ID resolves the original in-progress queue");
    g.win.saveGameProgress();
    g=await loadCity();
    const e=g.engine,storage=system(g,"SafeStorage"),write=storage.setItem;
    const shop=tileOf(g,"shop_supplies").building;
    const job=e.getQueueForBuilding(key)[0];
    assert(job.uid==="legacy" && !e.collectFactoryProduction(key,job.uid).ok,"Reload preserves timer and prevents early collection");
    job.endTimestamp=Date.now()-1;
    storage.setItem=()=>false;
    assert(!e.collectFactoryProduction(key,job.uid).ok && e.getQueueForBuilding(key)[0]===job &&
        g.win.totalXp===531 && stockOf(g)==="432,0,1,1","Failed collection restores job, XP and materials");
    const coins=e.getCodeCoins();
    assert(!e.sellFinishedGood("planks").ok && e.getCodeCoins()===coins && stockOf(g)==="432,0,1,1","Failed sale keeps coins and stock");
    e.rawInventory.wood=2;
    assert(!e.startCommercialCraft(shop.id,shop.variantId,"planks").ok && e.rawInventory.wood===2 &&
        !e.getQueueForBuilding(shop.id).length,"Failed craft restores inputs");
    storage.setItem=write;
    assert(e.collectFactoryProduction(key,job.uid).ok && !e.collectFactoryProduction(key,job.uid).ok &&
        currentSave().totalXp===539 && e.rawInventory.wood===3,"Retry credits the same batch exactly once");
    const c=g.city;
    system(g,"CityLife").setMode("off");
    for (const tile of c.grid.flat().filter(t=>t.type==="grass" && !t.building).slice(0,45)) {
        tile.type="parks";
        tile.building={id:"tree"+tile.x+"_"+tile.y,variantId:"decor_fir",tier:1};
    }
    c.notifyCityChanged();
    const t=tileOf(g,"house_small");
    c.recenter(2,t);
    function pixels() {
        c.render();
        const layer=c.objectLayer;
        return layer.toDataURL();
    }
    const initial=pixels(),layer=c.objectLayer;
    assert(initial===pixels() && !!c.objectKey,"Stable crowded layer is reused");
    const b=t.building;
    b.project="bench";
    const improved=pixels();
    assert(initial!==improved,"Project changes cached pixels");
    b.rotation=1;
    const flipped=pixels();
    assert(improved!==flipped && c.painted.some(p=>p.x===t.x && p.y===t.y && p.flipped),"Flip updates image and hit mask");
    const dest=roadside(g);
    c.startMoveBuilding(b,t.x,t.y);
    c.completeMoveBuilding(dest.x,dest.y);
    c.dismissInspector();
    assert(flipped!==pixels() && !c.painted.some(p=>p.x===t.x && p.y===t.y),"Move clears the prior sprite");
    c.removeBuildingAt(dest.x,dest.y);
    c.recenter(2,dest);
    const cleared=pixels();
    assert(!c.painted.some(p=>p.x===dest.x && p.y===dest.y),"Demolition clears the painted hit target");
    c.selectCatalogItem("house_small",true);
    c.handleTileClick(dest.x,dest.y);
    acceptConstruction(g);
    assert(dest.building && pixels()!==cleared && layer===c.objectLayer && !dest.building.project,"Rebuild paints a new home on the same reusable layer");
    c.objectKey=null;
    const rebuilt=pixels();
    c.recenter(1.7,dest);
    assert(pixels()!==rebuilt && layer===c.objectLayer,"Zoom invalidates pixels without accumulating layers");
}

async function runCombined() {
    await prepareTestPage();
    const seed=await neighborhoodFixture();
    await productionTests(seed);
    await projectTests(seed);
    await tradeTests(seed);
    await interfaceTests(seed);
    await recoveryTests(seed);
    assert(!browserErrors.length,"No browser errors "+browserErrors.join(" · "));
    output.textContent+="COMBINED TESTS COMPLETE: "+checks+" PASSED";
}
runCombined().catch(error=>{output.textContent+="FAIL "+error.stack;});
