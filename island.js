// One record for the guided island. Classic cities retain their original quest chain.
const Island=(()=>{
    const el=id=>document.getElementById(id);
    const chapters=["First Neighborhood","Powering Up",...LIVING_CHAPTERS.map(c=>c.title)];
    const tasks=[
        [1,"Variables","Count the neighbors","Five of us live here. My five cousins are on the ferry. How many places will we need?"],
        [1,"Loops","Plan the first order","The school bus stop needs a roof. Let’s use a loop to plan the wood for one batch of planks."],
        [2,"Comparisons","Check the lights","Iris · Will the cottages have enough power tonight?"],
        [2,"Debugging","Fix the power switch","Iris · The lamps blink out when supply exactly matches demand."],
        [3,"Lists","Read the water meters","Iris · Can you total the readings without missing a roof?"],
        [3,"Built-ins","Find the water reserve","Iris · Let’s count what’s left for the garden."],
        [4,"Graph search","Find Milo’s shortest route","Milo · Which street can my van reach next?"],
        [4,"Iteration","Send the test courier","Milo · Follow the delivery one block at a time."],
        [5,"Functions","Write the coverage rule","Amara · Can the clinic serve a family eight roads away?"],
        [5,"Filtering","Test the boundary","Amara · Check who is just outside our reach."],
        [6,"Dictionaries","Count missing supplies","Leena · Check our shelves before making anything."],
        [6,"Accumulation","Prepare the shipment","Milo · Count batches, including what we already have."],
        [6,"Conditions","Deliver the order","Milo · Check both cargo and roads before we go."],
        [6,"Independent project","Plan the City Festival","Amara · Count the seats for our island celebration."],
        [6,"Island practice","Try a new island problem","Leena · Can you plan our next community lunch?"]
    ];
    const targets=[5,10,20,30,40,50,60,70,80,90,100,110,120,130,140];
    const beds={house_small:5,house_medium:7,house_townhouse:10,house_large:10,house_duplex:12,house_apartment:14,house_tower:16};
    const facilities={1:["factory_small","shop_supplies"],2:["service_solar"],4:["service_water"],8:["community_hospital"]};
    const populationTarget=s=>targets[s.guidedStart && s.done===2 && !s.firstOrder?1:s.done];
    const rules={populationTarget,reserve:15,grant:35,passive:30,installment:2,targets,beds};
    let state=null, proposal, busy=false, plotIndex=0;
    const active=()=>Boolean(state);
    function level(){
        if(!state) return 1;
        if(state.guidedStart && state.done<=2 && !state.firstOrder) return state.done===2?2:1;
        return state.done+1;
    }
    const task=()=>tasks[state.done];
    const stats=()=>CityCanvas.getCityStats();
    const sites=()=>[...CityRoads.get().sites.values()];
    const house=b=>beds[b?.variantId]||0;
    const occupied=b=>Math.min(house(b),b?.occupants??(b?.id==="house_starter_1"?5:0));
    const valid=s=>(s?.guidedStart===undefined||typeof s.guidedStart==="boolean")&&(s?.firstOrder===undefined||typeof s.firstOrder==="boolean")&&Number.isInteger(s?.done)&&s.done>=0&&s.done<=14&&Number.isInteger(s.step)&&s.step>=0&&s.step<=3&&
        Number.isInteger(s.passive)&&s.passive>=0&&s.passive<=rules.passive&&typeof s.draft==="string"&&s.draft.length<=100&&
        Number.isInteger(s.reviews)&&s.reviews>=0&&Number.isInteger(s.misses)&&s.misses>=0&&
        (!s.snap||["people","power","capacity","need","distance","wood","planks","nails","review"].every(k=>Number.isSafeInteger(s.snap[k])&&s.snap[k]>=0)
            &&Array.isArray(s.snap.water)&&s.snap.water.length<=576&&s.snap.water.every(n=>Number.isInteger(n)&&n>=0)
            &&Array.isArray(s.snap.waves)&&s.snap.waves.every(w=>Array.isArray(w)&&w.every(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(n=>Number.isInteger(n)&&n>=0&&n<64))));
    function restore(save){
        state=save?save.island||null:{guidedStart:true,done:0,step:0,draft:"",misses:0,reviews:0,passive:0,snap:null};
        if(!state)return;
        if(!state.done)state.guidedStart=true;
        // Discard only a draft for the replaced range-list question.
        if(state.done===1 && state.step===1 && state.loopVersion!==2){state.draft="";state.misses=0;}
        state.loopVersion=2;
        for(const [id,n] of Object.entries(beds)){
            const spec=CityCanvas.CATALOG[id];
            spec.popByTier=[n];
            spec.shortEffect=n+" places · move in after lessons";
            spec.powerDemand=[Math.ceil(n/3)];
            spec.waterDemand=[Math.ceil(n/3)];
        }
    }
    function legacyPopulation(s){
        return (s.cityCanvasState?.grid||[]).flat().reduce((sum,t)=>{
            const b=t.building;
            if(!b)return sum;
            const pop=CityCanvas.CATALOG[b.variantId]?.popByTier?.[0]||0;
            const onRoad=[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>s.cityCanvasState.grid[t.y+dy]?.[t.x+dx]?.type==="road");
            return sum+Math.round(pop*(onRoad?1:.25));
        },0);
    }
    function legacyGoal(s){
        const next=CITY_QUEST_CHAIN.find(q=>!s.cityQuestState?.claimedIds?.includes(q.id));
        if(!next)return "City Festival";
        const chapter=LIVING_CHAPTERS.find(c=>c.id===next.id);
        const step=s.livingChapters?.steps?.[next.id]||0;
        if(chapter?.number===4&&step===2)return "Find Milo’s shortest route";
        return chapter?.missions[step]?.action||next.title;
    }
    function postcard(canvas){
        const c=canvas.getContext("2d");
        c.translate(450,400);
        for(let i=10;i>=0;i--){
            c.beginPath();
            for(let j=0;j<100;j++){
                const a=j*Math.PI/50,r=320+Math.cos(a*5)*12+Math.sin(a*8)*9+i*12;
                c.lineTo(r*Math.cos(a),.56*r*Math.sin(a));
            }
            c.closePath();
            c.fillStyle=i>3?"#61dcca55":i>0?"#ffe7ad":"#90c963";
            c.fill();
            if(i===5||i===2){c.strokeStyle="#f0fff6aa";c.lineWidth=4;c.stroke();}
        }
        for(const d of [-1,1]){
            c.beginPath(); c.moveTo(-218,-121*d); c.lineTo(218,121*d);
            c.lineWidth=54;c.strokeStyle="#ffe7bc";c.stroke();c.lineWidth=42;c.strokeStyle="#506481";c.stroke();
            c.lineWidth=3;c.strokeStyle="white";c.setLineDash([14,14]);c.stroke();c.setLineDash([]);
        }
        for(const [x,y] of [[-150,0],[155,0],[0,105]]) c.drawImage(cityHome(3),x-97,y-137,194,177);
        const apt=new Image();
        apt.onload=()=>c.drawImage(apt,-98,-331,196,273);
        apt.onerror=()=>c.drawImage(cityHome(6),-97,-299,194,234);
        apt.src="assets/harbor-house.png";
    }
    function network(){
        const graph=CityRoads.get();
        const shop=sites().find(s=>s.spec.id==="shop_supplies");
        const paths=graph.homes.map(h=>CityRoads.route(graph,shop?.id,h.id)).sort((a,b)=>b.length-a.length);
        const path=paths[0]||[],seen=new Set(path.slice(0,1)),waves=[];
        let front=path.slice(0,1);
        while(front.length){
            waves.push(front.map(r=>[r.x,r.y]));
            const next=[];
            for(const r of front)for(const n of r.links)if(!seen.has(n)){seen.add(n);next.push(n);}
            front=next;
        }
        return {path,waves};
    }
    function snapshot(){
        const s=stats(),{path,waves}=network();
        return {people:s.population,need:s.powerDemand,power:s.powerCapacity,capacity:s.waterCapacity,
            water:s.rates.map(r=>r.stats.waterDemand).filter(Boolean),distance:Math.max(0,path.length-1),waves,
            wood:Supply.stored("wood"),planks:Supply.stored("planks"),nails:Supply.stored("nails"),review:state.reviews};
    }
    // Constrained predictions and exact expression patterns. No interpreter or code execution.
    function exercise(i,k,v){
        const n=v.people,w=v.water,total=w.reduce((a,b)=>a+b,0),d=v.distance;
        const p=Math.max(0,2-v.planks),m=Math.max(0,1-v.nails);
        const q=(code,prompt,answer,why,choices,also=[])=>({code,prompt,answer:String(answer),why,choices,also});
        const out=(code,a,why)=>q(code,"What does print show?",a,why);
        const condition="def covered(steps):\n    return steps <= 8";
        const stock='stock = {"planks": '+v.planks+', "nails": '+v.nails+'}';
        const group=2+v.review%7;
        const list="meters = ["+w.join(", ")+"]";
        const next=v.waves[1]||[];
        const power="demand = "+v.need+"\nsupply = "+v.power;
        return [
            [q("residents = 5\narriving = 5\nprint(residents + arriving)","How many people will live here?",10,"Both values are numbers. Add the five arrivals to the five already here.",[5,10,55]),
            out('print("5" + "5")',55,"Quotes create strings. + joins text end to end."),
            out("residents = 5\narriving = 3\nprint(residents + arriving)",8,"Changing arriving changes only the simulated result.")],
            [q("wood = 0\nfor batch in range(2):\n    wood += 2\nprint(wood)","How much Wood for two batches?",4,"Each pass adds two.",[2,4,6]),
            q("wood = 0\nfor batch in range(1):\n    wood += 2\nprint(wood)","Our shelter needs one batch. What will print?",2,"range(1) runs once. Start at zero and add two once."),
            out("wood = 0\nfor batch in range(3):\n    wood += 2\nprint(wood)",6,"Trace the total after each pass.")],
            [q(power+"\nprint(supply >= demand)","Will the lights stay on?",v.power>=v.need?"True":"False","Enough or more keeps the circuit on.",["True","False"]),
            out("print(9 >= 10)","False","Nine falls short."),
            q(power+"\nprint(supply __ demand)","Fill the operator for at least.",">=","Include the equal case.")],
            [out("print(12 > 12)","False","Strict comparison rejects equality."),
            q("supply = 12\ndemand = 12\nlights = supply > demand","Replace > to include a tie.",">=","The equal sign includes a tie."),
            q("def lit(s, d):\n    return ___","Write the condition for enough supply.","s>=d","s is supply and d is demand.",null,["d<=s","not s<d"])],
            [q(list+"\nprint(meters[0])","First meter?",w[0],"Python list positions begin at zero.",[w[0],0,total]),
            out(list+"\nprint(len(meters))",w.length,"len counts readings, not liters."),
            q(list+"\nprint(___)","Total the readings using sum.","sum(meters)","sum adds every value in the list.")],
            [out(list+"\nprint(sum(meters))",total,"Add each positive reading once."),
            out("capacity = "+v.capacity+"\nused = "+total+"\nprint(capacity - used)",v.capacity-total,"A negative balance means a shortage."),
            q("capacity = 20\nused = 23\nprint(___)","Write the shortage as used minus capacity.","used-capacity","Subtract available water from demand.",null,["3","-capacity+used"])],
            [q("start = "+JSON.stringify(v.waves[0]?.[0])+"\nneighbors = "+JSON.stringify(next)+"\nprint(len(neighbors))","How many roads can Milo reach in one step?",next.length,"Each side-sharing road costs one step.",[0,1,2,3,4]),
            out("frontier = "+JSON.stringify(next)+"\nprint(frontier[0])",JSON.stringify(next[0]),"The first candidate is the first coordinate pair. Other ties cost the same."),
            q("A = 'mark start seen'\nB = 'add unseen neighbors'\nC = 'visit next distance'","Order the steps, starting at the shop.","ABC","Mark before expanding so loops cannot double count.",["BCA","ABC","CAB"])],
            [out("steps = 0\nfor road in range("+d+"):\n    steps += 1\nprint(steps)",d,"Count road transitions, excluding the starting road."),
            out("print(len("+JSON.stringify(v.waves[2]||[])+"))",(v.waves[2]||[]).length,"All these roads are tied at distance two."),
            q("route = list(range("+ (d+2) +"))\nprint(___)","Write the number of transitions using len.","len(route)-1","One fewer transition than points.",null,["-1+len(route)"])],
            [out(condition+"\nprint(covered(7))","True","Seven is inside the service area."),
            out(condition+"\nprint(covered(8))","True","Eight is included."),
            q("def covered(steps):\n    return ___","Complete the rule including the boundary.","steps<=8","Eight or fewer road steps.",null,["8>=steps","steps<9","9>steps"])],
            [out(condition+"\nprint(covered(9))","False","Nine exceeds the limit."),
            out("homes = [7, 8, 9]\nprint(sum(d <= 8 for d in homes))",2,"True counts as one."),
            q("homes = [3, 8, 11, 12]\nprint([d for d in homes if ___])","Write a condition for uncovered homes.","d>8","Use a strict comparison outside the boundary.",null,["8<d","d>=9"])],
            [out(stock+'\nprint(stock["planks"])',v.planks,"Look up the key in quotes."),
            out(stock+'\nprint(max(0, 2 - stock["planks"]))',p,"Missing batches cannot be negative."),
            q(stock+'\nprint(___)',"Write the missing Nails for one batch using max.","max(0,1-stock['nails'])","Subtract stock and clamp at zero.",null,["max(1-stock['nails'],0)"])],
            [out("missing = ["+p+", "+m+"]\nprint(sum(missing))",p+m,"Each entry is a remaining batch."),
            out("raw = 0\nfor count in ["+p+", "+m+"]:\n    raw += count * 2\nprint(raw)",2*(p+m),"Each batch needs two raw units."),
            q("needed = {'planks': 2, 'nails': 1}\nfor item in needed:\n    print(___)","Look up the required count for each key.","needed[item]","Use the loop variable without quotes.",null,["needed.get(item)"])],
            [out("print(True and False)","False","Both conditions must hold."),
            out("ready = 3 >= 3\nroad = True\nprint(ready and road)","True","Both checks pass."),
            q("def send(ready, road):\n    return ___","Require both flags.","ready and road","Use and for two requirements.",null,["road and ready"])],
            [out("guests = "+n+"\nprint(guests + 5)",n+5,"Add the visiting group."),
            out("groups = [4, 6, 5]\nprint(sum(groups))",15,"Add all three groups."),
            q("def seats(groups, helpers):\n    return ___","Write the total for all groups plus helpers.","sum(groups)+helpers","Use sum on the list, then add helpers.",null,["helpers+sum(groups)"])],
            [out("guests = "+n+"\nprint(guests + "+group+")",n+group,"Combine residents and visitors."),
            out("print(("+n+" + "+group+") % 5)",(n+group)%5,"The remainder gives the last partial table."),
            q("def tables(n):\n    return ___","Write the number of full five-seat tables with //.","n//5","Floor division counts complete groups.")]
        ][i][k];
    }
    const examples=[
        "3 + 4 gives 7, but '3' + '4' gives '34'.",
        "Adding 2 on each of four passes gives 2, 4, 6, 8.",
        "6 >= 5 gives True. The left value is at least five.",
        "For a tie, 4 > 4 is False and 4 >= 4 is True.",
        "For taps = [2, 3], taps[0] is 2, len(taps) is 2 and sum(taps) is 5.",
        "For demand 7 and supply 9, supply - demand gives 2 spare.",
        "With next_roads = [[2,3], [3,2]], len(next_roads) is 2. Both are one step away.",
        "Three stops A → B → C take two transitions.",
        "return age <= 5 accepts both 4 and 5.",
        "For [2, 3, 4], the filter d > 3 keeps 4 only.",
        "If you need 3 and have 4, max(0, 3 - 4) gives 0.",
        "For stock = {'wood': 2}, the loop key 'wood' makes stock[key] equal 2.",
        "True and False gives False because both must be true.",
        "For [2, 4] guests and 3 staff, sum([2, 4]) + 3 gives 9.",
        "11 // 4 gives two full groups and 11 % 4 gives three left over."
    ];
    function normalized(s){
        return String(s).trim().replaceAll('"',"'").replace(/\s*([+*/<>=(),\[\]-])\s*/g,"$1")
            .replace(/^(?:\(([^()]*)\))$/,"$1").replace(/\s+/g," ");
    }
    function correct(q,s){
        if(/[<>]\s+=|\/\s+\//.test(s))return false;
        return [q.answer,...q.also].some(a=>normalized(a)===normalized(s));
    }
    // Optional, plain-language notes for the concept in each specific lesson.
    const notes=[
        "The = sign stores the value on its right under the name on its left. print(...) shows a value on screen.",
        "range(3) gives 0, 1 and 2. That means three trips through the indented line. wood += 2 adds two to the running total. The last print is outside the loop.",
        "A comparison produces True or False. The left side of >= must be greater than or equal to the right side.",
        "Test the same rule with less, equal and more supply. A single = assigns a value. A comparison checks it.",
        "A list holds values in order. The first position is 0. len counts entries and sum adds their values.",
        "A built-in function is available without defining it. For example, sum([2, 5]) gives 7. Keep the order of subtraction in mind.",
        "Each pair is a road tile. A search visits the starting tile, then all tiles one step away, then all tiles two steps away. Seen tiles do not enter the queue again.",
        "Count the gaps between stops. Moving from stop A to B to C takes two steps. range(n) repeats the indented line n times.",
        "def creates a function. covered(7) sets steps to 7 inside that function. return sends the comparison result back.",
        "The condition is checked once for each home. In a sum, True adds 1 and False adds 0. In a list, if keeps only the matching homes.",
        "A dictionary connects each key to a value. stock['planks'] reads the count. max(0, missing) keeps the larger value, so the order cannot be negative.",
        "An accumulator starts at zero. Each pass adds the next amount. Iterating over a dictionary gives the keys, so use the current key to read its quantity.",
        "With and, both checks must pass. Try a full truck with no road, then an empty truck with a road.",
        "A function can take several inputs. Here the groups form a list and helpers is a separate number.",
        "// counts full groups and % gives the remainder. Eleven people at tables of four fill two tables with three people left."
    ];
    const lab=el("lab");
    const node=(tag,text,parent=lab)=>{
        const b=document.createElement(tag); b.textContent=text; parent.append(b); return b;
    };
    function button(label,run,primary=false,parent=lab){
        const b=node("button",label,parent);
        b.type="button";
        if(primary)b.className="sea-primary";
        b.onclick=()=>{if(b.isConnected)run();};
        return b;
    }
    function begin(title){
        el("city-menu").close();
        lab.replaceChildren();
        const header=node("header","");
        node("small",title,header);
        button("Close",()=>lab.close(),false,header);
        if(!lab.open) lab.showModal();
        lab.scrollTop=0;
    }
    function coach(message){
        const row=node("div","");
        row.className="leena-note";
        const img=node("img","",row);
        img.alt="";img.src="assets/leena.png";
        const text=node("div","",row);
        node("strong","Leena · Island guide",text);
        node("p",message,text);
    }
    function tour(page=0){
        const steps=[
            ["Welcome ashore!", "Hi, I’m Leena! Our island has one cottage and five people. My cousins are sailing over. Can you help us find them a home?", "Show me how"],
            ["Your first build", "We’ll use Python to count everyone. Then choose a gold plot beside the road. The island pays for this cottage.", "Show my route"],
            ["From cottage to bus stop", "Next, we’ll plan a school shelter with a Python loop. Finish both plans to earn Level 2. Tap my portrait for help.", "Count the neighbors"]
        ];
        const intro=state.done===0&&!state.step;
        begin("FIRST NEIGHBORHOOD");
        const [title,words,next]=intro?steps[page]:["Your next step",el("tracker-detail").textContent,el("tracker-action").textContent];
        node("h2",title);coach(words);
        if(!intro)node("p","Build adds space. Python lessons bring families to live here. Look in Build → Stored to put a building back for free.");
        button(next,()=>intro&&page<2?tour(page+1):open(),true);
        if(intro)button("Skip guide",()=>lab.close());
    }
    function housingGate(spec){
        return state?.guidedStart && !state.firstOrder && spec.toolId==="residential" &&
            spec.id!=="house_small" && spec.id!=="house_medium" && spec.unlockLevel<=2;
    }
    function orderTip(){
        const plank=Supply.availability("planks"),wood=Supply.availability("wood",2);
        if(!plank.available && plank.remaining && !wood.missing && !plank.site && BuildingShelf.count("shop_supplies"))return "Building Supplies is stored. Place it for free, then craft Planks.";
        if(plank.remaining && wood.missing && !wood.site && BuildingShelf.count("factory_small"))return "Your factory is stored. Place it for free, then make the Wood.";
        if(plank.available)return "The planks are in storage. Deliver one batch to finish the bus stop.";
        if(plank.ready)return "Collect the finished planks from Building Supplies.";
        if(plank.pending)return "The store is making planks. Collect the batch when it’s ready.";
        if(wood.available>=2)return "Both pieces of Wood are ready. Craft one batch of Planks at Building Supplies.";
        if(wood.ready)return "Collect your Wood from the factory. "+(wood.remaining?"Then start "+wood.remaining+" more Wood.":"We need two pieces in storage.");
        if(!wood.remaining)return "Both pieces are accounted for. Collect the Wood when it’s ready.";
        const metal=Supply.availability("metal");
        if(wood.sources.length && wood.sources.every(s=>!s.free) && (metal.pending||metal.ready))
            return "Metal makes Nails. Collect it "+(metal.ready?"now":"when ready")+", then start "+wood.remaining+" more Wood for the roof.";
        return "Make "+wood.remaining+" more Wood. "+(wood.pending?"One is underway.":wood.available?"One is in storage.":"Use both factory slots together.");
    }
    function needsOrder(){return state?.done===2&&!state.firstOrder;}
    // Households board the second ferry only when their school stop is finished.
    // Earlier islands already moved this group in when the workshop was approved.
    function ferryPlan(){
        const moves=[];
        let left=Math.max(0,targets[2]-stats().population);
        for(const home of CityRoads.get().homes){
            if(!left)break;
            if(!home.entrances.length)continue;
            const b=home.tile.building,n=Math.min(left,house(b)-occupied(b));
            if(n>0)moves.push({b,n,before:occupied(b)});
            left-=n;
        }
        return {moves,left};
    }
    function firstOrder(){
        begin("CH 1  /  First order");
        node("h2","Leena’s bus stop");
        const plank=Supply.availability("planks"),wood=Supply.availability("wood",2);
        coach(orderTip());
        for(const a of [plank,wood])node("p",Supply.meta(a.id).name+" · "+a.available+" stored · "+a.pending+" queued · "+a.ready+" ready");
        if(plank.available){
            const ferry=ferryPlan();
            if(ferry.left){
                node("p","The ferry needs "+ferry.left+" more places beside roads. Your Planks are safe. Restore a stored home, move an empty home beside a road or connect it.");
                const stored=CityCanvas.storedBuildings.find(h=>house(h));
                return button(stored?"Place a stored home":"Show homes",()=>{
                    lab.close();
                    if(stored)BuildingShelf.list(stored.variantId);
                    else CityCanvas.overview();
                },true);
            }
            node("p",ferry.moves.length?"Finish the roof with one batch. Ten neighbors can now move into the rooms you prepared.":"Use one stored Planks batch to unlock neighborhood projects.");
            return button("Deliver one Planks batch",()=>{
                if(!needsOrder()||Supply.stored("planks")<1)return open();
                const {moves,left}=ferryPlan();
                if(left)return firstOrder();
                const stock=CityEngine.getFinishedInventory();
                for(const {b,n,before} of moves)b.occupants=before+n;
                stock.planks--;state.firstOrder=true;
                CityQuestManager.state.claimedIds=advisory();track();
                if(!saveGameProgress()){
                    for(const {b,before} of moves)b.occupants=before;
                    stock.planks++;state.firstOrder=false;CityQuestManager.state.claimedIds=advisory();track();
                    return node("p","Save failed. Batch returned. Try again.");
                }
                lab.close();CityEngine.updateHUD(true);CityCanvas.render();
                CityCanvas.notifyUser("Leena · Our shelter is ready!",moves.length?"Ten neighbors moved in. Let’s check the power.":"Visit a cottage to plan a bench.","✓");
            },true);
        }
        const aim=plank.remaining && wood.missing?wood:plank;
        node("p","Two Wood in parallel (20s), then craft Planks (25s). Collect each stage. Use Back to return here.");
        button(!aim.site && BuildingShelf.count(Supply.facility(aim.id).id)?"Open stored buildings":(aim.ready?"Collect ":!aim.remaining?"Check queue · ":aim===wood?"Make "+aim.remaining+" ":"Craft ")+Supply.meta(aim.id).name,
            ()=>{lab.close();WorkshopView.source(aim.id,aim.qty,firstOrder);},true);
    }
    function track(){
        if(!active())return;
        const [ch,skill,action,story]=task();
        el("city-quest-card").style.display="none";
        el("tracker-title").textContent=chapters[ch-1];
        el("tracker-detail").textContent=story;
        el("guide-btn").hidden=state.done>=2 && !needsOrder();
        if(state.done===0)el("tracker-title").textContent="Leena · First home";
        if(state.done===1)el("tracker-title").textContent="Leena · School stop";
        if(state.step===3 && state.done<2)el("tracker-detail").textContent=state.done===0?
            "Choose a roadside plot. Your first cottage is funded.":"Approve the workshop plan to start the order. The island covers the cost.";
        if(needsOrder()){
            el("tracker-title").textContent="Leena · First order";
            el("tracker-detail").textContent=orderTip();
        }
        const label=needsOrder()?(Supply.stored("planks")?"Deliver the Planks":"Prepare the first order"):state.step===3?(state.done===0?"Place cottage":state.done===12?"Check shipment":"Review island plan"):action;
        for(const id of ["tracker-action","mission-now"]){
            const b=el(id);b.hidden=false;b.textContent=label;b.onclick=open;
        }
        el("mission-brief").textContent=needsOrder()?el("tracker-detail").textContent:skill+" · "+story;
        el("view-current").hidden=true;
        if(el("living-trade").open)LivingChapterView.renderTrade();
        el("workshop-practice").hidden=state.done<2;
        el("workshop-replay").textContent="Bungalow workshop";
        el("workshop-replay").hidden=state.done<2;
        el("power-workshop-replay").hidden=state.done<4;
        el("living-goals-btn").hidden=state.done<4;
        if(CityCanvas.grid?.length)CityLife.requestPins(state.done>=4?LivingChapters.requests():[]);
        el("living-trade-btn").hidden=state.done!==14;
        el("living-festival-btn").hidden=!LivingChapters.festivalEligible()||LivingChapters.festivalEarned();
    }
    function map(){
        begin("YOUR JOURNEY");
        for(const [i,title] of chapters.entries()){
            const d=node("details","");
            node("summary",(i+1)+" · "+title,d);
            d.open=i+1===(needsOrder()?1:task()[0]);
            tasks.forEach(([c,s,a],j)=>{if(i+1===c)node("p",(j<state.done?"✓ ":j===state.done&&!needsOrder()?"Next · ":"")+s+" · "+a,d);});
            if(i===0 && state.done>=2)node("p",needsOrder()?"Next · Deliver the shelter planks":"✓ Shelter delivered",d);
        }
        button(el("tracker-action").textContent,open,true);
    }
    function advisory(){
        const claimed=["road_planner","first_shift","plank_order","growing_neighborhood","python_apprentice","open_for_business",
            "powering_up","water_for_everyone","streets_in_motion","healthy_community","industrial_expansion"];
        const thresholds=[1,2,2,2,2,2,4,6,8,10,14];
        return claimed.filter((id,i)=>thresholds[i]<=state.done&&(!needsOrder()||i<2));
    }
    function skillLine(){
        if(needsOrder())return state.guidedStart?"2 skills applied · Deliver planks for Level 3":"2 skills applied · Deliver the shelter planks";
        return state.done+(state.done===1?" skill applied · ":" skills applied · ")+(state.done===14?"Island practice":task()[1]+" next");
    }
    function hintMarks(){
        if(!state||!CityCanvas.grid.length)return;
        const s=state.done,current=stats();
        if(s===0)CityLife.mark(plan()?.tiles||[]);
        else if(s>=2&&s<6)CityLife.mark(current.rates.filter(r=>r.stats[s<4?"powerDemand":"waterDemand"]>0)
            .map(r=>({x:r.x,y:r.y,lamp:s<4,covered:s<4&&current.powerCapacity>=current.powerDemand})));
        else if(s===8||s===9)CityLife.mark(CityRoads.get().homes.map(h=>({x:h.x,y:h.y,covered:CityRoads.get().cover.has(h.id)})));
        else CityLife.mark([]);
        CityCanvas.requestRender();
    }
    function open(){
        if(!state)return;
        el("city-menu").close();
        if(needsOrder())return firstOrder();
        if(state.step===3)return review();
        const [ch,skill,,story]=task();
        begin("CH "+ch+"  /  "+skill);
        if(!state.snap){state.snap=snapshot();saveGameProgress();}
        if([6,7].includes(state.done)&&!sites().some(s=>s.spec.id==="shop_supplies")){
            state.snap=null;
            node("p",BuildingShelf.count("shop_supplies")?"Put your stored Building Supplies shop beside a road so Milo can start his trip.":"Milo needs a connected supplies store as his starting point.");
            return button("Find Building Supplies",()=>{lab.close();WorkshopView.source("planks");});
        }
        const v=state.snap;
        if([6,7].includes(state.done)&&(!v.waves[1]||!v.distance)){
            state.snap=null;saveGameProgress();
            node("p","Connect Building Supplies to a home with a continuous road. Milo needs a route with at least one turn or step.");
            return button("Review roads",()=>{lab.close();CityCanvas.setTool("road");});
        }
        const q=exercise(state.done,state.step,v);
        hintMarks();
        const heading=node("h2",["Predict","Inspect","Modify"][state.step]+" · "+skill);
        if(state.done<2){
            const lessons=[
                ["A variable gives a value a name. Python reads these lines from top to bottom. print shows the result.",
                 "Now both numbers have quotes. Quoted values are text. Watch what + does this time.",
                 "Try a different ferry with three arrivals. This is practice. The real ferry still carries five."],
                ["One batch of Planks takes 2 Wood. Try two batches first. Each trip through the loop adds 2 to wood.",
                 "The real order is smaller. We only need one batch for the roof.",
                 "Practice only. Suppose we needed three batches. What would the loop print?"]
            ];
            coach(lessons[state.done][state.step]);
        }else node("p",story);
        const note=node("details","");note.className="python-note";
        node("summary","How this Python works",note);
        node("p",notes[state.done],note);
        node("pre",q.code);
        if(state.done===1) {
            const runs=[2,1,3][state.step];
            const trace=node("div","");trace.className="loop-trace";
            const log=node("span","Wood starts at 0",trace);
            let pass=0;
            const stepper=button("Step through loop",()=>{
                pass++;
                log.textContent="Pass "+pass+" of "+runs+" · "+(pass*2-2)+" + 2 = "+(pass*2)+" Wood";
                if(pass===runs){stepper.disabled=true;stepper.textContent="Loop complete";}
            },false,trace);
        }
        node("small","Guided Python · step "+(state.step+1)+" of 3");
        node("h3",q.prompt);
        const response=node("div","");
        const feedback=node("p","");
        feedback.setAttribute("role","status");
        const help=button("Hint",()=>feedback.textContent=q.why);
        const answer=value=>{
            if(!correct(q,value)){
                state.misses++;
                feedback.textContent=(state.done===0&&state.step===0&&value==="55"?'5 + 5 adds numbers. "5" + "5" joins strings into "55".':q.why)+
                    (state.misses>=2?" Worked example · "+(state.done===1?["0 → 2 → 4","0 → 2","0 → 2 → 4 → 6"][state.step]:examples[state.done])+" Try it now.":" Try again.");
                saveGameProgress();return;
            }
            const old={...state};
            Object.assign(state,{step:state.step+1,misses:0,draft:""});
            if(!saveGameProgress()){state=old;feedback.textContent="Could not save. Retry after checking storage.";return;}
            response.replaceChildren(); help.remove();
            feedback.textContent="Correct · "+q.why;
            if(old.done===1&&old.step===2)feedback.textContent+=" The practice used three batches. Our roof needs just one, so plan for 2 Wood.";
            if(!old.done&&!old.step)feedback.textContent+=" Five arrivals are ready to preview. Nobody moves until you confirm.";
            track();
            button(state.step===3?"Preview city change":state.step===1?"Inspect the result":"Try a changed example",open,true).focus();
        };
        if(q.choices){
            response.className="choices";
            for(const a of new Set(q.choices))button(String(a),()=>answer(String(a)),false,response);
        }else{
            const form=node("form","",response),input=node("input","",form);
            input.maxLength=100;input.autocomplete="off";input.spellcheck=false;
            input.placeholder=q.code.includes("__")?"Type only the missing code":q.code.includes("print(")?"Type the output without quotes":"Type the replacement operator";
            input.setAttribute("aria-label",q.prompt);input.value=state.draft;
            input.oninput=()=>{state.draft=input.value;saveGameProgress();};
            const submit=node("button","Check",form);submit.className="sea-primary";
            form.onsubmit=e=>{e.preventDefault();answer(input.value.trim());};
        }
        if(state.done>=2&&state.done<4)node("p","Lit homes show green. Amber means demand exceeds supply.");
        if(state.done===8||state.done===9)node("p","Covered homes are green. Amber homes need a shorter road to care.");
        if([6,7].includes(state.done)){
            let wave=0;
            const trace=node("p","Start at "+v.waves[0][0]);
            button("Trace next distance",()=>{
                wave=(wave+1)%v.waves.length;
                const points=v.waves[wave];
                trace.textContent="Distance "+wave+" · "+points.map(a=>"("+a+")").join(" ");
                CityLife.mark(points.map(([x,y])=>({x,y,newlyCovered:true})));CityCanvas.render();
            });
        }
        // On a short screen, focusing the answer skips the lesson and may open the keyboard.
        if(lab.scrollHeight>lab.clientHeight){
            heading.tabIndex=-1;
            heading.focus({preventScroll:true});
        }else response.querySelector("input,button").focus();
    }
    // Reserve connected plots without mutating tiles until the player confirms.
    function plan(){
        const i=state.done,s=stats();
        const tiles=[],moves=[];
        const existing=sites();
        const ids=[...(facilities[i]||[])].filter(id=>!existing.some(t=>t.spec.id===id));
        if(i>=6&&i<=12&&!existing.some(t=>t.spec.id==="shop_supplies"))ids.push("shop_supplies");
        if(i>=10&&i<=12&&!existing.some(t=>t.spec.id==="factory_small"))ids.push("factory_small");
        let arriving=i===14?0:Math.max(0,targets[i+1]-s.population),remaining=arriving;
        if(i)for(const h of CityRoads.get().homes){
            if(!h.entrances.length)continue;
            const b=h.tile.building,count=Math.min(remaining,house(b)-occupied(b));
            if(count>0){moves.push({x:h.x,y:h.y,id:b.id,count});remaining-=count;}
        }
        if(remaining)ids.unshift(i===0?"house_small":i<3?"house_townhouse":"house_apartment");
        const free=CityCanvas.grid.flat().filter(t=>t.type==="grass"&&!t.building&&CityCanvas.isBuildingRoadConnected(t.x,t.y))
            .sort((a,b)=>Math.hypot(a.x-11,a.y-12)-Math.hypot(b.x-11,b.y-12));
        // Leave an exit before the last road frontage is occupied.
        if(i===0&&free.length>1)free.push(...free.splice(0,plotIndex%free.length));
        const roads=[];
        if(free.length<=ids.length+2&&ids.length){
            const candidates=free.map(t=>({t,adjacent:[[1,0],[-1,0],[0,1],[0,-1]]
                .map(([dx,dy])=>CityCanvas.grid[t.y+dy]?.[t.x+dx])
                .filter(a=>a?.type==="grass"&&!a.building&&!free.includes(a))}))
                .sort((a,b)=>b.adjacent.length-a.adjacent.length);
            if(candidates[0]?.adjacent.length>=2){
                const {t,adjacent}=candidates[0];
                roads.push({x:t.x,y:t.y});
                free.splice(free.indexOf(t),1);
                free.push(...adjacent);
            }
        }
        for(const id of ids){
            const t=free.shift();if(!t)return null;
            const count=Math.min(beds[id]||0,remaining);
            remaining-=count;
            tiles.push({x:t.x,y:t.y,id,count});
        }
        return {tiles,roads,moves,arriving,route:i===7?network().path.map(p=>[p.x,p.y]):null,cost:roads.length*CityCanvas.ROAD_COST+tiles.reduce((n,t)=>n+CityCanvas.CATALOG[t.id].cost,0),people:s.population,
            power:s.powerCapacity-s.powerDemand,water:s.waterCapacity-s.waterDemand};
    }
    function freight(){
        const order=CityTrade.getOrder();
        if(!order)return button("Accept two Planks and one Nails",()=>{CityTrade.accept(true);review();},true);
        node("p",CityTrade.report().join(" · "));
        if(order.state==="accepted"){
            const a=CityTrade.productionAction();
            if(CityTrade.stock().some(t=>t.missing)||!Supply.availability("planks").site){
                if(a)button(a.label,()=>{lab.close();a.run();},true);
                return;
            }
            if(!CityTrade.plan()){
                node("p","Connect the store and a different customer with roads.");
                return button("Plan a road",()=>{lab.close();CityCanvas.setTool("road");});
            }
            button("Reserve and send",()=>{CityTrade.loadingCheck();if(CityTrade.reserve()){lab.close();CityTrade.launch();}else review();},true);
        }else if(order.state==="dispatched"){
            button("Resume delivery",()=>{lab.close();CityTrade.launch();},true);
            button("Cancel and release cargo",()=>{CityTrade.cancelShipment();review();});
        }else if(order.state==="arrived")button("Collect receipt",()=>{CityTrade.complete();review();},true);
    }
    function review(){
        begin("APPLY  /  "+task()[1]);
        if(state.done===12&&CityTrade.getOrder()?.state!=="complete")return freight();
        if(state.done===14){
            node("h2","Island practice complete");
            node("p","Your practice is simulated. No extra grant or arrivals.");
            return button("Another variation",()=>{state.reviews++;state.step=0;state.snap=null;saveGameProgress();open();},true);
        }
        proposal=plan();
        if(!proposal){
            node("p","No free roadside plot. Extend the road beside open grass. Use Python practice to fund a road or move an empty building for free.");
            return button("Plan a road",()=>{lab.close();CityCanvas.setTool("road");});
        }
        const {tiles,moves,people,arriving,cost,power,water}=proposal;
        const stored=tiles.find(t=>BuildingShelf.count(t.id) && t.id!=="house_small" && !beds[t.id]);
        if(stored){
            node("p","Your "+CityCanvas.CATALOG[stored.id].name+" is already stored. Place it beside a road for free, then reopen this plan.");
            return button("Open stored buildings",()=>{lab.close();BuildingShelf.list(stored.id);},true);
        }
        const reserve=state.done===1 && state.guidedStart;
        node("h2",reserve?"Prepare the school stop":people+" → "+(people+arriving)+" residents");
        node("p",reserve?"You worked out that one roof needs 2 Wood. Approve the workshop and reserve ten places. The families arrive after you deliver the Planks.":"Approval earned · "+arriving+" arrivals on confirmation.");
        if(!state.done){
            const row=node("div","");
            row.className="family-preview";
            const art=node("canvas","",row);art.width=100;art.height=78;
            CityCanvas.renderShopSpriteThumb(art,"house_small");
            node("span","Leena’s cousins · five places reserved",row);
            if(CityCanvas.grid.flat().filter(t=>t.type==="grass"&&!t.building&&CityCanvas.isBuildingRoadConnected(t.x,t.y)).length>1)
                button("Try another roadside plot",()=>{plotIndex++;review();});
        }
        for(const r of proposal.roads)node("p","Extend street at ("+r.x+", "+r.y+") · 10 coins included");
        for(const t of tiles)node("p",CityCanvas.CATALOG[t.id].name+" · ("+t.x+", "+t.y+")"+(t.count?" · "+t.count+(reserve?" places reserved":" moving in"):""));
        for(const t of moves)node("p",(reserve?"Reserve ":"Move ")+t.count+(reserve?" places at (":" into available rooms at (")+t.x+", "+t.y+").");
        node("p","The island covers construction ("+cost+" coins). You keep your savings and earn "+rules.grant+" coins.");
        if(state.snap.people!==people||state.snap.power-state.snap.need!==power||state.snap.capacity-state.snap.water.reduce((a,b)=>a+b,0)!==water)
            node("p","The island changed during practice. The lesson kept its original readings. This plan uses today’s values.");
        if(state.done>=2)node("p","Current balance · "+power+" MW · "+water+" kL");
        const delta=key=>tiles.reduce((n,t)=>n+(CityCanvas.CATALOG[t.id][key]?.[0]||0),0);
        const mw=power+delta("powerOutput")-delta("powerDemand");
        const kl=water+delta("waterOutput")-delta("waterDemand");
        if(state.done>=2)node("p","After approval · "+mw+" MW · "+kl+" kL"+(mw<0||kl<0?" · Shortage. Review City utilities before expanding.":" spare"));
        CityLife.mark([...tiles,...moves,...proposal.roads]);CityCanvas.render();
        if(state.done===7){
            const path=network().path;
            node("p","Live route · "+Math.max(0,path.length-1)+" road steps. Any equally short route works.");
            if(state.snap.distance!==path.length-1)node("p","The route changed since practice. Review the updated path before dispatch.");
            if(path.length<2)return node("p","Reconnect the store to a home before sending Milo.");
            CityLife.route(path);CityCanvas.render();
        }
        button(state.done===0?"Place cottage · welcome five":state.done===7?"Confirm route and send Milo":"Confirm island plan",apply,true);
        button("Inspect on map",()=>lab.close());
    }
    function apply(){
        if(busy||state.step!==3||!proposal)return;
        if(JSON.stringify(plan())!==JSON.stringify(proposal))return review();
        const path=state.done===7?network().path:null;
        if(path&&path.length<2)return review();
        if(state.done===12&&CityTrade.getOrder()?.state!=="complete")return review();
        busy=true;
        const old={...state},wallet=CityEngine.getCodeCoins(),claims=CityQuestManager.state.claimedIds;
        const undo=[];
        for(const {x,y} of proposal.roads){
            const t=CityCanvas.grid[y][x];
            undo.push(()=>t.type="grass");
            t.type="road";
        }
        const reserve=state.done===1 && state.guidedStart;
        for(const {x,y,id,count} of proposal.tiles){
            const tile=CityCanvas.grid[y][x],spec=CityCanvas.CATALOG[id];
            undo.push(()=>{tile.type="grass";tile.building=null;});
            tile.type=spec.toolId;
            tile.building={id:"lesson_"+state.done+"_"+x+"_"+y+"_"+Date.now(),x,y,variantId:id,type:id,toolId:spec.toolId,tier:1,level:1,
                rotation:0,origin:"player",occupants:reserve?0:count};
        }
        for(const {x,y,count} of reserve?[]:proposal.moves){
            const b=CityCanvas.grid[y][x].building,n=occupied(b);
            undo.push(()=>b.occupants=n);b.occupants=n+count;
        }
        CityRoads.invalidate();
        CityEngine.economy.codeCoins=wallet+rules.grant;
        state.funded=(state.funded||0)+proposal.cost;
        Object.assign(state,{done:state.done+1,step:0,snap:null,draft:"",misses:0});
        CityQuestManager.state.claimedIds=advisory();
        track();
        if(!saveGameProgress()){
            undo.forEach(f=>f());state=old;CityRoads.invalidate();
            CityQuestManager.state.claimedIds=claims;CityEngine.economy.codeCoins=wallet;
            busy=false;track();node("p","Save failed. Nothing spent. Check browser storage and retry.");return;
        }
        const firstTile=proposal.tiles[0];
        if(firstTile && CityLife.enabled()){
            CityCanvas.buildFlash={x:firstTile.x,y:firstTile.y,life:.55};
            CityCanvas.startAmbientLoop();
        }
        busy=false;proposal=null;lab.close();
        CityLife.mark([]);CityCanvas.groundKey=null;
        CityEngine.updateHUD(true);CityCanvas.render();
        if(path){
            const journey=network().path;
            CityLife.launch(journey,()=>CityCanvas.notifyUser("Milo arrived","The shortest route can have ties.","✓"),()=>{});
        }
        CityCanvas.notifyUser(tasks[old.done][1]+" learned · +"+rules.grant+" coins",task()[2],"✓");
        if(state.done===14)el("living-festival-btn").click();
    }
    function init(){
        if(!active())return;
        CityQuestManager.state.claimedIds=advisory();
        document.body.classList.add("learning");
        el("guide-btn").onclick=()=>tour();
        el("city-quest-pill-btn").onclick=open;
        el("chapter-map-btn").addEventListener("click",e=>{e.stopImmediatePropagation();map();},true);
        lab.onclose=()=>{if(!lab.open){CityLife.mark(state.step===3&&proposal?[...proposal.tiles,...proposal.moves]:state.done===0?(plan()?.tiles||[]):[]);if(!CityLife.inJourney()) CityLife.route([]);CityCanvas.requestRender();}};
        track();
        if(!state.done)hintMarks();
    }
    return {active,level,tour,housingGate,orderTip,needsOrder,skillLine,data:()=>state,valid,restore,legacyPopulation,legacyGoal,postcard,occupied,house,init,track,open,rules,
        income:()=>{const n=Math.min(rules.installment,rules.passive-state.passive);state.passive+=n;return n;},
        info:()=>({level:level(),label:"Learning island",title:"Island "+level(),totalXp:state.done,nextLevelXp:14})};
})();
