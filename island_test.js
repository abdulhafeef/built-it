"use strict";
// The title, application and economy use the production page. No test can reach disk storage.
async function runIsland(){
    const records=window.islandRecords={};
    window.rejectWrites=false;
    const source=(await (await fetch("index.html")).text()).replace("</body>", "<script>window.validateBackupForTest=Profiles.validate;window.CityBudgetTest=CityBudget;window.CityLifeTest=CityLife;<\/script></body>");
    page=source.replace("<head>",`<head><script>
        window.confirm=()=>true;
        window.addEventListener("error",e=>parent.reportBrowserError(e.message));
        const records=parent.islandRecords;
        Object.defineProperty(window,"localStorage",{value:new Proxy(records,{
            get:(o,k)=>k==="getItem"?id=>o[id]??null:k==="setItem"?(id,v)=>{
                if(parent.rejectWrites)throw Error("quota");
                o[id]=String(v);
            }:k==="removeItem"?id=>delete o[id]:o[k]
        })});
    <\/script>`);
    let w,c,e,get;
    const load=async()=>{
        frame?.remove();
        frame=document.createElement("iframe");frame.width=1280;frame.height=720;
        const ready=new Promise(resolve=>frame.onload=resolve);
        frame.srcdoc=page;document.body.append(frame);await ready;
        w=frame.contentWindow;get=id=>w.document.getElementById(id);
        c=w.CityCanvas;e=w.CityEngine;
        assert(!e.economyTickTimer,"No economy behind title");
        get("sail").click();w.clearInterval(e.economyTickTimer);
        assert(c.grid.length>0,"Start or continue through the title");
    };
    const lab=()=>get("lab");
    const primary=()=>{
        const b=lab().querySelector(".sea-primary");
        if(!b)throw Error(lab().innerText.slice(-300));
        b.click();
    };
    const choose=value=>{
        const input=lab().querySelector("input");
        if(input){input.value=String(value);input.dispatchEvent(new w.Event("input"));primary();}
        else {
            const b=[...lab().querySelectorAll(".choices button")].find(b=>b.textContent===String(value));
            if(!b)throw Error("No choice "+value+" in "+lab().innerText);
            b.click();
        }
    };
    const summary=()=>[e.getCityLevel(),c.getCityStats().population,c.getCityStats().maxPopulation,e.getCodeCoins(),e.getGoods()];
    const saved=()=>JSON.parse(records[records["BUILD_IT.last"]]);
    const shot=label=>{output.textContent+="BALANCE "+label+" "+summary().join(" / ")+" / funded "+(saved().island.funded||0)+"\n";};
    await load();
    assert(c.getCityStats().population===5,"One occupied cottage");
    assert(!e.getRawInventory().wood&&!e.getRawInventory().metal,"New island must actually make its raw inputs");
    shot("opening");
    const validate=w.validateBackupForTest;
    const record=saved();
    assert(validate(record,true)===record,"Current save passes import validation");
    for(const corrupt of [s=>s.goods=-1,s=>s.island.done=14,s=>s.cityCanvasState.grid[0][0].x=33,
        s=>s.cityCanvasState.camera.zoom=-2,s=>s.cityState.rawInventory.wood=-5]){
        const bad=structuredClone(record);corrupt(bad);
        let rejected=false;
        try{validate(bad,true);}catch{rejected=true;}
        assert(rejected,"Invalid backup rejected before creating a slot");
    }
    const start=e.getCodeCoins();
    get("tracker-action").click();choose(55);
    assert(lab().textContent.includes("strings"),"Text joining explained");
    choose(5);assert(lab().textContent.includes("Worked example"),"Free retries include an example");
    choose(10);primary();choose(55);primary();
    const input=lab().querySelector("input");
    input.value="8";input.dispatchEvent(new w.Event("input"));
    await load();get("tracker-action").click();
    assert(lab().querySelector("input").value==="8","Resume the modified example and draft");
    primary();primary();lab().close();await load();get("tracker-action").click();
    assert(c.getCityStats().population===5&&e.getCodeCoins()===start,"Pending approval is free after reload");
    window.rejectWrites=true;primary();window.rejectWrites=false;
    assert(e.getCodeCoins()===start&&c.getCityStats().population===5,"Rollback rejected placement");
    const oldButton=lab().querySelector("button.sea-primary");oldButton.click();oldButton.click();
    assert(c.getCityStats().population===10&&e.getCodeCoins()===start+35,"One grant and one arrival group");
    const first=records["BUILD_IT.last"];
    await load();
    assert(c.getCityStats().population===10&&e.getCityLevel()===2,"Occupants and level persist");
    const answers=[
        null,[4,"[0,1,2]",6],null,["False",">=","d <= s"],null,null,null,null,["True","True","8 >= steps"],
        ["False",2,"d > 8"],[0,2,"max(1-stock['nails'],0)"],[3,6,"needed[item]"],["False","True","road and ready"],null
    ];
    async function produce(order=["planks","planks","nails"]){
        const site=vid=>c.grid.flat().find(t=>t.building?.variantId===vid).building.id;
        const f=site("factory_small"),shop=site("shop_supplies");
        let seconds=0;
        for(const id of order){
            for(let j=0;j<2;j++)assert(e.startFactoryProduction(f,"factory_small",id==="nails"?"metal":"wood").ok,"Parallel input "+id);
            const queue=e.productionQueues[f];
            seconds+=Math.round((queue[0].endTimestamp-Date.now())/1000);
            for(const job of [...queue]){
                job.endTimestamp=Date.now()-1;
                assert(e.collectFactoryProduction(f,job.uid).ok,"Collect "+id+" input");
            }
            assert(e.startCommercialCraft(shop,"shop_supplies",id).ok,"Craft "+id);
            const job=e.productionQueues[shop][0];seconds+=Math.round((job.endTimestamp-Date.now())/1000);
            job.endTimestamp=Date.now()-1;
            assert(e.collectCommercialCraft(shop,job.uid).ok,"Collect "+id);
        }
        output.textContent+="Batch duration with parallel inputs and serial crafting, seconds "+seconds+"\n";
        assert(e.getCityLevel()===(order.length===1?3:13),"Production XP cannot buy skills");
    }
    for(let i=1;i<14;i++){
        get("tracker-action").click();
        if(i===2){
            await produce(["planks"]);
            lab().close();get("tracker-action").click();primary();
            assert(!e.getFinishedInventory().planks&&saved().island.firstOrder,"First order spends a real batch");
            get("tracker-action").click();
        }
        const v=saved().island.snap;
        const reads=v.water.reduce((a,b)=>a+b,0);
        const dynamic={2:[String(v.power>=v.need?"True":"False"),"False",">="],4:[v.water[0],v.water.length,"sum(meters)"],
            5:[reads,v.capacity-reads,"used - capacity"],6:[v.waves[1]?.length,JSON.stringify(v.waves[1]?.[0]),"ABC"],
            7:[v.distance,v.waves[2]?.length||0,"len(route) - 1"],13:[v.people+5,15,"helpers + sum(groups)"]};
        for(const a of answers[i]||dynamic[i]){
            choose(a);
            if(!lab().textContent.includes("Correct"))throw Error("Level "+(i+1)+" "+lab().innerText);
            primary();
        }
        if(i===12){
            primary();await produce();lab().close();get("tracker-action").click();
            w.CityLifeTest.setMode("off");
            primary();
            await load();get("tracker-action").click();
            if(saved().cityTrade.order.state==="dispatched")primary();
            for(let j=0;j<120&&saved().cityTrade.order.state!=="arrived";j++)await new Promise(r=>setTimeout(r,100));
            assert(saved().cityTrade.order.state==="arrived","Delivery resumes on the current road network");
            if(!lab().open)get("tracker-action").click();
            primary();
        }
        primary();
        assert(e.getCityLevel()===i+2,"Applied learning level "+(i+2));
        assert(validate(saved(),true).island.done===i+1,"Round trip level "+(i+2));
        shot("level");
    }
    assert(get("living-festival").open,"Festival follows the independent task");
    get("festival-finish").click();
    const graduated=summary().join();
    get("tracker-action").click();
    for(const a of [142,2,"n // 5"]){choose(a);primary();}
    primary();lab().close();
    assert(saved().island.reviews===1&&summary().join()===graduated,"Practice variants do not repeat housing or grants");
    get("nav-city").click();get("living-trade-btn").click();
    const trade=get("trade-actions");
    const offer=[...trade.querySelectorAll("button")].find(b=>b.textContent.startsWith("Accept"));
    assert(Boolean(offer),"After graduation the Trade Desk has real optional orders");
    offer.click();
    assert(saved().cityTrade.order.state==="accepted"&&!trade.textContent.includes("Accept ·"),"Optional trade refreshes at acceptance");
    get("living-trade").close();
    const balance=e.getCodeCoins();
    for(let i=0;i<360;i++){
        w.CityBudgetTest.sample(w.performance.now()+10000);
        e.processEconomyTick();
    }
    assert(e.getCityLevel()===15 && e.getCodeCoins()-balance===30,"One idle hour cannot provide unlimited support");
    shot("idle");
    assert(e.getGoods()===15,"Automatic supplies stop at the reserve");
    frame.remove();await new Promise(r=>setTimeout(r,100));const established=records[first];
    records["BUILD_IT.last"]="new";await load();
    assert(records[first]===established&&c.getCityStats().population===5,"New player leaves prior profile intact");
    const challenger=records["BUILD_IT.last"];
    const previous=records[challenger];
    records[challenger]="invalidated by another tab";
    assert(!w.saveGameProgress()&&records[challenger]==="invalidated by another tab","Competing writer cannot be overwritten");
    records[challenger]=previous;
    await load();
    e.economy.codeCoins=0;
    for(let i=0;i<12;i++)e.processEconomyTick();
    assert(e.getCityLevel()===1,"Zero funds and idle ticks grant no Python advancement");
    e.economy.codeCoins=0;
    get("nav-python").click();
    assert(get("learn-story").textContent===get("tracker-action").textContent,"Academy matches tracker");
    get("learn-story").click();choose(10);primary();choose(55);primary();choose(8);primary();primary();
    assert(e.getCodeCoins()===35&&c.getCityStats().population===10,"Zero wallet recovers through a funded lesson");
    const before=e.getCityLevel();
    for(let i=0;i<30;i++)w.applyPythonChallengeRewards({baseXp:100,baseCoins:0,quiet:true});
    assert(e.getCityLevel()===before,"Extra XP cannot bypass the next skill");
    assert(!browserErrors.length,"No browser errors "+browserErrors.join(" "));
    output.textContent+="ISLAND TESTS COMPLETE: "+checks+" PASSED";
}
runIsland().catch(e=>output.textContent+="FAIL "+e.stack);
