// A permit belongs to a building variant in the current city.
const ConstructionPermits = (() => {
    const variants = ["house_duplex", "house_apartment", "house_tower"];
    let approved = new Set();

    function validate(ids) {
        return Array.isArray(ids) ? [...new Set(ids.filter(id => variants.includes(id)))] : [];
    }

    function restoreOwned(city) {
        const before = approved.size;
        for (const id of variants) {
            if (city.getPlacedVariantCount(id)) approved.add(id);
        }
        if (approved.size !== before) saveGameProgress();
    }

    function requires(id) {
        return variants.includes(id) && !approved.has(id);
    }

    function exercise(spec) {
        const residents = spec.popByTier[0];
        if (spec.id === "house_duplex") {
            const first = Math.floor(residents / 2);
            const second = residents - first;
            return {
                topic: "Arithmetic", filename: "duplex.py", inputLabel: "How many residents fit?",
                task: "The two homes have separate occupancy limits. Add them to certify the duplex.",
                code: `first_home = ${first}\nsecond_home = ${second}\nprint(first_home + second_home)`,
                answer: String(residents), hint: "Add the capacity of each home once.",
                explanation: `${first} + ${second} gives room for ${residents} residents.`
            };
        }
        if (spec.id === "house_apartment") {
            const demand = spec.waterDemand[0];
            return {
                topic: "Conditions", filename: "water_review.py", inputLabel: "What does the code print?",
                task: "Test the apartment on a grid with exactly enough spare water capacity.",
                code: `spare_water = ${demand}\napartment_water = ${demand}\nif apartment_water <= spare_water:\n    print("FITS")\nelse:\n    print("SHORT")`,
                answer: "FITS", hint: "Less than or equal includes equal values.",
                explanation: `The two values are both ${demand} kL. The if branch prints FITS because equality is allowed.`
            };
        }
        const floors = 10;
        return {
            topic: "Loops", filename: "tower.py", inputLabel: "What is the total occupancy?",
            task: "Add the occupancy of each residential floor to certify the tower.",
            code: `total = 0\nfor floor in range(${floors}):\n    total += ${residents / floors}\nprint(total)`,
            answer: String(residents), hint: `Add ${residents / floors} for each of the ${floors} iterations.`,
            explanation: `The loop runs ${floors} times, so it adds up to ${residents} residents.`
        };
    }

    function open(city, spec, guided) {
        if (window.CityEngine.getCityLevel() < spec.unlockLevel) {
            city.notifyUser("Permit unavailable", "Unlocks at City Level " + spec.unlockLevel + ".", "🏗️");
            return;
        }
        city.closeShop();
        const puzzle = { ...exercise(spec), id: "permit_" + spec.id };
        PythonWorkshop.open({
            title: spec.name + " Permit", variant: spec.id, puzzle,
            prize: () => "Permit review · 0/1",
            canAnswer: () => requires(spec.id),
            onCorrect: () => {
                approved.add(spec.id);
                saveGameProgress();
                const reason = Construction.eligibility(city, spec);
                if (!reason) {
                    PythonWorkshop.close();
                    city.selectCatalogItem(spec.id, guided);
                    showToast("achievement", "Permit Approved", spec.name, puzzle.explanation, "✓");
                    return;
                }
                return {
                    feedback: puzzle.explanation,
                    completion: { title: "Permit Approved · 1/1", message: reason }
                };
            }
        });
    }

    return {
        validate, restoreOwned, requires, open,
        setData: ids => { approved = new Set(validate(ids)); },
        getData: () => [...approved],
        label: id => variants.includes(id) ? (requires(id) ? "Permit Required" : "Permit Approved") : ""
    };
})();
