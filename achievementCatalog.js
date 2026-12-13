const LEGACY_ACHIEVEMENTS = [
    {
        id: "first_build",
        title: "FIRST BUILD",
        rarity: "COMMON",
        type: "Normal",
        hidden: false,
        icon: "🏠",
        description: "Your first structure is complete.",
        rewardId: "build_spark",
        category: "City",
        condition: "Place a city building, or complete your first structure in Python World.",
        measure: state => [Number(state.firstBuild), 1]
    },
    {
        id: "sharp_mind",
        title: "SHARP MIND",
        rarity: "UNCOMMON",
        type: "Skill",
        hidden: false,
        icon: "🧠",
        description: "Complete any level with at least 9/10 correct and 0 hints used.",
        rewardId: "starter_world_glow",
        condition: "Complete any level with at least 9 successful correct answers out of 10, using 0 hints. Wrong answers are allowed.",
        getProgressText: function (state) {
            if (state.unlockedAchievements && state.unlockedAchievements.includes("sharp_mind")) {
                return "Completed";
            }
            const best = state.bestNoHintLevelScore || 0;
            return "Best: " + best + " / 10 • Target: 9 / 10";
        }
    },
    {
        id: "perfect_builder",
        title: "PERFECT BUILDER",
        rarity: "RARE",
        type: "Mastery",
        hidden: false,
        icon: "✨",
        description: "Complete ONE entire level: 10/10 correct, 0 wrong answers, 0 hints, and 3/3 lives remaining.",
        rewardId: "perfect_build",
        condition: "Complete an entire level: 10/10 correct, 0 wrong answers, 0 hints, 3/3 lives remaining.",
        getProgressText: function (state) {
            return (state.unlockedAchievements && state.unlockedAchievements.includes("perfect_builder")) ? "Completed" : "10/10 correct • 0 wrong • 0 hints • 3 lives";
        }
    },
    {
        id: "streak_builder",
        title: "STREAK BUILDER",
        rarity: "RARE",
        type: "Streak",
        hidden: false,
        icon: "🔥",
        description: "Reach 15 consecutive correct answers without breaking the chain.",
        rewardId: "fire_streak",
        condition: "Reach 15 consecutive correct answers.",
        getProgressText: function (state) {
            if (state.unlockedAchievements && state.unlockedAchievements.includes("streak_builder")) {
                return "Completed";
            }
            return "Current best streak: " + Math.min(15, state.bestStreak || 0) + " / 15";
        }
    },
    {
        id: "bug_hunter",
        title: "BUG HUNTER",
        rarity: "RARE",
        type: "Challenge Specialization",
        hidden: false,
        icon: "🔍",
        description: "Correctly answer at least 8 bug challenges with >= 80% accuracy.",
        rewardId: "bug_hunter_effect",
        condition: "Correctly answer at least 8 BUG challenges AND achieve at least 80% accuracy across BUG challenges attempted.",
        getProgressText: function (state) {
            if (state.unlockedAchievements && state.unlockedAchievements.includes("bug_hunter")) {
                return "Completed";
            }
            const correct = state.bugCorrect || 0;
            const attempts = state.bugAttempts || 0;
            const acc = attempts > 0 ? Math.round((correct / attempts) * 100) : 0;
            return (state.bugSolved ?? correct) + " / 8 solved • " + acc + "% accuracy";
        }
    },
    {
        id: "output_master",
        title: "OUTPUT MASTER",
        rarity: "RARE",
        type: "Challenge Specialization",
        hidden: false,
        icon: "⚡",
        description: "Correctly answer at least 8 output challenges with >= 80% accuracy.",
        rewardId: "output_pulse",
        condition: "Correctly answer at least 8 OUTPUT / PREDICT-OUTPUT challenges AND achieve at least 80% accuracy across OUTPUT challenges attempted.",
        getProgressText: function (state) {
            if (state.unlockedAchievements && state.unlockedAchievements.includes("output_master")) {
                return "Completed";
            }
            const correct = state.outputCorrect || 0;
            const attempts = state.outputAttempts || 0;
            const acc = attempts > 0 ? (Math.round((correct / attempts) * 1000) / 10) : 0;
            return (state.outputSolved ?? correct) + " / 8 solved • " + acc + "% accuracy";
        }
    },
    {
        id: "challenge_master",
        title: "CHALLENGE MASTER",
        rarity: "EPIC",
        type: "Variety",
        hidden: false,
        icon: "🎯",
        description: "Correctly answer at least 5 questions from EACH of the 4 challenge types.",
        rewardId: "explorer_glow",
        condition: "Correctly answer at least 5 questions from EACH of the 4 challenge types (MCQ, OUTPUT, CODE-CHOICE, BUG).",
        getProgressText: function (state) {
            if (state.unlockedAchievements && state.unlockedAchievements.includes("challenge_master")) {
                return "Completed";
            }
            const corr = state.correctByType || {};
            const mcq = corr.mcq || 0;
            const out = corr.output || 0;
            const code = corr["code-choice"] || 0;
            const bug = corr.bug || 0;
            return "MCQ " + mcq + "/5" + (mcq >= 5 ? " ✓" : "") +
                " • OUTPUT " + out + "/5" + (out >= 5 ? " ✓" : "") +
                " • CODE " + code + "/5" + (code >= 5 ? " ✓" : "") +
                " • BUG " + bug + "/5" + (bug >= 5 ? " ✓" : "");
        }
    },
    {
        id: "clutch_builder",
        title: "CLUTCH BUILDER",
        rarity: "EPIC",
        type: "Pressure",
        hidden: false,
        icon: "🛡️",
        description: "Reach 1 life, answer 5 consecutive correct after reaching 1 life, and complete the level.",
        rewardId: "clutch_build_effect",
        condition: "During a single level: reach 1 life remaining, answer 5 consecutive questions correctly after reaching 1 life, and complete that level.",
        getProgressText: function (state) {
            return (state.unlockedAchievements && state.unlockedAchievements.includes("clutch_builder")) ? "Completed" : "Reach 1 life, then 5 correct to finish";
        }
    },
    {
        id: "world_builder",
        title: "WORLD BUILDER",
        rarity: "EPIC",
        type: "Completion + Efficiency",
        hidden: false,
        icon: "🌍",
        description: "Complete all 3 levels and build at least 27 of 30 possible pieces.",
        rewardId: "world_builder_effect",
        condition: "Complete all three original levels with at least 27 pieces, or unlock the Pinnacle Tower in the legacy district map.",
        getProgressText: function (state) {
            if (state.unlockedAchievements && state.unlockedAchievements.includes("world_builder")) {
                return "Completed";
            }
            return (state.totalPiecesBuilt || 0) + " / 27 pieces";
        }
    },
    {
        id: "python_master",
        title: "PYTHON MASTER",
        rarity: "EPIC",
        type: "Overall Skill",
        hidden: false,
        icon: "👑",
        description: "Complete all 3 levels with >= 28/30 correct and no individual level below 9.",
        rewardId: "python_master_aura",
        condition: "Across all 3 levels: at least 28 successful correct answers out of 30 AND no individual level may have fewer than 9 correct answers.",
        getProgressText: function (state) {
            if (state.unlockedAchievements && state.unlockedAchievements.includes("python_master")) {
                return "Completed";
            }
            const history = state.levelCorrectHistory || [];
            const sum = history.reduce(function (a, b) { return a + b; }, 0);
            return Math.min(28, sum) + " / 28 correct";
        }
    },
    {
        id: "flawless_world",
        title: "FLAWLESS WORLD",
        rarity: "LEGENDARY",
        type: "Ultimate Mastery",
        hidden: false,
        icon: "🏆",
        description: "Complete all 3 levels with 30/30 correct, 0 wrong answers, 0 hints used, and 3/3 lives preserved throughout.",
        rewardId: "golden_world",
        condition: "Complete all 3 levels with: 30 / 30 correct, 0 wrong answers, 0 hints used, 3 / 3 lives remaining throughout every level.",
        getProgressText: function (state) {
            if (state.unlockedAchievements && state.unlockedAchievements.includes("flawless_world")) {
                return "Completed";
            }
            return (state.flawlessLevelsCount || 0) + " / 3 flawless levels (30/30, 0 hints)";
        }
    },
    {
        id: "boss_slayer",
        title: "BOSS SLAYER",
        rarity: "RARE",
        type: "Boss Victory",
        hidden: false,
        icon: "👑",
        description: "Defeat any level Boss Challenge to prove your combined concept mastery.",
        rewardId: "boss_slayer_aura",
        condition: "Conquer a level Boss challenge.",
        getProgressText: function (state) {
            return (state.unlockedAchievements && state.unlockedAchievements.includes("boss_slayer")) ? "Completed" : "Defeat a level Boss";
        }
    },
    {
        id: "code_artisan",
        title: "CODE ARTISAN",
        rarity: "UNCOMMON",
        type: "Construction",
        hidden: false,
        icon: "🧩",
        description: "Successfully assemble correct Python code in a Code Builder challenge.",
        rewardId: "code_artisan_glow",
        condition: "Correctly assemble code in Code Builder or finish a workshop code arrangement.",
        getProgressText: function (state) {
            return (state.unlockedAchievements && state.unlockedAchievements.includes("code_artisan")) ? "Completed" : "Assemble a Code Builder challenge";
        }
    },
    {
        id: "daily_architect",
        title: "DAILY ARCHITECT",
        rarity: "RARE",
        type: "Daily Challenge",
        hidden: false,
        icon: "📅",
        description: "Complete a 3-challenge Daily Build sequence across all domains.",
        rewardId: "daily_architect_spark",
        condition: "Complete a Daily Build challenge.",
        getProgressText: function (state) {
            return (state.unlockedAchievements && state.unlockedAchievements.includes("daily_architect")) ? "Completed" : "Complete a Daily Build";
        }
    },
    {
        id: "concept_master",
        title: "CONCEPT MASTER",
        rarity: "EPIC",
        type: "Mastery",
        hidden: false,
        icon: "⭐",
        description: "Reach 'Mastered' status in any core programming concept.",
        rewardId: "concept_master_crown",
        condition: "Achieve Mastered status in at least one concept domain.",
        getProgressText: function (state) {
            return (state.unlockedAchievements && state.unlockedAchievements.includes("concept_master")) ? "Completed" : "Reach Mastered on any concept";
        }
    },
    {
        id: "secret_last_spark",
        title: "THE LAST SPARK",
        rarity: "LEGENDARY",
        type: "SECRET",
        hidden: true,
        icon: "⚡",
        description: "Survive with 1 life after using a hint and answer the final 3 questions consecutively to complete the level.",
        rewardId: "last_spark_effect",
        condition: "During a single level: reach 1 life, use a hint earlier in that level, correctly answer the final 3 required questions consecutively with no additional mistakes, and complete the level.",
        getProgressText: function (state) {
            return (state.unlockedAchievements && state.unlockedAchievements.includes("secret_last_spark")) ? "Completed" : "Secret achievement";
        }
    }
];

const CITY_ACHIEVEMENTS = [
    {
        id: "neighborhood_founder", title: "Neighborhood Founder", category: "Story", rarity: "RARE",
        description: "Give your city its first neighborhood, jobs and supply line.",
        condition: "Claim Welcome, Mayor!, The first shift, and The first order.",
        measure: state => [state.neighborhoodCount, 3]
    },
    {
        id: "industrial_pioneer", title: "Industrial Pioneer", category: "Story", rarity: "UNCOMMON",
        description: "Get the city's first factory working.",
        condition: "Complete and claim The first shift.",
        measure: state => [Number(state.firstShift), 1]
    },
    {
        id: "first_delivery", title: "First Delivery", category: "Story", rarity: "UNCOMMON",
        description: "Send the city's first order of planks.",
        condition: "Complete and claim The first order.",
        measure: state => [Number(state.firstOrder), 1]
    },
    {
        id: "python_apprentice", title: "Python Apprentice", category: "Story", rarity: "UNCOMMON",
        description: "Put your Python skills to work for the city.",
        condition: "Complete and claim the Python Apprentice assignment.",
        measure: state => [Number(state.claimed.has("python_apprentice")), 1]
    },
    {
        id: "bungalow_architect", title: "Bungalow Architect", category: "Story", rarity: "RARE",
        description: "Prepare a full set of bungalow plans.",
        condition: "Complete all four Bungalow Workshop challenges.",
        measure: state => [state.bungalowCount, 4]
    },
    {
        id: "power_engineer", title: "Power Engineer", category: "Story", rarity: "EPIC",
        description: "Supply enough power for every building.",
        condition: "Complete and claim Powering Up.",
        measure: state => [Number(state.claimed.has("powering_up")), 1]
    },
    {
        id: "growing_community", title: "Growing Community", category: "City", rarity: "UNCOMMON",
        description: "Welcome 75 residents to the city.",
        condition: "Reach a city population of 75.",
        measure: state => [state.population, 75]
    },
    {
        id: "rising_city", title: "Rising City", category: "City", rarity: "RARE",
        description: "Make room for 100 residents.",
        condition: "Reach a city population of 100.",
        measure: state => [state.population, 100]
    },
    {
        id: "crisis_hero", title: "Crisis Hero", category: "Crises", rarity: "RARE",
        description: "See your residents through a city crisis.",
        condition: "Resolve at least one city crisis.",
        measure: state => [state.resolvedCrises, 1]
    }
];

const LIVING_ACHIEVEMENTS = [
    ["water_engineer", "Water Engineer", "water_for_everyone", "Verify both utilities and claim Water for Everyone."],
    ["traffic_coordinator", "Traffic Coordinator", "streets_in_motion", "Test a real delivery route and claim Streets in Motion."],
    ["community_guardian", "Community Guardian", "healthy_community", "Verify hospital coverage and claim A Healthy Community."],
    ["supply_chain_expert", "Supply Chain Expert", "industrial_expansion", "Deliver a supplies contract and claim Industrial Expansion."],
    ["city_festival", "City Festival", null, "Complete the City Festival after the six chapters."]
].map(([id, title, questId, condition]) => ({
    id, title, rarity: questId ? "RARE" : "LEGENDARY", description: condition, condition,
    measure: state => [Number(questId ? state.claimed.has(questId) : LivingChapters.festivalEarned()), 1]
}));

const TROPHY_CATEGORIES = {
    "City Building": ["first_build", "growing_community", "rising_city"],
    "Industry": ["industrial_pioneer", "first_delivery"],
    "Story Progress": ["neighborhood_founder", "python_apprentice", "bungalow_architect", "power_engineer",
        "water_engineer", "traffic_coordinator", "community_guardian", "supply_chain_expert"],
    "Original Python World": ["sharp_mind", "perfect_builder", "clutch_builder", "world_builder", "python_master",
        "flawless_world", "boss_slayer"],
    "Special Achievements": ["crisis_hero", "daily_architect", "secret_last_spark", "city_festival"]
};

const ACHIEVEMENTS = [...LEGACY_ACHIEVEMENTS, ...CITY_ACHIEVEMENTS, ...LIVING_ACHIEVEMENTS].map(achievement => ({
    ...achievement,
    category: Object.keys(TROPHY_CATEGORIES).find(category => TROPHY_CATEGORIES[category].includes(achievement.id)) || "Python Practice"
}));
