// The existing production heartbeat also settles the municipal account.
const CityBudget = (() => {
    const cycle = 120000;
    const maintenance = { factory: 5, service_solar: 10, service_water: 10, community_hospital: 10 };
    let elapsed = 0;
    let since = null;
    let visible = true;

    function active() {
        return Boolean(window.CityQuestManager?.state.claimedIds.includes("powering_up"));
    }

    function validate(value) {
        return Number.isFinite(value) ? Math.max(0, Math.min(cycle + 15000, value)) : 0;
    }

    function sample(now = performance.now()) {
        if (!active()) {
            since = null;
            return;
        }
        if (since !== null && visible) elapsed = Math.min(cycle + 15000, elapsed + Math.min(15000, Math.max(0, now - since)));
        since = now;
    }

    function breakdown(stats) {
        const revenue = { residential: 0, commerce: 0, industry: 0, other: 0 };
        let expenses = 0;
        for (const { stats: building } of stats.rates || []) {
            const type = building.spec.toolId;
            revenue[Object.hasOwn(revenue, type) ? type : "other"] += building.coinsPerTick;
            expenses += type === "industry" ? maintenance.factory : (maintenance[building.spec.id] || 0);
        }
        const gross = stats.coinsPerTick || 0;
        const collected = Math.round(gross * stats.happinessPct / 100);
        return { revenue, expenses, gross, collected, net: Math.max(0, collected - expenses), happiness: stats.happinessPct };
    }

    function payout(stats) {
        if (!active()) return stats.coinsPerTick;
        sample();
        if (elapsed < cycle) return 0;
        elapsed -= cycle;
        const { net, collected, expenses } = breakdown(stats);
        if (net || expenses) showToast("reward", "City Budget", "+" + net + " coins collected",
            collected + " after happiness · " + expenses + " maintenance", "🪙");
        return net;
    }

    function display(stats) {
        return active() ? "+" + breakdown(stats).net + " coins / cycle" : "+" + stats.coinsPerTick + " coins / 10s";
    }

    function unit() {
        return active() ? " / cycle gross" : " / 10s";
    }

    function render(stats) {
        const panel = document.getElementById("city-budget");
        if (!panel?.open) return;
        const data = breakdown(stats);
        document.getElementById("budget-details").textContent = active()
            ? [
                "Gross income: " + data.gross + " coins",
                "Housing " + data.revenue.residential + " · Commerce " + data.revenue.commerce +
                    " · Factories " + data.revenue.industry + " · Other " + data.revenue.other,
                "Happiness: " + data.happiness + "% · Revenue collected before expenses: " + data.collected,
                "Maintenance: " + data.expenses + " coins · Net income: " + data.net,
                "Next collection: " + Math.max(0, Math.ceil((cycle - elapsed) / 1000)) + " active seconds (settled on the production tick)"
            ].join("\n")
            : "Opening chapters collect " + data.gross + " coins every 10 seconds. The municipal budget starts after Powering Up.";
    }

    function open() {
        const panel = document.getElementById("city-budget");
        if (!panel || panel.open) return;
        sample();
        panel.showModal();
        render(window.CityCanvas?.getCityStats() || { coinsPerTick: 0, happinessPct: 75 });
    }

    function init() {
        visible = !document.hidden;
        document.addEventListener("visibilitychange", () => {
            sample();
            visible = !document.hidden;
            if (!visible && active()) saveGameProgress();
        });
        window.addEventListener("pagehide", () => {
            if (!active() || !window.CityCanvas) return;
            sample();
            saveGameProgress();
        });
    }

    return { active, validate, payout, breakdown, display, unit, render, open, init, sample,
        getData: () => { sample(); return elapsed; },
        setData: value => { elapsed = validate(value); since = null; } };
})();
