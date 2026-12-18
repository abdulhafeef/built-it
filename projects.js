// Project flags travel with the building record, never with its coordinates.
const Projects = (() => {
    const designs = [
        {id:"bench",title:"Porch bench",sites:["house_small","house_medium"],items:{planks:1,nails:1},goods:5,
            request:"Leena · We wait outside for the school run. Could we put a bench by the front door?",
            thanks:"Leena · Now Dad can sit with us until the bus comes. He’s saved you a seat."},
        {id:"path",title:"Brick entrance path",sites:["house_townhouse","house_apartment"],items:{bricks:1},goods:5,
            request:"Jonah · Every parcel I bring upstairs leaves a trail of muddy footprints. Could we pave the entrance?",
            thanks:"Jonah · Three deliveries this morning and the stairs are still spotless!"},
        {id:"court",title:"Planted courtyard",sites:["decor_garden_beds"],items:{tree_saplings:1},goods:5,
            request:"Amara · The reading club meets here after lunch. Could we plant a shady corner?",
            thanks:"Amara · We read the first chapter under the new trees today. Thank you."}
    ];
    const {sheet,line,node,button,source,close} = WorkshopView;
    const {stored,meta} = Supply;
    const unlocked = () => CityQuestManager.state.claimedIds.includes("plank_order");
    const design = b => designs.find(d=>d.sites.includes(b?.variantId));
    const forItem = id => designs.find(d=>d.items[id]);
    const tiles = () => CityCanvas.grid.flat().filter(t=>design(t.building) && t.building.id);
    const pinned = () => tiles().find(t=>t.building.projectPinned && !t.building.project);
    const label = t => CityCanvas.CATALOG[t.building.variantId].name+" ("+t.x+", "+t.y+")";
    const items = d => Object.entries(d.items).map(([id,qty])=>({id,qty}));
    const ready = d => stored("goods") >= d.goods && items(d).every(i=>stored(i.id)>=i.qty);
    const valid = (t,b,id,d) => unlocked() && CityCanvas.grid[t.y]?.[t.x] === t && t.building === b &&
        b.id === id && design(b) === d && !b.project;

    function link(parent) {
        if (!unlocked()) return;
        const pin = pinned();
        button(parent,"Neighborhood Projects"+(pin ? " · Pinned "+design(pin.building).title : " · Optional"),()=>list());
    }

    function list(filter) {
        const panel = sheet("Neighborhood Projects");
        if (!unlocked()) return line(panel,"Claim The first order to open these requests.");
        line(panel,"Choose one address to pin. You can still work on your chapter and Mayor’s Goals.");
        const all = tiles();
        for (const d of filter ? [filter] : designs) {
            node(panel,"h4",d.title);
            line(panel,d.request);
            const sites = all.filter(t=>design(t.building)===d);
            for (const t of sites) {
                const b = t.building;
                button(panel,label(t)+(b.project ? " · Finished" : b.projectPinned ? " · Pinned" : " →"),()=>preview(t));
            }
            if (!sites.length) button(panel,"Browse "+d.sites.map(id=>CityCanvas.CATALOG[id].name).join(" / "),()=>{
                close();
                CityCanvas.openShop(d.id==="court"?"decorations":"houses");
            });
        }
    }

    function picture(parent,b,project,caption) {
        const figure = node(parent,"figure","");
        const canvas = node(figure,"canvas","");
        canvas.width=300;
        canvas.height=340;
        const ctx=canvas.getContext("2d");
        ctx.scale(4.4,4.4);
        CityCanvas.drawBuilding(ctx,2,37,{building:{...b,project}},true);
        node(figure,"figcaption",caption);
    }

    function preview(t) {
        const b=t.building, d=design(b), id=b?.id;
        if (!unlocked() || !d || !id) return list();
        const panel = sheet(d.title,()=>list());
        line(panel,label(t)+" · "+d.request);
        const pictures=node(panel,"div","","lot-pair");
        picture(pictures,b,null,"Before");
        picture(pictures,b,d.id,b.project?"Completed":"Preview");
        if (b.project) return button(panel,"Visit",()=>{close(); CityUI.focusSite({...t,tile:t});});
        const retry = () => {
            const current = tiles().find(x=>x.building.id===id);
            return current ? preview(current) : list();
        };
        let value=0;
        for (const {id:key,qty} of items(d)) {
            const a=Supply.availability(key,qty);
            value+=meta(key).coinValue*qty;
            button(panel,meta(key).name+" · "+a.available+"/"+qty+" stored"+(a.missing ?
                " · "+a.pending+" queued · "+a.ready+" ready · "+a.remaining+" to make → "+Supply.facility(key).name : " · Ready"),()=>{close();source(key,qty,retry);});
        }
        line(panel,"General Goods · "+stored("goods")+"/"+d.goods+" stored");
        if(Island.active()){
            const a=items(d).map(i=>Supply.availability(i.id,i.qty)).find(i=>i.remaining);
            if(a){
                const [raw,amount]=Object.entries(meta(a.id).ingredients)[0];
                const input=Supply.availability(raw,a.remaining*amount);
                line(panel,"Next batch · "+input.available+" "+meta(raw).name+" stored · "+input.pending+" pending · "+input.ready+" ready to collect.");
                button(panel,"Try Python · plan "+meta(raw).name,()=>{
                    const info=sheet("Shopping list",retry);
                    line(info,"Guided prediction · "+meta(raw).name+" for "+meta(a.id).name+". Stored and scheduled units count toward this plan.");
                    node(info,"pre","needed = "+input.qty+"\nplanned = "+(input.available+input.pending+input.ready)+"\nprint(max(0, needed - planned))");
                    const feedback=line(info,"How many more should you make?");
                    for(const result of new Set([0,input.remaining,input.remaining+1,input.qty+1])){
                        button(info,String(result),()=>{
                            feedback.textContent=result===input.remaining?"Correct. Subtract planned units and stop at zero. Back checks current stock.":"Subtract planned from needed. A surplus means zero missing.";
                        });
                    }
                });
                if(input.missing)button(panel,(input.remaining?"Make "+input.remaining:"Review queue")+" · "+meta(raw).name,()=>{close();source(raw,input.qty,retry);});
            }
        }
        const have=items(d).every(i=>stored(i.id)>=i.qty);
        line(panel,have ? "Use these batches here, keep them for an order or sell them separately for "+value+" coins total." :
            "Each highlighted ingredient opens its producer. Collect the missing batches before you confirm.");
        line(panel,"Permanent improvement · No recurring income, XP or happiness bonus.");
        if (stored("goods")<d.goods) line(panel,"Need "+(d.goods-stored("goods"))+" more General Goods. Check automatic factory output or collect finished products.","caution");
        button(panel,b.projectPinned?"Unpin":"Pin this address",()=>{
            if (!valid(t,b,id,d)) return retry();
            const old = pinned()?.building;
            if (old) delete old.projectPinned;
            if (old!==b) b.projectPinned=true;
            if (!saveGameProgress()) {
                delete b.projectPinned;
                if (old) old.projectPinned=true;
                return line(panel,"Couldn’t save the pin. Try again.","caution");
            }
            retry();
        });
        button(panel,"Review costs",()=>confirmSpend(t,b,id,d,retry),"go").disabled=!ready(d);
    }

    function signature(d) {
        return JSON.stringify([Supply.storyWarning(items(d)),CityTrade.getOrder(),items(d).map(i=>stored(i.id))]);
    }

    function confirmSpend(t,b,id,d,retry) {
        if (!valid(t,b,id,d) || !ready(d)) return retry();
        const panel=sheet("Confirm "+d.title,retry);
        const snapshot=signature(d);
        line(panel,label(t)+" · Spend "+items(d).map(i=>i.qty+" "+meta(i.id).name).join(", ")+" and "+d.goods+" General Goods?");
        const warning=Supply.storyWarning(items(d));
        if (warning) line(panel,warning,"caution");
        button(panel,"Cancel",retry);
        const submit=button(panel,"Confirm improvement",()=>{
            if (!submit.isConnected || !panel.open) return;
            if (!valid(t,b,id,d) || !ready(d) || snapshot!==signature(d)) {
                submit.disabled=true;
                return line(panel,"The site, inventory or order changed. Go back to review it again.","caution");
            }
            const e=CityEngine, stock=e.getFinishedInventory(), goods=e.getGoods(), pin=b.projectPinned;
            // No HUD updates, notifications or implicit saves inside the transaction.
            for (const i of items(d)) stock[i.id]-=i.qty;
            e.economy.goods=goods-d.goods;
            b.project=d.id;
            delete b.projectPinned;
            if (!saveGameProgress()) {
                for (const i of items(d)) stock[i.id]+=i.qty;
                e.economy.goods=goods;
                delete b.project;
                if (pin) b.projectPinned=true;
                return line(panel,"Storage unavailable. Nothing spent. Try again.","caution");
            }
            close();
            e.updateHUD();
            CityUI.focusSite({...t,tile:t});
            CityCanvas.notifyUser(d.title,d.thanks,"✓");
        },"go");
    }
    function request(panel){
        if(Island.needsOrder())return button(panel,"Leena · First order · 2 Wood → 1 Planks",()=>{
            CityEngine.closeProductionPanel();document.getElementById("city-menu").close();Island.open();
        });
        if(Island.active() && CityTrade.getOrder()?.state==="accepted")return button(panel,"Milo · Check the delivery and missing inputs",()=>{
            CityEngine.closeProductionPanel();document.getElementById("city-menu").close();
            if(CityTrade.getOrder().isStory)Island.open();else document.getElementById("living-trade-btn").click();
        });
        if(!unlocked()) return Island.active()?null:line(panel,"Leena needs two Wood for a Planks batch. Make both in parallel.");
        const t=pinned()||tiles().find(t=>!t.building.project&&design(t.building).id==="bench")||tiles().find(t=>!t.building.project);
        if(!t)return line(panel,"Milo · Keep batches for delivery or sell one from stock.");
        const d=design(t.building);
        const b=button(panel,(ready(d)?"Build ":"Help ")+d.title+" · "+d.request,()=>{
            CityEngine.closeProductionPanel();
            document.getElementById("city-menu").close();
            preview(t);
        });
        return b;
    }
    return {request,design,forItem,unlocked,link,list,preview,pinned};
})();
