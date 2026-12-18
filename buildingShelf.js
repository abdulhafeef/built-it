// A stored building keeps its identity. Only the map contributes to services and production.
const BuildingShelf=(()=>{
    const el=id=>document.getElementById(id);
    const city=()=>window.CityCanvas;
    const spec=b=>city().CATALOG[b.variantId||b.type];
    const items=()=>city().storedBuildings;
    const count=(id,owned=false)=>items().filter(b=>b.variantId===id&&(!owned||city().isPlayerPlacedBuilding(b))).length;
    const removable=new Set(["nature_tree","decor_fir","decor_wildflowers","decor_garden_beds","festival_banner"]);
    const scenery=b=>removable.has(b.variantId) && !b.project && !b.projectPinned;
    const key=b=>b.variantId || b.type;
    function valid(map){
        if(!map || map.storedBuildings===undefined)return true;
        const entries=map.storedBuildings;
        if(!Array.isArray(entries)||entries.length>4096||!Array.isArray(map.grid))return false;
        const ids=new Set(map.grid.flat().map(t=>t.building?.id));
        for(const b of entries){
            if(!b || typeof b.variantId!=="string" || !Object.hasOwn(city().CATALOG,b.variantId) || typeof b.id!=="string" ||
                !/^[-a-z0-9_:]+$/i.test(b.id) || ids.has(b.id) || !Number.isInteger(b.tier) ||
                b.tier<1 || b.tier>3 || (b.occupants??0)!==0 || (b.rotation!=null&&(!Number.isInteger(b.rotation)||b.rotation<0||b.rotation>3)) ||
                (b.project && Projects.design(b)?.id!==b.project))return false;
            ids.add(b.id);
        }
        return true;
    }
    function sync(){
        const b=el("stored-btn");
        b.textContent="Stored · "+items().length;
        b.onclick=()=>list();
    }
    function append(root,tag,text,cls){
        const n=document.createElement(tag);
        n.textContent=text;
        if(cls)n.className=cls;
        root.append(n);
        return n;
    }
    function action(root,title,run,cls){
        const b=append(root,"button",title,cls);
        b.type="button";
        b.onclick=()=>{if(b.isConnected && b.closest("dialog")?.open)run();};
        return b;
    }
    function panel(title){
        const dialog=el("shelf");
        dialog.replaceChildren();
        const top=append(dialog,"header","");
        append(top,"h2",title);
        action(top,"Close",()=>dialog.close());
        if(!dialog.open)dialog.showModal();
        dialog.scrollTop=0;
        return dialog;
    }
    function card(root,b){
        const row=append(root,"div","","shelf-row");
        const image=append(row,"canvas","");
        image.width=66;image.height=76;
        city().renderShopSpriteThumb(image,key(b),b);
        const info=append(row,"div","");
        append(info,"strong",spec(b).name);
        append(info,"p","Tier "+b.tier+(b.project?" · "+Projects.design(b).title:""));
        return row;
    }
    function list(preferred){
        const dialog=panel("Stored buildings");
        append(dialog,"p",items().length?"Choose a building, then choose an empty plot. Placement is free.":"Nothing stored yet. Select a building on the map and choose Store. Its upgrades stay with it.");
        const sorted=items().slice().sort((a,b)=>Number(b.variantId===preferred)-Number(a.variantId===preferred));
        for(const b of sorted){
            const row=card(dialog,b);
            action(row,"Place free",()=>{
                if(!items().includes(b))return list();
                dialog.close();
                const c=city();
                c.closeShop();c.dismissInspector();c.setTool("select");
                c.movingBuilding={building:b,stored:true,fromX:-1,fromY:-1};
                c.selectedTool="move";
                c.updateToolbarActiveState();c.updateDockSubbar();c.render();
            },"sea-primary");
        }
    }
    function review(t){
        const b=t.building;
        if(!b)return {blocked:"This plot has changed."};
        if(CityEngine.getQueueForBuilding(b.id).length)return {blocked:"Finish and collect all batches first. Your materials and jobs are safe."};
        const job=CityTrade.getOrder();
        if(job && !["complete","arrived"].includes(job.state) && [job.origin,job.destination].includes(b.id))
            return {blocked:"This building is part of a delivery. Finish the delivery first."};
        if(CityLife.inJourney())return {blocked:"Wait for the current trip to finish."};
        if(items().length>=4096)return {blocked:"Place a stored building to make space."};
        const moves=[];
        let left=Island.active()?Island.occupied(b):0;
        if(left){
            for(const home of CityRoads.get().homes){
                if(home.tile===t||!home.entrances.length)continue;
                const dest=home.tile.building;
                const n=Math.min(left,Island.house(dest)-Island.occupied(dest));
                if(n>0)moves.push({dest,n,prior:dest.occupants});
                left-=n;
                if(!left)break;
            }
            if(left)return {blocked:"We need room for "+left+" more residents in other homes beside roads. Add housing or use Move to keep this family together."};
        }
        return {moves};
    }
    function change(t,b,placing,moves=[]){
        const c=city(), original=items(), before={...t};
        if(placing){
            if(!original.includes(b)||t.building||t.type!=="grass"||c.grid.flat().some(a=>a.building?.id===b.id))return false;
            c.storedBuildings=original.filter(item=>item!==b);
            t.type=spec(b).toolId;
            t.building={...b,x:t.x,y:t.y,name:spec(b).name,type:b.variantId,toolId:t.type};
        }else{
            if(t.building!==b||original.some(item=>item.id===b.id))return false;
            for(const {dest,n} of moves)dest.occupants=Island.occupied(dest)+n;
            c.storedBuildings=[...original,{...b,variantId:key(b),tier:b.tier||1,occupants:0}];
            t.type="grass";t.building=null;
            delete t.decorVariant;
        }
        CityRoads.invalidate();
        if(!window.saveGameProgress()){
            c.storedBuildings=original;
            Object.assign(t,before);
            for(const {dest,prior} of moves){
                if(prior===undefined)delete dest.occupants;
                else dest.occupants=prior;
            }
            CityRoads.invalidate();
            return false;
        }
        c.groundKey=null;
        c.dismissInspector();
        c.setTool("select");
        c.updateDockSubbar();
        CityEngine.onCanvasChanged();
        if(Island.active())Island.track();
        sync();
        c.render();
        c.notifyUser(spec(b).name,placing?"Back on your island · no charge":"Stored safely · Build → Stored","✓");
        return true;
    }
    function store(t){
        const check=review(t);
        return !check.blocked && change(t,t.building,false,check.moves);
    }
    function ask(t){
        const b=t.building;
        if(!b)return;
        const dialog=panel("Store this building?");
        card(dialog,b);
        const {blocked,moves}=review(t);
        if(blocked){
            append(dialog,"p",blocked);
            action(dialog,"Back to building",()=>dialog.close(),"sea-primary");
            return;
        }
        append(dialog,"p","This plot becomes grass. The building stops providing services and output. Keep its upgrades and place it again free from Build → Stored.");
        if(moves.length)append(dialog,"p","Move "+Island.occupied(b)+" residents into spare rooms beside roads. Everyone stays on the island.");
        if(!Island.active() && spec(b).toolId==="residential") append(dialog,"p","Classic city rules apply. This home’s population returns when you place it again.");
        if(spec(b).toolId==="services")append(dialog,"p","Check utilities after storing. Removing capacity can cause a shortage.");
        action(dialog,"Store building",()=>{
            if(t.building!==b || city().grid[t.y]?.[t.x]!==t)return dialog.close();
            if(store(t))dialog.close();
            else append(dialog,"p","Could not store this building. Check the save status. Nothing moved.");
        },"sea-primary");
        action(dialog,"Keep on map",()=>dialog.close());
    }
    function restore(t,b){
        if(!t||t.type!=="grass"||t.building)return city().notifyUser("Choose open grass","Your building is still stored.","!");
        if(!change(t,b,true))city().notifyUser("Could not save","Building is still in storage. Check storage or another tab.","!");
        else city().showInspector(t.building,t.x,t.y);
    }
    return {count,valid,scenery,list,sync,ask,store,restore};
})();
