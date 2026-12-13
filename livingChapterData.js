// Each chapter is a quest with ordered, persisted mission objectives.
const LIVING_CHAPTERS = [
    { id: "water_for_everyone", number: 3, title: "Water for Everyone", icon: "💧",
        speaker: "Iris · Water Engineer", description: "Audit water use and balance the two utilities.",
        concepts: "Lists, sum(), subtraction and comparisons", rewardCoins: 150, rewardXp: 60,
        missions: [
            { id: "audit_water_use", title: "Investigate Consumption", reason: "Find where the city's water goes.", action: "Audit Water Use" },
            { id: "diagnose_water_capacity", title: "Find the Shortage", reason: "Compare demand with supply before deciding what to build.", action: "Fix the Calculation" },
            { id: "balance_city_utilities", title: "Restore the Utilities", reason: "Power plants use water. Water towers use power. Check both after each change.", action: "Review Utilities" },
            { id: "verify_water_service", title: "Water Restored", reason: "Verify both utilities can serve current demand and report back to residents.", action: "Verify the Grid" }
        ] },
    { id: "streets_in_motion", number: 4, title: "Streets in Motion", icon: "🚚",
        speaker: "Milo · Traffic Coordinator", description: "Link homes and workplaces with a real delivery route.",
        concepts: "Loops, conditions and shortest-path search", rewardCoins: 180, rewardXp: 70,
        missions: [
            { id: "inspect_connections", title: "Inspect the Road Network", reason: "Check which homes and workplaces can reach a road.", action: "Inspect Connections" },
            { id: "repair_traffic_signal", title: "Repair the Traffic Signal", reason: "A signal should count cars waiting at red lights.", action: "Debug the Signal" },
            { id: "select_delivery_route", title: "Plan a Delivery Route", reason: "Choose two buildings and find a route along connected roads.", action: "Choose Route" },
            { id: "run_test_journey", title: "Run a Test Journey", reason: "Send a test van along the highlighted route before using it for deliveries.", action: "Start Test Journey" }
        ] },
    { id: "healthy_community", number: 5, title: "A Healthy Community", icon: "✚",
        speaker: "Nadia · Community Health Coordinator", description: "Give homes a short road route to a hospital.",
        concepts: "Functions, parameters and return values", rewardCoins: 200, rewardXp: 80,
        missions: [
            { id: "review_health_needs", title: "Review Neighborhood Needs", reason: "Ask residents how far they are from care.", action: "Read Resident Request" },
            { id: "calculate_health_coverage", title: "Calculate Coverage", reason: "Use a Python function to decide which homes are within reach.", action: "Write the Coverage Rule" },
            { id: "map_underserved_homes", title: "Identify Underserved Homes", reason: "Use the map to find homes with long or missing routes.", action: "Show Coverage" },
            { id: "open_city_hospital", title: "Open a Hospital", reason: "Use a City Hospital already in your city or build one near your homes.", action: "Place City Hospital" },
            { id: "verify_health_coverage", title: "Connect the Hospital", reason: "Connect homes and the hospital to the same nearby roads.", action: "Review Coverage" }
        ] },
    { id: "industrial_expansion", number: 6, title: "Industrial Expansion", icon: "📦",
        speaker: "Tariq · City Trade Manager", description: "Turn raw materials into a real order and deliver it.",
        concepts: "Dictionaries, inventory checks and loops", rewardCoins: 250, rewardXp: 100,
        missions: [
            { id: "accept_supply_contract", title: "Receive a Contract", reason: "A local customer needs supplies from your stores.", action: "Accept Contract" },
            { id: "check_material_stock", title: "Check the Inventory", reason: "A stock check prevents promising supplies you do not have.", action: "Check Stock with Python" },
            { id: "manufacture_contract_goods", title: "Manufacture Products", reason: "Collect raw materials, queue recipes and collect the finished goods.", action: "Open Production" },
            { id: "dispatch_contract_order", title: "Dispatch Delivery", reason: "Reserve finished goods only after confirming the route.", action: "Dispatch Truck" },
            { id: "record_delivery_receipt", title: "Complete the Contract", reason: "Review what arrived and record the delivery.", action: "View Receipt" }
        ] }
];

const CHAPTER_MAP = [
    { number: 1, title: "First Neighborhood", description: "Build homes, open a sawmill and fulfill the first order.",
        concepts: "Arithmetic, loops and conditions",
        ids: ["road_planner", "first_shift", "plank_order", "growing_neighborhood", "python_apprentice", "open_for_business"],
        rewards: "Mission grants, construction funds and workshop XP" },
    { number: 2, title: "Powering Up", description: "Diagnose the grid and get the lights on.",
        concepts: "Subtraction, conditions and loops", ids: ["powering_up"], rewards: "300 coins · 100 XP" },
    ...LIVING_CHAPTERS.map(chapter => ({ ...chapter, ids: [chapter.id],
        rewards: chapter.rewardCoins + " coins · " + chapter.rewardXp + " XP · trophy" }))
];
