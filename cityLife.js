// Only dispatched cargo and chapter journeys travel through the road graph.
const CityLife = (() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const flags = ["#ef754b", "#327fb2", "#e7ad33", "#6a9e73"];
    let mode = "full";
    let graph = null;

    let trip = null;
    let highlight = [];
    let marked = [];
    let previewMarks = null;
    let requests = [], audit = [], pins = [];
    let festival = false;
    let festivalEnd = Infinity;
    let time = 0;

    function setMode(value) {
        mode = ["full", "low", "off"].includes(value) ? value : "full";
        if (!enabled() && trip) finish();
    }

    function enabled() { return mode !== "off" && !motion.matches; }

    function update(dt, city) {
        const next = graph = CityRoads.get(city);
        if (trip && trip.graph !== next) {
            const interrupted = trip.interrupted;
            trip = null;
            highlight = [];
            interrupted?.();
        }
        if (!enabled()) return;
        time += dt;
        if (festival && time >= festivalEnd) festival = false;
        if (trip) {
            trip.progress += dt * 1.55;
            if (trip.progress >= Math.max(1, trip.path.length - 1)) finish();
        }
    }

    function finish() {
        if (!trip) return false;
        const { completed } = trip;
        trip = null;
        completed();
        return true;
    }

    function launch(path, completed, interrupted) {
        const network = CityRoads.get();
        if (trip || !path.length || path.some((p, i) => network.roads.get(p.x + "," + p.y) !== p ||
            (i && !path[i - 1].links.includes(p)))) return false;
        if (!enabled()) { completed(); return true; }
        highlight = path;
        trip = { path, graph: CityRoads.get(), progress: 0, completed, interrupted };
        window.CityCanvas.startAmbientLoop();
        return true;
    }

    function overlay(ctx, screen, width, height) {
        const coverageMarks = previewMarks || marked;
        if (!highlight.length && !coverageMarks.length && !festival && !requests.length) return;
        const center = (x, y) => {
            const tile = screen(x, y);
            return [tile.screenX + width / 2, tile.screenY + height / 2];
        };
        ctx.save();
        if (highlight.length) {
            ctx.strokeStyle = "#ffe072";
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.lineWidth = 3;
            ctx.beginPath();
            highlight.forEach(({ x, y }, i) => ctx[i ? "lineTo" : "moveTo"](...center(x, y)));
            ctx.stroke();
            for (const { x, y } of [highlight[0], highlight.at(-1)]) {
                ctx.fillStyle = "#ffe072";
                ctx.beginPath();
                ctx.arc(...center(x, y), 6, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        for (const mark of coverageMarks) {
            const [x, y] = center(mark.x, mark.y);
            ctx.beginPath();
            ctx.moveTo(x, y - height / 2);
            ctx.lineTo(x + width / 2, y);
            ctx.lineTo(x, y + height / 2);
            ctx.lineTo(x - width / 2, y);
            ctx.closePath();
            if(mark.id==="house_small"){
                ctx.lineWidth=1.5;ctx.strokeStyle="#fff8b8";ctx.stroke();
            }
            ctx.fillStyle = mark.newlyCovered ? "#4db5f2bd" : mark.covered ? "#63d89f80" : "#ffc36f95";
            ctx.fill();
            if(mark.lamp){
                ctx.fillStyle=mark.covered?"#fff39f":"#475362";
                ctx.strokeStyle="#0c4e57";
                ctx.lineWidth=1;
                ctx.beginPath();ctx.arc(x,y-31,4,0,Math.PI*2);ctx.fill();ctx.stroke();
            }
        }
        if (festival && graph) {
            const square = [...graph.roads.values()].slice(-5);
            for (const [index, tile] of square.entries()) {
                const [x, y] = center(tile.x, tile.y);
                ctx.fillStyle = "#714a39";
                ctx.fillRect(x, y - 25, 2, 25);
                ctx.fillStyle = flags[index % 4];
                ctx.fillRect(x + 2, y - 25, 14, 8);
                for (let i = 0; i < 4; i++) {
                    ctx.fillStyle = flags[(i + index) % 4];
                    ctx.fillRect(x + i * 7 - 10, y - 28 + ((i * 8 + time * 12) % 32), 3, 3);
                }
            }
        }
        ctx.restore();
    }

    const legend = document.getElementById("water-legend");
    function showAudit(values) {
        if (!values.length && !audit.length) return;
        audit=values;
        pins=[];
        legend.hidden=!values.length;
        legend.querySelector("span").textContent=[...new Set(values.map(v=>v.label+" "+v.group))].join(" · ");
        if (values.length) legend.querySelector("button").focus();
        window.CityCanvas?.requestRender();
    }
    legend.querySelector("button").onclick=()=>showAudit([]);
    document.addEventListener("keydown",event=>{
        if (audit.length && event.key==="Escape") {
            event.preventDefault();
            showAudit([]);
        }
    },true);
    document.addEventListener("click",event=>{
        if (audit.length && event.target.closest("button,summary")) showAudit([]);
    },true);

    function labels(ctx, painted, selected) {
        pins = [];
        if (!audit.length && !requests.length) return;
        ctx.save();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "bold 9px sans-serif";
        const pointer=selected && painted.find(p=>p.x===CityCanvas.selectedTile?.x && p.y===CityCanvas.selectedTile?.y);
        for (const item of audit.length ? audit : requests) {
            const site = item.home || item;
            if (selected && item.home?.tile.building === selected) continue;
            const art = painted.find(p => p.x === site.x && p.y === site.y);
            if (!art) continue;
            const x = art.drawX + art.destWidth/2 + (item.home ? 9 : 0);
            let y = art.drawY - 7;
            const nearPointer=()=>pointer && Math.abs(pointer.drawX+pointer.destWidth/2-x)<14 && Math.abs(pointer.drawY-6-y)<14;
            while (nearPointer() || pins.some(p=>Math.hypot(p.x-x,p.y-y)<14)) y-=14;
            if (y<art.drawY-7) {
                ctx.strokeStyle="#244258";
                ctx.beginPath();
                ctx.moveTo(x,art.drawY);
                ctx.lineTo(x,y);
                ctx.stroke();
            }
            ctx.fillStyle = item.home ? "#ffe18b" : "#d8f6ff";
            ctx.strokeStyle = "#224561";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(x,y,6,0,Math.PI*2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = "#17344b";
            ctx.fillText(item.home ? "!" : item.label,x,y+.5);
            pins.push({x,y,site});
        }
        ctx.restore();
    }

    function drawItems() {
        if (!trip || !enabled()) return [];
        const i = Math.min(trip.path.length - 1, Math.floor(trip.progress));
        const from = trip.path[i], to = trip.path[i + 1] || from;
        const step = trip.progress - i;
        const x = from.x + step * (to.x - from.x), y = from.y + step * (to.y - from.y);
        return [{ type: "city_actor", x, y, depth: x + y + .1, agent: { from, to } }];
    }

    // Project the courier in road-local coordinates. The roof, two visible
    // faces and wheel hubs share the tile projection in all four headings.
    function draw(ctx, x, y, { from, to }, width, height) {
        const dx = to.x - from.x, dy = to.y - from.y;
        const reverse = dx + dy < 0 ? -1 : 1;
        ctx.save();
        ctx.translate(x + width / 2, y + height / 2);
        ctx.scale((dx - dy) * reverse < 0 ? -1 : 1, 1);
        const at = (u, v, z) => [u - v, .6 * (u + v) - z];
        const face = (color, ...points) => {
            ctx.beginPath();
            for (const p of points) ctx.lineTo(...at(...p));
            ctx.closePath();
            ctx.fillStyle = color;
            ctx.fill();
        };
        const box = (a,b,w,h,z,side,end,roof) => {
            face(side,[a,w,z],[b,w,z],[b,w,h],[a,w,h]);
            face(end,[b,w,z],[b,-w,z],[b,-w,h],[b,w,h]);
            face(roof,[a,w,h],[b,w,h],[b,-w,h],[a,-w,h]);
        };
        face("#23394955",[-8,4,0],[9,4,0],[9,-4,0],[-8,-4,0]);
        box(-8,8,3.8,3,1,"#273d4a","#172f44","#5f797f");
        const a = reverse > 0 ? -8 : -2, b = a + 10, c = reverse > 0 ? 2 : -8;
        const cargo = () => {
            box(a,b,3.8,11,3,"#f3e3bd","#baa987","#fffcf0");
            face("#168d88",[a,3.9,4],[b,3.9,4],[b,3.9,6],[a,3.9,6]);
        };
        if (reverse > 0) cargo();
        box(c,c+6,3.6,8,3,"#e68a24","#bd5c1a","#ffcb5d");
        face("#286075",[c+1,3.7,5],[c+5,3.7,5],[c+5,3.7,7.6],[c+1,3.7,7.6]);
        if (reverse > 0) {
            face("#39667b",[8,-3,5],[8,3,5],[8,3,7.7],[8,-3,7.7]);
            for (const v of [-2.5,2.5]) face("#fff5c9",[8,v-1,3],[8,v+1,3],[8,v+1,4],[8,v-1,4]);
        } else cargo();
        for (const u of [-5,5]) for (const radius of [1.9,.85]) {
            ctx.beginPath();
            ctx.ellipse(...at(u,3.9,1.6),radius*.77,radius,-.32,0,2*Math.PI);
            ctx.fillStyle = radius > 1 ? "#223442" : "#b8d0cf";
            ctx.fill();
        }
        ctx.restore();
    }

    motion.addEventListener("change", () => {
        setMode(mode);
        window.CityCanvas?.startAmbientLoop();
        window.CityCanvas?.render();
        window.CityQuestManager?.refresh();
    });
    return { enabled, update, overlay, labels, audit: showAudit, auditing:()=>audit.length>0,
        pinAt: (wx,wy) => pins.findLast(p => Math.hypot(wx-p.x,wy-p.y)<=Math.max(6,12/CityCanvas.camera.zoom))?.site, drawItems, draw, launch, finish, setMode, getMode: () => mode,
        route: path => { highlight = path; }, mark: values => { marked = values; },
        previewCoverage: values => { previewMarks = values; }, requestPins: values => { requests = values; },
        festival: (value, seconds = Infinity) => { festival = value; festivalEnd = time + seconds; },
        inJourney: () => Boolean(trip), reset: () => { trip = null; highlight = []; marked = []; previewMarks = null; requests = []; pins = []; showAudit([]); festival = false; graph = null; } };
})();
