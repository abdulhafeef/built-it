// Shared utility and happiness rules for the map, HUD and construction previews.
const CityBalance = (() => {
    function happiness(normal, services) {
        const capped = Math.min(100, normal);
        const penalty = 12 * (Number(services.powerShortage) + Number(services.waterShortage));
        return { value: Math.max(25, capped - penalty), normal: capped, penalty };
    }

    function utility(demand, capacity, unit) {
        const shortage = Math.max(0, demand - capacity);
        const tone = shortage ? "short" : demand >= capacity * 0.9 ? "near" : "healthy";
        const reserve = Math.max(0,capacity-demand);
        return { shortage, reserve, tone, text: shortage ? shortage+" "+unit+" short" :
            reserve+" "+unit+" spare · "+(tone==="near"?"Near limit":"Healthy") };
    }

    function happinessText(stats) {
        return "Normal happiness: " + stats.normal + "%. Utility penalties: −" + stats.penalty +
            " points (12 per shortage). Minimum: 25%.";
    }

    return { happiness, utility, happinessText };
})();
