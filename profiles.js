// A profile owns one complete game record. Never write to the original unscoped city.
const Profiles = (() => {
    const el=id=>document.getElementById(id), key="BUILD_IT_SAVE", prefix="BUILD_IT.slot.";
    const fixture=window.legacyFixture===true && location.href==="about:srcdoc";
    const memory=new Map();
    let slot, name, expected, guest=false, boot, failed=false, started=false;
    const label=s=>el("port-error").textContent=s;
    function status(s,bad=false){
        const b=el("save-indicator");
        b.textContent=s;
        b.classList.toggle("unsafe",bad);
        b.hidden=false;
    }
    function parse(raw){
        if(!raw || raw.length>4000000) throw Error("Missing or oversized save.");
        const data=JSON.parse(raw,(k,v)=>{
            if(["__proto__","prototype","constructor"].includes(k) || /[<>]/.test(k) ||
                (typeof v==="number" && (!Number.isFinite(v)||Math.abs(v)>Number.MAX_SAFE_INTEGER)) ||
                (typeof v==="string" && v.length>5000)) throw Error("Invalid save value.");
            return v;
        });
        return data;
    }
    function validate(s,importing=false){
        const valid=n=>Number.isSafeInteger(n)&&n>=0;
        if(!s || s.version!==1 || !valid(s.codeCoins)||!valid(s.goods)||!valid(s.totalXp)||
            !Array.isArray(s.completedLevels)||s.completedLevels.some(x=>typeof x!=="boolean")) throw Error("Unsupported save format.");
        const grid=s.cityCanvasState?.grid;
        if(grid && (!Array.isArray(grid)||grid.length>64||grid.length<1||grid.some(row=>!Array.isArray(row)||row.length!==grid.length||
            row.some(t=>!t||typeof t.type!=="string"||t.building && (typeof t.building!=="object"||
                t.building.occupants!=null && (!valid(t.building.occupants)||t.building.occupants>16)))))) throw Error("Invalid map data.");
        if(!BuildingShelf.valid(s.cityCanvasState)) throw Error("Invalid or duplicate stored building.");
        if(s.island && (!grid || !Island.valid(s.island))) throw Error("Invalid island progress.");
        if(importing){
            const map=s.cityCanvasState;
            const record=v=>v&&typeof v==="object"&&!Array.isArray(v);
            if(!record(s.cityState)||!record(s.cityQuestState)||!valid(s.timestamp)||!Array.isArray(s.cityQuestState.claimedIds)||
                !grid||map.gridSize!==grid.length||!record(map.camera)||!Number.isFinite(map.camera.x)||!Number.isFinite(map.camera.y)||
                !(map.camera.zoom>0&&map.camera.zoom<=4)||!Number.isFinite(map.camera.zoom)) throw Error("Incomplete backup.");
            const ids=new Set();
            for(const [y,row] of grid.entries())for(const [x,t] of row.entries()){
                if(t.x!==x||t.y!==y||!["road","water","grass","beach","tree","parks","residential","commerce","industry","education","services","community"].includes(t.type))
                    throw Error("Invalid tile.");
                const b=t.building;
                if(!b)continue;
                if(!Object.hasOwn(CityCanvas.CATALOG,b.variantId)||typeof b.id!=="string"||!/^[-a-z0-9_:]+$/i.test(b.id)||ids.has(b.id)||
                    !valid(b.tier)||b.tier<1||b.tier>3||b.occupants>Island.house(b))throw Error("Invalid building.");
                ids.add(b.id);
            }
            if(s.island){
                const pop=grid.flat().reduce((sum,t)=>sum+Island.occupied(t.building),0);
                if(pop!==Island.rules.populationTarget(s.island) || (s.island.step && !s.island.snap) ||
                    (s.island.done>2 && !s.island.firstOrder))throw Error("Inconsistent learning record.");
            }
            if(s.cityTrade?.order){
                const o=CityTrade.validate(s.cityTrade).order;
                if(!o||o.items.length!==s.cityTrade.order.items.length)throw Error("Invalid shipment.");
            }
            const check=(o,depth=0)=>{
                if(depth>32) throw Error("Invalid nesting.");
                if(typeof o==="string" && /[<>]/.test(o)) throw Error("Unsafe text in backup.");
                if(o && typeof o==="object") Object.values(o).forEach(v=>check(v,depth+1));
            };
            // The learner draft is rendered only as an input value.
            const draft=s.island?.draft;
            if(s.island) s.island.draft="";
            check(s);
            if(s.island) s.island.draft=draft;
            for(const stock of [s.cityState?.rawInventory,s.cityState?.finishedInventory]){
                if(!record(stock)||Object.values(stock).some(n=>!valid(n))) throw Error("Invalid inventory.");
            }
            for(const queue of Object.values(s.cityState?.productionQueues||{})){
                if(!Array.isArray(queue)||queue.length>100||queue.some(job=>!job||!valid(job.endTimestamp)||
                    !valid(job.qty)||job.qty<1||job.qty>100||!(Object.hasOwn(RAW_MATERIALS,job.itemId)||Object.hasOwn(COMMERCIAL_RECIPES,job.itemId)))) throw Error("Invalid queue.");
            }
        }
        return s;
    }
    function read(k){
        if(fixture) return localStorage.getItem(k);
        if(!started || guest) return memory.get(k)??null;
        return k===key ? expected : localStorage.getItem(slot+"."+k);
    }
    function write(k,v){
        if(fixture) return localStorage.setItem(k,v);
        if(!started || guest) {
            memory.set(k,v);
            if(started) status("Guest · temporary");
            return;
        }
        try{
            if(localStorage.getItem(slot)!==expected) throw Error("Another tab saved this island");
            if(k!==key) return localStorage.setItem(slot+"."+k,v);
            validate(parse(v));
            localStorage.setItem(slot+".good",expected||v);
            localStorage.setItem(slot,v);
            expected=v;
            failed=false;
            status("Saved · "+name);
        }catch(e){
            failed=true;
            status("Unsaved · "+(e.message.includes("Another")?"tab conflict":"retry"),true);
            throw e;
        }
    }
    function remove(k){
        if(fixture) return localStorage.removeItem(k);
        if(guest) memory.delete(k);
        else if(slot && k!==key) localStorage.removeItem(slot+"."+k);
    }
    function add(n,s){
        const id=prefix+crypto.getRandomValues(new Uint32Array(3)).join("-");
        localStorage.setItem(id+".name",n);
        if(s){
            const raw=JSON.stringify(s);
            localStorage.setItem(id+".good",raw);
            localStorage.setItem(id,raw);
        }
        return id;
    }
    const player=id=>id===key?"Original city":localStorage.getItem(id+".name")||"Island";
    function refresh(){
        const id=el("profiles").value;
        const fresh=!id;
        el("mayor-name").hidden=!fresh;
        el("sail").textContent=fresh?"Start your island":"Continue";
        el("sail").disabled=false;
        el("export-slot").disabled=fresh;
        el("recover-slot").disabled=fresh||!localStorage.getItem(id+".good");
        if(fresh){
            el("preview").textContent="Count five arrivals with Python and build their first home.";
            return;
        }
        try{
            const s=validate(parse(localStorage.getItem(id)));
            const stamp=new Date(s.timestamp).toLocaleString();
            el("preview").textContent=(s.island?"Learning island":"Classic city · original rules")+" · "+
                (s.profilePreview?.population ?? Island.legacyPopulation(s))+" residents · "+
                (s.profilePreview?.goal||Island.legacyGoal(s))+" · Saved on this browser "+stamp;
        }catch{
            el("preview").textContent="Unreadable save. Recover a previous copy or import a backup.";
            el("sail").disabled=true;
        }
    }
    function list(selected){
        const entries=el("profiles");
        entries.replaceChildren(new Option("New island",""));
        try{
            if(localStorage.getItem(key)) entries.add(new Option("Original city · classic",key));
            for(const id of Object.keys(localStorage).filter(k=>/^BUILD_IT\.slot\.[\d-]+$/.test(k)))
                entries.add(new Option(player(id),id));
            entries.value=selected||localStorage.getItem("BUILD_IT.last")||entries.options[1]?.value||"";
            if(entries.selectedIndex<0) entries.selectedIndex=0;
        }catch{label("Storage unavailable. Choose Guest to play temporarily.");}
        refresh();
    }
    function begin(temp=false,practice=false){
        if(started) return;
        try{
            const id=temp?"":el("profiles").value;
            guest=temp;
            name=temp?"Guest":id?player(id):el("mayor-name").value.trim()||"Coral Bay";
            const raw=id?localStorage.getItem(id):null;
            const s=id?validate(parse(raw)):null;
            if(!temp){
                if(id===key){
                    if(!localStorage.getItem(key+".original")) localStorage.setItem(key+".original",raw);
                    name="Classic island";
                }
                slot=id && id!==key?id:add(name,s);
                // Only the continuing classic player inherits auxiliary records from the old browser.
                if(id===key)for(const aux of ["built_it_daily_streak","built_it_unlocked_achievements","built_it_unlocked_rewards","built_it_achievement_version"]){
                    const prior=localStorage.getItem(aux);
                    if(prior!==null)localStorage.setItem(slot+"."+aux,prior);
                }
                expected=localStorage.getItem(slot);
                localStorage.setItem("BUILD_IT.last",slot);
            }
            Island.restore(s);
            started=true;
            el("harbor").close();
            boot();
            if(!s) CityEngine.rawInventory=Object.fromEntries(Object.keys(RAW_MATERIALS).map(k=>[k,0]));
            if(el("still").checked) CityLife.setMode("off");
            if(!failed)status(temp?"Guest · temporary":"Saved · "+name);
            if(Island.active()){
                const box=document.querySelector(".settings-danger-box");
                box.querySelector("summary").textContent="Local players and backups";
                box.querySelector("p").textContent="Choose another player, create a new island or export a copy without losing this city.";
                el("new-game-confirm-btn").textContent="Return to title";
            }
            if(!s||el("still").checked) saveGameProgress();
            if(practice) el("nav-python").click();
            else if(!s && Island.active()) Island.tour();
            else el("tracker-action").focus({preventScroll:true});
        }catch(e){label("Could not open island. "+e.message);if(started)status("Open failed · reload",true);}
    }
    function start(init){
        boot=init;
        if(fixture) return init();
        const title=el("harbor");
        title.addEventListener("cancel",e=>e.preventDefault());
        list();
        el("profiles").onchange=refresh;
        el("sail").onclick=()=>begin();
        el("guest").onclick=()=>begin(true);
        el("drill").onclick=()=>begin(true,true);
        el("save-indicator").onclick=()=>{
            if(!saveGameProgress()) return alert("Could not save. Keep this tab open and check storage or other tabs.");
            if(confirm(guest?"Leave temporary guest island?":"Return to island selection and backups?")) location.reload();
        };
        el("export-slot").onclick=()=>{
            const a=document.createElement("a");
            const data=validate(parse(localStorage.getItem(el("profiles").value)));
            a.href=URL.createObjectURL(new Blob([JSON.stringify({format:"build-it-1",data})],{type:"application/json"}));
            a.download="build-it-"+Date.now()+".json";
            a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000);
        };
        el("recover-slot").onclick=()=>{
            try{list(add("Recovered island",validate(parse(localStorage.getItem(el("profiles").value+".good")))));}
            catch{label("Recovery failed. The original slot is unchanged.");}
        };
        el("import-slot").onchange=async e=>{
            try{
                const f=e.target.files[0];
                if(!f || f.size>4000000) throw Error();
                const d=parse(await f.text());
                if(d.format!=="build-it-1") throw Error();
                list(add("Imported island",validate(d.data,true)));
                label("Imported into a separate slot.");
            }catch{label("Import failed. Check file format and available storage.");}
            e.target.value="";
        };
        addEventListener("storage",e=>{
            if(started && !guest && e.key===slot && e.newValue!==expected) status("Changed in another tab",true);
        });
        const skip=()=>title.classList.add("intro-skip");
        title.addEventListener("pointerdown",skip,{once:true});
        title.addEventListener("keydown",skip,{once:true});
        title.showModal();
        Island.postcard(el("postcard"));
        el("sail").focus();
    }
    return {start,read,write,remove,validate,temporary:()=>guest,failed:()=>failed,preview:()=>({population:window.CityCanvas?.grid?.length?CityCanvas.getCityStats().population:0,
        goal:el("tracker-action").textContent}),fixture};
})();
