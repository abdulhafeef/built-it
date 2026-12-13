// Ambient actors and explicit journeys share the canvas animation frame.
const CityLife = (() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const cars = ["#ef754b", "#327fb2", "#e7ad33", "#6a9e73"];
    const people = ["#afa1e5", "#d06167", "#107978", "#e8a031"];
    let mode = "full";
    let graph = null;
    let agents = [];
    let trip = null;
    let highlight = [];
    let marked = [];
    let previewMarks = null;
    let requests = [];
    let festival = false;
    let festivalEnd = Infinity;
    let time = 0;

    function setMode(value) {
        mode = ["full", "low", "off"].includes(value) ? value : "full";
        graph = null;
    }

    function enabled() { return mode !== "off" && !motion.matches; }

    function makeAgent(point, i, pedestrian) {
        return { from: point, to: point.links[i % point.links.length], step: 0,
            pace: pedestrian ? 0.23 + i % 4 * .04 : 0.8 + i % 3 * .1,
            pause: 0, index: i, pedestrian, color: (pedestrian ? people : cars)[i % 4] };
    }

    function rebuild(next) {
        graph = next;
        agents = [];
        if (!next || !enabled()) return;
        const roads = [...next.roads.values()].filter(point => point.links.length);
        if (!roads.length) return;
        const doors = [...next.sites.values()].flatMap(site => site.entrances).filter(point => point.links.length);
        const vehicles = Math.min(mode === "low" ? 3 : 8, Math.max(1, Math.floor(roads.length / 2)));
        const citizens = Math.min(mode === "low" ? 5 : 12, doors.length);
        for (let i = 0; i < vehicles; i++) agents.push(makeAgent(roads[Math.floor(i * roads.length / vehicles)], i, false));
        for (let i = 0; i < citizens; i++) agents.push(makeAgent(doors[Math.floor(i * doors.length / citizens)], i, true));
    }

    function update(dt, city) {
        const next = CityRoads.get(city);
        if (next !== graph) rebuild(next);
        if (trip && trip.graph !== next) {
            const interrupted = trip.interrupted;
            trip = null;
            highlight = [];
            interrupted?.();
        }
        if (!enabled()) return;
        time += dt;
        if (festival && time >= festivalEnd) festival = false;
        for (const agent of agents) {
            if (agent.pause > 0) { agent.pause -= dt; continue; }
            let speed = agent.pace;
            if (!agent.pedestrian && agents.some(other => other !== agent && !other.pedestrian &&
                ((other.from === agent.from && other.to === agent.to && other.step > agent.step && other.step - agent.step < .24) ||
                 (other.to === agent.to && other.from !== agent.from && other.step > .80 && agent.step > .55)))) speed = 0;
            agent.step += dt * speed;
            if (agent.step < 1) continue;
            const options = agent.to.links.filter(point => point !== agent.from);
            const onward = options.length ? options : agent.to.links;
            const destination = onward[(agent.index + Math.floor(time * 3)) % onward.length];
            agent.from = agent.to;
            agent.to = destination;
            agent.step = 0;
            if (agent.pedestrian && Math.floor(time + agent.index) % 4 === 0) agent.pause = .65;
        }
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
        if (!path.length) return false;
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
            ctx.lineWidth = 6;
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
            ctx.fillStyle = mark.newlyCovered ? "#4db5f2bd" : mark.covered ? "#63d89f80" : "#ffc36f95";
            ctx.fill();
        }
        for (const request of requests) {
            const [x, y] = center(request.x, request.y);
            ctx.fillStyle = "#ffe996";
            ctx.beginPath();
            ctx.arc(x + width * .22, y + height * .22, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#4b3925";
            ctx.font = "bold 11px sans-serif";
            ctx.fillText("!", x + width * .22 - 2, y + height * .22 + 4);
        }
        if (festival && graph) {
            const square = [...graph.roads.values()].slice(-5);
            for (const [index, tile] of square.entries()) {
                const [x, y] = center(tile.x, tile.y);
                ctx.fillStyle = "#714a39";
                ctx.fillRect(x, y - 25, 2, 25);
                ctx.fillStyle = cars[index % 4];
                ctx.fillRect(x + 2, y - 25, 14, 8);
                for (let i = 0; i < 4; i++) {
                    ctx.fillStyle = people[(i + index) % 4];
                    ctx.fillRect(x + i * 7 - 10, y - 28 + ((i * 8 + time * 12) % 32), 3, 3);
                }
            }
        }
        ctx.restore();
    }

    function drawItems() {
        const list = enabled() ? agents.slice() : [];
        if (trip && enabled()) {
            const index = Math.min(trip.path.length - 1, Math.floor(trip.progress));
            const from = trip.path[index];
            const to = trip.path[index + 1] || from;
            list.push({ from, to, step: trip.progress - index, color: "#f3a528", van: true });
        }
        if (festival && graph) {
            for (const [i, point] of [...graph.roads.values()].slice(-5).entries()) {
                list.push({ from: point, to: point, step: 0, pedestrian: true, index: i, color: people[i % 4] });
            }
        }
        return list.map(agent => ({
            type: "city_actor", x: agent.from.x + (agent.to.x - agent.from.x) * agent.step,
            y: agent.from.y + (agent.to.y - agent.from.y) * agent.step, agent
        })).map(item => ({ ...item, depth: item.x + item.y + .1 }));
    }

    function draw(ctx, x, y, agent, width, height) {
        const dx = agent.to.x - agent.from.x;
        const dy = agent.to.y - agent.from.y;
        ctx.save();
        ctx.translate(x + width / 2, y + height / 2);
        if (agent.pedestrian) {
            ctx.translate(agent.index % 2 ? -11 : 11, 3);
            ctx.strokeStyle = "#263d55";
            ctx.lineWidth = 1.6;
            const step = Math.sin(agent.step * 30) * 1.4;
            ctx.beginPath();
            ctx.moveTo(-1, 0);
            ctx.lineTo(-2 - step, 4);
            ctx.moveTo(1, 0);
            ctx.lineTo(2 + step, 4);
            ctx.stroke();
            ctx.fillStyle = agent.color;
            ctx.fillRect(-2.5, -6, 5, 6);
            ctx.fillStyle = "#ce9472";
            ctx.beginPath();
            ctx.arc(0, -8, 2.5, 0, 2 * Math.PI);
            ctx.fill();
        } else {
            ctx.rotate(dx || dy ? Math.atan2((dx + dy) * height, (dx - dy) * width) : 0);
            ctx.translate(0, 4);
            const length = agent.van || agent.index % 4 === 0 ? 18 : 13;
            ctx.fillStyle = "#263739";
            ctx.fillRect(-length / 2, -3, length, 7);
            ctx.fillStyle = agent.color;
            ctx.fillRect(-length / 2, -6, length, 7);
            ctx.fillStyle = "#bce1ec";
            ctx.fillRect(1, -5, 3, 5);
            ctx.fillStyle = "#fcf3c6";
            ctx.fillRect(length / 2 - 2, -5, 2, 2);
        }
        ctx.restore();
    }

    motion.addEventListener("change", () => { graph = null; window.CityCanvas?.startAmbientLoop(); });
    return { enabled, update, overlay, drawItems, draw, launch, finish, setMode, getMode: () => mode,
        route: path => { highlight = path; }, mark: values => { marked = values; },
        previewCoverage: values => { previewMarks = values; }, requestPins: values => { requests = values; },
        festival: (value, seconds = Infinity) => { festival = value; festivalEnd = time + seconds; },
        inJourney: () => Boolean(trip), reset: () => { trip = null; highlight = []; marked = []; previewMarks = null; requests = []; festival = false; graph = null; agents = []; } };
})();
