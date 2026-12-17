// One record for the guided island. Classic cities retain their original quest chain.
const Island=(()=>{
    const el=id=>document.getElementById(id);
    const chapters=["First Neighborhood","Powering Up",...LIVING_CHAPTERS.map(c=>c.title)];
    const tasks=[
        [1,"Variables","Welcome five neighbors","Leena · Five of us live here. Can my five cousins join us?"],
        [1,"Loops","Plan the first order","Leena · We need planks for the school stop. How much wood should we cut?"],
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
    const rules={reserve:15,grant:35,passive:30,installment:2,targets,beds};
    let state=null, proposal, busy=false;
    const active=()=>Boolean(state);
    const level=()=>state?state.done+1:1;
    const task=()=>tasks[state.done];
    const stats=()=>CityCanvas.getCityStats();
    const sites=()=>[...CityRoads.get().sites.values()];
    const house=b=>beds[b?.variantId]||0;
    const occupied=b=>Math.min(house(b),b?.occupants??(b?.id==="house_starter_1"?5:0));
    const valid=s=>Number.isInteger(s?.done)&&s.done>=0&&s.done<=14&&Number.isInteger(s.step)&&s.step>=0&&s.step<=3&&
        Number.isInteger(s.passive)&&s.passive>=0&&s.passive<=rules.passive&&typeof s.draft==="string"&&s.draft.length<=100&&
        Number.isInteger(s.reviews)&&s.reviews>=0&&Number.isInteger(s.misses)&&s.misses>=0&&
        (!s.snap||["people","power","capacity","need","distance","wood","planks","nails","review"].every(k=>Number.isSafeInteger(s.snap[k])&&s.snap[k]>=0)
            &&Array.isArray(s.snap.water)&&s.snap.water.length<=576&&s.snap.water.every(n=>Number.isInteger(n)&&n>=0)
            &&Array.isArray(s.snap.waves)&&s.snap.waves.every(w=>Array.isArray(w)&&w.every(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(n=>Number.isInteger(n)&&n>=0&&n<64))));
    function restore(save){
        state=save?save.island||null:{done:0,step:0,draft:"",misses:0,reviews:0,passive:0,snap:null};
        if(!state)return;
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
        for(const [x,y,n] of [[0,-105,6],[-150,0,3],[155,0,3],[0,105,3]]) c.drawImage(cityHome(n),x-97,y-(n===6?194:137),194,n===6?234:177);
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
            out("print(list(range(3)))","[0, 1, 2]","range starts at zero and stops before three."),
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
    function correct(q,s){return [q.answer,...q.also].some(a=>normalized(a)===normalized(s));}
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
    function needsOrder(){return state?.done===2&&!state.firstOrder;}
    function firstOrder(){
        begin("CH 1  /  First order");
        node("h2","Leena’s bus stop");
        const plank=Supply.availability("planks"),wood=Supply.availability("wood",2);
        node("p","Leena · One batch of Planks will finish our shelter. The bench can come later.");
        for(const a of [plank,wood])node("p",Supply.meta(a.id).name+" · "+a.available+" stored · "+a.pending+" queued · "+a.ready+" ready");
        if(plank.available){
            node("p","Use one stored Planks batch. This unlocks neighborhood projects.");
            return button("Deliver one Planks batch",()=>{
                if(!needsOrder()||Supply.stored("planks")<1)return open();
                const stock=CityEngine.getFinishedInventory();
                stock.planks--;state.firstOrder=true;
                CityQuestManager.state.claimedIds=advisory();track();
                if(!saveGameProgress()){
                    stock.planks++;state.firstOrder=false;CityQuestManager.state.claimedIds=advisory();track();
                    return node("p","Save failed. Batch returned. Try again.");
                }
                lab.close();CityEngine.updateHUD(true);
                CityCanvas.notifyUser("Leena · Our shelter is ready!","Visit a cottage to plan a bench.","✓");
            },true);
        }
        const aim=plank.remaining && wood.missing?wood:plank;
        node("p","Two Wood in parallel (20s), then craft Planks (25s). Collect each stage. Use Back to return here.");
        button((aim.ready?"Collect ":!aim.remaining?"Check queue · ":aim===wood?"Make "+aim.remaining+" ":"Craft ")+Supply.meta(aim.id).name,
            ()=>{lab.close();WorkshopView.source(aim.id,aim.qty,firstOrder);},true);
    }
    function track(){
        if(!active())return;
        const [ch,skill,action,story]=task();
        el("city-quest-card").style.display="none";
        el("tracker-title").textContent=chapters[ch-1];
        el("tracker-detail").textContent=story;
        if(needsOrder()){
            el("tracker-title").textContent="First order";
            el("tracker-detail").textContent="Leena · Can we finish our bus shelter with one batch of Planks?";
        }
        const label=needsOrder()?"Prepare the first order":state.step===3?(state.done===0?"Place cottage":state.done===12?"Check shipment":"Review island plan"):action;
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
            d.open=i+1===task()[0];
            tasks.forEach(([c,s,a],j)=>{if(i+1===c)node("p",(j<state.done?"✓ ":j===state.done?"Next · ":"")+s+" · "+a,d);});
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
        return state.done+" skills applied · "+(state.done===14?"Island practice":task()[1]+" next");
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
            node("p","Milo needs a connected supplies store as his starting point.");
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
        node("h2",["Predict","Inspect","Modify"][state.step]+" · "+skill);
        node("p",story);
        node("pre",q.code);
        node("small","Guided Python · "+(state.step?"Simulation · ":"")+"step "+(state.step+1)+" of 3");
        node("h3",q.prompt);
        const response=node("div","");
        const feedback=node("p","");
        feedback.setAttribute("role","status");
        const help=button("Hint",()=>feedback.textContent=q.why);
        const answer=value=>{
            if(!correct(q,value)){
                state.misses++;
                feedback.textContent=(state.done===0&&state.step===0&&value==="55"?'5 + 5 adds numbers. "5" + "5" joins strings into "55".':q.why)+
                    (state.misses>=2?" Worked example · "+examples[state.done]+" Try it now.":" Try again.");
                saveGameProgress();return;
            }
            const old={...state};
            Object.assign(state,{step:state.step+1,misses:0,draft:""});
            if(!saveGameProgress()){state=old;feedback.textContent="Could not save. Retry after checking storage.";return;}
            response.replaceChildren(); help.remove();
            feedback.textContent="Correct · "+q.why;
            if(!old.done&&!old.step)feedback.textContent+=" Five arrivals are ready to preview. Nobody moves until you confirm.";
            track();
            button(state.step===3?"Preview city change":state.step===1?"Inspect the result":"Try a changed example",open,true).focus();
        };
        if(q.choices){
            response.className="choices";
            for(const a of new Set(q.choices))button(String(a),()=>answer(String(a)),false,response);
            response.querySelector("button").focus();
        }else{
            const form=node("form","",response),input=node("input","",form);
            input.maxLength=100;input.autocomplete="off";input.spellcheck=false;
            input.placeholder="Output or expression only";
            input.setAttribute("aria-label",q.prompt);input.value=state.draft;
            input.oninput=()=>{state.draft=input.value;saveGameProgress();};
            const submit=node("button","Check",form);submit.className="sea-primary";
            form.onsubmit=e=>{e.preventDefault();answer(input.value.trim());}; input.focus();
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
        node("h2",people+" → "+(people+arriving)+" residents");
        node("p","Approval earned · "+arriving+" arrivals on confirmation.");
        if(!state.done){
            const row=node("div","");
            row.className="family-preview";
            const art=node("canvas","",row);art.width=100;art.height=78;
            CityCanvas.renderShopSpriteThumb(art,"house_small");
            node("span","Leena’s cousins · five places reserved",row);
        }
        for(const r of proposal.roads)node("p","Extend street at ("+r.x+", "+r.y+") · 10 coins included");
        for(const t of tiles)node("p",CityCanvas.CATALOG[t.id].name+" · ("+t.x+", "+t.y+")"+(t.count?" · "+t.count+" moving in":""));
        for(const t of moves)node("p","Move "+t.count+" into available rooms at ("+t.x+", "+t.y+").");
        node("p","Project funding "+cost+" · construction −"+cost+" · learning grant +"+rules.grant+" coins");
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
        for(const {x,y,id,count} of proposal.tiles){
            const tile=CityCanvas.grid[y][x],spec=CityCanvas.CATALOG[id];
            undo.push(()=>{tile.type="grass";tile.building=null;});
            tile.type=spec.toolId;
            tile.building={id:"lesson_"+level()+"_"+x+"_"+y,x,y,variantId:id,type:id,toolId:spec.toolId,tier:1,level:1,
                rotation:0,origin:"player",occupants:count};
        }
        for(const {x,y,count} of proposal.moves){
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
    function relocate(t){
        const n=occupied(t.building);
        if(!n)return true;
        const others=CityRoads.get().homes.filter(h=>h.tile!==t&&h.entrances.length).map(h=>h.tile.building);
        if(others.reduce((sum,b)=>sum+house(b)-occupied(b),0)<n){
            alert("Build room for "+n+" residents beside a road before removing this home.");return false;
        }
        if(!confirm("Relocate "+n+" residents into other connected homes and remove this building?"))return false;
        let left=n;
        for(const b of others){
            const count=Math.min(left,house(b)-occupied(b));
            b.occupants=occupied(b)+count;left-=count;
        }
        return true;
    }
    function init(){
        if(!active())return;
        CityQuestManager.state.claimedIds=advisory();
        document.body.classList.add("learning");
        el("city-quest-pill-btn").onclick=open;
        el("chapter-map-btn").addEventListener("click",e=>{e.stopImmediatePropagation();map();},true);
        lab.onclose=()=>{if(!lab.open){CityLife.mark(state.step===3&&proposal?[...proposal.tiles,...proposal.moves]:state.done===0?(plan()?.tiles||[]):[]);if(!CityLife.inJourney()) CityLife.route([]);CityCanvas.requestRender();}};
        track();
        if(!state.done)hintMarks();
    }
    return {active,level,needsOrder,skillLine,data:()=>state,valid,restore,legacyPopulation,legacyGoal,postcard,occupied,house,relocate,init,track,open,rules,
        income:()=>{const n=Math.min(rules.installment,rules.passive-state.passive);state.passive+=n;return n;},
        info:()=>({level:level(),label:"Island "+level(),title:"Island "+level(),totalXp:state.done,nextLevelXp:14})};
})();
