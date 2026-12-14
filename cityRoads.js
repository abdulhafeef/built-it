// Cached road graph, building entrances and hospital coverage.
const CityRoads = (() => {
    const range = 8;
    const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const key = (x, y) => x + "," + y;
    let cached;
    let dirty = true;
    function invalidate() { dirty = true; }
    function neighbors(x, y, roads) {
        return directions.map(([dx, dy]) => roads.get(key(x + dx, y + dy))).filter(Boolean);
    }

    function get(city = window.CityCanvas) {
        if (!city?.grid?.length) return null;
        if (!dirty && cached?.grid === city.grid) return cached;
        const roads = new Map();
        const sites = new Map();
        for (const row of city.grid) {
            for (const tile of row) {
                if (tile.type === "road" && !tile.building) roads.set(key(tile.x, tile.y), { x: tile.x, y: tile.y });
            }
        }
        for (const row of city.grid) {
            for (const tile of row) {
                if (!tile.building) continue;
                const spec = city.CATALOG[tile.building.variantId || tile.building.type];
                if (!spec || !tile.building.id || spec.toolId === "parks") continue;
                sites.set(tile.building.id, { id: tile.building.id, tile, spec, x: tile.x, y: tile.y,
                    entrances: neighbors(tile.x, tile.y, roads) });
            }
        }
        for (const point of roads.values()) point.links = neighbors(point.x, point.y, roads);
        const signature = [...roads.keys()].join(";") + "|" + [...sites.values()].map(s => s.id + ":" + key(s.x, s.y)).join(";");
        if (cached?.grid === city.grid && cached.signature === signature) {
            dirty = false;
            return cached;
        }
        const homes = [...sites.values()].filter(site => site.spec.toolId === "residential");
        const hospitals = [...sites.values()].filter(site => site.spec.id === "community_hospital");
        cached = { grid: city.grid, signature, roads, sites, homes, hospitals, routes: new Map() };
        const visits = search(hospitals.flatMap(site => site.entrances));
        cached.distances = new Map();
        for (const home of homes) {
            const distance = Math.min(...home.entrances.map(p => visits.get(p)?.distance ?? Infinity));
            if (Number.isFinite(distance)) cached.distances.set(home.id, distance);
        }
        cached.cover = new Set(homes.filter(h => cached.distances.get(h.id) <= range).map(h => h.id));
        dirty = false;
        return cached;
    }

    function search(starts, limit = Infinity) {
        const previous = new Map();
        const queue = [];
        for (const point of starts) {
            if (previous.has(point)) continue;
            previous.set(point, { from: null, distance: 0 });
            queue.push(point);
        }
        for (let i = 0; i < queue.length; i++) {
            const from = queue[i];
            const distance = previous.get(from).distance + 1;
            if (distance > limit) continue;
            for (const next of from.links) {
                if (previous.has(next)) continue;
                previous.set(next, { from, distance });
                queue.push(next);
            }
        }
        return previous;
    }

    function route(graph, fromId, toId) {
        if (!graph || fromId === toId) return [];
        const routeKey = JSON.stringify([fromId, toId]);
        if (graph.routes.has(routeKey)) return graph.routes.get(routeKey);
        const from = graph.sites.get(fromId);
        const to = graph.sites.get(toId);
        if (!from?.entrances.length || !to?.entrances.length) return [];
        const visited = search(from.entrances);
        const ends = to.entrances.filter(point => visited.has(point));
        ends.sort((a, b) => visited.get(a).distance - visited.get(b).distance);
        const path = [];
        for (let p = ends[0]; p; p = visited.get(p).from) path.push(p);
        path.reverse();
        if (graph.routes.size >= 128) graph.routes.delete(graph.routes.keys().next().value);
        graph.routes.set(routeKey, path);
        return path;
    }

    function coverage(graph, proposal = null) {
        const starts = graph.hospitals.flatMap(site => site.entrances);
        if (proposal?.building.variantId === "community_hospital") starts.push(...neighbors(proposal.x, proposal.y, graph.roads));
        const reached = search(starts, range);
        const served = new Set(graph.homes.filter(home => home.entrances.some(point => reached.has(point))).map(home => home.id));
        if (proposal?.building && window.CityCanvas?.CATALOG[proposal.building.variantId]?.toolId === "residential") {
            if (neighbors(proposal.x, proposal.y, graph.roads).some(point => reached.has(point))) served.add("planned_home");
        }
        return served;
    }

    return { get, invalidate, route, coverage, range };
})();
