// City exercises add one result per exercise. Legacy run statistics remain intact.
const ChallengeCredit = (() => {
    const compatible = ["mcq", "output", "bug", "code-choice", "code-builder", "code-completion", "calculation"];
    const workshopTypes = {
        road_planner: "output", first_shift: "output", plank_order: "output",
        bungalow_budget: "mcq", bungalow_inspection: "bug", bungalow_delivery: "code-builder",
        bungalow_tiles: "output", power_diagnosis: "calculation", power_controller: "bug", power_generators: "code-builder",
        audit_water_use: "output", diagnose_water_capacity: "bug", repair_traffic_signal: "bug",
        select_delivery_route: "mcq", calculate_health_coverage: "code-choice", check_material_stock: "output",
        manufacture_contract_goods: "code-builder", permit_house_duplex: "output",
        permit_house_apartment: "output", permit_house_tower: "output"
    };
    let entries = new Map();

    function validate(values) {
        return Array.isArray(values) ? values.filter(item => item && typeof item.id === "string" &&
            item.id.length <= 90 && compatible.includes(item.type) && typeof item.firstCorrect === "boolean")
            .map(({ id, type, firstCorrect, solved, original, originalSolved, citySeen }) =>
                ({ id, type, firstCorrect, solved: Boolean(solved), original: Boolean(original),
                    originalSolved: Boolean(originalSolved), citySeen: citySeen ?? !original })) : [];
    }

    function record(id, type, correct, original = false) {
        if (id == null || !compatible.includes(type)) return;
        id = String(id);
        let entry = entries.get(id);
        const first = !entry;
        if (first) {
            entry = { id, type, firstCorrect: correct, solved: false, original: false, originalSolved: false, citySeen: false };
            entries.set(id, entry);
        }
        const changed = !entry.citySeen || (correct && !entry.solved);
        if (original) {
            entry.original = true;
            entry.originalSolved ||= correct;
        } else {
            if (!entry.citySeen) entry.firstCorrect = correct;
            entry.citySeen = true;
            entry.solved ||= correct;
        }
        if (!original && (first || changed)) {
            checkAchievements(correct && type === "code-builder" ? "code_builder_success" : "answer");
            saveGameProgress();
        }
    }

    function workshop(puzzle, correct) {
        const id = puzzle.id;
        if (solvedMissionsIncludes(id)) return;
        record("workshop:" + id, workshopTypes[id], correct);
    }

    function solvedMissionsIncludes(id) {
        return window.CityQuestManager?.state.solvedMissions.includes(id);
    }

    function totals() {
        const result = { correct: {}, attempts: {}, firstCorrect: {} };
        for (const { type, original, originalSolved, citySeen, firstCorrect, solved } of entries.values()) {
            if (!citySeen) continue;
            result.correct[type] = (result.correct[type] || 0) + Number(solved && !originalSolved);
            if (original) continue;
            result.attempts[type] = (result.attempts[type] || 0) + 1;
            result.firstCorrect[type] = (result.firstCorrect[type] || 0) + Number(firstCorrect);
        }
        return result;
    }

    return {
        validate, record, workshop, totals,
        hasSolved: id => {
            const entry = entries.get(String(id));
            return Boolean(entry?.solved || entry?.originalSolved);
        },
        getData: () => [...entries.values()],
        setData: values => { entries = new Map(validate(values).map(item => [item.id, item])); }
    };
})();
