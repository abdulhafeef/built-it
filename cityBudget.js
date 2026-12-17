// The existing production heartbeat also settles the municipal account.
const CityBudget = (() => {
    const rules = Object.freeze({
        cycleMs: 120000,
        maintenance: Object.freeze({ factory: 5, service_solar: 10, service_water: 10, community_hospital: 10 })
    });
    const cycle = rules.cycleMs;
    const maintenance = rules.maintenance;
    let elapsed = 0;
    let since = null;
    let visible = true;

    function active() {
        return Island.active() || Boolean(window.CityQuestManager?.state.claimedIds.includes("powering_up"));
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
        if(Island.active()) return Island.income();
        const { net, collected, expenses } = breakdown(stats);
        if (net || expenses) showToast("reward", "City Budget", "+" + net + " coins collected",
            collected + " after happiness · " + expenses + " maintenance", "🪙");
        return net;
    }

    function display(stats) {
        if(Island.active())return (Island.rules.passive-Island.data().passive)+" support coins left";
        return active() ? "+" + breakdown(stats).net + " coins / cycle" : "+" + stats.coinsPerTick + " coins / 10s";
    }

    function unit() {
        return active() ? " / cycle gross" : " / 10s";
    }

    function countdown() {
        const clock = document.getElementById("budget-time");
        const other = document.getElementById("overview-time");
        if (clock && (document.getElementById("city-budget")?.open || document.getElementById("city-menu")?.open)) {
            const remaining = active() ? cycle - elapsed : window.CityEngine.nextGoodsAt - performance.now();
            clock.textContent = "Next collection in " + Math.ceil(Math.max(0, remaining) / 1000) + "s of active play";
            if (other) other.textContent = (active() ? "120s cycle" : "10s cycle") + " · " + clock.textContent;
        }
    }

    function render(stats) {
        const panel = document.getElementById("city-budget");
        if (!panel?.open) return;
        const data = breakdown(stats);
        document.getElementById("budget-details").textContent = Island.active() ?
            ["Construction · +"+(Island.data().funded||0)+" in public funding and −"+(Island.data().funded||0)+" spent on approved plans.", "Learning grants · "+Island.data().done+" × "+Island.rules.grant+" coins",
             "Support · "+Island.data().passive+" of "+Island.rules.passive+" paid, up to "+Island.rules.installment+" every 120 active seconds.",
             "Stock pauses at "+Island.rules.reserve+" General Goods. Use supplies for projects and optional delivery crates.",
             "Available · "+CityEngine.getCodeCoins()+" coins"].join("\n") : active()
            ? [
                "Gross income: " + data.gross + " coins",
                "Housing " + data.revenue.residential + " · Commerce " + data.revenue.commerce +
                    " · Factories " + data.revenue.industry + " · Other " + data.revenue.other,
                "Happiness: " + data.happiness + "% · Revenue collected before expenses: " + data.collected,
                "Maintenance: " + data.expenses + " coins · Net income: " + data.net,
                "Happiness adjustment: " + (data.collected - data.gross) + " coins"
            ].join("\n")
            : "Opening chapters collect " + data.gross + " coins every 10 seconds. The municipal budget starts after Powering Up.";
        countdown();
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
            if (!window.CityCanvas?.canvas) return;
            sample();
            saveGameProgress();
        });
    }

    return { countdown, due: () => active() && elapsed >= cycle, rules, active, validate, payout, breakdown, display, unit, render, open, init, sample,
        getData: () => { sample(); return elapsed; },
        setData: value => { elapsed = validate(value); since = null; } };
})();
