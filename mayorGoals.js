// Optional objectives refer to the same city facts used by the Assignment panel.
const MAYOR_GOALS = [
    {
        id: "growing_community", title: "Growing Community",
        description: "Give more families a place to call home.",
        progress: city => [city.population, 75],
        progressText: city => city.population + " / 75 residents",
        actionLabel: () => "Browse Housing",
        act: () => window.CityCanvas.openShop("houses"),
        completedText: city => "Target: 75 residents · Current population: " + city.population,
        recognition: "Housing Citation"
    },
    {
        id: "green_neighborhood", title: "Green Neighborhood",
        description: "Plant and decorate three public spaces for your neighbors.",
        progress: city => [city.decorations, 3],
        progressText: city => city.decorations + " / 3 player-placed decorations",
        actionLabel: () => "Browse Decorations",
        act: () => window.CityCanvas.openShop("decorations"),
        completedText: city => "Target: 3 decorations · Current decorations: " + city.decorations,
        recognition: "Green City Ribbon"
    },
    {
        id: "reliable_grid", title: "Reliable Grid",
        description: "Serve 75 residents with enough electricity and water for every building.",
        progress: city => [
            Number(city.population >= 75) + Number(city.powerDemand <= city.powerCapacity) +
                Number(city.waterDemand <= city.waterCapacity),
            3
        ],
        progressText: city => city.population + " / 75 residents · " +
            city.powerDemand + " / " + city.powerCapacity + " MW · " +
            city.waterDemand + " / " + city.waterCapacity + " kL",
        actionLabel: city => city.powerDemand > city.powerCapacity || city.waterDemand > city.waterCapacity
            ? "Browse Utilities" : city.population < 75 ? "Browse Housing" : "View City Overview",
        act: city => {
            if (city.powerDemand > city.powerCapacity || city.waterDemand > city.waterCapacity) {
                window.CityCanvas.openShop("community");
            } else if (city.population < 75) {
                window.CityCanvas.openShop("houses");
            } else {
                window.CityEngine.openCityOverviewModal();
            }
        },
        completedText: city => "Target: 75 residents with stable utilities · Current population: " + city.population +
            " · Power " + city.powerDemand + "/" + city.powerCapacity + " MW · Water " + city.waterDemand + "/" + city.waterCapacity + " kL",
        recognition: "Utility Service Seal"
    }
];
