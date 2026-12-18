// Catalog validation, non-mutating city projections, and the purchase confirmation.
const Construction = (() => {
    const byId = id => document.getElementById(id);
    let pending = null;

    function quota(city, spec, level) {
        return spec.toolId === "residential" ? city.getHouseQuotaInfo(spec.id, level)
            : city.getBuildingQuotaInfo(spec.id, level);
    }

    function eligibility(city, spec) {
        if (spec.id === "festival_banner" && !LivingChapters.festivalEarned()) return "Complete the City Festival to unlock this banner.";
        if(Island.housingGate(spec))return "Finish Leena’s shelter before expanding.";
        const level = window.CityEngine.getCityLevel();
        if (level < spec.unlockLevel) return "Unlocks at City Level " + spec.unlockLevel + ".";
        const limit = quota(city, spec, level);
        if (!limit.remaining) return "Building limit reached (" + limit.builtCount + "/" + limit.maxCount + ").";
        if (!city.canSpendCoins(spec.cost)) return spec.name + " costs " + spec.cost + " coins. Practice Python to earn more.";
        return "";
    }

    function validTile(city, x, y) {
        const tile = city.grid[y]?.[x];
        return tile?.type === "grass" && !tile.building &&
            (!city.guidedPlacement || city.isBuildingRoadConnected(x, y));
    }

    const units = [
        { label: "Power", key: "power", unit: "MW", plant: "service_solar" },
        { label: "Water", key: "water", unit: "kL", plant: "service_water" }
    ];

    function project(city, spec, x, y) {
        const before = city.getCityStats();
        const after = city.getCityStats({ x, y, building: { variantId: spec.id, tier: 1 } });
        const residents = window.CityEngine.getLegacyPopulation();
        const utilities = units.map(({ label, key, unit, plant }) => {
            const demand = key + "Demand";
            const capacity = key + "Capacity";
            const old = before.services;
            const next = after.services;
            const status = CityBalance.utility(next[demand], next[capacity], unit);
            return { label, plant, unit, ...status, before: old[demand] + "/" + old[capacity],
                after: next[demand] + "/" + next[capacity],
                worsens: status.shortage > Math.max(0, old[demand] - old[capacity]) };
        });
        return { before, after, population: [before.population + residents, after.population + residents], utilities };
    }

    function shopEffects(spec) {
        const info = [];
        const value = (name, key, unit) => {
            const amount = spec[key]?.[0];
            if (amount) info.push(name + " " + amount + unit);
        };
        value("+", "popByTier", Island.active()?" places · empty until approved":" residents");
        if (!Island.active() && spec.popCapBonus) info.push("+" + spec.popCapBonus + " population limit");
        if(!Island.active()) value("+", "coinsByTier", " coins" + CityBudget.unit());
        if(!Island.active()) value("+", "coinsPerGoods", " coins" + CityBudget.unit() + " with goods");
        value("+", "goodsByTier", " goods/10s");
        if(!Island.active()) value("Uses", "goodsConsumed", " goods/10s");
        value("Uses", "powerDemand", " MW");
        value("Supplies", "powerOutput", " MW");
        value("Uses", "waterDemand", " kL");
        value("Supplies", "waterOutput", " kL");
        value("+", "happinessByTier", "% happiness");
        value("+", "xpBonusPctByTier", "% XP");
        if (spec.toolId === "parks") info.push("Nearby homes earn 15% more");
        return info.length ? info.join(" · ").replaceAll("+ ", "+") : spec.shortEffect;
    }

    function refreshPreview(city) {
        const panel = byId("construction-preview");
        if (!panel) return;
        const spec = city.CATALOG[city.getActiveVariantForTool(city.selectedTool)];
        const hovered = city.hoveredTile;
        const tile = hovered || city.grid.flat().find(plot =>
            plot.type === "grass" && !plot.building && city.isBuildingRoadConnected(plot.x, plot.y));
        if (!spec || !tile || !validTile(city, tile.x, tile.y)) {
            CityLife.previewCoverage(null);
            panel.textContent = "Point to an open plot to see its impact.";
            return;
        }
        const estimate = project(city, spec, tile.x, tile.y);
        const { before, after, population, utilities } = estimate;
        const graph = spec.id === "community_hospital" ? CityRoads.get(city) : null;
        CityLife.previewCoverage(graph ? graph.homes.map(home =>
            ({ x: home.x, y: home.y, covered: after.coveredHomeIds.has(home.id),
                newlyCovered: after.coveredHomeIds.has(home.id) && !before.coveredHomeIds.has(home.id) })) : null);
        panel.innerHTML = '<span>' + (hovered ? (city.isBuildingRoadConnected(tile.x, tile.y) ? 'Roadside' : 'Off-road · 25% output, full demand') : 'Roadside example') + '</span><span>Residents ' + population.join(" → ") + '</span>' +
            utilities.map(utility => '<span class="capacity-' + utility.tone + '">' + utility.label + ' ' +
                utility.before + ' → ' + utility.after + ' ' + utility.unit + ' · ' + utility.text + '</span>').join("") +
            '<span>Happiness ' + before.happinessPct + '% → ' + after.happinessPct +
                '% · ' + (Island.active()? "Room for "+after.maxPopulation+" residents":CityBudget.active()
                    ? 'Net coins/cycle ' + CityBudget.breakdown(before).net + ' → ' + CityBudget.breakdown(after).net
                    : 'Coins/10s ' + before.coinsPerTick + ' → ' + after.coinsPerTick) + '</span>' +
            (spec.id === "community_hospital" ? '<span>Homes served ' + before.coveredHomes + ' → ' + after.coveredHomes + ' · Blue plots gain coverage</span>' : '');
    }

    function cancel() {
        pending = null;
        const dialog = byId("construction-warning");
        if (dialog?.open) dialog.close();
    }

    function request(city, spec, x, y, commit, accepted = null) {
        if (pending) return false;
        const problem = eligibility(city, spec);
        if (problem) {
            CityNotifications.enqueue("warning", "Construction unavailable", problem, "");
            return false;
        }
        if (!validTile(city, x, y)) {
            city.notifyUser("Choose an open plot", city.guidedPlacement
                ? "Pick an open gold plot next to a road." : "Pick an empty grass tile.", "🏗️");
            return false;
        }
        if (typeof ConstructionPermits !== "undefined" && ConstructionPermits.requires(spec.id)) {
            ConstructionPermits.open(city, spec, city.guidedPlacement);
            return false;
        }

        const risks = project(city, spec, x, y).utilities.filter(utility => utility.worsens);
        const offRoad = !city.isBuildingRoadConnected(x, y) && spec.toolId !== "parks";
        const signature = String(offRoad) + risks.map(risk => risk.label + risk.shortage).join();
        const housing = Island.active() && spec.toolId === "residential";
        if ((risks.length || offRoad || housing) && signature !== accepted) {
            const dialog = byId("construction-warning");
            byId("construction-review").hidden=!risks.length;
            byId("construction-confirm").textContent=housing?"Build for "+spec.cost+" coins":"Build Anyway";
            byId("construction-warning-title").textContent = spec.name + (risks.length ? " would strain utilities" : offRoad ? " needs road access" : " · Confirm construction");
            const money = window.CityEngine.getCodeCoins();
            const warning = housing?"Adds "+Island.rules.beds[spec.id]+" empty places. Families move in after lessons, only beside a road. Coins "+money+" → "+(money-spec.cost)+". ":"";
            byId("construction-warning-details").textContent = warning + (offRoad ? "This plot delivers only 25% output while using full utilities. Choose a roadside plot or add a road later. " : "") + risks.map(risk => {
                const plant = city.CATALOG[risk.plant];
                const advice = eligibility(city, plant) ? "Review " + plant.name + " availability or upgrade an existing utility."
                    : "A roadside " + plant.name + " can add capacity.";
                return risk.label + " would be short by " + risk.shortage + " " + risk.unit + ". " + advice;
            }).join(" ");
            pending = { city, spec, x, y, commit, signature };
            dialog.showModal();
            return false;
        }
        return commit();
    }

    function init() {
        const dialog = byId("construction-warning");
        if (!dialog) return;
        dialog.addEventListener("cancel", event => {
            event.preventDefault();
            cancel();
        });
        dialog.addEventListener("keydown", event => event.stopPropagation());
        byId("construction-cancel").onclick = cancel;
        byId("construction-review").onclick = () => {
            cancel();
            window.CityCanvas.setTool("select");
            window.CityCanvas.openShop("community");
        };
        byId("construction-confirm").onclick = () => {
            const purchase = pending;
            if (!purchase) return;
            cancel();
            const { city, spec, x, y, commit, signature } = purchase;
            if (city.selectedTool === spec.toolId && city.getActiveVariantForTool(spec.toolId) === spec.id) {
                request(city, spec, x, y, commit, signature);
            }
        };
    }

    return { init, cancel, request, eligibility, quota, shopEffects, project, refreshPreview };
})();
