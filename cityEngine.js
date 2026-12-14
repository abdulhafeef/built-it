// ============================================================================
// BUILD IT! — ISOMETRIC CITY ENGINE & PROCEDURAL RENDERER
// Modern Educational Technology City Architecture & Simulation-Lite Engine
// ============================================================================

(function (window) {
    "use strict";

    if (typeof SVGElement !== "undefined" && !SVGElement.prototype.click) {
        SVGElement.prototype.click = function () {
            this.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
        };
    }

    // ------------------------------------------------------------------------
    // 1. ISOMETRIC PROJECTION CONSTANTS & MATH
    // ------------------------------------------------------------------------
    const TILE_WIDTH = 110;
    const TILE_HEIGHT = 55;
    const HALF_W = TILE_WIDTH / 2;
    const HALF_H = TILE_HEIGHT / 2;
    const GRID_SIZE = 18;

    function isoToScreen(col, row, elevation = 0) {
        return {
            x: (col - row) * HALF_W,
            y: (col + row) * HALF_H - elevation
        };
    }

    function screenToIso(screenX, screenY) {
        const col = (screenX / HALF_W + screenY / HALF_H) / 2;
        const row = (screenY / HALF_H - screenX / HALF_W) / 2;
        return { col: Math.round(col), row: Math.round(row) };
    }

    // ------------------------------------------------------------------------
    // 1B. DATA-DRIVEN INDUSTRIAL RAW MATERIALS & COMMERCIAL CRAFTING RECIPES
    // ------------------------------------------------------------------------
    const DEFAULT_RAW_INVENTORY = {
        metal: 2,
        wood: 2,
        plastic: 0,
        seeds: 0,
        minerals: 0,
        chemicals: 0
    };

    const RAW_MATERIALS = {
        metal: {
            id: "metal",
            name: "Metal",
            icon: "🔩",
            durationSec: 15,
            coinCost: 0,
            xpReward: 6,
            unlockLevel: 1,
            batchQty: 1
        },
        wood: {
            id: "wood",
            name: "Wood",
            icon: "🪵",
            durationSec: 20,
            coinCost: 0,
            xpReward: 8,
            unlockLevel: 1,
            batchQty: 1
        },
        plastic: {
            id: "plastic",
            name: "Plastic",
            icon: "🧴",
            durationSec: 30,
            coinCost: 5,
            xpReward: 12,
            unlockLevel: 3,
            batchQty: 1
        },
        seeds: {
            id: "seeds",
            name: "Seeds",
            icon: "🌱",
            durationSec: 40,
            coinCost: 6,
            xpReward: 15,
            unlockLevel: 2,
            batchQty: 1
        },
        minerals: {
            id: "minerals",
            name: "Minerals",
            icon: "🪨",
            durationSec: 55,
            coinCost: 10,
            xpReward: 22,
            unlockLevel: 2,
            batchQty: 1
        },
        chemicals: {
            id: "chemicals",
            name: "Chemicals",
            icon: "🧪",
            durationSec: 75,
            coinCost: 15,
            xpReward: 32,
            unlockLevel: 4,
            batchQty: 1
        }
    };

    const FACTORY_PROFILES = {
        factory_small: {
            tierLabel: "Small Factory",
            roleDesc: "Starter 2-slot industrial plant producing Metal & Wood for early crafts and upgrades.",
            unlockLevel: 1,
            slotsByTier: [2, 2, 3],
            speedMultiplier: 1.0,
            efficiencyBonusPct: 0,
            allowedMaterials: ["metal", "wood"],
            materials: ["metal", "wood"]
        },
        factory_basic: {
            tierLabel: "Basic Factory",
            roleDesc: "3-slot early-mid industrial mill supplying Metal, Wood, Seeds & Minerals.",
            unlockLevel: 2,
            slotsByTier: [3, 3, 4],
            speedMultiplier: 1.0,
            efficiencyBonusPct: 5,
            allowedMaterials: ["metal", "wood", "seeds", "minerals"],
            materials: ["metal", "wood", "seeds", "minerals"]
        },
        factory_mass: {
            tierLabel: "Mass Production Factory",
            roleDesc: "4-slot high-volume line producing Metal, Wood, Plastic, Seeds & Minerals.",
            unlockLevel: 3,
            slotsByTier: [4, 4, 5],
            speedMultiplier: 0.95,
            efficiencyBonusPct: 10,
            allowedMaterials: ["metal", "wood", "plastic", "seeds", "minerals"],
            materials: ["metal", "wood", "plastic", "seeds", "minerals"]
        },
        factory_hightech: {
            tierLabel: "High-Tech Factory",
            roleDesc: "5-slot modern industrial plant unlocked across all 6 raw materials.",
            unlockLevel: 4,
            slotsByTier: [5, 5, 5],
            speedMultiplier: 0.9,
            efficiencyBonusPct: 15,
            allowedMaterials: ["metal", "wood", "plastic", "seeds", "minerals", "chemicals"],
            materials: ["metal", "wood", "plastic", "seeds", "minerals", "chemicals"]
        },
        factory_nanotech: {
            tierLabel: "Nano-Tech Factory",
            roleDesc: "5-slot precision nano-fab with a 25% faster production speed bonus across all 6 raw materials.",
            unlockLevel: 5,
            slotsByTier: [5, 5, 5],
            speedMultiplier: 0.75,
            efficiencyBonusPct: 25,
            allowedMaterials: ["metal", "wood", "plastic", "seeds", "minerals", "chemicals"],
            materials: ["metal", "wood", "plastic", "seeds", "minerals", "chemicals"]
        },
        factory_powered: {
            tierLabel: "Powered Factory",
            roleDesc: "5-slot heavy powered facility with 30% faster timers & +40% powered efficiency XP/Coins bonus across all 6 materials.",
            unlockLevel: 5,
            slotsByTier: [5, 5, 5],
            speedMultiplier: 0.7,
            efficiencyBonusPct: 40,
            poweredCoinBonus: 6,
            allowedMaterials: ["metal", "wood", "plastic", "seeds", "minerals", "chemicals"],
            materials: ["metal", "wood", "plastic", "seeds", "minerals", "chemicals"]
        }
    };

    // Legacy saved factory IDs safely mapped onto the 6 true Industrial Factory profiles
    const LEGACY_FACTORY_MAP = {
        factory_bakery: "factory_small",
        factory_feed_mill: "factory_basic",
        factory_sugar: "factory_mass",
        factory_textile: "factory_hightech",
        industry_foundry: "factory_nanotech",
        factory_furniture: "factory_powered"
    };

    const COMMERCIAL_STORE_PROFILES = {
        shop_supplies:    { storeName: "Building Supplies Store", icon: "🧱", maxQueue: 3, unlockLevel: 1 },
        shop_hardware:    { storeName: "Hardware Store",          icon: "🛠️", maxQueue: 3, unlockLevel: 2 },
        community_market: { storeName: "Farmer's Market",         icon: "🥬", maxQueue: 3, unlockLevel: 3 },
        shop_furniture:   { storeName: "Furniture Store",         icon: "🪑", maxQueue: 3, unlockLevel: 4 },
        shop_garden:      { storeName: "Gardening Supplies",      icon: "🌿", maxQueue: 3, unlockLevel: 5 },
        shop_donut:       { storeName: "Donut Shop",              icon: "🍩", maxQueue: 3, unlockLevel: 6 },
        shop_fashion:     { storeName: "Fashion Store",           icon: "👗", maxQueue: 3, unlockLevel: 7 },
        shop_fastfood:    { storeName: "Fast Food Restaurant",    icon: "🍔", maxQueue: 3, unlockLevel: 8 },
        shop_appliances:  { storeName: "Home Appliances",         icon: "🔌", maxQueue: 3, unlockLevel: 9 },
        shop_sports:      { storeName: "Sports Shop",             icon: "🎾", maxQueue: 3, unlockLevel: 10 },
        shop_toy:         { storeName: "Toy Shop",                icon: "🧸", maxQueue: 3, unlockLevel: 11 },
        shop_restoration: { storeName: "Bureau of Restoration",   icon: "🏺", maxQueue: 3, unlockLevel: 12 },
        shop_country:     { storeName: "Country Store",           icon: "🧺", maxQueue: 3, unlockLevel: 13 },
        shop_dessert:     { storeName: "Dessert Shop",            icon: "🍰", maxQueue: 3, unlockLevel: 14 },
        shop_vu:          { storeName: "Vu's Random Generator",   icon: "🧪", maxQueue: 3, unlockLevel: 15 }
    };

    const LEGACY_COMMERCE_STORE_MAP = {
        commerce_cafe: "shop_toy",
        community_garage: "shop_hardware",
        community_music: "shop_appliances",
        community_theater: "shop_restoration",
        community_hotel: "shop_furniture",
        community_office: "shop_appliances"
    };

    const LEGACY_COMMERCIAL_RECIPE_MAP = {
        fruit_basket: "fruit_berries",
        organic_produce: "vegetables",
        cabinet: "cupboard",
        sapling: "tree_saplings",
        garden_plants: "grass",
        planter_box: "garden_furniture"
    };

    const COMMERCIAL_RECIPES = {
        // 1. Building Supplies Store (Lvl 1)
        nails: {
            id: "nails", name: "Nails", icon: "🪡", storeId: "shop_supplies",
            ingredients: { metal: 2 }, durationSec: 20, coinValue: 36, xpReward: 14, unlockLevel: 1
        },
        planks: {
            id: "planks", name: "Planks", icon: "🪵", storeId: "shop_supplies",
            ingredients: { wood: 2 }, durationSec: 25, coinValue: 42, xpReward: 16, unlockLevel: 1
        },
        bricks: {
            id: "bricks", name: "Bricks", icon: "🧱", storeId: "shop_supplies",
            ingredients: { minerals: 2 }, durationSec: 40, coinValue: 74, xpReward: 26, unlockLevel: 2
        },
        cement: {
            id: "cement", name: "Cement", icon: "🪣", storeId: "shop_supplies",
            ingredients: { minerals: 1, chemicals: 1 }, durationSec: 55, coinValue: 96, xpReward: 34, unlockLevel: 4
        },

        // 2. Hardware Store (Lvl 2)
        hammer: {
            id: "hammer", name: "Hammer", icon: "🔨", storeId: "shop_hardware",
            ingredients: { metal: 1, wood: 1 }, durationSec: 25, coinValue: 46, xpReward: 18, unlockLevel: 2
        },
        measuring_tape: {
            id: "measuring_tape", name: "Measuring Tape", icon: "📏", storeId: "shop_hardware",
            ingredients: { metal: 1, plastic: 1 }, durationSec: 35, coinValue: 62, xpReward: 22, unlockLevel: 3
        },
        shovel: {
            id: "shovel", name: "Shovel", icon: "⛏️", storeId: "shop_hardware",
            ingredients: { metal: 1, wood: 1, plastic: 1 }, durationSec: 45, coinValue: 82, xpReward: 28, unlockLevel: 3
        },

        // 3. Farmer's Market (Lvl 3)
        vegetables: {
            id: "vegetables", name: "Vegetables", icon: "🥕", storeId: "community_market",
            ingredients: { seeds: 2 }, durationSec: 30, coinValue: 56, xpReward: 20, unlockLevel: 3
        },
        flour_bag: {
            id: "flour_bag", name: "Flour Bag", icon: "🌾", storeId: "community_market",
            ingredients: { seeds: 2, wood: 1 }, durationSec: 38, coinValue: 70, xpReward: 25, unlockLevel: 3
        },
        fruit_berries: {
            id: "fruit_berries", name: "Fruit & Berries", icon: "🍓", storeId: "community_market",
            ingredients: { seeds: 2, minerals: 1 }, durationSec: 48, coinValue: 86, xpReward: 30, unlockLevel: 3
        },

        // 4. Furniture Store (Lvl 4)
        chair: {
            id: "chair", name: "Chair", icon: "🪑", storeId: "shop_furniture",
            ingredients: { wood: 2, metal: 1 }, durationSec: 35, coinValue: 72, xpReward: 24, unlockLevel: 4
        },
        table: {
            id: "table", name: "Table", icon: "🛋️", storeId: "shop_furniture",
            ingredients: { wood: 2, plastic: 1 }, durationSec: 45, coinValue: 88, xpReward: 30, unlockLevel: 4
        },
        cupboard: {
            id: "cupboard", name: "Cupboard", icon: "🗄️", storeId: "shop_furniture",
            ingredients: { wood: 2, minerals: 1 }, durationSec: 55, coinValue: 105, xpReward: 36, unlockLevel: 4
        },

        // 5. Gardening Supplies (Lvl 5)
        grass: {
            id: "grass", name: "Grass", icon: "🟩", storeId: "shop_garden",
            ingredients: { seeds: 2 }, durationSec: 30, coinValue: 58, xpReward: 22, unlockLevel: 5
        },
        tree_saplings: {
            id: "tree_saplings", name: "Tree Saplings", icon: "🌱", storeId: "shop_garden",
            ingredients: { seeds: 2, wood: 1 }, durationSec: 40, coinValue: 76, xpReward: 27, unlockLevel: 5
        },
        garden_furniture: {
            id: "garden_furniture", name: "Garden Furniture", icon: "🪴", storeId: "shop_garden",
            ingredients: { wood: 2, plastic: 1 }, durationSec: 52, coinValue: 96, xpReward: 34, unlockLevel: 5
        },

        // 6. Donut Shop (Lvl 6)
        donuts: {
            id: "donuts", name: "Donuts", icon: "🍩", storeId: "shop_donut",
            ingredients: { seeds: 2, chemicals: 1 }, durationSec: 42, coinValue: 92, xpReward: 32, unlockLevel: 6
        },
        green_smoothie: {
            id: "green_smoothie", name: "Green Smoothie", icon: "🥤", storeId: "shop_donut",
            ingredients: { seeds: 2, plastic: 1 }, durationSec: 36, coinValue: 80, xpReward: 28, unlockLevel: 6
        },
        bread_roll: {
            id: "bread_roll", name: "Bread Roll", icon: "🥖", storeId: "shop_donut",
            ingredients: { seeds: 2, wood: 1 }, durationSec: 34, coinValue: 74, xpReward: 26, unlockLevel: 6
        },

        // 7. Fashion Store (Lvl 7)
        cap: {
            id: "cap", name: "Cap", icon: "🧢", storeId: "shop_fashion",
            ingredients: { seeds: 2, plastic: 1 }, durationSec: 38, coinValue: 86, xpReward: 30, unlockLevel: 7
        },
        shoes: {
            id: "shoes", name: "Shoes", icon: "👟", storeId: "shop_fashion",
            ingredients: { plastic: 2, chemicals: 1 }, durationSec: 48, coinValue: 108, xpReward: 38, unlockLevel: 7
        },
        watch: {
            id: "watch", name: "Watch", icon: "⌚", storeId: "shop_fashion",
            ingredients: { metal: 2, minerals: 1 }, durationSec: 54, coinValue: 118, xpReward: 40, unlockLevel: 7
        },

        // 8. Fast Food Restaurant (Lvl 8)
        ice_cream_sandwich: {
            id: "ice_cream_sandwich", name: "Ice Cream Sandwich", icon: "🍨", storeId: "shop_fastfood",
            ingredients: { seeds: 2, chemicals: 1 }, durationSec: 42, coinValue: 98, xpReward: 34, unlockLevel: 8
        },
        pizza: {
            id: "pizza", name: "Pizza", icon: "🍕", storeId: "shop_fastfood",
            ingredients: { seeds: 2, wood: 1 }, durationSec: 40, coinValue: 90, xpReward: 31, unlockLevel: 8
        },
        burgers: {
            id: "burgers", name: "Burgers", icon: "🍔", storeId: "shop_fastfood",
            ingredients: { seeds: 2, minerals: 1 }, durationSec: 46, coinValue: 102, xpReward: 35, unlockLevel: 8
        },

        // 9. Home Appliances (Lvl 9)
        bbq_grill: {
            id: "bbq_grill", name: "BBQ Grill", icon: "🍖", storeId: "shop_appliances",
            ingredients: { metal: 2, minerals: 1 }, durationSec: 48, coinValue: 112, xpReward: 38, unlockLevel: 9
        },
        refrigerator: {
            id: "refrigerator", name: "Refrigerator", icon: "🧊", storeId: "shop_appliances",
            ingredients: { metal: 1, plastic: 1, chemicals: 1 }, durationSec: 60, coinValue: 138, xpReward: 46, unlockLevel: 9
        },
        lighting_system: {
            id: "lighting_system", name: "Lighting System", icon: "💡", storeId: "shop_appliances",
            ingredients: { metal: 2, chemicals: 1 }, durationSec: 54, coinValue: 124, xpReward: 42, unlockLevel: 9
        },

        // 10. Sports Shop (Lvl 10)
        tennis_racket: {
            id: "tennis_racket", name: "Tennis Racket", icon: "🎾", storeId: "shop_sports",
            ingredients: { wood: 2, plastic: 1 }, durationSec: 42, coinValue: 98, xpReward: 34, unlockLevel: 10
        },
        sports_drink: {
            id: "sports_drink", name: "Sports Drink", icon: "🧃", storeId: "shop_sports",
            ingredients: { seeds: 2, chemicals: 1 }, durationSec: 45, coinValue: 106, xpReward: 36, unlockLevel: 10
        },
        football_shoes: {
            id: "football_shoes", name: "Football Shoes", icon: "⚽", storeId: "shop_sports",
            ingredients: { plastic: 2, minerals: 1 }, durationSec: 52, coinValue: 122, xpReward: 42, unlockLevel: 10
        },

        // 11. Toy Shop (Lvl 11)
        letter_blocks: {
            id: "letter_blocks", name: "Letter Blocks", icon: "🧩", storeId: "shop_toy",
            ingredients: { wood: 2, chemicals: 1 }, durationSec: 44, coinValue: 108, xpReward: 38, unlockLevel: 11
        },
        kite: {
            id: "kite", name: "Kite", icon: "🪁", storeId: "shop_toy",
            ingredients: { wood: 2, plastic: 1 }, durationSec: 40, coinValue: 98, xpReward: 34, unlockLevel: 11
        },
        game_console: {
            id: "game_console", name: "Game Console", icon: "🎮", storeId: "shop_toy",
            ingredients: { metal: 1, plastic: 1, chemicals: 1 }, durationSec: 65, coinValue: 155, xpReward: 52, unlockLevel: 11
        },

        // 12. Bureau of Restoration (Lvl 12)
        wrought_iron: {
            id: "wrought_iron", name: "Wrought Iron", icon: "⛓️", storeId: "shop_restoration",
            ingredients: { metal: 2, minerals: 1 }, durationSec: 50, coinValue: 124, xpReward: 42, unlockLevel: 12
        },
        carved_wood: {
            id: "carved_wood", name: "Carved Wood", icon: "🪵", storeId: "shop_restoration",
            ingredients: { wood: 2, metal: 1 }, durationSec: 48, coinValue: 118, xpReward: 40, unlockLevel: 12
        },
        chiseled_stone: {
            id: "chiseled_stone", name: "Chiseled Stone", icon: "🗿", storeId: "shop_restoration",
            ingredients: { minerals: 2, metal: 1 }, durationSec: 56, coinValue: 136, xpReward: 46, unlockLevel: 12
        },

        // 13. Country Store (Lvl 13)
        wool_shirt: {
            id: "wool_shirt", name: "Wool Shirt", icon: "🧶", storeId: "shop_country",
            ingredients: { seeds: 2, chemicals: 1 }, durationSec: 48, coinValue: 122, xpReward: 42, unlockLevel: 13
        },
        picnic_basket: {
            id: "picnic_basket", name: "Picnic Basket", icon: "🧺", storeId: "shop_country",
            ingredients: { wood: 2, seeds: 1 }, durationSec: 46, coinValue: 116, xpReward: 40, unlockLevel: 13
        },
        apple_jam: {
            id: "apple_jam", name: "Apple Jam", icon: "🍎", storeId: "shop_country",
            ingredients: { seeds: 2, minerals: 1 }, durationSec: 52, coinValue: 130, xpReward: 44, unlockLevel: 13
        },

        // 14. Dessert Shop (Lvl 14)
        tiramisu: {
            id: "tiramisu", name: "Tiramisu", icon: "🍰", storeId: "shop_dessert",
            ingredients: { seeds: 2, chemicals: 1 }, durationSec: 54, coinValue: 142, xpReward: 48, unlockLevel: 14
        },
        churros: {
            id: "churros", name: "Churros", icon: "🥨", storeId: "shop_dessert",
            ingredients: { seeds: 2, wood: 1 }, durationSec: 44, coinValue: 120, xpReward: 40, unlockLevel: 14
        },
        berry_cake: {
            id: "berry_cake", name: "Berry Cake", icon: "🧁", storeId: "shop_dessert",
            ingredients: { seeds: 2, plastic: 1 }, durationSec: 50, coinValue: 132, xpReward: 45, unlockLevel: 14
        },

        // 15. Vu's Random Generator (Lvl 15)
        vu_wildcard: {
            id: "vu_wildcard", name: "Vu's Mystery Craft", icon: "🎰", storeId: "shop_vu",
            ingredients: { metal: 1, wood: 1, plastic: 1 }, durationSec: 45, coinValue: 190, xpReward: 65, bonusCoinsOnCollect: 25, yieldsBonusItem: true, unlockLevel: 15
        },
        vu_omega_bundle: {
            id: "vu_omega_bundle", name: "Omega Synergy Box", icon: "⚡", storeId: "shop_vu",
            ingredients: { metal: 1, wood: 1, plastic: 1, seeds: 1, minerals: 1, chemicals: 1 }, durationSec: 75, coinValue: 360, xpReward: 120, bonusCoinsOnCollect: 60, yieldsBonusItem: true, unlockLevel: 15
        }
    };

    const CITY_LEVEL_THRESHOLDS = [0, 50, 150, 300, 500, 750, 1050, 1400, 1800, 2250, 2750, 3300, 3900, 4600, 5400];
    const CITY_LEVEL_TITLES = {
        1: "SETTLEMENT",
        2: "TECH VILLAGE",
        3: "INNOVATION TOWN",
        4: "DIGITAL CITY",
        5: "METROPOLIS",
        6: "MEGA-CITADEL",
        7: "COMMERCE HUB",
        8: "TRADE CAPITAL",
        9: "TECH SKYLINE",
        10: "INDUSTRIAL CORE",
        11: "GLOBAL PORT",
        12: "HERITAGE METRO",
        13: "VALLEY CROWN",
        14: "ARTISAN PEAK",
        15: "OMEGA CITADEL"
    };

    window.RAW_MATERIALS = RAW_MATERIALS;
    window.COMMERCIAL_RECIPES = COMMERCIAL_RECIPES;
    window.FACTORY_PROFILES = FACTORY_PROFILES;
    window.COMMERCIAL_STORE_PROFILES = COMMERCIAL_STORE_PROFILES;

    // ------------------------------------------------------------------------
    // 2. CITY DISTRICTS CONFIGURATION
    // ------------------------------------------------------------------------
    const DISTRICTS = [
        {
            id: "d1",
            name: "Python Basics District",
            theme: "emerald",
            icon: "🌱",
            color: "#10b981",
            glowColor: "rgba(16, 185, 129, 0.4)",
            accentColor: "#34d399",
            centerTile: { col: 14, row: 4 },
            description: "Fundamental Python syntax: print(), variables, numbers, strings, and arithmetic.",
            unlocked: true,
            landmarkId: "b_spire",
            crisisId: "crisis_basics",
            buildings: ["b_syntax", "b_var", "b_str", "b_math", "b_spire"]
        },
        {
            id: "d2",
            name: "Logic & Control District",
            theme: "amber",
            icon: "⚡",
            color: "#f59e0b",
            glowColor: "rgba(245, 158, 11, 0.4)",
            accentColor: "#fbbf24",
            centerTile: { col: 14, row: 13 },
            description: "Control flow: Comparisons, booleans, if/elif/else decisions, and loops.",
            unlocked: false,
            prerequisiteDistrictId: "d1",
            prerequisiteText: "Complete Python Basics District",
            landmarkId: "b_reactor",
            crisisId: "crisis_logic",
            buildings: ["b_bool", "b_matrix", "b_loop", "b_iter", "b_reactor"]
        },
        {
            id: "d3",
            name: "Modular & Functions District",
            theme: "cyan",
            icon: "🔧",
            color: "#06b6d4",
            glowColor: "rgba(6, 182, 212, 0.4)",
            accentColor: "#38bdf8",
            centerTile: { col: 4, row: 4 },
            description: "Reusable modular code: def syntax, parameters, return values, and variable scope.",
            unlocked: false,
            prerequisiteDistrictId: "d2",
            prerequisiteText: "Complete Logic & Control District",
            landmarkId: "b_megacomplex",
            crisisId: "crisis_functions",
            buildings: ["b_forge", "b_depot", "b_scope", "b_megacomplex"]
        },
        {
            id: "d4",
            name: "Data Structures District",
            theme: "purple",
            icon: "📊",
            color: "#8b5cf6",
            glowColor: "rgba(139, 92, 246, 0.4)",
            accentColor: "#a78bfa",
            centerTile: { col: 4, row: 13 },
            description: "Data architectures: Lists, indexing, slicing, immutable tuples, and dictionaries.",
            unlocked: false,
            prerequisiteDistrictId: "d3",
            prerequisiteText: "Complete Modular & Functions District",
            landmarkId: "b_citadel",
            crisisId: "crisis_data",
            buildings: ["b_list", "b_tuple", "b_dict", "b_citadel"]
        },
        {
            id: "d5",
            name: "OOP & Architecture District",
            theme: "rose",
            icon: "⚙️",
            color: "#ec4899",
            glowColor: "rgba(236, 72, 153, 0.4)",
            accentColor: "#f472b6",
            centerTile: { col: 8, row: 15 },
            description: "Object-oriented systems: Classes, __init__, self attributes, methods, and inheritance.",
            unlocked: false,
            prerequisiteDistrictId: "d4",
            prerequisiteText: "Complete Data Structures District",
            landmarkId: "b_monolith",
            crisisId: "crisis_oop",
            buildings: ["b_blueprint", "b_ctor", "b_methods", "b_inherit", "b_monolith"]
        },
        {
            id: "civic",
            name: "Central Civic Plaza",
            theme: "gold",
            icon: "🏛️",
            color: "#f59e0b",
            glowColor: "rgba(245, 158, 11, 0.4)",
            accentColor: "#fde047",
            centerTile: { col: 9, row: 9 },
            description: "Metropolitan Civic Core: Daily Hub, Trophy Plaza, Debugging Lab, and Pinnacle Tower.",
            unlocked: true,
            landmarkId: "b_pinnacle",
            buildings: ["b_pinnacle", "b_daily", "b_trophy", "b_debug"]
        }
    ];

    // ------------------------------------------------------------------------
    // 3. BUILDINGS CONFIGURATION (27 Distinct Buildings across 6 Districts)
    // Enriched with Zones, Production Supply Chains, and Architectural Stages
    // ------------------------------------------------------------------------
    const BUILDINGS = {
        // --- District 1: Basics ---
        b_syntax: {
            id: "b_syntax",
            name: "Syntax Gateway",
            districtId: "d1",
            category: "residential",
            col: 13, row: 3,
            height: 65,
            icon: "⛩️",
            concept: "Python Introduction & print()",
            description: "The primary entrance to Python World. Houses arriving tech pioneers and emits clean console streams.",
            takeaway: "Python code is executed line-by-line; print() outputs values directly to stdout.",
            totalStages: 3,
            questions: ["l1-mcq-000", "l1-mcq-001", "l1-mcq-input"],
            stages: [
                { name: "Site Excavation & Foundation Base", questionId: "l1-mcq-000" },
                { name: "Structural Logic Framing", questionId: "l1-mcq-001" },
                { name: "Console Gateway Commissioning", questionId: "l1-mcq-input" }
            ],
            urbanRole: { popCapacity: 150, serviceDemand: { power: 15, water: 10 } },
            status: "available",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },
        b_var: {
            id: "b_var",
            name: "Variable Foundry",
            districtId: "d1",
            category: "industrial",
            col: 15, row: 3,
            height: 75,
            icon: "🏭",
            concept: "Variables & Data Types",
            description: "Forges named memory labels and casts high-grade silicon wafers for city electronics.",
            takeaway: "Variables bind names to values using the assignment operator (=) without declarations.",
            totalStages: 3,
            questions: ["l1-code-001", "l1-mcq-003", "l1-mcq-002"],
            stages: [
                { name: "Cleanroom Foundation Slab", questionId: "l1-code-001" },
                { name: "Variable Ingot Casting Gantry", questionId: "l1-mcq-003" },
                { name: "Silicon Wafer Fabrication Line", questionId: "l1-mcq-002" }
            ],
            urbanRole: {
                produces: { id: "silicon", name: "Silicon Wafers", icon: "🪨", amount: 5 },
                serviceDemand: { power: 25, water: 15 }
            },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },
        b_str: {
            id: "b_str",
            name: "String Atelier Lofts",
            districtId: "d1",
            category: "residential",
            col: 13, row: 5,
            height: 70,
            icon: "📜",
            concept: "Strings & Concatenation",
            description: "Residential ateliers for text engineers, refining characters, quotes, and string operations.",
            takeaway: "Strings are ordered characters enclosed in quotes; concatenate them safely with + or f-strings.",
            totalStages: 3,
            questions: ["l1-mcq-007", "l1-output-002", "l1-output-005"],
            stages: [
                { name: "Textile Concrete Footings", questionId: "l1-mcq-007" },
                { name: "Unicode Architectural Framing", questionId: "l1-output-002" },
                { name: "Concatenation Loft Handover", questionId: "l1-output-005" }
            ],
            urbanRole: { popCapacity: 200, serviceDemand: { power: 20, water: 15 } },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },
        b_math: {
            id: "b_math",
            name: "Arithmetic Power Station",
            districtId: "d1",
            category: "service",
            col: 15, row: 5,
            height: 85,
            icon: "⚡",
            concept: "Numbers & Math Operators",
            description: "Generates municipal electricity via integer, float, floor division, and modulo operations.",
            takeaway: "// calculates integer floor division, % returns remainder, and / yields floats.",
            totalStages: 3,
            questions: ["l1-output-001", "l1-mcq-004", "l1-mcq-num"],
            stages: [
                { name: "Turbine Well Substructure", questionId: "l1-output-001" },
                { name: "Operator Alternator Coupling", questionId: "l1-mcq-004" },
                { name: "High-Voltage Grid Synchronization", questionId: "l1-mcq-num" }
            ],
            urbanRole: { serviceOutput: { type: "power", amount: 120 } },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },
        b_spire: {
            id: "b_spire",
            name: "Foundation Spire",
            districtId: "d1",
            category: "landmark",
            col: 14, row: 4,
            height: 120,
            icon: "🗼",
            isLandmark: true,
            concept: "District 1 Landmark Monument",
            description: "The soaring monument proving full mastery of Python fundamental syntax.",
            takeaway: "Mastery of basics creates the unbreakable bedrock for advanced system design.",
            totalStages: 2,
            questions: ["l1-bug-001", "h-boss-001"],
            stages: [
                { name: "Bedrock Anchor Pylons", questionId: "l1-bug-001" },
                { name: "Syntax Crown Illumination", questionId: "h-boss-001" }
            ],
            urbanRole: { isLandmark: true, popBonus: 300 },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },

        // --- District 2: Logic & Control ---
        b_bool: {
            id: "b_bool",
            name: "Boolean Switchboard",
            districtId: "d2",
            category: "service",
            col: 13, row: 12,
            height: 65,
            icon: "🎛️",
            concept: "Comparisons & Booleans",
            description: "Evaluates condition switches to route execution pathways and regulate grid flow.",
            takeaway: "Comparison operators (==, !=, <, >) always evaluate to True or False.",
            totalStages: 3,
            questions: ["l2-mcq-002", "l2-mcq-003", "l2-mcq-001"],
            stages: [
                { name: "Switchboard Conduit Trenching", questionId: "l2-mcq-002" },
                { name: "Binary Relay Terminal Rack", questionId: "l2-mcq-003" },
                { name: "Boolean Grid Routing Commission", questionId: "l2-mcq-001" }
            ],
            urbanRole: { serviceDemand: { power: 15, water: 5 } },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },
        b_matrix: {
            id: "b_matrix",
            name: "Decision Matrix Plaza",
            districtId: "d2",
            category: "commercial",
            col: 15, row: 12,
            height: 80,
            icon: "🔀",
            concept: "if / elif / else Branching",
            description: "Commercial plaza assembling building kits by routing silicon through automated logic branches.",
            takeaway: "Python uses indentation to define code blocks under if/elif/else statements.",
            totalStages: 3,
            questions: ["l2-bug-001", "l2-output-006", "l2-mcq-007"],
            stages: [
                { name: "Plaza Foundation Platform", questionId: "l2-bug-001" },
                { name: "Branching Conveyor Atrium", questionId: "l2-output-006" },
                { name: "Automated Kit Assembly Floor", questionId: "l2-mcq-007" }
            ],
            urbanRole: {
                crafts: { consumes: "silicon", amount: 2, produces: "construction_kits", producesAmount: 2, name: "Construction Kits", icon: "🏗️" },
                serviceDemand: { power: 20, water: 10 }
            },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },
        b_loop: {
            id: "b_loop",
            name: "Loop Hydro-Cooling Station",
            districtId: "d2",
            category: "service",
            col: 13, row: 14,
            height: 75,
            icon: "🔄",
            concept: "while Loops & Conditions",
            description: "Pumps continuous recirculating cooling water through municipal heat exchangers while active.",
            takeaway: "while loops run as long as their condition is True; update variables to avoid infinite loops.",
            totalStages: 3,
            questions: ["l2-output-003", "l3-mcq-004", "l2-output-008"],
            stages: [
                { name: "Reservoir Intake Caisson", questionId: "l2-output-003" },
                { name: "Impeller Pump Ring Installation", questionId: "l3-mcq-004" },
                { name: "Loop Hydro Pressure Commissioning", questionId: "l2-output-008" }
            ],
            urbanRole: { serviceOutput: { type: "water", amount: 150 } },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },
        b_iter: {
            id: "b_iter",
            name: "Iteration Tower Residences",
            districtId: "d2",
            category: "residential",
            col: 15, row: 14,
            height: 90,
            icon: "🔁",
            concept: "for Loops & range()",
            description: "High-density residential tower stepping cleanly through residential tiers and family suites.",
            takeaway: "for item in sequence steps cleanly through each element in order.",
            totalStages: 3,
            questions: ["l2-code-002", "l2-output-004", "l2-mcq-008"],
            stages: [
                { name: "Multi-Tier Column Pier Foundation", questionId: "l2-code-002" },
                { name: "Modular Floor Range Extrusion", questionId: "l2-output-004" },
                { name: "Skybridge Step Commissioning", questionId: "l2-mcq-008" }
            ],
            urbanRole: { popCapacity: 250, serviceDemand: { power: 25, water: 20 } },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },
        b_reactor: {
            id: "b_reactor",
            name: "Logic Core Reactor",
            districtId: "d2",
            category: "landmark",
            col: 14, row: 13,
            height: 130,
            icon: "⚛️",
            isLandmark: true,
            concept: "District 2 Landmark Monument",
            description: "The pulsing reactor of algorithmic control, generating massive electrical reserves for the metropolis.",
            takeaway: "Combining branching with loops empowers code to solve any dynamic problem.",
            totalStages: 2,
            questions: ["r-boss-001", "r-boss-002"],
            stages: [
                { name: "Magnetic Core Containment Vault", questionId: "r-boss-001" },
                { name: "Algorithmic Ignition Sequence", questionId: "r-boss-002" }
            ],
            urbanRole: { serviceOutput: { type: "power", amount: 250 }, popBonus: 400 },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },

        // --- District 3: Modular & Functions ---
        b_forge: {
            id: "b_forge",
            name: "Function Forge",
            districtId: "d3",
            category: "industrial",
            col: 3, row: 3,
            height: 75,
            icon: "🧪",
            concept: "Function Definition (def)",
            description: "Industrial plant casting reusable modular logic circuits with parameter specifications.",
            takeaway: "Functions package code into reusable blocks, reducing redundancy and complexity.",
            totalStages: 3,
            questions: ["l2-code-001", "l3-bug-001", "l2-code-004"],
            stages: [
                { name: "Induction Smelter Footings", questionId: "l2-code-001" },
                { name: "Parameter Casting Machinery", questionId: "l3-bug-001" },
                { name: "Logic Circuit Fabrication Line", questionId: "l2-code-004" }
            ],
            urbanRole: {
                produces: { id: "circuits", name: "Logic Circuits", icon: "🔌", amount: 4 },
                serviceDemand: { power: 30, water: 20 }
            },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },
        b_depot: {
            id: "b_depot",
            name: "Hardware & Logic Depot",
            districtId: "d3",
            category: "industrial",
            col: 5, row: 3,
            height: 70,
            icon: "📦",
            concept: "return Statement & Outputs",
            description: "Logistics terminal producing structural steel girders and dispatching return values to callers.",
            takeaway: "The return statement hands back data to the caller and instantly terminates function execution.",
            totalStages: 3,
            questions: ["l2-output-002", "l2-mcq-009", "l2-output-009"],
            stages: [
                { name: "Heavy Cargo Bay Excavation", questionId: "l2-output-002" },
                { name: "Overhead Gantry Crane Assembly", questionId: "l2-mcq-009" },
                { name: "Return Dispatch Dock Startup", questionId: "l2-output-009" }
            ],
            urbanRole: {
                produces: { id: "steel", name: "Structural Steel", icon: "🔩", amount: 4 },
                serviceDemand: { power: 25, water: 15 }
            },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },
        b_scope: {
            id: "b_scope",
            name: "Scope Observatory Condos",
            districtId: "d3",
            category: "residential",
            col: 3, row: 5,
            height: 85,
            icon: "🔭",
            concept: "Local vs Global Scope",
            description: "Residential observatory tower where variables and citizens find their clear architectural bounds.",
            takeaway: "Variables declared inside a function are local and inaccessible from the outside scope.",
            totalStages: 3,
            questions: ["l2-mcq-010", "l2-output-007", "l2-output-001"],
            stages: [
                { name: "Dome Foundation Basements", questionId: "l2-mcq-010" },
                { name: "Curvature Telescope Framing", questionId: "l2-output-007" },
                { name: "Observatory Penthouse Handover", questionId: "l2-output-001" }
            ],
            urbanRole: { popCapacity: 300, serviceDemand: { power: 30, water: 20 } },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },
        b_megacomplex: {
            id: "b_megacomplex",
            name: "Engineering Megacomplex",
            districtId: "d3",
            category: "landmark",
            col: 5, row: 5,
            height: 125,
            icon: "🏢",
            isLandmark: true,
            concept: "District 3 Landmark Monument",
            description: "Unified corporate headquarters for modular architecture and municipal engineering.",
            takeaway: "Modular functions are the architectural pillars of scalable software engineering.",
            totalStages: 2,
            questions: ["r-boss-003", "r-boss-004"],
            stages: [
                { name: "Megacomplex Core Caisson", questionId: "r-boss-003" },
                { name: "Modular Spire Integration", questionId: "r-boss-004" }
            ],
            urbanRole: { isLandmark: true, popBonus: 500 },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },

        // --- District 4: Data Structures ---
        b_list: {
            id: "b_list",
            name: "List Logistics Hub",
            districtId: "d4",
            category: "commercial",
            col: 3, row: 12,
            height: 75,
            icon: "📋",
            concept: "Lists & Dynamic Sequences",
            description: "Commercial logistics terminal assembling construction materials from incoming circuit shipments.",
            takeaway: "Lists [] are mutable ordered sequences accessed by 0-based integer indexes.",
            totalStages: 3,
            questions: ["l2-mcq-004", "l3-output-001", "l3-mcq-005"],
            stages: [
                { name: "High-Bay Slab Foundation", questionId: "l2-mcq-004" },
                { name: "Automated Sorting Array", questionId: "l3-output-001" },
                { name: "Index Distribution Depot Startup", questionId: "l3-mcq-005" }
            ],
            urbanRole: {
                crafts: { consumes: "circuits", amount: 2, produces: "construction_kits", producesAmount: 3, name: "Construction Kits", icon: "🏗️" },
                serviceDemand: { power: 25, water: 15 }
            },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },
        b_tuple: {
            id: "b_tuple",
            name: "Tuple Vault Residences",
            districtId: "d4",
            category: "residential",
            col: 5, row: 12,
            height: 80,
            icon: "🔒",
            concept: "Immutable Tuples",
            description: "Fortified residential apartments preserving permanent, unchangeable municipal heritage records.",
            takeaway: "Tuples () cannot be altered after creation, providing data safety and performance.",
            totalStages: 3,
            questions: ["l3-mcq-001", "l3-mcq-007", "l3-code-003"],
            stages: [
                { name: "Bedrock Vault Sub-Basement", questionId: "l3-mcq-001" },
                { name: "Reinforced Concrete Core Walls", questionId: "l3-mcq-007" },
                { name: "Immutable Residence Commissioning", questionId: "l3-code-003" }
            ],
            urbanRole: { popCapacity: 350, serviceDemand: { power: 30, water: 25 } },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },
        b_dict: {
            id: "b_dict",
            name: "Dictionary Index Hub",
            districtId: "d4",
            category: "industrial",
            col: 3, row: 14,
            height: 85,
            icon: "🗄️",
            concept: "Key-Value Dictionaries",
            description: "High-speed associative lookup engine casting refined silicon units with rapid hash lookups.",
            takeaway: "Dictionaries {} store key:value pairs for lightning-fast hash lookups.",
            totalStages: 3,
            questions: ["l3-code-001", "l3-mcq-003", "l3-output-004"],
            stages: [
                { name: "Hash Array Basement Grid", questionId: "l3-code-001" },
                { name: "Associative Index Processor", questionId: "l3-mcq-003" },
                { name: "Key-Value Bus Activation", questionId: "l3-output-004" }
            ],
            urbanRole: {
                produces: { id: "silicon", name: "Silicon Wafers", icon: "🪨", amount: 6 },
                serviceDemand: { power: 30, water: 20 }
            },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },
        b_citadel: {
            id: "b_citadel",
            name: "Data Citadel Tower",
            districtId: "d4",
            category: "landmark",
            col: 5, row: 14,
            height: 135,
            icon: "🏰",
            isLandmark: true,
            concept: "District 4 Landmark Monument",
            description: "Imposing fortress storing the city's structured information archives and master census.",
            takeaway: "Choosing the correct data structure is half of effective software architecture.",
            totalStages: 2,
            questions: ["b-boss-001", "b-boss-002"],
            stages: [
                { name: "Fortress Rampart Footings", questionId: "b-boss-001" },
                { name: "Citadel Archive Crown", questionId: "b-boss-002" }
            ],
            urbanRole: { isLandmark: true, popBonus: 600 },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },

        // --- District 5: OOP & Architecture ---
        b_blueprint: {
            id: "b_blueprint",
            name: "Blueprint Design Academy",
            districtId: "d5",
            category: "tech",
            col: 7, row: 14,
            height: 80,
            icon: "📐",
            concept: "Classes & Objects",
            description: "Architectural design guild standardizing class blueprints for all instantiated city objects.",
            takeaway: "A class defines a blueprint; an object is an instantiated reality created from it.",
            totalStages: 3,
            questions: ["l3-mcq-002", "l3-code-002", "l3-output-005"],
            stages: [
                { name: "Class Template Foundation", questionId: "l3-mcq-002" },
                { name: "Drafting Studio Wings", questionId: "l3-code-002" },
                { name: "Object Instantiation Lab Startup", questionId: "l3-output-005" }
            ],
            urbanRole: { serviceDemand: { power: 20, water: 10 } },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },
        b_ctor: {
            id: "b_ctor",
            name: "Constructor Laboratory",
            districtId: "d5",
            category: "industrial",
            col: 9, row: 14,
            height: 85,
            icon: "🧬",
            concept: "__init__() Constructor & self",
            description: "Initializes unique object instances, casting specialized structural steel with personalized attributes.",
            takeaway: "The __init__ method runs on creation; self points to the specific object instance.",
            totalStages: 3,
            questions: ["l3-mcq-008", "l3-code-004", "l3-output-006"],
            stages: [
                { name: "Excavation & Sub-Structure", questionId: "l3-mcq-008" },
                { name: "Instance Attribute Injection Rig", questionId: "l3-code-004" },
                { name: "Constructor Steel Foundry Handover", questionId: "l3-output-006" }
            ],
            urbanRole: {
                produces: { id: "steel", name: "Structural Steel", icon: "🔩", amount: 6 },
                serviceDemand: { power: 35, water: 25 }
            },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },
        b_methods: {
            id: "b_methods",
            name: "Method Dynamics Substation",
            districtId: "d5",
            category: "service",
            col: 7, row: 16,
            height: 90,
            icon: "⚙️",
            concept: "Instance Methods",
            description: "Programs dynamic behaviors and automated state transitions inside metropolitan utility networks.",
            takeaway: "Methods are functions inside a class that operate directly on the object's self state.",
            totalStages: 3,
            questions: ["l3-output-003", "l3-mcq-009", "l3-code-005"],
            stages: [
                { name: "Substation Relay Foundations", questionId: "l3-output-003" },
                { name: "Method Bus Switching Banks", questionId: "l3-mcq-009" },
                { name: "Dynamic Dispatch Commissioning", questionId: "l3-code-005" }
            ],
            urbanRole: { serviceDemand: { power: 20, water: 10 } },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },
        b_inherit: {
            id: "b_inherit",
            name: "Heritage Heights Condos",
            districtId: "d5",
            category: "residential",
            col: 9, row: 16,
            height: 95,
            icon: "🏛️",
            concept: "Subclasses & Inheritance",
            description: "Premier condominiums inheriting classic architectural base styles and specializing with rooftop gardens.",
            takeaway: "Inheritance allows subclasses to inherit and specialize behaviors via super().",
            totalStages: 3,
            questions: ["l3-mcq-010", "l3-code-006", "l3-output-007"],
            stages: [
                { name: "Heritage Foundation Pylons", questionId: "l3-mcq-010" },
                { name: "Base Class Concrete Frame", questionId: "l3-code-006" },
                { name: "Subclass Penthouse Commissioning", questionId: "l3-output-007" }
            ],
            urbanRole: { popCapacity: 450, serviceDemand: { power: 35, water: 30 } },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },
        b_monolith: {
            id: "b_monolith",
            name: "Cybernetic Monolith",
            districtId: "d5",
            category: "landmark",
            col: 8, row: 15,
            height: 140,
            icon: "🤖",
            isLandmark: true,
            concept: "District 5 Landmark Monument",
            description: "Pinnacle monument of object-oriented architecture and autonomous urban systems.",
            takeaway: "Object orientation encapsulates complexity and models real-world ecosystems.",
            totalStages: 2,
            questions: ["b-boss-003", "b-boss-004"],
            stages: [
                { name: "Titanium Monolith Sub-Base", questionId: "b-boss-003" },
                { name: "Cybernetic Core Illumination", questionId: "b-boss-004" }
            ],
            urbanRole: { isLandmark: true, popBonus: 800 },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        },

        // --- Civic Hub (Central Plaza) ---
        b_daily: {
            id: "b_daily",
            name: "Daily Engineering Hub",
            districtId: "civic",
            category: "civic",
            col: 10, row: 8,
            height: 90,
            icon: "📅",
            isCivic: true,
            actionType: "daily_build",
            concept: "Daily Coding Challenge",
            description: "City dispatch center for the daily engineering challenge.",
            takeaway: "Consistent daily engineering practice solidifies long-term programming mastery.",
            status: "completed",
            currentStage: 1,
            totalStages: 1,
            urbanRole: { isCivic: true }
        },
        b_trophy: {
            id: "b_trophy",
            name: "Trophy Plaza & Hall of Records",
            districtId: "civic",
            category: "civic",
            col: 8, row: 10,
            height: 85,
            icon: "🏆",
            isCivic: true,
            actionType: "achievements",
            concept: "Achievements & High Scores",
            description: "Exhibits permanent unlocked badges, streaks, and personal records.",
            takeaway: "Review your milestones to track your progress from novice to expert.",
            status: "completed",
            currentStage: 1,
            totalStages: 1,
            urbanRole: { isCivic: true }
        },
        b_debug: {
            id: "b_debug",
            name: "Debugging & Review Lab",
            districtId: "civic",
            category: "civic",
            col: 10, row: 10,
            height: 80,
            icon: "📖",
            isCivic: true,
            actionType: "mistake_review",
            concept: "Mistake Review & Diagnostics",
            description: "Interactive diagnostic lab to review previous challenge mistakes safely.",
            takeaway: "Analyzing mistakes is where real engineering mastery is forged.",
            status: "completed",
            currentStage: 1,
            totalStages: 1,
            urbanRole: { isCivic: true }
        },
        b_pinnacle: {
            id: "b_pinnacle",
            name: "Python Pinnacle Tower",
            districtId: "civic",
            category: "landmark",
            col: 8, row: 8,
            height: 175,
            icon: "👑",
            isLandmark: true,
            concept: "Supreme World Landmark",
            description: "The radiant golden spire of Python mastery, crowned when all 5 districts thrive.",
            takeaway: "Complete mastery of Python unlocks full creative architectural potential.",
            totalStages: 1,
            questions: ["l3-boss-001"],
            stages: [
                { name: "Crowning of the Python Pinnacle", questionId: "l3-boss-001" }
            ],
            urbanRole: { isLandmark: true, popBonus: 2000 },
            status: "locked",
            currentStage: 0,
            productionState: "idle",
            hasIncident: false,
            incidentData: null
        }
    };

    // ------------------------------------------------------------------------
    // 4. ROAD GRID & TERRAIN TILES DEFINITION
    // ------------------------------------------------------------------------
    function isRoad(col, row) {
        if (col === 9 || row === 9) return true;
        if ((col === 7 || col === 11) && row >= 7 && row <= 11) return true;
        if ((row === 7 || row === 11) && col >= 7 && col <= 11) return true;
        if ((col === 12 || col === 16) && row >= 2 && row <= 6) return true;
        if ((row === 2 || row === 6) && col >= 12 && col <= 16) return true;
        if ((col === 12 || col === 16) && row >= 11 && row <= 15) return true;
        if ((row === 11 || row === 15) && col >= 12 && col <= 16) return true;
        if ((col === 2 || col === 6) && row >= 2 && row <= 6) return true;
        if ((row === 2 || row === 6) && col >= 2 && col <= 6) return true;
        if ((col === 2 || col === 6) && row >= 11 && row <= 15) return true;
        if ((row === 11 || row === 15) && col >= 2 && col <= 6) return true;
        if ((col === 6 || col === 10) && row >= 13 && row <= 17) return true;
        if ((row === 13 || row === 17) && col >= 6 && col <= 10) return true;
        return false;
    }

    function isWater(col, row) {
        return col === 0 || row === 0 || col === GRID_SIZE - 1 || row === GRID_SIZE - 1;
    }

    function getTileDistrict(col, row) {
        if (col >= 12 && col <= 16 && row >= 2 && row <= 6) return "d1";
        if (col >= 12 && col <= 16 && row >= 11 && row <= 15) return "d2";
        if (col >= 2 && col <= 6 && row >= 2 && row <= 6) return "d3";
        if (col >= 2 && col <= 6 && row >= 11 && row <= 15) return "d4";
        if (col >= 6 && col <= 10 && row >= 13 && row <= 17) return "d5";
        if (col >= 7 && col <= 11 && row >= 7 && row <= 11) return "civic";
        return null;
    }

    // ------------------------------------------------------------------------
    // 5. CAMERA & VIEWPORT CONTROLLER
    // ------------------------------------------------------------------------
    const Camera = {
        x: 0,
        y: 120,
        zoom: 1.05,
        minZoom: 0.55,
        maxZoom: 1.85,
        isDragging: false,
        dragStartX: 0,
        dragStartY: 0,
        dragCamStartX: 0,
        dragCamStartY: 0,
        activeTouches: 0,
        touchDistanceStart: 0,
        touchZoomStart: 1.05,

        clampZoom(z) {
            return Math.min(this.maxZoom, Math.max(this.minZoom, z));
        },

        getZoomLabel() {
            const pct = Math.round(this.zoom * 100);
            if (this.zoom <= 0.75) return `${pct}% • City Overview`;
            if (this.zoom >= 1.45) return `${pct}% • Street Level`;
            return `${pct}% • District View`;
        }
    };

    // ------------------------------------------------------------------------
    // 6. MAIN CITY ENGINE OBJECT
    // ------------------------------------------------------------------------
    const CityEngine = {
        camera: Camera,
        districts: DISTRICTS,
        buildings: BUILDINGS,
        selectedBuildingId: null,
        activeChallengeBuildingId: null,
        viewport: null,
        svg: null,
        cameraRoot: null,
        vehiclesTimer: null,
        economyTickTimer: null,
        lastKnownCityLevel: 1,
        _levelInitialized: false,

        // Core City Economy State (Phase 2A)
        economy: {
            codeCoins: 250,
            goods: 10,
            lastTickAt: Date.now()
        },

        // Data-Driven Industrial Raw Inventory, Commercial Finished Goods & Queues
        rawInventory: Object.assign({}, DEFAULT_RAW_INVENTORY),
        finishedInventory: {},
        productionQueues: {},
        _activeProductionContext: null,
        _productionTimer: null,

        // Urban Simulation-Lite State
        inventory: {
            silicon: 5,
            circuits: 2,
            steel: 4,
            construction_kits: 3
        },
        services: {
            powerCapacity: 120,
            powerDemand: 45,
            waterCapacity: 150,
            waterDemand: 35,
            powerShortage: false,
            waterShortage: false
        },
        conceptMastery: {},
        vehicles: [
            { id: "v1", type: "artery_v", col: 9, row: 1, dir: 1, color: "#38bdf8", label: "LOGISTICS 01" },
            { id: "v2", type: "artery_h", col: 1, row: 9, dir: 1, color: "#4ade80", label: "SUPPLY 02" },
            { id: "v3", type: "ring_d1", col: 12, row: 2, step: 0, color: "#fbbf24", label: "TECH 03" }
        ],

        init() {
            this.viewport = document.getElementById("city-viewport");
            this.svg = document.getElementById("city-svg");
            this.cameraRoot = document.getElementById("city-camera-root");

            if (window.CityCanvas && typeof window.CityCanvas.init === "function") {
                window.CityCanvas.init("city-viewport");
            }

            if (!this.viewport || !this.svg || !this.cameraRoot) {
                console.warn("CityEngine: Viewport elements missing.");
                return;
            }

            this.lastKnownCityLevel = this.getCityLevel();
            this._levelInitialized = true;
            this.updateServices();
            this.bindEvents();
            this.render();
            this.updateHUD();
            if (!window.CityCanvas?.canvas) this.initVehicles();
            this.startEconomyTick();

            // Center on District 1 initially
            if (!window.CityCanvas?.canvas) this.centerOnDistrict("d1");

            // City Overview Modal triggers (Population chip, Health/Utilities pill, Income pill, Bottom-left Overview icon)
            const openOverview = () => this.openCityOverviewModal();

            const incomePill = document.getElementById("hud-income-pill");
            if (incomePill) {
                incomePill.addEventListener("click", (e) => {
                    e.stopPropagation();
                    if (document.getElementById("city-budget")) CityBudget.open();
                    else openOverview();
                });
            }
            const healthPill = document.getElementById("coc-health-pill");
            if (healthPill) {
                healthPill.addEventListener("click", () => window.CityUI ? CityUI.services() : openOverview());
            }
            const popChip = document.getElementById("city-pop-text");
            if (popChip) {
                popChip.addEventListener("click", openOverview);
                popChip.addEventListener("keydown", (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openOverview();
                    }
                });
            }
            const overviewHudBtn = document.getElementById("hud-overview-btn");
            if (overviewHudBtn) {
                overviewHudBtn.addEventListener("click", openOverview);
            }

            const overviewClose = document.getElementById("city-overview-close");
            const overviewReturn = document.getElementById("city-overview-return-btn");
            const overviewModal = document.getElementById("city-overview-modal");
            if (overviewClose) overviewClose.addEventListener("click", () => this.closeCityOverviewModal());
            if (overviewReturn) overviewReturn.addEventListener("click", () => this.closeCityOverviewModal());
            if (overviewModal) {
                overviewModal.addEventListener("click", (e) => {
                    if (e.target === overviewModal) this.closeCityOverviewModal();
                });
            }

            // Production Modal Listeners
            const prodClose = document.getElementById("city-production-close");
            const prodModal = document.getElementById("city-production-modal");
            if (prodClose) prodClose.addEventListener("click", () => this.closeProductionPanel());
            if (prodModal) {
                prodModal.addEventListener("click", (e) => {
                    if (e.target === prodModal) this.closeProductionPanel();
                });
            }

            // Bind Guide Modal
            const guideBtn = document.getElementById("hud-guide-btn");
            const guideModal = document.getElementById("city-guide-modal");
            const guideClose = document.getElementById("guide-modal-close");
            const guideStart = document.getElementById("guide-start-btn");

            if (guideBtn && guideModal) {
                guideBtn.addEventListener("click", () => {
                    guideModal.style.display = "flex";
                });
            }
            if (guideClose && guideModal) {
                guideClose.addEventListener("click", () => {
                    guideModal.style.display = "none";
                });
            }
            if (guideStart && guideModal) {
                guideStart.addEventListener("click", () => {
                    guideModal.style.display = "none";
                });
            }
        },

        initVehicles() {
            if (this.vehiclesTimer) clearInterval(this.vehiclesTimer);
            this.vehiclesTimer = setInterval(() => {
                // Update vehicle 1 along col 9
                const v1 = this.vehicles[0];
                v1.row += 0.25 * v1.dir;
                if (v1.row >= 16) { v1.row = 16; v1.dir = -1; }
                if (v1.row <= 1) { v1.row = 1; v1.dir = 1; }

                // Update vehicle 2 along row 9
                const v2 = this.vehicles[1];
                v2.col += 0.25 * v2.dir;
                if (v2.col >= 16) { v2.col = 16; v2.dir = -1; }
                if (v2.col <= 1) { v2.col = 1; v2.dir = 1; }

                // Update vehicle 3 along D1 ring (12,2 -> 16,2 -> 16,6 -> 12,6)
                const v3 = this.vehicles[2];
                v3.step = (v3.step || 0) + 0.2;
                const totalRing = 16; // 4 + 4 + 4 + 4
                const cur = v3.step % totalRing;
                if (cur < 4) { v3.col = 12 + cur; v3.row = 2; }
                else if (cur < 8) { v3.col = 16; v3.row = 2 + (cur - 4); }
                else if (cur < 12) { v3.col = 16 - (cur - 8); v3.row = 6; }
                else { v3.col = 12; v3.row = 6 - (cur - 12); }

                this.updateVehiclesSvg();
            }, 120);
        },

        // Render full isometric scene with painter's depth sorting
        render() {
            if (window.CityCanvas && typeof window.CityCanvas.render === "function") {
                window.CityCanvas.render();
            }

            if (!this.cameraRoot) return;

            const items = [];

            for (let c = 0; c < GRID_SIZE; c++) {
                for (let r = 0; r < GRID_SIZE; r++) {
                    const depth = c + r;
                    const water = isWater(c, r);
                    const road = !water && isRoad(c, r);
                    const districtId = getTileDistrict(c, r);

                    items.push({
                        type: "tile",
                        col: c,
                        row: r,
                        depth: depth,
                        isWater: water,
                        isRoad: road,
                        districtId: districtId
                    });
                }
            }

            Object.values(this.buildings).forEach(b => {
                items.push({
                    type: "building",
                    building: b,
                    col: b.col,
                    row: b.row,
                    depth: b.col + b.row + 0.5
                });
            });

            // Painter's algorithm sort
            items.sort((a, b) => a.depth - b.depth);

            let svgHtml = "";
            svgHtml += `
            <defs>
                <filter id="tile-shadow" x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="#020617" flood-opacity="0.5"/>
                </filter>
                <filter id="neon-glow" x="-30%" y="-30%" width="160%" height="160%">
                    <feGaussianBlur stdDeviation="4" result="blur"/>
                    <feComposite in="SourceGraphic" in2="blur" operator="over"/>
                </filter>
                <linearGradient id="road-grad-h" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#1e293b"/>
                    <stop offset="100%" stop-color="#0f172a"/>
                </linearGradient>
                <linearGradient id="water-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#0284c7"/>
                    <stop offset="50%" stop-color="#0369a1"/>
                    <stop offset="100%" stop-color="#075985"/>
                </linearGradient>
            </defs>`;

            items.forEach(item => {
                if (item.type === "tile") {
                    svgHtml += this.renderTileSvg(item);
                } else if (item.type === "building") {
                    svgHtml += this.renderBuildingSvg(item.building);
                }
            });

            // Layer for autonomous vehicles
            svgHtml += `<g id="vehicles-layer"></g>`;

            // Overlays: Quest markers & Selection rings
            svgHtml += this.renderOverlayMarkers();

            this.cameraRoot.innerHTML = svgHtml;
            this.updateCameraTransform();
            this.updateVehiclesSvg();
            this.bindBuildingClicks();
        },

        updateVehiclesSvg() {
            const vLayer = document.getElementById("vehicles-layer");
            if (!vLayer) return;

            let html = "";
            this.vehicles.forEach(v => {
                const pos = isoToScreen(v.col, v.row, 6);
                html += `
                <g class="city-vehicle" transform="translate(${pos.x}, ${pos.y})">
                    <ellipse cx="0" cy="0" rx="9" ry="5" fill="#090d16" opacity="0.6"/>
                    <polygon points="0,-7 7,-3 0,1 -7,-3" fill="${v.color}" stroke="#ffffff" stroke-width="1"/>
                    <circle cx="0" cy="-3" r="2.5" fill="#ffffff" filter="url(#neon-glow)"/>
                </g>`;
            });
            vLayer.innerHTML = html;
        },

        renderTileSvg(tile) {
            const pos = isoToScreen(tile.col, tile.row, 0);
            const top = `${pos.x},${pos.y - HALF_H}`;
            const right = `${pos.x + HALF_W},${pos.y}`;
            const bottom = `${pos.x},${pos.y + HALF_H}`;
            const left = `${pos.x - HALF_W},${pos.y}`;
            const pts = `${top} ${right} ${bottom} ${left}`;

            if (tile.isWater) {
                return `
                <g class="iso-tile tile-water" data-col="${tile.col}" data-row="${tile.row}">
                    <polygon points="${pts}" fill="url(#water-grad)" opacity="0.9"/>
                    <polygon points="${pts}" fill="none" stroke="rgba(56, 189, 248, 0.25)" stroke-width="0.8"/>
                </g>`;
            }

            if (tile.isRoad) {
                return `
                <g class="iso-tile tile-road" data-col="${tile.col}" data-row="${tile.row}">
                    <polygon points="${pts}" fill="url(#road-grad-h)" stroke="rgba(148, 163, 184, 0.15)" stroke-width="0.8"/>
                    <line x1="${pos.x}" y1="${pos.y - 6}" x2="${pos.x}" y2="${pos.y + 6}" stroke="#0284c7" stroke-width="1.8" stroke-dasharray="3,3" opacity="0.85"/>
                    <circle cx="${pos.x}" cy="${pos.y}" r="1.5" fill="#38bdf8" filter="url(#neon-glow)"/>
                </g>`;
            }

            let fill = "#0b1220";
            let stroke = "rgba(30, 41, 59, 0.4)";
            const district = tile.districtId ? this.districts.find(d => d.id === tile.districtId) : null;

            if (district) {
                if (district.unlocked) {
                    fill = `rgba(${this.hexToRgb(district.color)}, 0.12)`;
                    stroke = `rgba(${this.hexToRgb(district.color)}, 0.35)`;
                } else {
                    fill = "#060a12";
                    stroke = "rgba(71, 85, 105, 0.2)";
                }
            }

            return `
            <g class="iso-tile tile-ground" data-col="${tile.col}" data-row="${tile.row}">
                <polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="0.8"/>
                <circle cx="${pos.x}" cy="${pos.y}" r="0.9" fill="rgba(56, 189, 248, 0.4)"/>
            </g>`;
        },

        renderBuildingSvg(b) {
            const district = this.districts.find(d => d.id === b.districtId);
            const isDistrictLocked = district && !district.unlocked;
            const currentStage = b.currentStage || 0;
            const totalStages = b.totalStages || 1;
            const isCompleted = b.status === "completed" || currentStage >= totalStages;
            const isSelected = this.selectedBuildingId === b.id;
            const isAvailable = b.status === "available" && !isCompleted;
            const isUnderConstruction = b.status === "under_construction" || (currentStage > 0 && !isCompleted);
            const isLocked = isDistrictLocked || b.status === "locked";

            const basePos = isoToScreen(b.col, b.row, 0);

            // Ground Slab
            const slabH = 12;
            const slabPos = isoToScreen(b.col, b.row, slabH);
            const slabTop = `${slabPos.x},${slabPos.y - HALF_H}`;
            const slabRight = `${slabPos.x + HALF_W},${slabPos.y}`;
            const slabBottom = `${slabPos.x},${slabPos.y + HALF_H}`;
            const slabLeft = `${slabPos.x - HALF_W},${slabPos.y}`;

            const slabGroundRight = `${basePos.x + HALF_W},${basePos.y}`;
            const slabGroundBottom = `${basePos.x},${basePos.y + HALF_H}`;
            const slabGroundLeft = `${basePos.x - HALF_W},${basePos.y}`;

            let svg = `<g class="iso-building-wrapper iso-building ${isCompleted ? 'building-completed' : 'building-active'} ${isSelected ? 'selected' : ''}" id="wrap-${b.id}" data-building-id="${b.id}" tabindex="0" role="button" aria-label="${b.name} (${b.status})">`;

            // Elevation base
            svg += `
            <g class="building-slab">
                <polygon points="${slabLeft} ${slabBottom} ${slabGroundBottom} ${slabGroundLeft}" fill="#0f172a" stroke="rgba(148, 163, 184, 0.2)"/>
                <polygon points="${slabBottom} ${slabRight} ${slabGroundRight} ${slabGroundBottom}" fill="#090d16" stroke="rgba(148, 163, 184, 0.2)"/>
                <polygon points="${slabTop} ${slabRight} ${slabBottom} ${slabLeft}" fill="${isAvailable ? 'rgba(56, 189, 248, 0.2)' : '#1e293b'}" stroke="rgba(148, 163, 184, 0.35)"/>
            </g>`;

            // 1. LOCKED PLOT
            if (isLocked) {
                svg += `
                <g class="building-locked-wireframe" data-building-id="${b.id}" tabindex="0" role="button" aria-label="${b.name} (Locked)">
                    <circle cx="${slabPos.x}" cy="${slabPos.y}" r="15" fill="#0f172a" stroke="#475569" stroke-width="1.5"/>
                    <text x="${slabPos.x}" y="${slabPos.y + 5}" text-anchor="middle" font-size="14" fill="#94a3b8">🔒</text>
                </g>`;
                svg += `</g>`;
                return svg;
            }

            // 2. AVAILABLE / UNBUILT FOUNDATION
            if (isAvailable && currentStage === 0) {
                svg += `
                <g class="building-available-plot" data-building-id="${b.id}" tabindex="0" role="button" aria-label="${b.name} (Ready to Build)">
                    <polygon points="${slabTop} ${slabRight} ${slabBottom} ${slabLeft}" fill="rgba(245, 158, 11, 0.15)" stroke="#f59e0b" stroke-width="2" stroke-dasharray="6,4" class="pulse-indicator"/>
                    <circle cx="${slabPos.x}" cy="${slabPos.y}" r="18" fill="#1e293b" stroke="#f59e0b" stroke-width="2"/>
                    <text x="${slabPos.x}" y="${slabPos.y + 6}" text-anchor="middle" font-size="16">🔨</text>
                </g>`;
                svg += `</g>`;
                return svg;
            }

            // 3. UNDER CONSTRUCTION OR COMPLETED
            const stagePct = isCompleted ? 1 : Math.max(0.3, currentStage / totalStages);
            const actualH = Math.max(30, Math.round(b.height * stagePct));
            const roofPos = isoToScreen(b.col, b.row, slabH + actualH);

            const rTop = `${roofPos.x},${roofPos.y - (HALF_H * 0.75)}`;
            const rRight = `${roofPos.x + (HALF_W * 0.75)},${roofPos.y}`;
            const rBottom = `${roofPos.x},${roofPos.y + (HALF_H * 0.75)}`;
            const rLeft = `${roofPos.x - (HALF_W * 0.75)},${roofPos.y}`;

            const bLeft = `${slabPos.x - (HALF_W * 0.75)},${slabPos.y}`;
            const bBottom = `${slabPos.x},${slabPos.y + (HALF_H * 0.75)}`;
            const bRight = `${slabPos.x + (HALF_W * 0.75)},${slabPos.y}`;

            let primaryColor = district ? district.color : "#38bdf8";
            let wallLeftFill = "#0f172a";
            let wallRightFill = "#090d16";
            let roofFill = "#1e293b";

            if (b.category === "industrial") {
                roofFill = "#334155";
                wallLeftFill = "#1e293b";
                wallRightFill = "#0f172a";
            } else if (b.category === "residential") {
                roofFill = "#1e3a8a";
                wallLeftFill = "#0f172a";
                wallRightFill = "#0a0f1d";
            } else if (b.category === "service") {
                roofFill = "#701a75";
                wallLeftFill = "#3b0764";
                wallRightFill = "#2e0854";
            } else if (b.isLandmark) {
                roofFill = "#f59e0b";
                wallLeftFill = "#78350f";
                wallRightFill = "#451a03";
            }

            svg += `
            <g class="building-structure">
                <!-- Drop shadow -->
                <polygon points="${bLeft} ${bBottom} ${slabGroundBottom} ${slabGroundLeft}" fill="rgba(0,0,0,0.4)" filter="url(#tile-shadow)"/>

                <!-- Left Wall -->
                <polygon points="${rLeft} ${rBottom} ${bBottom} ${bLeft}" fill="${wallLeftFill}" stroke="${primaryColor}" stroke-opacity="0.5" stroke-width="1.2"/>

                <!-- Right Wall -->
                <polygon points="${rBottom} ${rRight} ${bRight} ${bBottom}" fill="${wallRightFill}" stroke="${primaryColor}" stroke-opacity="0.3" stroke-width="1.2"/>

                <!-- Roof -->
                <polygon points="${rTop} ${rRight} ${rBottom} ${rLeft}" fill="${roofFill}" stroke="${primaryColor}" stroke-width="1.8" class="b-roof"/>`;

            // Visual Accents: Windows / Neon Grids
            if (isCompleted) {
                // Windows on left facade
                svg += `
                <line x1="${(parseFloat(rLeft.split(',')[0]) + parseFloat(rBottom.split(',')[0]))/2}" 
                      y1="${(parseFloat(rLeft.split(',')[1]) + parseFloat(rBottom.split(',')[1]))/2}" 
                      x2="${(parseFloat(bLeft.split(',')[0]) + parseFloat(bBottom.split(',')[0]))/2}" 
                      y2="${(parseFloat(bLeft.split(',')[1]) + parseFloat(bBottom.split(',')[1]))/2}" 
                      stroke="${primaryColor}" stroke-width="1.5" stroke-dasharray="4,4" opacity="0.8"/>`;

                // Roof Accent
                svg += `
                <circle cx="${roofPos.x}" cy="${roofPos.y}" r="${b.isLandmark ? 9 : 6}" fill="${primaryColor}" filter="url(#neon-glow)"/>
                <line x1="${roofPos.x}" y1="${roofPos.y}" x2="${roofPos.x}" y2="${roofPos.y - 14}" stroke="#ffffff" stroke-width="2"/>
                <circle cx="${roofPos.x}" cy="${roofPos.y - 14}" r="2" fill="#ef4444" class="blinking-beacon"/>`;
            }

            // Construction Scaffolding if under construction
            if (isUnderConstruction) {
                svg += `
                <g class="construction-scaffolding">
                    <line x1="${bLeft.split(',')[0]}" y1="${bLeft.split(',')[1]}" x2="${rLeft.split(',')[0]}" y2="${rLeft.split(',')[1]}" stroke="#f59e0b" stroke-width="2" stroke-dasharray="4,3"/>
                    <line x1="${bRight.split(',')[0]}" y1="${bRight.split(',')[1]}" x2="${rRight.split(',')[0]}" y2="${rRight.split(',')[1]}" stroke="#f59e0b" stroke-width="2" stroke-dasharray="4,3"/>
                    <line x1="${bBottom.split(',')[0]}" y1="${bBottom.split(',')[1]}" x2="${rBottom.split(',')[0]}" y2="${rBottom.split(',')[1]}" stroke="#f59e0b" stroke-width="2" stroke-dasharray="4,3"/>
                </g>`;
            }

            // Status Floating Badge above Roof
            let badgeIcon = b.icon || "🏛️";
            let badgeBg = "#1e293b";
            let badgeBorder = primaryColor;

            if (b.hasIncident) {
                badgeIcon = "⚠️";
                badgeBg = "#7f1d1d";
                badgeBorder = "#ef4444";
            } else if (b.productionState === "ready_to_collect") {
                badgeIcon = "📦";
                badgeBg = "#065f46";
                badgeBorder = "#10b981";
            } else if (isUnderConstruction) {
                badgeIcon = "🔨";
                badgeBg = "#78350f";
                badgeBorder = "#f59e0b";
            }

            svg += `
                <g class="building-badge-group pulse-badge" transform="translate(${roofPos.x}, ${roofPos.y - 28})">
                    <circle cx="0" cy="0" r="13" fill="${badgeBg}" stroke="${badgeBorder}" stroke-width="2"/>
                    <text x="0" y="4.5" text-anchor="middle" font-size="12">${badgeIcon}</text>
                </g>
            </g>`;

            svg += `</g>`;
            return svg;
        },

        renderOverlayMarkers() {
            let svg = "";

            // Pulsing Ring for Selected Building
            if (this.selectedBuildingId) {
                const b = this.buildings[this.selectedBuildingId];
                if (b) {
                    const pos = isoToScreen(b.col, b.row, 0);
                    svg += `
                    <ellipse cx="${pos.x}" cy="${pos.y}" rx="${HALF_W * 1.1}" ry="${HALF_H * 1.1}" 
                             fill="none" stroke="#38bdf8" stroke-width="3" stroke-dasharray="6,4" 
                             class="pulsing-selection-ring"/>`;
                }
            }

            // Active Quest / Build Next Marker
            const nextBuildId = this.findNextRecommendedBuildingId();
            if (nextBuildId && nextBuildId !== this.selectedBuildingId) {
                const nb = this.buildings[nextBuildId];
                if (nb) {
                    const nPos = isoToScreen(nb.col, nb.row, nb.height + 45);
                    svg += `
                    <g class="active-quest-marker" transform="translate(${nPos.x}, ${nPos.y})">
                        <polygon points="0,0 -8,-14 8,-14" fill="#f59e0b"/>
                        <rect x="-38" y="-36" width="76" height="18" rx="9" fill="#0f172a" stroke="#f59e0b" stroke-width="1.5"/>
                        <text x="0" y="-23" text-anchor="middle" font-size="9" font-weight="bold" fill="#fbbf24">BUILD NEXT</text>
                    </g>`;
                }
            }

            return svg;
        },

        findNextRecommendedBuildingId() {
            // Find first available or under construction building in unlocked districts
            for (let d of this.districts) {
                if (!d.unlocked) continue;
                for (let bId of d.buildings) {
                    const b = this.buildings[bId];
                    if (b && !b.isCivic && b.status !== "completed" && b.status !== "locked") {
                        return b.id;
                    }
                }
            }
            return null;
        },

        bindBuildingClicks() {
            const wrappers = document.querySelectorAll(".iso-building-wrapper, .iso-building, .building-locked-wireframe, .building-available-plot");
            wrappers.forEach(el => {
                const bId = el.getAttribute("data-building-id");
                if (!bId) return;

                el.onclick = (e) => {
                    e.stopPropagation();
                    this.selectBuilding(bId, true);
                };

                el.onkeydown = (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        this.selectBuilding(bId, true);
                    }
                };
            });
        },

        bindEvents() {
            // Only the legacy SVG viewport needs these pan, pinch and button handlers.
            if (window.CityCanvas?.canvas) return;
            // Camera Mouse Drag
            this.viewport.addEventListener("mousedown", (e) => {
                if (e.target.closest(".camera-controls-panel, .district-jump-nav, .building-inspect-panel, #city-canvas, .city-contextual-inspector, .city-bottom-dock, .city-dock-subbar")) return;
                Camera.isDragging = true;
                Camera.dragStartX = e.clientX;
                Camera.dragStartY = e.clientY;
                Camera.dragCamStartX = Camera.x;
                Camera.dragCamStartY = Camera.y;
            });

            window.addEventListener("mousemove", (e) => {
                if (!Camera.isDragging) return;
                const dx = (e.clientX - Camera.dragStartX) / Camera.zoom;
                const dy = (e.clientY - Camera.dragStartY) / Camera.zoom;
                Camera.x = Camera.dragCamStartX - dx;
                Camera.y = Camera.dragCamStartY - dy;
                this.updateCameraTransform();
            });

            window.addEventListener("mouseup", () => {
                Camera.isDragging = false;
            });

            // Wheel Zoom
            this.viewport.addEventListener("wheel", (e) => {
                if (e.target.id === "city-canvas") return;
                e.preventDefault();
                const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
                Camera.zoom = Camera.clampZoom(Camera.zoom * zoomFactor);
                this.updateCameraTransform();
                this.updateCameraHUD();
            }, { passive: false });

            // Mobile Touch Support
            this.viewport.addEventListener("touchstart", (e) => {
                if (e.target.closest(".camera-controls-panel, .district-jump-nav, .building-inspect-panel, #city-canvas, .city-contextual-inspector, .city-bottom-dock, .city-dock-subbar")) return;
                if (e.touches.length === 1) {
                    Camera.isDragging = true;
                    Camera.dragStartX = e.touches[0].clientX;
                    Camera.dragStartY = e.touches[0].clientY;
                    Camera.dragCamStartX = Camera.x;
                    Camera.dragCamStartY = Camera.y;
                } else if (e.touches.length === 2) {
                    Camera.isDragging = false;
                    const dx = e.touches[0].clientX - e.touches[1].clientX;
                    const dy = e.touches[0].clientY - e.touches[1].clientY;
                    Camera.touchDistanceStart = Math.hypot(dx, dy);
                    Camera.touchZoomStart = Camera.zoom;
                }
            }, { passive: true });

            this.viewport.addEventListener("touchmove", (e) => {
                if (Camera.isDragging && e.touches.length === 1) {
                    const dx = (e.touches[0].clientX - Camera.dragStartX) / Camera.zoom;
                    const dy = (e.touches[0].clientY - Camera.dragStartY) / Camera.zoom;
                    Camera.x = Camera.dragCamStartX - dx;
                    Camera.y = Camera.dragCamStartY - dy;
                    this.updateCameraTransform();
                } else if (e.touches.length === 2 && Camera.touchDistanceStart > 0) {
                    const dx = e.touches[0].clientX - e.touches[1].clientX;
                    const dy = e.touches[0].clientY - e.touches[1].clientY;
                    const dist = Math.hypot(dx, dy);
                    const scale = dist / Camera.touchDistanceStart;
                    Camera.zoom = Camera.clampZoom(Camera.touchZoomStart * scale);
                    this.updateCameraTransform();
                    this.updateCameraHUD();
                }
            }, { passive: true });

            this.viewport.addEventListener("touchend", () => {
                Camera.isDragging = false;
                Camera.touchDistanceStart = 0;
            });

            // Camera Floating Buttons
            const btnZoomIn = document.getElementById("cam-zoom-in");
            const btnZoomOut = document.getElementById("cam-zoom-out");
            const btnRecenter = document.getElementById("cam-recenter");
            const btnOverview = document.getElementById("cam-overview");

            if (btnZoomIn) {
                btnZoomIn.addEventListener("click", () => {
                    Camera.zoom = Camera.clampZoom(Camera.zoom * 1.25);
                    this.updateCameraTransform();
                    this.updateCameraHUD();
                });
            }

            if (btnZoomOut) {
                btnZoomOut.addEventListener("click", () => {
                    Camera.zoom = Camera.clampZoom(Camera.zoom * 0.8);
                    this.updateCameraTransform();
                    this.updateCameraHUD();
                });
            }

            if (btnRecenter) {
                btnRecenter.addEventListener("click", () => {
                    this.recenterCamera();
                });
            }

            if (btnOverview) {
                btnOverview.addEventListener("click", () => {
                    this.viewCityOverview();
                });
            }

            // District Jump Navigation Pills
            const pills = document.querySelectorAll(".district-pill");
            pills.forEach(pill => {
                pill.addEventListener("click", (e) => {
                    pills.forEach(p => p.classList.remove("active"));
                    pill.classList.add("active");

                    const jumpKey = pill.getAttribute("data-jump");
                    if (jumpKey === "overview") {
                        this.viewCityOverview();
                    } else {
                        this.centerOnDistrict(jumpKey);
                    }
                });
            });

            // Recenter on Spacebar
            window.addEventListener("keydown", (e) => {
                if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
                if (e.code === "Space") {
                    e.preventDefault();
                    this.recenterCamera();
                }
            });
        },

        updateCameraTransform() {
            if (window.CityCanvas?.canvas) return;
            if (!this.svg || !this.cameraRoot) return;

            const rect = this.viewport.getBoundingClientRect();
            const viewW = rect.width || window.innerWidth;
            const viewH = rect.height || (window.innerHeight - 64);

            const vLeft = Camera.x - (viewW / (2 * Camera.zoom));
            const vTop = Camera.y - (viewH / (2 * Camera.zoom));
            const vWidth = viewW / Camera.zoom;
            const vHeight = viewH / Camera.zoom;

            this.svg.setAttribute("viewBox", `${vLeft} ${vTop} ${vWidth} ${vHeight}`);
        },

        updateCameraHUD() {
            if (window.CityCanvas?.canvas) return window.CityCanvas.updateZoomBadge();
            const zoomBadge = document.getElementById("cam-zoom-badge");
            if (zoomBadge) {
                zoomBadge.textContent = Camera.getZoomLabel();
            }
        },

        recenterCamera() {
            if (window.CityCanvas?.canvas) return window.CityCanvas.recenter();
            this.centerOnDistrict("civic");
        },

        viewCityOverview() {
            if (window.CityCanvas?.canvas) return window.CityCanvas.overview();
            Camera.x = 0;
            Camera.y = 480;
            Camera.zoom = 0.65;
            this.updateCameraTransform();
            this.updateCameraHUD();
        },

        centerOnDistrict(districtId) {
            if (window.CityCanvas?.canvas) return window.CityCanvas.recenter();
            const district = this.districts.find(d => d.id === districtId);
            if (!district) return;

            const tilePos = isoToScreen(district.centerTile.col, district.centerTile.row, 0);
            Camera.x = tilePos.x;
            Camera.y = tilePos.y;
            Camera.zoom = 1.05;
            this.updateCameraTransform();
            this.updateCameraHUD();
        },

        centerOnCoord(col, row, zoomLevel = 1.25) {
            if (window.CityCanvas?.canvas) return window.CityCanvas.recenter(zoomLevel, {x:col,y:row});
            const tilePos = isoToScreen(col, row, 30);
            Camera.x = tilePos.x;
            Camera.y = tilePos.y;
            Camera.zoom = zoomLevel;
            this.updateCameraTransform();
            this.updateCameraHUD();
        },

        // --------------------------------------------------------------------
        // 7. CORE CITY ECONOMY, DISTRICT UNLOCKS & URBAN SERVICES (PHASE 2A)
        // --------------------------------------------------------------------
        getCodeCoins() {
            return Math.max(0, Math.floor(this.economy.codeCoins ?? 250));
        },

        getGoods() {
            return Math.max(0, Math.floor(this.economy.goods ?? 10));
        },

        addCodeCoins(amount) {
            if (!Number.isFinite(amount) || amount <= 0) return this.getCodeCoins();
            this.economy.codeCoins = this.getCodeCoins() + Math.floor(amount);
            this.updateHUD();
            return this.economy.codeCoins;
        },

        spendCodeCoins(amount) {
            const cost = Math.max(0, Math.floor(amount));
            if (this.getCodeCoins() < cost) return false;
            this.economy.codeCoins = this.getCodeCoins() - cost;
            this.updateHUD();
            return true;
        },

        addGoods(amount) {
            if (!Number.isFinite(amount) || amount <= 0) return this.getGoods();
            this.economy.goods = this.getGoods() + Math.floor(amount);
            this.updateHUD();
            return this.economy.goods;
        },

        spendGoods(amount) {
            const qty = Math.max(0, Math.floor(amount));
            if (this.getGoods() < qty) return false;
            this.economy.goods = this.getGoods() - qty;
            this.updateHUD();
            return true;
        },

        getCityLevelInfo() {
            let legacyCompleted = 0;
            Object.values(this.buildings).forEach(b => {
                if (!b.isCivic && (b.status === "completed" || (b.currentStage >= b.totalStages))) {
                    legacyCompleted++;
                }
            });

            const rawTotalXp = typeof window.getTotalXp === "function" ? window.getTotalXp() : (window.totalXp || 0);
            const totalXp = Math.max(rawTotalXp || 0, window.checkpointXp || 0);
            let xpLevel = 1;
            for (let i = CITY_LEVEL_THRESHOLDS.length - 1; i >= 0; i--) {
                if (totalXp >= CITY_LEVEL_THRESHOLDS[i]) {
                    xpLevel = i + 1;
                    break;
                }
            }

            let legacyLevel = 1;
            if (legacyCompleted >= 18) legacyLevel = 6;
            else if (legacyCompleted >= 14) legacyLevel = 5;
            else if (legacyCompleted >= 9) legacyLevel = 4;
            else if (legacyCompleted >= 5) legacyLevel = 3;
            else if (legacyCompleted >= 2) legacyLevel = 2;

            const level = Math.max(xpLevel, legacyLevel);
            const maxLevel = CITY_LEVEL_THRESHOLDS.length;
            const nextLevelXp = level < maxLevel ? CITY_LEVEL_THRESHOLDS[level] : null;
            const title = CITY_LEVEL_TITLES[level] || "OMEGA CITADEL";

            return {
                level,
                title,
                label: `LEVEL ${level} • ${title}`,
                totalXp,
                nextLevelXp
            };
        },

        getCityLevel() {
            return this.getCityLevelInfo().level;
        },

        getXpBonusMultiplier() {
            if (window.CityCanvas && typeof window.CityCanvas.getCityStats === "function") {
                const stats = window.CityCanvas.getCityStats();
                return 1 + (stats.xpBonusPct || 0) / 100;
            }
            return 1;
        },

        onCanvasChanged() {
            this.updateHUD(true);
            if (window.CityQuestManager && typeof window.CityQuestManager.refresh === "function") {
                window.CityQuestManager.refresh();
            }
            if (window.CityCrisisManager && typeof window.CityCrisisManager.checkMilestones === "function") {
                window.CityCrisisManager.checkMilestones();
            }
        },

        startEconomyTick() {
            if (this.economyTickTimer) clearInterval(this.economyTickTimer);
            this.nextGoodsAt = performance.now() + 10000;
            this.economyTickTimer = setInterval(() => {
                const now = performance.now();
                if (document.hidden) {
                    this.nextGoodsAt += 1000;
                    return;
                }
                CityBudget.sample(now);
                if (now >= this.nextGoodsAt) {
                    this.nextGoodsAt = now + 10000;
                    this.processEconomyTick();
                } else if (CityBudget.due()) {
                    const coins = CityBudget.payout(window.CityCanvas.getCityStats());
                    this.economy.codeCoins = this.getCodeCoins() + coins;
                    this.updateHUD();
                    window.saveGameProgress();
                }
                CityBudget.countdown();
            }, 1000);
        },

        processEconomyTick() {
            if (!window.CityCanvas || !Array.isArray(window.CityCanvas.grid) || window.CityCanvas.grid.length === 0) {
                return null;
            }

            const city = window.CityCanvas.getCityStats();
            Object.assign(this.services, city.services);
            const { goodsPerTick: goodsProduced, goodsConsumedPerTick: goodsConsumed } = city;
            const coinsEarned = CityBudget.payout(city);
            if (coinsEarned > 0) {
                this.economy.codeCoins = this.getCodeCoins() + coinsEarned;
            }
            this.economy.goods = Math.max(0, this.getGoods() - goodsConsumed + goodsProduced);
            this.economy.lastTickAt = Date.now();

            this.updateHUD();

            if (window.CityCanvas.selectedTile && window.CityCanvas.selectedBuilding &&
                window.CityCanvas.inspectorEl && window.CityCanvas.inspectorEl.style.display === "block") {
                const { x, y } = window.CityCanvas.selectedTile;
                window.CityCanvas.showInspector(window.CityCanvas.selectedBuilding, x, y);
            }

            if (coinsEarned > 0 || goodsProduced > 0) {
                const incomePill = document.getElementById("hud-income-pill");
                if (incomePill) {
                    incomePill.classList.remove("income-tick-pulse");
                    void incomePill.offsetWidth;
                    incomePill.classList.add("income-tick-pulse");
                }
            }

            if (window.CityCrisisManager && typeof window.CityCrisisManager.onEconomyTick === "function") {
                window.CityCrisisManager.onEconomyTick();
            }

            if (window.saveGameProgress) window.saveGameProgress();
            return { coinsEarned, goodsProduced, goodsConsumed };
        },

        updateCityServices() {
            return this.updateServices();
        },

        updateServices() {
            Object.assign(this.services, this.calculateServices());
        },

        previewPowerCapacity(additionalOutput) {
            return this.calculateServices(additionalOutput).powerCapacity;
        },

        calculateServices(additionalPower = 0, canvasStats = null) {
            let powerCap = 60; // base solar microgrid
            let waterCap = 80; // base aquifer
            let powerDem = 0;
            let waterDem = 0;

            Object.values(this.buildings).forEach(b => {
                if (b.status === "completed" || (b.currentStage >= b.totalStages)) {
                    if (b.urbanRole && b.urbanRole.serviceOutput) {
                        if (b.urbanRole.serviceOutput.type === "power") {
                            powerCap += b.urbanRole.serviceOutput.amount;
                        }
                        if (b.urbanRole.serviceOutput.type === "water") {
                            waterCap += b.urbanRole.serviceOutput.amount;
                        }
                    }
                    if (b.urbanRole && b.urbanRole.serviceDemand) {
                        powerDem += b.urbanRole.serviceDemand.power || 0;
                        waterDem += b.urbanRole.serviceDemand.water || 0;
                    }
                }
            });

            const canvas = window.CityCanvas;
            const cStats = canvasStats || (canvas?.grid?.length ? canvas.getCityStats() : null);
            if (cStats) {
                powerCap += cStats.powerCapacity - 60 + additionalPower;
                waterCap += cStats.waterCapacity - 80;
                powerDem += cStats.powerDemand;
                waterDem += cStats.waterDemand;
            }

            return {
                powerCapacity: powerCap,
                powerDemand: powerDem,
                waterCapacity: waterCap,
                waterDemand: waterDem,
                powerShortage: powerDem > powerCap,
                waterShortage: waterDem > waterCap
            };
        },

        produceGoods(buildingId) {
            const b = this.buildings[buildingId];
            if (!b || !b.urbanRole || !b.urbanRole.produces) return { success: false, reason: "invalid_building" };

            b.productionState = "producing";
            b.isProducing = true;
            this.spawnFloatingToast(`PRODUCTION STARTED: ${b.urbanRole.produces.name} ⚡`, b);

            setTimeout(() => {
                b.productionState = "ready_to_collect";
                b.isProducing = false;
                this.render();
                if (this.selectedBuildingId === b.id) {
                    this.showBuildingInspectionPanel(b);
                }
            }, 1000);

            this.render();
            if (this.selectedBuildingId === b.id) {
                this.showBuildingInspectionPanel(b);
            }
            return { success: true, state: "producing" };
        },

        collectGoods(buildingId) {
            const b = this.buildings[buildingId];
            if (!b || !b.urbanRole || !b.urbanRole.produces) return { success: false, reason: "invalid_building" };

            const item = b.urbanRole.produces;
            this.inventory[item.id] = (this.inventory[item.id] || 0) + item.amount;
            b.productionState = "idle";
            b.isProducing = false;

            if (window.AudioManager) window.AudioManager.playSound("click");
            this.spawnFloatingToast(`+${item.amount} ${item.name.toUpperCase()} COLLECTED! ${item.icon}`, b);

            this.render();
            this.updateHUD();
            this.showBuildingInspectionPanel(b);
            if (window.saveGameProgress) window.saveGameProgress();
            return { success: true, item: item };
        },

        craftConstructionKits(buildingId) {
            const b = this.buildings[buildingId];
            if (!b || !b.urbanRole || !b.urbanRole.crafts) return { success: false, reason: "invalid_building" };

            const craft = b.urbanRole.crafts;
            const consumedRes = craft.consumes;
            const consumedAmount = craft.amount;

            if ((this.inventory[consumedRes] || 0) < consumedAmount) {
                this.spawnFloatingToast(`⚠️ Insufficient ${consumedRes.toUpperCase()}! Produce more first.`, b);
                return { success: false, reason: "insufficient_materials" };
            }

            this.inventory[consumedRes] -= consumedAmount;
            this.inventory[craft.produces] = (this.inventory[craft.produces] || 0) + craft.producesAmount;

            if (window.AudioManager) window.AudioManager.playSound("build");
            this.spawnFloatingToast(`+${craft.producesAmount} CONSTRUCTION KITS ASSEMBLED! 🏗️`, b);

            this.render();
            this.updateHUD();
            this.showBuildingInspectionPanel(b);
            if (window.saveGameProgress) window.saveGameProgress();
            return { success: true, crafted: craft.producesAmount };
        },

        onMistake(concept) {
            if (!concept) return;
            this.conceptMastery[concept] = "needs_review";

            // Spawn maintenance incident on an available building matching concept or in District 1/2
            const matchingBuilding = Object.values(this.buildings).find(b => 
                !b.isCivic && b.status !== "locked" && (!b.hasIncident) && 
                (b.concept.toLowerCase().includes(concept.toLowerCase()) || b.districtId === "d1")
            );

            if (matchingBuilding) {
                matchingBuilding.hasIncident = true;
                matchingBuilding.incidentData = {
                    concept: concept,
                    title: `Logic Glitch: ${concept.toUpperCase()}`,
                    desc: `An unhandled exception desynced ${matchingBuilding.name}. Solve a retrieval challenge to repair!`,
                    questionId: matchingBuilding.questions ? matchingBuilding.questions[0] : null
                };
                this.spawnFloatingToast(`⚠️ INCIDENT DETECTED: ${matchingBuilding.name} needs attention!`, matchingBuilding);
                this.render();
            }
        },

        // --------------------------------------------------------------------
        // 8. BUILDING SELECTION & INSPECTION DRAWER
        // --------------------------------------------------------------------
        openInspectModal(buildingId) {
            return this.selectBuilding(buildingId, true);
        },

        selectBuilding(buildingId, autoPan = false) {
            const b = this.buildings[buildingId];
            if (!b) return;

            this.selectedBuildingId = buildingId;

            if (autoPan) {
                this.centerOnCoord(b.col, b.row, Math.max(Camera.zoom, 1.05));
            }

            this.render();
            this.showBuildingInspectionPanel(b);
        },

        showBuildingInspectionPanel(b) {
            const panel = document.getElementById("building-inspect-panel");
            if (!panel) return;

            const district = this.districts.find(d => d.id === b.districtId);
            const isDistrictLocked = district && !district.unlocked;
            const currentStage = b.currentStage || 0;
            const totalStages = b.totalStages || 1;
            const isCompleted = b.status === "completed" || currentStage >= totalStages;
            const isUnderConstruction = b.status === "under_construction" || (currentStage > 0 && !isCompleted);
            const isAvailable = b.status === "available" && !isCompleted;
            const isLocked = isDistrictLocked || b.status === "locked";

            // Zone Badge
            const zoneCategory = b.category || "tech";
            const zoneBadgeHtml = `<span class="badge-zone badge-${zoneCategory}">${zoneCategory.toUpperCase()}</span>`;

            // Status Badge
            let statusBadge = `<span class="badge-status badge-locked">🔒 LOCKED</span>`;
            let actionBtnHtml = "";

            if (isLocked) {
                statusBadge = `<span class="badge-status badge-locked">🔒 LOCKED</span>`;
                actionBtnHtml = `
                <button class="btn-action secondary-btn" disabled type="button">
                    <span>🔒 Requires: ${district ? district.prerequisiteText : 'Prerequisites'}</span>
                </button>`;
            } else if (b.isCivic) {
                statusBadge = `<span class="badge-status badge-civic">🏛️ CIVIC HUB</span>`;
                if (b.actionType === "daily_build") {
                    actionBtnHtml = `<button id="inspect-action-btn" class="btn-action primary-btn" type="button">📅 LAUNCH DAILY BUILD (+30 XP)</button>`;
                } else if (b.actionType === "achievements" || b.id === "b_trophy") {
                    actionBtnHtml = `
                    <button id="inspect-action-btn" class="btn-action primary-btn" type="button">
                        <span>🏆 VIEW TROPHIES & ACHIEVEMENTS</span>
                    </button>
                    <button id="inspect-records-btn" class="btn-action secondary-btn" type="button" style="margin-top: 8px;">
                        <span>📜 HALL OF RECORDS (PERSONAL BESTS)</span>
                    </button>`;
                } else if (b.actionType === "mistake_review") {
                    actionBtnHtml = `<button id="inspect-action-btn" class="btn-action secondary-btn" type="button">📖 REVIEW MISTAKES</button>`;
                }
            } else if (b.hasIncident) {
                statusBadge = `<span class="badge-status badge-locked" style="background: rgba(239, 68, 68, 0.3); color: #fca5a5; border-color: #ef4444;">⚠️ INCIDENT ACTIVE</span>`;
                actionBtnHtml = `
                <button id="inspect-incident-btn" class="btn-action danger-btn" type="button" style="background: #dc2626; border-color: #ef4444;">
                    <span>⚠️ RESOLVE INCIDENT (REVENGE CHALLENGE) ➔</span>
                </button>`;
            } else if (isCompleted) {
                statusBadge = `<span class="badge-status badge-completed">✅ COMPLETED</span>`;
                
                if (b.category === "industrial" && b.urbanRole && b.urbanRole.produces) {
                    if (b.productionState === "ready_to_collect") {
                        actionBtnHtml = `<button id="inspect-collect-btn" class="btn-action primary-btn" type="button">📦 COLLECT ${b.urbanRole.produces.name.toUpperCase()} (+${b.urbanRole.produces.amount})</button>`;
                    } else if (b.productionState === "producing") {
                        actionBtnHtml = `<button class="btn-action secondary-btn" disabled type="button">⚡ PRODUCING BATCH (PLEASE WAIT)...</button>`;
                    } else {
                        actionBtnHtml = `<button id="inspect-produce-btn" class="btn-action primary-btn" type="button">⚡ RUN PRODUCTION BATCH</button>`;
                    }
                } else if (b.category === "commercial" && b.urbanRole && b.urbanRole.crafts) {
                    actionBtnHtml = `<button id="inspect-craft-btn" class="btn-action primary-btn" type="button">🏗️ ASSEMBLE CONSTRUCTION KITS</button>`;
                } else {
                    actionBtnHtml = `
                    <button id="inspect-action-btn" class="btn-action secondary-btn" type="button">
                        <span>⚡ PRACTICE / UPGRADE (+10 XP)</span>
                    </button>`;
                }
            } else {
                statusBadge = isUnderConstruction
                    ? `<span class="badge-status badge-construction">🚧 STAGE ${currentStage + 1} OF ${totalStages}</span>`
                    : `<span class="badge-status badge-available">🏗️ READY TO BUILD</span>`;

                actionBtnHtml = `
                <button id="inspect-action-btn" class="btn-action primary-btn btn-build-action" type="button">
                    <span>🔨 BUILD STAGE ${currentStage + 1} (START CHALLENGE)</span>
                </button>`;
            }

            const pct = Math.round((currentStage / totalStages) * 100);
            const stageObj = b.stages && b.stages[currentStage] ? b.stages[currentStage] : null;
            const stageName = stageObj ? stageObj.name : `Stage ${currentStage + 1}`;

            // Infrastructure metrics
            const powerText = b.urbanRole && b.urbanRole.serviceOutput && b.urbanRole.serviceOutput.type === 'power'
                ? `+${b.urbanRole.serviceOutput.amount} MW Generated`
                : `${b.urbanRole && b.urbanRole.serviceDemand ? b.urbanRole.serviceDemand.power : 15} MW Draw`;
            const waterText = b.urbanRole && b.urbanRole.serviceOutput && b.urbanRole.serviceOutput.type === 'water'
                ? `+${b.urbanRole.serviceOutput.amount} kL Flow`
                : `${b.urbanRole && b.urbanRole.serviceDemand ? b.urbanRole.serviceDemand.water : 10} kL Draw`;
            const popText = b.urbanRole && b.urbanRole.popCapacity
                ? `+${b.urbanRole.popCapacity} Residents`
                : (b.isLandmark ? `+${b.urbanRole.popBonus || 500} Prestige` : 'Commercial Core');

            panel.innerHTML = `
            <div class="inspect-header">
                <div class="inspect-title-group">
                    <span class="inspect-icon">${b.icon}</span>
                    <div>
                        <h3 class="inspect-name">${b.name}</h3>
                        <div style="display: flex; gap: 6px; align-items: center; margin-top: 2px;">
                            ${zoneBadgeHtml}
                            <span class="inspect-district" style="color: ${district ? district.color : '#38bdf8'}">
                                ${district ? district.name : 'Central Hub'}
                            </span>
                        </div>
                    </div>
                </div>
                <button id="inspect-close-btn" class="inspect-close-btn" type="button" aria-label="Close Panel">✕</button>
            </div>

            <!-- City Infrastructure Matrix -->
            <div class="inspect-urban-grid">
                <div class="inspect-urban-stat">
                    <span class="urban-stat-label">🛣️ Road:</span>
                    <span class="urban-stat-val" style="color: #4ade80;">Connected</span>
                </div>
                <div class="inspect-urban-stat">
                    <span class="urban-stat-label">⚡ Power:</span>
                    <span class="urban-stat-val">${powerText}</span>
                </div>
                <div class="inspect-urban-stat">
                    <span class="urban-stat-label">💧 Water:</span>
                    <span class="urban-stat-val">${waterText}</span>
                </div>
                <div class="inspect-urban-stat">
                    <span class="urban-stat-label">👥 Urban:</span>
                    <span class="urban-stat-val">${popText}</span>
                </div>
            </div>

            ${b.hasIncident ? `
            <div class="inspect-incident-card">
                <div class="incident-badge-title">
                    <span>⚠️</span>
                    <span>${b.incidentData.title}</span>
                </div>
                <p class="incident-desc-text">${b.incidentData.desc}</p>
            </div>` : ''}

            ${b.category === "industrial" && b.urbanRole && b.urbanRole.produces && !isLocked ? `
            <div class="inspect-production-card">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                    <span style="font-size: 0.76rem; font-weight: 800; color: #fbbf24;">FACTORY OUTPUT</span>
                    <span style="font-size: 0.72rem; color: #94a3b8;">${b.productionState.toUpperCase()}</span>
                </div>
                <div style="font-size: 0.82rem; font-weight: 700; color: #f8fafc;">
                    ${b.urbanRole.produces.icon} ${b.urbanRole.produces.name}: +${b.urbanRole.produces.amount} units / batch
                </div>
            </div>` : ''}

            ${b.category === "commercial" && b.urbanRole && b.urbanRole.crafts && !isLocked ? `
            <div class="inspect-production-card" style="border-color: #34d399;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                    <span style="font-size: 0.76rem; font-weight: 800; color: #34d399;">COMMERCIAL ASSEMBLY</span>
                    <span style="font-size: 0.72rem; color: #94a3b8;">ACTIVE</span>
                </div>
                <div style="font-size: 0.8rem; color: #f8fafc;">
                    Consumes 2 Silicon Wafers ➔ Yields 2 Construction Kits 🏗️
                </div>
            </div>` : ''}

            <div class="inspect-meta-row">
                ${statusBadge}
                ${!b.isCivic ? `<span class="inspect-progress-text">${stageName} (${pct}%)</span>` : ''}
            </div>

            ${!b.isCivic ? `
            <div class="inspect-progress-track">
                <div class="inspect-progress-fill" style="width: ${pct}%; background-color: ${district ? district.color : '#38bdf8'}"></div>
            </div>` : ''}

            <div class="inspect-body">
                <div class="inspect-concept-card">
                    <span class="concept-label">LEARNING CONCEPT</span>
                    <h4 class="concept-title">${b.concept}</h4>
                    <p class="concept-desc">${b.description}</p>
                </div>
                <div class="inspect-takeaway-card">
                    <span class="takeaway-label">💡 KEY TAKEAWAY</span>
                    <p class="takeaway-text">${b.takeaway}</p>
                </div>
            </div>

            <div class="inspect-footer">
                ${actionBtnHtml}
            </div>
            `;

            panel.style.display = "block";

            // Bind Action Buttons
            const actionBtn = document.getElementById("inspect-action-btn");
            if (actionBtn) {
                actionBtn.onclick = () => this.executeBuildingAction(b);
            }

            const recordsBtn = document.getElementById("inspect-records-btn");
            if (recordsBtn) {
                recordsBtn.onclick = () => {
                    if (window.openHallOfRecords) {
                        window.openHallOfRecords();
                    }
                };
            }

            const incidentBtn = document.getElementById("inspect-incident-btn");
            if (incidentBtn) {
                incidentBtn.onclick = () => this.startIncidentChallenge(b);
            }

            const produceBtn = document.getElementById("inspect-produce-btn");
            if (produceBtn) {
                produceBtn.onclick = () => this.produceGoods(b.id);
            }

            const collectBtn = document.getElementById("inspect-collect-btn");
            if (collectBtn) {
                collectBtn.onclick = () => this.collectGoods(b.id);
            }

            const craftBtn = document.getElementById("inspect-craft-btn");
            if (craftBtn) {
                craftBtn.onclick = () => this.craftConstructionKits(b.id);
            }

            const closeBtn = document.getElementById("inspect-close-btn");
            if (closeBtn) {
                closeBtn.onclick = () => {
                    panel.style.display = "none";
                    this.selectedBuildingId = null;
                    this.render();
                };
            }
        },

        executeBuildingAction(b) {
            if (b.isCivic) {
                if (b.actionType === "daily_build" && window.DailyBuildManager) {
                    window.DailyBuildManager.openModal();
                } else if ((b.actionType === "achievements" || b.id === "b_trophy") && window.openAchievements) {
                    window.openAchievements();
                } else if (b.actionType === "mistake_review" && window.openMistakeReview) {
                    window.openMistakeReview();
                }
                return;
            }

            this.startBuildingChallenge(b.id);
        },

        startIncidentChallenge(b) {
            if (!b || !b.hasIncident) return;
            this.activeChallengeBuildingId = b.id;

            const qId = b.incidentData.questionId || (b.questions ? b.questions[0] : "l1-mcq-000");
            const q = this.findQuestionById(qId);
            if (q) {
                this.openChallengeModal(b, q);
            }
        },

        // --------------------------------------------------------------------
        // 9. CHALLENGE INTEGRATION & CONSTRUCTION PROGRESS
        // --------------------------------------------------------------------
        startBuildingChallenge(buildingId) {
            const b = this.buildings[buildingId];
            if (!b) return;

            this.activeChallengeBuildingId = buildingId;

            // Pick question for current stage
            const stageIdx = Math.min((b.questions ? b.questions.length - 1 : 0), b.currentStage || 0);
            const questionId = b.questions ? b.questions[stageIdx] : null;

            const q = questionId ? this.findQuestionById(questionId) : null;
            if (!q) {
                console.warn("CityEngine: Question not found:", questionId);
                return;
            }

            this.openChallengeModal(b, q);
        },

        findQuestionById(qId) {
            const allPools = [
                ...(window.houseQuestions || []),
                ...(window.rocketQuestions || []),
                ...(window.robotQuestions || []),
                ...(window.HOUSE_BOSS_QUESTIONS || []),
                ...(window.ROCKET_BOSS_QUESTIONS || []),
                ...(window.ROBOT_BOSS_QUESTIONS || []),
                ...(window.DAILY_CHALLENGE_POOL || [])
            ];
            return allPools.find(q => q.id === qId) || null;
        },

        openChallengeModal(building, question) {
            const modal = document.getElementById("city-challenge-modal");
            if (!modal) return;

            if (window.loadQuestionForCity) {
                window.loadQuestionForCity(building, question);
            }

            modal.style.display = "flex";
        },

        closeChallengeModal() {
            const modal = document.getElementById("city-challenge-modal");
            if (modal) modal.style.display = "none";
            this.activeChallengeBuildingId = null;
        },

        onCorrectChallengeAnswer() {
            if (!this.activeChallengeBuildingId) return;
            const b = this.buildings[this.activeChallengeBuildingId];
            if (!b) return;

            // Resolve incident if active
            if (b.hasIncident) {
                b.hasIncident = false;
                const concept = b.incidentData ? b.incidentData.concept : null;
                if (concept) this.conceptMastery[concept] = "mastered";
                b.incidentData = null;
                this.inventory.construction_kits = (this.inventory.construction_kits || 0) + 2;
                this.spawnFloatingToast("GLITCH RESOLVED! CONCEPT REINFORCED 🧠✨ (+2 Construction Kits)", b);
            } else {
                // Advance construction stage
                b.currentStage = (b.currentStage || 0) + 1;
                b.status = "under_construction";
                this.spawnFloatingToast("+10 XP • STAGE CONSTRUCTED! 🔨", b);

                if (b.currentStage >= b.totalStages) {
                    b.status = "completed";
                    this.celebrateBuildingCompletion(b);
                }
            }

            // Industrial production tick (answering challenges powers factories!)
            this.inventory.silicon = (this.inventory.silicon || 0) + 2;
            this.inventory.circuits = (this.inventory.circuits || 0) + 1;
            this.inventory.steel = (this.inventory.steel || 0) + 1;

            this.updateServices();
            this.render();
            this.updateHUD();
            if (window.saveGameProgress) window.saveGameProgress();
        },

        celebrateBuildingCompletion(b) {
            if (window.AudioManager) window.AudioManager.playSound("levelCompleted");
            if (window.unlockAchievement) {
                window.unlockAchievement("first_build");
            }

            // Unlock next building in this district
            const district = this.districts.find(d => d.id === b.districtId);
            if (district) {
                const bIdx = district.buildings.indexOf(b.id);
                if (bIdx >= 0 && bIdx + 1 < district.buildings.length) {
                    const nextId = district.buildings[bIdx + 1];
                    const nextB = this.buildings[nextId];
                    if (nextB && nextB.status === "locked") {
                        nextB.status = "available";
                    }
                }

                // Check if all district buildings are complete
                const allDone = district.buildings.every(id => {
                    const bl = this.buildings[id];
                    return bl && (bl.status === "completed" || (bl.currentStage >= bl.totalStages));
                });

                if (allDone) {
                    this.unlockNextDistrict(district.id);
                }
            }

            if (window.showToast) {
                window.showToast(
                    "",
                    "BUILDING COMPLETE! 🎉",
                    b.name + " is fully constructed!",
                    b.takeaway,
                    "🏗️"
                );
            }
        },

        unlockNextDistrict(currentDistrictId) {
            const order = ["d1", "d2", "d3", "d4", "d5"];
            const idx = order.indexOf(currentDistrictId);
            if (idx >= 0 && idx + 1 < order.length) {
                const nextDistId = order[idx + 1];
                const nextDist = this.districts.find(d => d.id === nextDistId);
                if (nextDist && !nextDist.unlocked) {
                    nextDist.unlocked = true;

                    // Make first building in next district available
                    if (nextDist.buildings && nextDist.buildings.length > 0) {
                        const firstB = this.buildings[nextDist.buildings[0]];
                        if (firstB) firstB.status = "available";
                    }

                    // Update district pill button
                    const pill = document.querySelector(`.district-pill[data-jump="${nextDistId}"]`);
                    if (pill) {
                        pill.classList.remove("locked");
                    }

                    if (window.AudioManager) window.AudioManager.playSound("achievement");
                    this.spawnFloatingToast(`🎉 NEW DISTRICT UNLOCKED: ${nextDist.name}!`);
                }
            } else if (idx === order.length - 1) {
                // All 5 districts complete! Unlock Python Pinnacle Tower
                const pinnacle = this.buildings["b_pinnacle"];
                if (pinnacle && pinnacle.status === "locked") {
                    pinnacle.status = "available";
                    if (window.unlockAchievement) {
                        window.unlockAchievement("world_builder");
                    }
                    this.spawnFloatingToast("👑 SUPREME PINNACLE TOWER UNLOCKED! Crown your Python Metropolis!");
                }
            }
        },

        spawnFloatingToast(text, building = null) {
            CityNotifications.enqueue(text.startsWith("⚠") ? "warning" : "info", building?.name || "City", text);
        },

        // --------------------------------------------------------------------
        // 10. HUD & CITY POPULATION / PROGRESS ENGINE
        // --------------------------------------------------------------------
        getLegacyPopulation() {
            let residentCapacity = 0;

            Object.values(this.buildings).forEach(b => {
                if (!b.isCivic) {
                    if (b.status === "completed" || (b.currentStage >= b.totalStages)) {
                        if (b.urbanRole && b.urbanRole.popCapacity) {
                            residentCapacity += b.urbanRole.popCapacity;
                        }
                        if (b.urbanRole && b.urbanRole.popBonus) {
                            residentCapacity += b.urbanRole.popBonus;
                        }
                    }
                }
            });

            return residentCapacity;
        },

        updateHUD(layoutChanged = false) {

            const cStats = (window.CityCanvas && typeof window.CityCanvas.getCityStats === "function" &&
                Array.isArray(window.CityCanvas.grid) && window.CityCanvas.grid.length > 0)
                ? window.CityCanvas.getCityStats()
                : { population: 0, maxPopulation: 120, coinsPerTick: 0, goodsPerTick: 0, xpBonusPct: 0, happinessPct: 75 };

            const levelInfo = this.getCityLevelInfo();
            // XP unlocks construction options. Only housing adds residents.
            const population = cStats.population + this.getLegacyPopulation();
            Object.assign(this.services, cStats.services || this.calculateServices());

            const levelTextEl = document.getElementById("city-level-text");
            const levelNumEl = document.getElementById("city-level-num");
            const xpBarFillEl = document.getElementById("city-xp-progress-fill");
            const xpBarLabelEl = document.getElementById("city-xp-progress-label");
            const popTextEl = document.getElementById("city-pop-text");

            if (levelTextEl) levelTextEl.textContent = levelInfo.label.replace(/^LEVEL\s*\d+\s*[•·–—-]?\s*/i,"");
            if (levelNumEl) levelNumEl.textContent = String(levelInfo.level);
            if (xpBarFillEl || xpBarLabelEl) {
                const curFloor = CITY_LEVEL_THRESHOLDS[Math.min(CITY_LEVEL_THRESHOLDS.length - 1, levelInfo.level - 1)] || 0;
                const nextXp = levelInfo.nextLevelXp;
                const pct = nextXp
                    ? Math.max(0, Math.min(100, Math.round(((levelInfo.totalXp - curFloor) / Math.max(1, nextXp - curFloor)) * 100)))
                    : 100;
                if (xpBarFillEl) xpBarFillEl.style.width = `${pct}%`;
                if (xpBarLabelEl) {
                    xpBarLabelEl.textContent = nextXp
                        ? `${levelInfo.totalXp} / ${nextXp} XP`
                        : `${levelInfo.totalXp} XP • MAX`;
                }
            }
            if (popTextEl) {
                popTextEl.textContent = `${population.toLocaleString()} residents`;
                if (cStats.maxPopulation) {
                    popTextEl.title = `Citizens: ${population.toLocaleString()} • Community Pop Cap: ${cStats.maxPopulation.toLocaleString()}`;
                }
            }

            // Notify player & unlock Shop categories on Level Up
            if (this._levelInitialized && levelInfo.level > this.lastKnownCityLevel) {
                const unlockNames = {
                    2: "Basic Factory, Hardware Store, Townhouse & Bungalow",
                    3: "Mass Production Factory, Farmer's Market, Plastic & Utilities",
                    4: "High-Tech Factory, Furniture Store, Chemicals & City Apartments",
                    5: "Nano-Tech Factory, Powered Factory & Gardening Supplies",
                    6: "Donut Shop, City Stadium & Broadcast TV Tower",
                    7: "Fashion Store",
                    8: "Fast Food Restaurant",
                    9: "Home Appliances",
                    10: "Sports Shop",
                    11: "Toy Shop",
                    12: "Bureau of Restoration",
                    13: "Country Store",
                    14: "Dessert Shop",
                    15: "Vu's Random Generator"
                };
                for (let lv = this.lastKnownCityLevel + 1; lv <= levelInfo.level; lv++) {
                    if (unlockNames[lv]) {
                        if (window.AudioManager) window.AudioManager.playSound("achievement");
                        if (window.showToast) {
                            window.showToast("achievement", `🎉 CITY LEVEL ${lv} UNLOCKED!`, unlockNames[lv], "New category unlocked in your City Shop!", "🏙️");
                        } else {
                            this.spawnFloatingToast(`🎉 LEVEL ${lv}: Unlocked ${unlockNames[lv]}!`);
                        }
                    }
                }
            }
            this.lastKnownCityLevel = Math.max(this.lastKnownCityLevel, levelInfo.level);

            // Core Economy HUD: CodeCoins, Goods & Passive Income Rate
            const elCoins = document.getElementById("res-coins");
            const elShopCoins = document.getElementById("city-shop-coins");
            const elGoods = document.getElementById("res-goods");
            const elIncomeRate = document.getElementById("hud-income-rate");
            if (elCoins) elCoins.textContent = this.getCodeCoins().toLocaleString();
            if (elShopCoins) elShopCoins.textContent = `🪙 ${this.getCodeCoins().toLocaleString()}`;
            if (elGoods) elGoods.textContent = this.getGoods().toLocaleString();
            if (elIncomeRate) {
                elIncomeRate.textContent = CityBudget.display(cStats) +
                    (cStats.goodsPerTick ? ` · +${cStats.goodsPerTick} 📦/10s` : "");
            }
            CityBudget.render(cStats);
            window.CityUI?.refreshDetails(cStats);

            // Update Industrial Resources & Utilities in Top HUD
            const elSil = document.getElementById("res-silicon");
            const elCir = document.getElementById("res-circuits");
            const elStl = document.getElementById("res-steel");
            const elKit = document.getElementById("res-kits");
            const elPow = document.getElementById("res-power");
            const elWat = document.getElementById("res-water");
            const elPowBox = document.getElementById("hud-power-status");
            const elWatBox = document.getElementById("hud-water-status");

            if (elSil) elSil.textContent = (this.inventory.silicon || 0).toString();
            if (elCir) elCir.textContent = (this.inventory.circuits || 0).toString();
            if (elStl) elStl.textContent = (this.inventory.steel || 0).toString();
            if (elKit) elKit.textContent = (this.inventory.construction_kits || 0).toString();

            if (elPow) elPow.textContent = `${this.services.powerDemand}/${this.services.powerCapacity} MW`;
            if (elWat) elWat.textContent = `${this.services.waterDemand}/${this.services.waterCapacity} kL`;

            const elHappy = document.getElementById("stats-happiness");
            const elXpBonus = document.getElementById("stats-xp-bonus");
            if (elHappy) {
                elHappy.textContent = `${Math.round(cStats.happinessPct ?? 75)}%`;
                if (cStats.happiness) elHappy.parentElement.title = CityBalance.happinessText(cStats.happiness);
            }
            const warnings = document.getElementById("hud-utility-warnings");
            if (warnings) {
                const labels = [];
                for (const [label, demand, capacity, unit] of [
                    ["Power", this.services.powerDemand, this.services.powerCapacity, "MW"],
                    ["Water", this.services.waterDemand, this.services.waterCapacity, "kL"]
                ]) {
                    const status = CityBalance.utility(demand, capacity, unit);
                    if (status.shortage) labels.push(label + " short by " + status.shortage + " " + unit);
                }
                warnings.hidden = labels.length === 0;
                warnings.textContent = labels.join(" · ") + (labels.length ? " · View Utilities" : "");
            }
            if (elXpBonus) elXpBonus.textContent = `+${Math.round(cStats.xpBonusPct ?? 0)}%`;

            if (elPowBox) {
                if (this.services.powerShortage) elPowBox.classList.add("shortage");
                else elPowBox.classList.remove("shortage");
            }
            if (elWatBox) {
                if (this.services.waterShortage) elWatBox.classList.add("shortage");
                else elWatBox.classList.remove("shortage");
            }

            // Refresh dynamic Build Dock unlocks & affordability badges
            if (window.CityCanvas && typeof window.CityCanvas.refreshBuildDock === "function") {
                window.CityCanvas.refreshBuildDock();
            }

            // Mistakes count
            const mistCountEl = document.getElementById("hud-mistakes-count");
            if (mistCountEl && window.runMistakes) {
                mistCountEl.textContent = window.runMistakes.length.toString();
            }

            // Active Quests & Crisis HUD sync
            if (window.CityQuestManager && typeof window.CityQuestManager.refresh === "function") {
                window.CityQuestManager.refresh();
            }
            if (window.CityCrisisManager && typeof window.CityCrisisManager.updateHUDAlert === "function") {
                window.CityCrisisManager.updateHUDAlert();
            }
            if (typeof PoweringUp !== "undefined") PoweringUp.observe();
            if (typeof MayorLegacy !== "undefined") MayorLegacy.updateCity(population, this.services, layoutChanged);
        },

        // --------------------------------------------------------------------
        // 11. SAVE / LOAD / BACKWARD-COMPATIBILITY MIGRATION
        // --------------------------------------------------------------------
        getState() {
            const bStates = {};
            Object.keys(this.buildings).forEach(k => {
                bStates[k] = {
                    status: this.buildings[k].status,
                    currentStage: this.buildings[k].currentStage,
                    productionState: this.buildings[k].productionState || "idle",
                    hasIncident: Boolean(this.buildings[k].hasIncident),
                    incidentData: this.buildings[k].incidentData || null
                };
            });

            return {
                districts: this.districts.map(d => ({ id: d.id, unlocked: d.unlocked })),
                buildings: bStates,
                economy: {
                    codeCoins: this.getCodeCoins(),
                    goods: this.getGoods()
                },
                rawInventory: this.getRawInventory(),
                finishedInventory: this.getFinishedInventory(),
                productionQueues: this.getProductionQueues(),
                inventory: this.inventory,
                services: this.services,
                conceptMastery: this.conceptMastery,
                camera: {
                    x: Camera.x,
                    y: Camera.y,
                    zoom: Camera.zoom
                }
            };
        },

        loadState(state) {
            if (!state) return;

            if (Array.isArray(state.districts)) {
                state.districts.forEach(sd => {
                    const d = this.districts.find(item => item.id === sd.id);
                    if (d) d.unlocked = Boolean(sd.unlocked);
                });
            }

            if (state.buildings) {
                Object.keys(state.buildings).forEach(k => {
                    if (this.buildings[k]) {
                        this.buildings[k].status = state.buildings[k].status;
                        this.buildings[k].currentStage = state.buildings[k].currentStage || 0;
                        this.buildings[k].productionState = state.buildings[k].productionState || "idle";
                        this.buildings[k].hasIncident = Boolean(state.buildings[k].hasIncident);
                        this.buildings[k].incidentData = state.buildings[k].incidentData || null;
                    }
                });
            }

            // Backward-compatible economy migration: initialize 250 CodeCoins / 10 Goods if absent
            if (state.economy && typeof state.economy === "object") {
                if (typeof state.economy.codeCoins === "number" && Number.isFinite(state.economy.codeCoins) && state.economy.codeCoins >= 0) {
                    this.economy.codeCoins = Math.floor(state.economy.codeCoins);
                } else {
                    this.economy.codeCoins = 250;
                }
                if (typeof state.economy.goods === "number" && Number.isFinite(state.economy.goods) && state.economy.goods >= 0) {
                    this.economy.goods = Math.floor(state.economy.goods);
                } else {
                    this.economy.goods = 10;
                }
            } else {
                this.economy.codeCoins = 250;
                this.economy.goods = 10;
            }

            if (state.inventory) {
                this.inventory = Object.assign(this.inventory, state.inventory);
            }

            // Backward-compatible production inventories & timestamp queues
            this.rawInventory = Object.assign({}, DEFAULT_RAW_INVENTORY);
            if (state.rawInventory && typeof state.rawInventory === "object") {
                Object.keys(RAW_MATERIALS).forEach(matId => {
                    const v = state.rawInventory[matId];
                    if (typeof v === "number" && Number.isFinite(v) && v >= 0) {
                        this.rawInventory[matId] = Math.floor(v);
                    }
                });
            }

            this.finishedInventory = {};
            if (state.finishedInventory && typeof state.finishedInventory === "object") {
                Object.keys(state.finishedInventory).forEach(recId => {
                    const resolvedId = LEGACY_COMMERCIAL_RECIPE_MAP[recId] || recId;
                    const v = state.finishedInventory[recId];
                    if (typeof v === "number" && Number.isFinite(v) && v > 0 && COMMERCIAL_RECIPES[resolvedId]) {
                        this.finishedInventory[resolvedId] = (this.finishedInventory[resolvedId] || 0) + Math.floor(v);
                    }
                });
            }

            this.productionQueues = {};
            if (state.productionQueues && typeof state.productionQueues === "object") {
                Object.entries(state.productionQueues).forEach(([qKey, slots]) => {
                    if (!Array.isArray(slots)) return;
                    const sanitized = slots
                        .filter(s => s && typeof s === "object" && s.itemId && (RAW_MATERIALS[s.itemId] || COMMERCIAL_RECIPES[LEGACY_COMMERCIAL_RECIPE_MAP[s.itemId] || s.itemId]))
                        .map(s => {
                            const resolvedItem = COMMERCIAL_RECIPES[LEGACY_COMMERCIAL_RECIPE_MAP[s.itemId] || s.itemId]
                                ? (LEGACY_COMMERCIAL_RECIPE_MAP[s.itemId] || s.itemId)
                                : s.itemId;
                            const dur = Math.max(1, Number(s.durationSec) || 15);
                            const start = Number(s.startTimestamp) || Date.now();
                            const end = Number(s.endTimestamp) || (start + dur * 1000);
                            return {
                                uid: String(s.uid || `${resolvedItem}_${start}`),
                                mode: s.mode === "commercial" ? "commercial" : "factory",
                                itemId: String(resolvedItem),
                                qty: Math.max(1, Math.floor(Number(s.qty) || 1)),
                                startTimestamp: start,
                                durationSec: dur,
                                endTimestamp: end,
                                bonusPct: Number(s.bonusPct) || 0,
                                poweredCoinBonus: Number(s.poweredCoinBonus) || 0
                            };
                        });
                    if (sanitized.length > 0) {
                        this.productionQueues[qKey] = sanitized;
                    }
                });
            }

            if (state.conceptMastery) {
                this.conceptMastery = Object.assign(this.conceptMastery, state.conceptMastery);
            }

            if (state.camera) {
                Camera.x = state.camera.x || Camera.x;
                Camera.y = state.camera.y || Camera.y;
                Camera.zoom = Camera.clampZoom(state.camera.zoom || Camera.zoom);
            }

            this.lastKnownCityLevel = Math.max(1, this.getCityLevel());
            this.updateServices();
            this.render();
            this.updateHUD();
        },

        migrateFromLegacySave(saveData) {
            if (!saveData || !Array.isArray(saveData.completedLevels)) return;

            const l1Done = Boolean(saveData.completedLevels[0]);
            const l2Done = Boolean(saveData.completedLevels[1]);
            const l3Done = Boolean(saveData.completedLevels[2]);

            if (l1Done) {
                const d1 = this.districts.find(d => d.id === "d1");
                if (d1) {
                    d1.buildings.forEach(bId => {
                        if (this.buildings[bId] && !this.buildings[bId].isCivic) {
                            this.buildings[bId].status = "completed";
                            this.buildings[bId].currentStage = this.buildings[bId].totalStages;
                        }
                    });
                }
                const d2 = this.districts.find(d => d.id === "d2");
                if (d2) {
                    d2.unlocked = true;
                    if (d2.buildings.length > 0) {
                        this.buildings[d2.buildings[0]].status = "available";
                    }
                }
            }

            if (l2Done) {
                const d2 = this.districts.find(d => d.id === "d2");
                if (d2) {
                    d2.unlocked = true;
                    d2.buildings.forEach(bId => {
                        if (this.buildings[bId] && !this.buildings[bId].isCivic) {
                            this.buildings[bId].status = "completed";
                            this.buildings[bId].currentStage = this.buildings[bId].totalStages;
                        }
                    });
                }
                const d3 = this.districts.find(d => d.id === "d3");
                if (d3) {
                    d3.unlocked = true;
                    if (d3.buildings.length > 0) {
                        this.buildings[d3.buildings[0]].status = "available";
                    }
                }
            }

            if (l3Done) {
                ["d3", "d4", "d5"].forEach(dId => {
                    const d = this.districts.find(item => item.id === dId);
                    if (d) {
                        d.unlocked = true;
                        d.buildings.forEach(bId => {
                            if (this.buildings[bId] && !this.buildings[bId].isCivic) {
                                this.buildings[bId].status = "completed";
                                this.buildings[bId].currentStage = this.buildings[bId].totalStages;
                            }
                        });
                    }
                });
                if (this.buildings["b_pinnacle"]) {
                    this.buildings["b_pinnacle"].status = "completed";
                    this.buildings["b_pinnacle"].currentStage = 1;
                }
            }

            this.updateServices();
            this.render();
            this.updateHUD();
        },

        getShopCatalog() {
            return (window.CityCanvas && window.CityCanvas.CATALOG) ? window.CityCanvas.CATALOG : {};
        },

        // --------------------------------------------------------------------
        // 12. LIVE CITY OVERVIEW DASHBOARD (PHASE 2 HUD)
        // --------------------------------------------------------------------
        openCityOverviewModal() {
            const modal = document.getElementById("city-overview-modal");
            if (!modal) return;
            this.renderCityOverviewModal();
            modal.style.display = "flex";
        },

        closeCityOverviewModal() {
            const modal = document.getElementById("city-overview-modal");
            if (modal) modal.style.display = "none";
        },

        renderCityOverviewModal() {
            const body = document.getElementById("city-overview-body");
            if (!body) return;

            this.updateServices();
            const levelInfo = this.getCityLevelInfo();
            const overview = (window.CityCanvas && typeof window.CityCanvas.getOverviewBreakdown === "function")
                ? window.CityCanvas.getOverviewBreakdown()
                : { counts: { residential: 0, industry: 0, commerce: 0, services: 0, education: 0, parks: 0, roads: 0, water: 0 }, residentialBreakdown: {}, placedList: [], stats: { buildingCount: 0, population: 0, maxPopulation: 120, happinessPct: 75, coinsPerTick: 0, goodsPerTick: 0, xpBonusPct: 0, powerDemand: 0, powerCapacity: 60, waterDemand: 0, waterCapacity: 80 } };

            const stats = overview.stats;
            const counts = overview.counts;

            const livePopulation = (stats.population || 0) + this.getLegacyPopulation();
            const popCap = Math.max(livePopulation, stats.maxPopulation || 120);
            const popPct = Math.min(100, Math.round((livePopulation / Math.max(1, popCap)) * 100));
            const happyPct = Math.round(stats.happinessPct ?? 75);

            const powerOk = !this.services.powerShortage;
            const waterOk = !this.services.waterShortage;
            const rawInv = this.getRawInventory();
            const finInv = this.getFinishedInventory();
            const activeQueueCount = Object.values(this.productionQueues).reduce((sum, list) => sum + (Array.isArray(list) ? list.length : 0), 0);

            const resEntries = Object.entries(overview.residentialBreakdown);
            const resText = resEntries.length > 0
                ? resEntries.map(([name, qty]) => `<div class="overview-chip-stat"><span>${name}</span><strong>×${qty}</strong></div>`).join("")
                : `<div class="overview-chip-stat"><span>Placed Homes</span><strong>0</strong></div>`;

            const rawPills = Object.values(RAW_MATERIALS).map(mat => {
                const qty = rawInv[mat.id] || 0;
                return `<span class="inv-pill-chip ${qty === 0 ? "empty" : ""}">${mat.icon} ${mat.name}: ${qty}</span>`;
            }).join("");

            const finEntries = Object.entries(finInv).filter(([, qty]) => qty > 0);
            const finPills = finEntries.length > 0
                ? finEntries.map(([rId, qty]) => {
                    const rec = COMMERCIAL_RECIPES[rId];
                    return rec ? `<span class="inv-pill-chip">${rec.icon} ${rec.name}: ${qty}</span>` : "";
                }).join("")
                : `<span class="inv-pill-chip empty">No crafted goods in warehouse yet</span>`;

            const xpTargetText = levelInfo.nextLevelXp ? `${levelInfo.totalXp} / ${levelInfo.nextLevelXp} XP` : `${levelInfo.totalXp} XP (MAX)`;

            body.innerHTML = `
                <div class="overview-kpi-grid">
                    <div class="overview-kpi-card">
                        <span class="overview-kpi-label">Population</span>
                        <span class="overview-kpi-value">👥 ${livePopulation.toLocaleString()}</span>
                        <span class="overview-kpi-sub">Cap: ${popCap.toLocaleString()}</span>
                    </div>
                    <div class="overview-kpi-card">
                        <span class="overview-kpi-label">Happiness</span>
                        <span class="overview-kpi-value">${happyPct >= 80 ? "😄" : (happyPct >= 60 ? "🙂" : "😟")} ${happyPct}%</span>
                        <span class="overview-kpi-sub">${powerOk && waterOk ? "Utilities Healthy" : "Utility Shortage"}</span>
                    </div>
                    <div class="overview-kpi-card">
                        <span class="overview-kpi-label">Level &amp; XP</span>
                        <span class="overview-kpi-value">⭐ LVL ${levelInfo.level}</span>
                        <span class="overview-kpi-sub">${levelInfo.title} • ${xpTargetText}</span>
                    </div>
                    <div class="overview-kpi-card">
                        <span class="overview-kpi-label">City Treasury</span>
                        <span class="overview-kpi-value">🪙 ${this.getCodeCoins().toLocaleString()}</span>
                        <span class="overview-kpi-sub">${CityBudget.display(stats)} • +${stats.xpBonusPct}% XP Bonus</span>
                    </div>
                </div>

                <div class="overview-section-box">
                    <h4 class="overview-section-title">
                        <span>🏘️ Residential &amp; District Footprint</span>
                        <span>${counts.residential} Homes • ${stats.buildingCount} Total Buildings</span>
                    </h4>
                    <div class="overview-progress-track">
                        <div class="overview-progress-fill" style="width: ${popPct}%;"></div>
                    </div>
                    <div class="overview-breakdown-grid">
                        ${resText}
                    </div>
                </div>

                <div class="overview-section-box">
                    <h4 class="overview-section-title">
                        <span>⚡ Utilities, Civic &amp; Infrastructure</span>
                        <span>${counts.roads} Roads • ${counts.water} River Tiles</span>
                    </h4>
                    <p class="utility-modifiers">${stats.happiness ? CityBalance.happinessText(stats.happiness) : ""}</p>
                    <div class="overview-breakdown-grid">
                        <div class="overview-chip-stat">
                            <span>⚡ Power Grid</span>
                            <strong style="color: ${powerOk ? "#16a34a" : "#dc2626"};">${this.services.powerDemand}/${this.services.powerCapacity} MW</strong>
                        </div>
                        <div class="overview-chip-stat">
                            <span>💧 Water Supply</span>
                            <strong style="color: ${waterOk ? "#0284c7" : "#dc2626"};">${this.services.waterDemand}/${this.services.waterCapacity} kL</strong>
                        </div>
                        <div class="overview-chip-stat">
                            <span>🌳 Parks &amp; Decor</span>
                            <strong>${counts.parks}</strong>
                        </div>
                        <div class="overview-chip-stat">
                            <span>🏭 Factories</span>
                            <strong>${counts.industry}</strong>
                        </div>
                        <div class="overview-chip-stat">
                            <span>🛍️ Commercial</span>
                            <strong>${counts.commerce}</strong>
                        </div>
                        <div class="overview-chip-stat">
                            <span>🎓 Civic &amp; Edu</span>
                            <strong>${counts.services + counts.education}</strong>
                        </div>
                    </div>
                </div>

                <div class="overview-section-box">
                    <h4 class="overview-section-title">
                        <span>📦 Warehouse Inventory &amp; Active Queues</span>
                        <span>${activeQueueCount} Queued Jobs • General Goods: ${this.getGoods()}</span>
                    </h4>
                    <div class="overview-inventory-strip">${rawPills}</div>
                    <div class="overview-inventory-strip">${finPills}</div>
                </div>
            `;
        },

        // --------------------------------------------------------------------
        // 13. INDUSTRIAL FACTORIES & COMMERCIAL CRAFTING ENGINE (PHASE 4)
        // --------------------------------------------------------------------
        getRawInventory() {
            if (!this.rawInventory || typeof this.rawInventory !== "object") {
                this.rawInventory = Object.assign({}, DEFAULT_RAW_INVENTORY);
            }
            return this.rawInventory;
        },

        getFinishedInventory() {
            if (!this.finishedInventory || typeof this.finishedInventory !== "object") {
                this.finishedInventory = {};
            }
            return this.finishedInventory;
        },

        getProductionQueues() {
            if (!this.productionQueues || typeof this.productionQueues !== "object") {
                this.productionQueues = {};
            }
            return this.productionQueues;
        },

        RAW_MATERIALS,
        FACTORY_PROFILES,
        COMMERCIAL_RECIPES,
        COMMERCIAL_STORE_PROFILES,

        resolveFactoryId(variantId) {
            if (FACTORY_PROFILES[variantId]) return variantId;
            return LEGACY_FACTORY_MAP[variantId] || "factory_small";
        },

        getFactoryProfile(variantId, tier = 1) {
            const resolvedId = this.resolveFactoryId(variantId);
            const p = FACTORY_PROFILES[resolvedId] || FACTORY_PROFILES.factory_small;
            const list = Array.isArray(p.allowedMaterials) ? p.allowedMaterials : (Array.isArray(p.materials) ? p.materials : ["metal", "wood"]);
            return {
                id: resolvedId,
                tierLabel: p.tierLabel || "Factory",
                roleDesc: p.roleDesc || "Produces designated raw materials.",
                maxSlots: this.getFactorySlotLimit(resolvedId, tier),
                speedMultiplier: p.speedMultiplier || 1.0,
                efficiencyBonusPct: p.efficiencyBonusPct || 0,
                poweredCoinBonus: p.poweredCoinBonus || 0,
                allowedMaterials: list.filter(id => Boolean(RAW_MATERIALS[id]))
            };
        },

        isMaterialAllowedInFactory(variantId, materialId, tier = 1) {
            const profile = this.getFactoryProfile(variantId, tier);
            return profile.allowedMaterials.includes(materialId);
        },

        getFactorySlotLimit(variantId, tier = 1) {
            const resolvedId = this.resolveFactoryId(variantId);
            const profile = FACTORY_PROFILES[resolvedId];
            const idx = Math.max(0, Math.min(2, (Number(tier) || 1) - 1));
            if (profile && Array.isArray(profile.slotsByTier)) {
                return profile.slotsByTier[Math.min(idx, profile.slotsByTier.length - 1)] || 2;
            }
            return tier >= 3 ? 4 : (tier === 2 ? 3 : 2);
        },

        getFactoryAllowedMaterials(variantId, tier = 1) {
            const profile = this.getFactoryProfile(variantId, tier);
            return profile.allowedMaterials.map(id => RAW_MATERIALS[id]).filter(Boolean);
        },

        getCommercialStoreIdForBuilding(variantId) {
            if (COMMERCIAL_STORE_PROFILES[variantId]) return variantId;
            return LEGACY_COMMERCE_STORE_MAP[variantId] || "shop_supplies";
        },

        getRecipesForStore(storeId) {
            const resolved = this.getCommercialStoreIdForBuilding(storeId);
            return Object.values(COMMERCIAL_RECIPES).filter(r => r.storeId === resolved);
        },

        getQueueForBuilding(queueKey, createIfMissing = false) {
            const queues = this.getProductionQueues();
            if (!Array.isArray(queues[queueKey])) {
                if (!createIfMissing) return [];
                queues[queueKey] = [];
            }
            return queues[queueKey];
        },

        formatDurationSec(totalSec) {
            const s = Math.max(0, Math.ceil(totalSec));
            if (s < 60) return `${s}s`;
            const mins = Math.floor(s / 60);
            const rem = s % 60;
            return `${mins}m ${String(rem).padStart(2, "0")}s`;
        },

        getQueueSummaryForBuilding(queueKey, variantId, tier = 1, toolId = "industry", now = Date.now()) {
            const queue = this.getQueueForBuilding(queueKey);
            const isCommercial = toolId === "commerce";
            const storeProfile = COMMERCIAL_STORE_PROFILES[this.getCommercialStoreIdForBuilding(variantId)];
            const maxSlots = isCommercial
                ? (storeProfile ? storeProfile.maxQueue : 3)
                : this.getFactorySlotLimit(variantId, tier);

            let readyCount = 0;
            let activeCount = 0;
            const slots = queue.map(slot => {
                const startTs = Number(slot.startTimestamp) || now;
                const endTs = Number(slot.endTimestamp) || (startTs + (Number(slot.durationSec) || 15) * 1000);
                const durationMs = Math.max(1000, endTs - startTs);
                const ready = now >= endTs;
                const started = now >= startTs;
                let progressPct = 0;
                let remainingSec = 0;
                if (ready) {
                    readyCount++;
                    progressPct = 100;
                    remainingSec = 0;
                } else {
                    activeCount++;
                    if (started) {
                        progressPct = Math.min(99, Math.max(1, Math.round(((now - startTs) / durationMs) * 100)));
                        remainingSec = Math.ceil((endTs - now) / 1000);
                    } else {
                        progressPct = 0;
                        remainingSec = Math.ceil((endTs - now) / 1000);
                    }
                }
                return Object.assign({}, slot, { ready, started, progressPct, remainingSec });
            });

            return { maxSlots, readyCount, activeCount, slots };
        },

        startFactoryProduction(queueKey, variantId, materialId, tier = 1) {
            const mat = RAW_MATERIALS[materialId];
            if (!mat) return { ok: false, reason: "Unknown raw material." };
            const factoryProfile = this.getFactoryProfile(variantId, tier);
            if (!this.isMaterialAllowedInFactory(variantId, materialId, tier)) {
                return { ok: false, reason: `${factoryProfile.tierLabel} does not produce ${mat.name}.` };
            }
            const cityLevel = this.getCityLevel();
            if (cityLevel < mat.unlockLevel) {
                return { ok: false, reason: `${mat.name} unlocks at Level ${mat.unlockLevel}.` };
            }
            const maxSlots = this.getFactorySlotLimit(variantId, tier);
            const queue = this.getQueueForBuilding(queueKey, true);
            if (queue.length >= maxSlots) {
                return { ok: false, reason: `All ${maxSlots} factory slots are full.` };
            }
            if (mat.coinCost > 0 && !this.spendCodeCoins(mat.coinCost)) {
                return { ok: false, reason: `Requires ${mat.coinCost} CodeCoins.` };
            }

            const now = Date.now();
            const effectiveDurationSec = Math.max(5, Math.round(mat.durationSec * (factoryProfile.speedMultiplier || 1.0)));
            const entry = {
                uid: `fac_${materialId}_${now}_${Math.floor(Math.random() * 10000)}`,
                mode: "factory",
                itemId: materialId,
                qty: mat.batchQty || 1,
                startTimestamp: now,
                durationSec: effectiveDurationSec,
                endTimestamp: now + effectiveDurationSec * 1000,
                bonusPct: factoryProfile.efficiencyBonusPct || 0,
                poweredCoinBonus: factoryProfile.poweredCoinBonus || 0
            };
            queue.push(entry);
            this.updateHUD();
            if (window.CityCanvas && typeof window.CityCanvas.render === "function") window.CityCanvas.render();
            if (window.saveGameProgress) window.saveGameProgress();
            if (window.AudioManager) window.AudioManager.playSound("click");
            return { ok: true, slot: entry };
        },

        collectFactoryProduction(queueKey, slotUid) {
            const queue = this.getQueueForBuilding(queueKey);
            const idx = queue.findIndex(s => s.uid === slotUid);
            if (idx < 0) return { ok: false, reason: "Slot not found." };
            const slot = queue[idx];
            const now = Date.now();
            if (now < slot.endTimestamp) {
                return { ok: false, reason: "Still producing." };
            }

            queue.splice(idx, 1);
            if (queue.length === 0 && this.productionQueues) delete this.productionQueues[queueKey];
            const mat = RAW_MATERIALS[slot.itemId];
            const qty = slot.qty || 1;
            const rawInv = this.getRawInventory();
            rawInv[slot.itemId] = (rawInv[slot.itemId] || 0) + qty;

            const baseXp = mat ? (mat.xpReward || 5) : 5;
            const xp = Math.max(baseXp, Math.round(baseXp * (1 + (slot.bonusPct || 0) / 100)));
            if (slot.poweredCoinBonus > 0) {
                this.addCodeCoins(slot.poweredCoinBonus);
            }
            const suffix = slot.poweredCoinBonus > 0 ? ` (+${slot.poweredCoinBonus} 🪙)` : "";
            this._awardProductionXp(xp, `+${qty} ${mat ? mat.name : slot.itemId}${suffix}`);

            if (window.CityCanvas && typeof window.CityCanvas.render === "function") window.CityCanvas.render();
            this.updateHUD();
            if (window.saveGameProgress) window.saveGameProgress();
            return { ok: true, itemId: slot.itemId, qty };
        },

        startCommercialCraft(queueKey, variantId, recipeId) {
            const resolvedRecipeId = LEGACY_COMMERCIAL_RECIPE_MAP[recipeId] || recipeId;
            const rec = COMMERCIAL_RECIPES[resolvedRecipeId];
            if (!rec) return { ok: false, reason: "Unknown recipe." };
            const storeId = this.getCommercialStoreIdForBuilding(variantId);
            if (rec.storeId !== storeId) {
                const sp = COMMERCIAL_STORE_PROFILES[storeId];
                return { ok: false, reason: `${sp ? sp.storeName : "This store"} cannot craft ${rec.name}.` };
            }
            const cityLevel = this.getCityLevel();
            if (cityLevel < rec.unlockLevel) {
                return { ok: false, reason: `${rec.name} unlocks at Level ${rec.unlockLevel}.` };
            }

            const maxSlots = (COMMERCIAL_STORE_PROFILES[storeId] && COMMERCIAL_STORE_PROFILES[storeId].maxQueue) || 3;
            const queue = this.getQueueForBuilding(queueKey, true);
            if (queue.length >= maxSlots) {
                return { ok: false, reason: `Crafting queue (${maxSlots}) is full.` };
            }

            const rawInv = this.getRawInventory();
            const reqEntries = Object.entries(rec.ingredients || {});
            for (const [matId, needed] of reqEntries) {
                if ((rawInv[matId] || 0) < needed) {
                    const mat = RAW_MATERIALS[matId];
                    return { ok: false, reason: `Need ${needed} ${mat ? mat.name : matId}.` };
                }
            }

            // Consume raw ingredients
            for (const [matId, needed] of reqEntries) {
                rawInv[matId] = Math.max(0, (rawInv[matId] || 0) - needed);
            }

            const now = Date.now();
            const lastSlot = queue.length > 0 ? queue[queue.length - 1] : null;
            const startTs = lastSlot ? Math.max(now, Number(lastSlot.endTimestamp) || now) : now;
            const entry = {
                uid: `com_${resolvedRecipeId}_${now}_${Math.floor(Math.random() * 10000)}`,
                mode: "commercial",
                itemId: resolvedRecipeId,
                qty: 1,
                startTimestamp: startTs,
                durationSec: rec.durationSec,
                endTimestamp: startTs + rec.durationSec * 1000
            };
            queue.push(entry);
            this.updateHUD();
            if (window.CityCanvas && typeof window.CityCanvas.render === "function") window.CityCanvas.render();
            if (window.saveGameProgress) window.saveGameProgress();
            if (window.AudioManager) window.AudioManager.playSound("click");
            return { ok: true, slot: entry };
        },

        collectCommercialCraft(queueKey, slotUid) {
            const queue = this.getQueueForBuilding(queueKey);
            const idx = queue.findIndex(s => s.uid === slotUid);
            if (idx < 0) return { ok: false, reason: "Craft job not found." };
            const slot = queue[idx];
            const now = Date.now();
            if (now < slot.endTimestamp) {
                return { ok: false, reason: "Still crafting." };
            }

            queue.splice(idx, 1);
            if (queue.length === 0 && this.productionQueues) delete this.productionQueues[queueKey];
            const recId = LEGACY_COMMERCIAL_RECIPE_MAP[slot.itemId] || slot.itemId;
            const rec = COMMERCIAL_RECIPES[recId];
            const qty = slot.qty || 1;
            const finInv = this.getFinishedInventory();
            finInv[recId] = (finInv[recId] || 0) + qty;
            this.addGoods(qty);

            let bonusNote = "";
            if (rec && rec.bonusCoinsOnCollect > 0) {
                this.addCodeCoins(rec.bonusCoinsOnCollect);
                bonusNote += ` +${rec.bonusCoinsOnCollect} 🪙`;
            }
            if (rec && rec.yieldsBonusItem) {
                const pool = Object.values(COMMERCIAL_RECIPES).filter(r => r.storeId !== "shop_vu");
                if (pool.length > 0) {
                    const pick = pool[Math.floor(Math.random() * pool.length)];
                    finInv[pick.id] = (finInv[pick.id] || 0) + 1;
                    this.addGoods(1);
                    bonusNote += ` + 1 ${pick.icon} ${pick.name}!`;
                }
            }

            const xp = rec ? (rec.xpReward || 10) : 10;
            this._awardProductionXp(xp, `+${qty} ${rec ? rec.name : recId}${bonusNote}`);

            if (window.CityCanvas && typeof window.CityCanvas.render === "function") window.CityCanvas.render();
            this.updateHUD();
            if (window.saveGameProgress) window.saveGameProgress();
            return { ok: true, itemId: recId, qty };
        },

        sellFinishedGood(recipeId, count = 1) {
            const resolvedId = LEGACY_COMMERCIAL_RECIPE_MAP[recipeId] || recipeId;
            const rec = COMMERCIAL_RECIPES[resolvedId] || COMMERCIAL_RECIPES[recipeId];
            if (!rec) return { ok: false, reason: "Unknown product." };
            const finInv = this.getFinishedInventory();
            const avail = finInv[resolvedId] !== undefined ? finInv[resolvedId] : (finInv[recipeId] || 0);
            if (avail < count) return { ok: false, reason: "Insufficient stock." };
            if (finInv[resolvedId] !== undefined) {
                finInv[resolvedId] = avail - count;
                if (finInv[resolvedId] <= 0) delete finInv[resolvedId];
            } else {
                finInv[recipeId] = avail - count;
                if (finInv[recipeId] <= 0) delete finInv[recipeId];
            }
            const earned = (rec.coinValue || 25) * count;
            this.addCodeCoins(earned);
            if (window.AudioManager) window.AudioManager.playSound("correct");
            if (window.saveGameProgress) window.saveGameProgress();
            return { ok: true, earned };
        },

        _awardProductionXp(baseXp, label) {
            let earned = baseXp;
            if (typeof window.applyPythonChallengeRewards === "function") {
                earned = window.applyPythonChallengeRewards({ baseXp, baseCoins: 0, quiet:true }).earnedXp;
            } else {
                window.totalXp = (window.totalXp || 0) + baseXp;
                window.checkpointXp = Math.max(window.checkpointXp || 0, window.totalXp);
                this.updateHUD();
            }
            if (window.AudioManager) window.AudioManager.playSound("build");
            if (!(window.CityPrefs && window.CityPrefs.floatingPopups === false)) {
                this.spawnFloatingToast(`Collected ${label} (+${earned} XP)`);
            }
        },

        openProductionPanel(building, x, y) {
            const modal = document.getElementById("city-production-modal");
            if (!modal || !building) return;

            const queueKey = (window.CityCanvas && typeof window.CityCanvas.getBuildingQueueKey === "function")
                ? window.CityCanvas.getBuildingQueueKey(building, x, y)
                : String(building.id || `${building.type}_${x}_${y}`);

            const spec = window.CityCanvas?.CATALOG[building.variantId];
            this._activeProductionContext = {
                queueKey,
                variantId: building.variantId || building.type || "factory_small",
                tier: building.tier || building.level || 1,
                toolId: spec?.toolId || building.toolId || "industry",
                name: spec?.name || building.name || "Production Building",
                x,
                y
            };

            this.renderProductionPanel();
            modal.style.display = "flex";

            if (this._productionTimer) clearInterval(this._productionTimer);
            this._productionTimer = setInterval(() => {
                const m = document.getElementById("city-production-modal");
                if (!m || m.style.display === "none") {
                    clearInterval(this._productionTimer);
                    this._productionTimer = null;
                    return;
                }
                this.renderProductionPanel(true);
            }, 1000);
        },

        closeProductionPanel() {
            const modal = document.getElementById("city-production-modal");
            if (modal) modal.style.display = "none";
            if (this._productionTimer) {
                clearInterval(this._productionTimer);
                this._productionTimer = null;
            }
            this._activeProductionContext = null;
        },

        renderProductionPanel(tick = false) {
            const ctxObj = this._activeProductionContext;
            const body = document.getElementById("city-production-body");
            const badgeEl = document.getElementById("city-production-badge");
            const titleEl = document.getElementById("city-production-title");
            if (!ctxObj || !body) return;

            const isCommercial = ctxObj.toolId === "commerce";
            const storeId = isCommercial ? this.getCommercialStoreIdForBuilding(ctxObj.variantId) : null;
            const storeProfile = storeId ? COMMERCIAL_STORE_PROFILES[storeId] : null;
            const factoryProfile = !isCommercial ? this.getFactoryProfile(ctxObj.variantId, ctxObj.tier) : null;
            const summary = this.getQueueSummaryForBuilding(ctxObj.queueKey, ctxObj.variantId, ctxObj.tier, ctxObj.toolId);
            const rawInv = this.getRawInventory();
            const finInv = this.getFinishedInventory();
            const cityLevel = this.getCityLevel();

            // Keep focused controls and scroll position while only countdowns change.
            const signature = JSON.stringify([summary.slots.map(s => [s.uid,s.ready]),rawInv,finInv,cityLevel,this.getCodeCoins(),this.getGoods()]);
            if (tick && ctxObj.signature === signature) {
                const cards = body.querySelectorAll(".production-slot-card");
                summary.slots.forEach((slot,i) => {
                    if (slot.ready) return;
                    const duration = this.formatDurationSec(slot.remainingSec);
                    cards[i].querySelector(".production-slot-timer").textContent = slot.started ? duration : "Queued (" + duration + ")";
                    cards[i].querySelector(".production-slot-progress-fill").style.width = slot.progressPct + "%";
                });
                return;
            }
            ctxObj.signature = signature;
            const focus = tick && body.contains(document.activeElement) ? document.activeElement : null;
            if (badgeEl) {
                badgeEl.textContent = isCommercial
                    ? `${storeProfile ? storeProfile.icon : "🛍️"} COMMERCIAL CRAFTING • SEQUENTIAL QUEUE`
                    : `🏭 ${factoryProfile.tierLabel.toUpperCase()} • ${summary.maxSlots} PARALLEL SLOTS`;
            }
            if (titleEl) {
                titleEl.textContent = ctxObj.name.toUpperCase();
            }

            const slotsHtml = [];
            for (let i = 0; i < summary.maxSlots; i++) {
                const slot = summary.slots[i];
                if (!slot) {
                    slotsHtml.push(`
                        <div class="production-slot-card empty">
                            <span class="production-slot-icon">${isCommercial ? "🧁" : "⚙️"}</span>
                            <span class="production-slot-name">Empty Slot</span>
                            <span style="font-size: 0.7rem;">Select below</span>
                        </div>
                    `);
                } else {
                    const meta = isCommercial ? COMMERCIAL_RECIPES[slot.itemId] : RAW_MATERIALS[slot.itemId];
                    const label = meta ? meta.name : slot.itemId;
                    const icon = meta ? meta.icon : "📦";
                    slotsHtml.push(`
                        <div class="production-slot-card ${slot.ready ? "ready" : ""}">
                            <span class="production-slot-icon">${icon}</span>
                            <span class="production-slot-name">${label}</span>
                            <div class="production-slot-progress">
                                <div class="production-slot-progress-fill" style="width: ${slot.progressPct}%;"></div>
                            </div>
                            ${slot.ready
                                ? `<button type="button" class="production-collect-btn" data-collect-uid="${slot.uid}">Collect ✓</button>`
                                : `<span class="production-slot-timer">${slot.started ? this.formatDurationSec(slot.remainingSec) : `Queued (${this.formatDurationSec(slot.remainingSec)})`}</span>`
                            }
                        </div>
                    `);
                }
            }

            const rawStripHtml = Object.values(RAW_MATERIALS).map(mat => {
                const qty = rawInv[mat.id] || 0;
                return `<span class="inv-pill-chip ${qty === 0 ? "empty" : ""}">${mat.icon} ${mat.name}: <strong data-raw-count="${mat.id}">${qty}</strong></span>`;
            }).join("");

            let catalogHtml = "";
            if (isCommercial) {
                const recipes = this.getRecipesForStore(storeId);
                catalogHtml = recipes.map(rec => {
                    const unlocked = cityLevel >= rec.unlockLevel;
                    const ingEntries = Object.entries(rec.ingredients || {});
                    const hasAll = ingEntries.every(([mId, qty]) => (rawInv[mId] || 0) >= qty);
                    const queueFull = summary.slots.length >= summary.maxSlots;
                    const inStock = finInv[rec.id] || 0;
                    const reqBadges = ingEntries.map(([mId, qty]) => {
                        const mat = RAW_MATERIALS[mId];
                        const have = rawInv[mId] || 0;
                        const label = `${have}/${qty} ${mat ? mat.name : mId}`;
                        return have < qty && unlocked ? `<button class="req-badge missing" data-source="${mId}">${label} · Find factory</button>`
                            : `<span class="req-badge">${label}</span>`;
                    }).join("");

                    return `
                        <div class="production-item-card ${unlocked ? "" : "locked"}">
                            <div class="production-item-top">
                                <span class="item-emoji">${rec.icon}</span>
                                <div>
                                    <h5 class="item-title">${rec.name}</h5>
                                    <span class="item-sub">⏱️ ${rec.durationSec}s • Sells ${rec.coinValue} 🪙 • +${rec.xpReward} XP</span>
                                </div>
                            </div>
                            <div class="production-req-row">${reqBadges}</div>
                            <div class="production-item-actions">
                                <button type="button" class="production-start-btn" data-craft-id="${rec.id}" ${(!unlocked || !hasAll || queueFull) ? "disabled" : ""}>
                                    ${!unlocked ? `🔒 LVL ${rec.unlockLevel}` : (queueFull ? "Queue Full" : (hasAll ? "Craft ➔" : "Missing ingredients"))}
                                </button>
                                ${inStock > 0
                                    ? `<button type="button" class="production-sell-btn" data-sell-id="${rec.id}">Sell (${inStock}) +${rec.coinValue} 🪙</button>`
                                    : `<span style="font-size:0.72rem;color:#8c5a32;font-weight:700;">Stock: 0</span>`
                                }
                            </div>
                        </div>
                    `;
                }).join("");
            } else {
                const mats = this.getFactoryAllowedMaterials(ctxObj.variantId, ctxObj.tier);
                catalogHtml = mats.map(mat => {
                    const unlocked = cityLevel >= mat.unlockLevel;
                    const queueFull = summary.slots.length >= summary.maxSlots;
                    const canAfford = mat.coinCost <= 0 || this.getCodeCoins() >= mat.coinCost;
                    const inStock = rawInv[mat.id] || 0;
                    return `
                        <div class="production-item-card ${unlocked ? "" : "locked"}">
                            <div class="production-item-top">
                                <span class="item-emoji">${mat.icon}</span>
                                <div>
                                    <h5 class="item-title">${mat.name}</h5>
                                    <span class="item-sub">⏱️ ${Math.max(5, Math.round(mat.durationSec * (factoryProfile.speedMultiplier || 1.0)))}s • +${Math.max(mat.xpReward, Math.round(mat.xpReward * (1 + (factoryProfile.efficiencyBonusPct || 0) / 100)))} XP • Stock: ${inStock}</span>
                                </div>
                            </div>
                            <div class="production-item-actions">
                                <button type="button" class="production-start-btn" data-produce-id="${mat.id}" ${(!unlocked || queueFull || !canAfford) ? "disabled" : ""}>
                                    ${!unlocked ? `🔒 LVL ${mat.unlockLevel}` : (queueFull ? "Slots Full" : (mat.coinCost > 0 ? `Produce (${mat.coinCost} 🪙)` : "Produce Free"))}
                                </button>
                            </div>
                        </div>
                    `;
                }).join("");
            }

            body.innerHTML = `
                <div class="production-hero-bar">
                    <div class="production-hero-preview">
                        <canvas id="production-hero-thumb" width="58" height="58"></canvas>
                    </div>
                    <div class="production-hero-meta">
                        <h4>${ctxObj.name} ${storeProfile && ctxObj.variantId !== storeId ? `<small style="font-weight:700;color:#8c5a32;">(${storeProfile.storeName})</small>` : (!isCommercial && factoryProfile ? `<small style="font-weight:700;color:#0284c7;">(${factoryProfile.tierLabel})</small>` : "")}</h4>
                        <p>${isCommercial
                            ? `Sequential Crafting Counter (${summary.slots.length}/${summary.maxSlots} queued) • Turn raw materials into high-value goods!`
                            : `${factoryProfile.roleDesc} (${summary.slots.length}/${summary.maxSlots} active slots)`}</p>
                    </div>
                </div>

                <div class="overview-section-box">
                    <h4 class="overview-section-title">
                        <span>📦 Raw Material Warehouse</span>
                        <span>General Goods: ${this.getGoods()}</span>
                    </h4>
                    <div class="overview-inventory-strip">${rawStripHtml}</div>
                </div>

                <div class="overview-section-box">
                    <h4 class="overview-section-title">
                        <span>${isCommercial ? "🧁 Crafting Queue" : "⚙️ Factory Production Slots"}</span>
                        <span>${summary.readyCount > 0 ? `${summary.readyCount} Ready to Collect!` : `${summary.activeCount} In Progress`}</span>
                    </h4>
                    <div class="production-queue-grid">${slotsHtml.join("")}</div>
                </div>

                <div class="overview-section-box">
                    <h4 class="overview-section-title">
                        <span>${isCommercial ? "🛍️ Available Store Recipes" : "🔩 Raw Material Batches"}</span>
                        <span>City Level ${cityLevel}</span>
                    </h4>
                    <div class="production-catalog-grid">${catalogHtml}</div>
                </div>
            `;

            if (focus) {
                const key = focus.getAttributeNames().find(name => name.startsWith("data-"));
                if (key) [...body.querySelectorAll("[" + key + "]")].find(b => b.getAttribute(key) === focus.getAttribute(key))?.focus({preventScroll:true});
            }
            const thumb = document.getElementById("production-hero-thumb");
            if (thumb && window.CityCanvas && typeof window.CityCanvas.renderShopSpriteThumb === "function") {
                window.CityCanvas.renderShopSpriteThumb(thumb, ctxObj.variantId);
            }

            body.querySelectorAll("[data-source]").forEach(btn => {
                btn.onclick = () => { this.closeProductionPanel(); CityUI.source(btn.dataset.source); };
            });
            body.querySelectorAll("[data-produce-id]").forEach(btn => {
                btn.addEventListener("click", () => {
                    const res = this.startFactoryProduction(ctxObj.queueKey, ctxObj.variantId, btn.getAttribute("data-produce-id"), ctxObj.tier);
                    if (!res.ok && window.showToast) window.showToast("", "Factory Notice", res.reason, "", "🏭");
                    this.renderProductionPanel();
                    this.refreshOpenInspectorIfMatching();
                });
            });

            body.querySelectorAll("[data-craft-id]").forEach(btn => {
                btn.addEventListener("click", () => {
                    const res = this.startCommercialCraft(ctxObj.queueKey, ctxObj.variantId, btn.getAttribute("data-craft-id"));
                    if (!res.ok && window.showToast) window.showToast("", "Crafting Notice", res.reason, "", "🛍️");
                    this.renderProductionPanel();
                    this.refreshOpenInspectorIfMatching();
                });
            });

            body.querySelectorAll("[data-collect-uid]").forEach(btn => {
                btn.addEventListener("click", () => {
                    const uid = btn.getAttribute("data-collect-uid");
                    if (isCommercial) this.collectCommercialCraft(ctxObj.queueKey, uid);
                    else this.collectFactoryProduction(ctxObj.queueKey, uid);
                    this.renderProductionPanel();
                    this.refreshOpenInspectorIfMatching();
                });
            });

            body.querySelectorAll("[data-sell-id]").forEach(btn => {
                btn.addEventListener("click", () => {
                    const res = this.sellFinishedGood(btn.getAttribute("data-sell-id"), 1);
                    if (res.ok && !(window.CityPrefs && window.CityPrefs.floatingPopups === false)) {
                        this.spawnFloatingToast(`🪙 Sold crafted item for +${res.earned} CodeCoins!`);
                    }
                    this.renderProductionPanel();
                });
            });
        },

        refreshOpenInspectorIfMatching() {
            if (window.CityCanvas && window.CityCanvas.selectedTile && window.CityCanvas.selectedBuilding &&
                window.CityCanvas.inspectorEl && window.CityCanvas.inspectorEl.style.display === "block") {
                const { x, y } = window.CityCanvas.selectedTile;
                window.CityCanvas.showInspector(window.CityCanvas.selectedBuilding, x, y);
            }
        },

        hexToRgb(hex) {
            hex = hex.replace("#", "");
            if (hex.length === 3) hex = hex.split("").map(c => c + c).join("");
            const num = parseInt(hex, 16);
            return `${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}`;
        }
    };

    window.CityEngine = CityEngine;

})(window);
