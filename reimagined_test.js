"use strict";

const sizes = [[1920,1080],[1864,880],[1536,864],[1366,768],[1280,720],[390,740],[320,430]];

// A representative arrangement, not a reconstruction of anyone's private map.
function returningCity(save) {
    const copy = structuredClone(save);
    const grid = copy.cityCanvasState.grid;
    function add(x,y,variantId,type,building) {
        const t = grid[y][x];
        if (t.type !== "grass" || t.building) throw new Error("Occupied fixture plot " + x + "," + y);
        t.type = type;
        t.building = building || {id:"fixture_"+variantId,variantId,toolId:type,tier:1,origin:"player"};
    }
    const factory = grid.flat().find(t => t.building?.variantId === "factory_small");
    add(14,9,"factory_small","industry",factory.building);
    factory.type = "grass";
    factory.building = null;
    add(11,13,"house_small","residential");
    add(11,14,"nature_tree","parks");
    add(8,14,"community_market","commerce");
    add(15,13,"service_water","services");
    return {...copy,checkpointXp:486,totalXp:486,codeCoins:23031,goods:260};
}

function hit(game,node) {
    const r = node.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && node.contains(game.win.document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
}

async function checkLayout(game) {
    const get = game.get;
    for (const [w,h] of sizes) {
        frame.width = w;
        frame.height = h;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        get("cam-recenter").click();
        const targets = ["tracker-action","hud-income-pill","hud-goods-status","coc-health-pill","hud-utility-warnings",
            "hud-crisis-alert","nav-city","nav-python","nav-missions","hud-shop-btn","cam-recenter"];
        const blocked = targets.filter(id => !hit(game,get(id)));
        assert(!blocked.length, w + "×" + h + " unobstructed controls · " + blocked.join(", "));
        const tracker = get("tracker").getBoundingClientRect();
        const alerts = get("city-alerts").getBoundingClientRect();
        assert(tracker.bottom < get("dock").getBoundingClientRect().top &&
            (tracker.right <= alerts.left || tracker.top >= alerts.bottom), w + " tracker clears alerts and dock");
        get("nav-python").click();
        assert(hit(game,get("learn-quick")) && get("city-menu").scrollWidth <= get("city-menu").clientWidth, w + " Academy fits");
        get("city-menu").close();
        if (w===320) {
            get("city-quest-pill-btn").click();
            assert(hit(game,get("living-actions").querySelector("button")) && hit(game,get("city-quest-toggle")),
                "Short-screen story keeps its action and close button visible");
            get("city-quest-toggle").click();
        }
    }
}

async function checkReturn(save) {
    const game = await loadCity(save);
    const {get,engine,city} = game;
    const stats = city.getCityStats(), budget = system(game,"CityBudget").breakdown(stats);
    const s = stats.services;
    assert(stats.population === 270 && engine.getCityLevel() === 4 && game.win.totalXp === 486 &&
        engine.getCodeCoins() === 23031 && engine.getGoods() === 260 && game.win.unlockedAchievements.size === 9 &&
        game.crises.state.activeCrisisId === "syntax_outbreak" && get("tracker-title").textContent === "Water for Everyone",
        "Returning city retains inventory, progress, nine trophies and independent crisis");
    assert(s.powerDemand === 159 && s.powerCapacity === 120 && s.waterDemand === 143 && s.waterCapacity === 99 &&
        stats.happinessPct === 76, "Dual shortage with quarter-output tower");
    assert(budget.net === 93 && get("hud-income-rate").textContent.includes("+93"), "HUD agrees with budget " + JSON.stringify(budget));
    get("hud-income-pill").click();
    assert(get("budget-details").textContent.includes("Net income: 93") && get("budget-time").textContent.includes("active"),"Live budget countdown and payout agree");
    get("city-budget").close();
    await checkLayout(game);
    get("hud-utility-warnings").click();
    const panel = get("city-details");
    assert(panel.textContent.includes("19 → 75 kL") && panel.textContent.includes("56 kL") &&
        panel.textContent.includes("Move Building"), "Disconnected tower has precise road and move recovery");
    [...panel.querySelectorAll("button")].find(n => n.textContent.startsWith("Connect Road")).click();
    assert(city.selectedTool === "road" && engine.getCodeCoins() === 23031, "Road guidance spends nothing");
    city.handleTileClick(15,12);
    city.setTool("select");
    assert(engine.services.waterCapacity === 155 && !engine.services.waterShortage &&
        city.getCityStats().happinessPct === 88 && engine.getCodeCoins() === 23031-city.ROAD_COST,
        "One road restores the missing 56 kL without buying another tower");
    assert(game.crises.state.activeCrisisId === "syntax_outbreak","Road repair preserves Syntax Outbreak");
    get("hud-goods-status").click();
    assert(["General goods","Raw materials","Crafted products","Reserved cargo"].every(s => panel.textContent.includes(s)), "Inventory separates all four stocks");
    get("city-menu").close();
    await checkCamera(await loadCity(currentSave(), {width:1920,height:1080}));
}

async function checkCamera(game) {
    const {city,win,engine,get} = game;
    const badge = () => get("cam-zoom-badge").textContent.split(" ")[0] === Math.round(city.camera.zoom*100)+"%";
    const legacy = JSON.stringify(engine.camera);
    get("cam-overview").click();
    const overview = city.camera.zoom;
    engine.updateCameraHUD();
    assert(badge() && get("cam-zoom-badge").textContent.includes("Overview"),"Overview reports canvas zoom after engine HUD refresh");
    get("cam-recenter").click();
    assert(badge() && city.camera.zoom > overview, "Recenter frames the neighborhood");
    engine.viewCityOverview();
    assert(badge() && city.camera.zoom === overview, "Overview API uses the same renderer as the button");
    let calls = 0;
    const zoomBy = city.zoomBy;
    city.zoomBy = function(factor) { calls++; zoomBy.call(this,factor); };
    get("cam-zoom-in").click();
    const high = city.camera.zoom;
    assert(badge() && high > overview && calls === 1,"One button click makes one zoom change");
    get("cam-zoom-out").click();
    assert(badge() && city.camera.zoom < high && calls === 2,"Zoom out is bound once");
    const start = city.camera.zoom;
    city.canvas.dispatchEvent(new win.WheelEvent("wheel",{bubbles:true,cancelable:true,clientX:960,clientY:540,deltaY:-80}));
    assert(badge() && city.camera.zoom > start,"Mouse wheel refreshes the percentage");
    const point = x => ({clientX:x,clientY:540});
    const touch = (type,touches,changedTouches=[]) => city.canvas.dispatchEvent(Object.assign(
        new win.Event(type,{bubbles:true,cancelable:true}),{touches,changedTouches}));
    const before = city.camera.zoom;
    let clicks = 0;
    city.handleTileClick = () => clicks++;
    touch("touchstart",[point(920)]);
    touch("touchstart",[point(920),point(1000)]);
    touch("touchmove",[point(900),point(1020)]);
    touch("touchend",[point(900)],[point(1020)]);
    touch("touchend",[],[point(900)]);
    assert(badge() && city.camera.zoom > before && !clicks && JSON.stringify(engine.camera) === legacy,
        "Pinch changes only the canvas and releasing fingers never places a building");
    const saved = {...city.camera};
    frame.width=1280; frame.height=720;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    assert(badge() && saved.zoom === city.camera.zoom && saved.x-960 === city.camera.x-640 &&
        saved.y-540 === city.camera.y-360,"Resizing retains the world centre and scale");
    win.saveGameProgress();
    const restored = await loadCity(currentSave(),{width:1920,height:1080});
    assert(["x","y","zoom"].every(k=>Math.abs(restored.city.camera[k]-saved[k])<1e-6) &&
        restored.get("cam-zoom-badge").textContent.startsWith(Math.round(saved.zoom*100)+"%"),
        "Saved camera and percentage restore across screen sizes");
}

async function checkLearning() {
    frame?.remove(); // Let the outgoing city finish its pagehide autosave before clearing the fixture.
    saves.clear();
    let game = await loadCity();
    let {get} = game;
    assert(new Set([...game.win.document.querySelectorAll("[id]")].map(e=>e.id)).size === game.win.document.querySelectorAll("[id]").length, "No duplicated IDs");
    assert(get("dock").children.length === 4 && get("tracker-action").textContent === "Solve the budget","Fresh city starts with four destinations and grant action");
    get("nav-missions").click(); get("view-current").click();
    assert(get("tracker").classList.contains("expanded") && !get("city-menu").open,"Missions expands the current objective");
    get("city-quest-toggle").click();
    const funds = game.engine.getCodeCoins();
    get("nav-python").click(); get("learn-quick").click();
    answer(game,"6");
    assert(get("mission-feedback").textContent.includes("Try again") && game.win.runMistakes.length === 1, "Incorrect typed answer is reviewable");
    answer(game,"7"); submit(game);
    assert(game.engine.getCodeCoins() === funds+25 && game.win.totalXp === 10, "First solution is paid only once");
    nextMission(game);answer(game,"40");nextMission(game);answer(game,"Oak Lane");nextMission(game);answer(game,"<=");
    nextMission(game);order(game,["packed = 0","for box in range(4):","    packed += 1","print(packed)"]);
    submit(game);
    assert(get("workshop-plans").textContent.includes("4 on first try") && game.engine.getCodeCoins() === funds+125, "Five mixed questions give a session summary");
    get("mission-close").click();
    const save = currentSave();
    assert(save.challengeCredit.find(e=>e.id==="academy:plots").firstCorrect === false, "First-attempt accuracy survives a retry");
    game = await loadCity({...save,codeCoins:25});get=game.get;
    get("hud-shop-btn").click();get("city-shop-grid").querySelector('[data-shop-variant="house_small"]').click();
    assert(get("mission-dialog").open && get("mission-prize").textContent.includes("25 more"),"Unaffordable purchase opens practice with exact gap");
    answer(game,"12");nextMission(game);
    assert(game.city.selectedTool === "residential" && game.engine.getCodeCoins() === 50,"Funding returns directly to unpaid placement");
    get("subbar-cancel-place").click();
    get("nav-python").click();get("topic-list").children[9].click();choose(game,1);submit(game);
    get("mission-close").click();
    const before = game.engine.getCodeCoins();
    get("nav-python").click();get("topic-list").children[9].click();choose(game,1);submit(game);
    assert(game.engine.getCodeCoins() === before, "Replaying one solved topic cannot farm the full reward");
    get("mission-close").click();
    get("nav-python").click();get("topic-list").children[8].click();choose(game,3);choose(game,0,"workshop-repair");submit(game);
    assert(get("mission-title").textContent === "Correct!", "Academy supports line diagnosis and repair");
    get("mission-close").click();
    await checkSecondaryActivities(game);
    const life = system(game,"CityLife");
    life.setMode("low");
    life.update(.1,game.city);
    assert(!life.drawItems().length && life.enabled(), "Reduced motion mode retains purposeful trips without idle actors");
}

async function checkSecondaryActivities(game) {
    const {get,win,engine} = game;
    const bank = system(game,"Academy").questions();
    assert(bank.every(q => q.id && q.hint && q.explanation && (q.lines || q.options || q.repairs ||
        typeof q.answer === "string")) && new Set(bank.map(q => q.id)).size === bank.length,
        "Academy exercises have unique IDs, answer controls and feedback");
    const fill = bank.find(q=>q.id === "l1-cmp-001");
    const session = win.CityChallengeSession = {mode:"practice",done:0,coins:0,first:0,seen:new Set()};
    win.presentCityModalQuestion(session,fill);
    answer(game,"Blueprint");
    assert(!get("mission-answer").hidden && get("mission-feedback").textContent.includes("Try again"),
        "Missing code uses case-sensitive Python identifiers");
    answer(game,"blueprint");
    const before = engine.getCodeCoins();
    get("mission-close").click();
    get("nav-python").click(); get("hud-review-btn").click();
    assert(get("review-content").textContent.includes("Blueprint"), "Mistake Review includes the submitted answer");
    get("review-retry-btn").click(); answer(game,"blueprint");
    assert(get("mission-title").textContent === "Correct!" && engine.getCodeCoins() === before &&
        currentSave().challengeCredit.filter(r => r.id === fill.id && r.solved && !r.firstCorrect).length === 1,
        "A corrected fill-in reopens in its native format with no duplicate payment or credit");
    get("mission-close").click();
    get("nav-python").click();get("hud-daily-btn").click();get("start-daily-run-btn").click();
    const daily = win.DailyBuildManager;
    const q = daily.currentQuestions[0];
    get("daily-challenge-mount").querySelector('[data-idx="'+q.correct+'"]').click();
    assert(currentSave().challengeCredit.some(r => r.id === q.id && r.solved), "Daily answer records applicable learning credit");
    get("daily-build-modal-close").click();
    assert(!daily.isRunActive && engine.getCodeCoins() === before, "Exiting an unfinished daily cancels its continuation without a payout");
    get("nav-python").click();get("hud-daily-btn").click();get("start-daily-run-btn").click();
    const dailyRun = () => {
        for (const question of daily.currentQuestions) {
            get("daily-challenge-mount").querySelector('[data-idx="'+question.correct+'"]').click();
            get("daily-next").click();
        }
    };
    dailyRun();
    const xp = win.totalXp;
    assert(engine.getCodeCoins() === before+100 && daily.activeRunScore === 3 && daily.isCompletedToday(),
        "Completing three daily questions pays the daily bonus");
    get("daily-replay-again-btn").click();
    dailyRun();
    assert(engine.getCodeCoins() === before+100 && win.totalXp === xp &&
        currentSave().challengeCredit.filter(r=>daily.currentQuestions.some(q=>q.id===r.id)).length === 3,
        "A daily replay pays nothing and cannot duplicate learning records");
    get("daily-collect-reward-btn").click();
    get("nav-python").click();get("learn-world").click();
    const node = get("world-map-journey").querySelector(".node-action-btn");
    node.scrollIntoView({block:"center",behavior:"instant"});
    assert(hit(game,node),"Original Python World has a usable level action");
    node.click();
    const start = get("briefing-start-btn");
    start.scrollIntoView({block:"center",behavior:"instant"});
    assert(hit(game,start),"The briefing is visible inside the active dialog");
    start.click();
    const option = get("correct-answer");
    option.scrollIntoView({block:"center",behavior:"instant"});
    assert(hit(game,option) && !option.querySelector(".keycap-num") && get("lives").textContent.includes("❤"),
        "World level has working answers, lives and single answer labels");
    option.click();
    assert(get("result-box").style.display === "block","The legacy level still responds to answers");
    get("challenge-modal-close").click();
    assert(get("game-screen").style.display === "none" && get("world-exit").hidden && hit(game,get("nav-python")),
        "Closing Original Python World releases the keyboard and returns to city navigation");
}

async function checkManagement(save) {
    let game = await loadCity(save,{width:320,height:430});
    let {get} = game;
    get("hud-goods-status").click();
    const entry = [...get("city-details").querySelectorAll("button")].find(b=>b.textContent.includes("Supplies"));
    entry.click();
    const body = get("city-production-body");
    const find = body.querySelector("[data-source]");
    find.scrollIntoView({block:"center",behavior:"instant"});
    assert(hit(game,find) && body.scrollWidth <= body.clientWidth, "Small-screen recipes and missing material links are reachable");
    find.click();
    assert(game.city.shopOpen || get("city-production-body").querySelector("[data-produce-id]"),"Missing ingredients lead to a factory or industry catalog");
    game.engine.closeProductionPanel();
    game.city.closeShop();
    get("hud-goods-status").click();
    [...get("city-details").querySelectorAll("button")].find(b=>b.textContent.includes("Factory")).click();
    const wood = body.querySelector('[data-produce-id="wood"]');
    wood.scrollIntoView({block:"center",behavior:"instant"});
    assert(hit(game,wood) && !wood.disabled,"A small-screen factory batch can be started");
    wood.click();
    const timer = body.querySelector(".production-slot-timer");
    game.engine.renderProductionPanel(true);
    assert(timer?.isConnected && timer.textContent.length && currentSave().codeCoins <= save.codeCoins,
        "Queue timer updates preserve the recipe controls");
    get("city-production-close").click();
    assert(!game.engine._productionTimer && hit(game,get("nav-city")),"Closing the factory releases its timer and reveals the dock");
    game = await loadCity({...save, cityQuestState:{...save.cityQuestState,claimedIds:prerequisites.slice(0,4),pythonCorrectCount:7}});
    get = game.get;
    const start = game.engine.getCodeCoins();
    assert(get("tracker-action").textContent.includes("both certificates"), "Previously met milestones share one explicit action");
    get("tracker-action").click();
    assert(game.quests.getActiveQuest().id === "powering_up" && game.engine.getCodeCoins() === start+400 &&
        prerequisites.every(id=>game.quests.state.claimedIds.includes(id)), "Both earned rewards are recorded once before the engineering assignment");
}

async function checkFallback() {
    // Exercise the SVG controller independently, with no canvas module or persisted city.
    frame.remove();
    saves.clear();
    frame = document.createElement("iframe");
    frame.width=1024;
    frame.height=680;
    const loaded = new Promise(resolve=>frame.onload=resolve);
    frame.srcdoc = page.replace('<script src="cityCanvas.js"></script>',"");
    document.body.append(frame);
    await loaded;
    const {CityEngine:engine,document:doc} = frame.contentWindow;
    const badge = () => doc.getElementById("cam-zoom-badge").textContent === engine.camera.getZoomLabel();
    const original = engine.camera.zoom;
    doc.getElementById("cam-overview").click();
    assert(!frame.contentWindow.CityCanvas && engine.camera.zoom < original && badge(), "The SVG fallback retains its own Overview controller");
    doc.getElementById("cam-zoom-in").click();
    assert(badge() && engine.svg.getAttribute("viewBox"),"Fallback zoom updates the SVG viewBox and label");
    doc.getElementById("cam-recenter").click();
    assert(engine.camera.zoom === original && badge(), "SVG recenter restores District View without an active canvas");
}

async function checkAlive(save) {
    const game = await loadCity(save);
    const {city,get} = game;
    const stories = system(game,"LivingChapters");
    assert(get("hud-shop-btn").getAttribute("aria-pressed")==="false","Inspecting starts with Build inactive");
    get("nav-city").click();
    assert(get("menu-budget").textContent.includes("+93") && get("overview-access").textContent.includes("19 → 75") &&
        get("overview-power").textContent.includes("39 MW") && get("overview-time").textContent.includes("120s"),
        "City overview reflects the live budget, disconnected tower and power shortfall");
    get("city-menu").close();
    get("tracker-action").click();
    const frozen = currentSave().livingChapters.audit;
    assert(Object.values(frozen).reduce((a,b)=>a+b,0) === 143 &&
        !get("mission-question").innerText.includes("143"),"Audit freezes category readings without printing the answer");
    answer(game,"144");
    assert(!stories.progress("water_for_everyone"),"An incorrect audit can be retried");
    get("mission-close").click();
    city.setTool("road");
    city.handleTileClick(15,12);
    city.setTool("select");
    assert(get("living-notes").textContent.includes("Check the reserve"),"Next objective adapts to restored water");
    get("tracker-action").click();
    answer(game,"143");
    assert(get("mission-feedback").textContent.includes("Housing "+frozen.Housing) &&
        get("living-objective").textContent === "Check the reserve","A correct answer reveals the frozen breakdown and live reserve task");
    nextMission(game);
    mission(game,"Fix the Calculation");
    choose(game,3); choose(game,1,"workshop-repair"); submit(game); nextMission(game);
    assert(get("living-notes").textContent.includes("12 kL spare") && get("living-story").textContent.includes("39 MW") &&
        get("tracker-action").textContent.includes("Power Plant"),"Water solution points to remaining power work");
    const restored = await loadCity();
    assert(JSON.stringify(system(restored,"LivingChapters").getData().audit)===JSON.stringify(frozen) &&
        restored.engine.services.waterCapacity===155,"Saved audit and repaired road survive reload");

    const c=restored.city, w=restored.win;
    for (let x=6;x<=11;x++) {
        const tile=c.grid[6][x];
        tile.building=null;
        tile.type=x===7 ? "road" : x===10 ? "water" : "grass";
    }
    const home=c.grid[5][9];
    home.type="residential";
    home.building={id:"test-apartment",variantId:"house_apartment",tier:1,rotation:1};
    c.notifyCityChanged();
    const request = system(restored,"LivingChapters").issue(home);
    assert(request.kind==="access" && !/hospital/i.test(request.text),"A home without a road asks only for road access");
    for (const zoom of [1,1.6,2.4]) {
        c.recenter(zoom,home);
        const art=c.painted.find(p=>p.x===home.x && p.y===home.y);
        const x=art.drawX+27, y=art.drawY+7;
        const send = type => c.canvas.dispatchEvent(new w.MouseEvent(type,{bubbles:true,
            clientX:c.camera.x+zoom*x,clientY:c.camera.y+zoom*y}));
        send("mousedown"); send("mouseup");
        assert(c.selectedBuilding===home.building && c.hitBuilding(art.drawX+1,art.drawY+1)?.x!==home.x,
            "Mirrored roof selects the apartment and its transparent corner passes through at "+zoom);
        c.dismissInspector();
    }
    c.setTool("road");
    const plan = system(restored,"RoadPlan");
    const cash = () => restored.engine.getCodeCoins();
    const start=cash(), confirm=restored.get("road-quote").querySelector("button");
    function route(...xs) {
        plan.begin(xs.shift(),6);
        for (const x of xs) plan.add(x,6);
        plan.release();
    }
    route(6,8);
    assert(confirm.disabled && cash()===start,"Skipped tiles cannot be silently bridged");
    plan.cancel();
    route(9,10);
    assert(confirm.disabled && cash()===start,"Blocked water makes the whole plan unavailable");
    plan.cancel();
    route(6,7,8,9,8);
    assert(!confirm.disabled && cash()===start && confirm.parentNode.textContent.includes("30 coins"),
        "Repeated tiles and existing roads are excluded from the price");
    restored.engine.economy.codeCoins=29;
    confirm.click();
    assert(cash()===29 && confirm.disabled && c.grid[6][6].type==="grass","Confirmation rechecks current funds without partially building");
    restored.engine.economy.codeCoins=start;
    plan.cancel();
    route(6,7,8,9,8);
    c.grid[6][8].type="water";
    confirm.click();
    assert(cash()===start && c.grid[6][6].type==="grass","Confirmation rechecks terrain and commits nothing on failure");
    plan.cancel();
    c.grid[6][8].type="grass";
    route(6,7,8,9,8);
    confirm.click(); confirm.click();
    assert(cash()===start-30 && [6,7,8,9].every(x=>c.grid[6][x].type==="road"),
        "One confirmation charges exactly once for the three new tiles");
}

async function runReimagined() {
    await prepareTestPage();
    const {save} = await fixture();
    visualFixture = returningCity(save);
    await checkReturn(visualFixture);
    await checkAlive(visualFixture);
    await checkManagement(visualFixture);
    await checkLearning();
    await checkFallback();
    assert(!browserErrors.length, "No unexpected browser errors " + browserErrors.join(" · "));
    output.textContent += "REIMAGINED TESTS COMPLETE: " + checks + " PASSED";
}
runReimagined().catch(error => {output.textContent += "FAIL " + error.stack;});
