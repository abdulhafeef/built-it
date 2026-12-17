// Pure challenge builders. Each open workshop keeps the snapshot it was given.
const LivingLessons = (() => {
    const lesson = (topic, filename, task, code, answer, hint, explanation, inputLabel = "What does the code print?") =>
        ({ topic, filename, task, code, answer, hint, explanation, inputLabel });

    function consumption(groups) {
        const values = Object.values(groups);
        const answer = values.reduce((sum, amount) => sum + amount, 0);
        return lesson("Lists", "water_audit.py", "Add the readings in kL. The map uses H for housing, W for workplaces, S for services and O for other use, in that order.",
            "consumption = [" + values.join(", ") + "]\nprint(sum(consumption))",
            String(answer), "Add each entry once. sum() totals all the numbers in the list.",
            Object.entries(groups).map(([k,v]) => k+" "+v).join(" · ") + ". sum(consumption) gives " + answer + " kL.");
    }

    function shortage(demand, capacity) {
        const short = demand > capacity;
        const comparison = short ? "demand - capacity" : "capacity - demand";
        return { ...lesson("Comparisons", "water_check.py",
            short ? "Find the line that calculates missing capacity backwards."
                : "There is enough water. Find the line that calculates the spare capacity backwards.",
            `demand = ${demand}\ncapacity = ${capacity}\nif demand ${short ? ">" : "<="} capacity:\n    amount = ${short ? "capacity - demand" : "demand - capacity"}\n    print(amount)`,
            3, "Find the subtraction. Put the larger reading first so the amount is non-negative.",
            "Use " + comparison + ". The result is " + Math.abs(demand - capacity) + " kL."),
            repairs: ["amount = demand + capacity", "amount = " + comparison, "amount = capacity"],
            repairAnswer: 1 };
    }

    function signal(waiting) {
        return { ...lesson("Loops and conditions", "signal.py", "Find and replace the condition that counts cars waiting at red lights.",
            `signals = ${JSON.stringify(waiting)}\nwaiting = 0\nfor signal in signals:\n    if signal == "green":\n        waiting += 1\nprint(waiting)`,
            3, "The loop is right. Compare one signal with the color for a stop.",
            "Compare each signal to red. waiting increases once for every red light."),
            repairs: ['if signal == "red":', 'if signals == "red":', 'if signal == "green":'], repairAnswer: 0 };
    }

    function algorithm() {
        return { ...lesson("Route algorithms", "route_plan.py", "Select the way to find the route with the fewest road segments.",
            "# Every road connection counts as one step.",
            1, "Explore places one step away before moving two steps away.",
            "Breadth-first search visits the road graph one distance at a time. The first visit to the destination gives a shortest route."),
            options: ["Follow any road until it ends", "Explore all roads in order of distance from the start", "Ignore turns and drive straight to the destination"] };
    }

    function coverage(distance, range) {
        return lesson("Functions", "clinic.py", "Complete the missing comparison. A home at the limit is covered.",
            `def covered(distance, limit):\n    return distance ___ limit\n\nprint(covered(${distance}, ${range}))`,
            "<=", "Use the operator for less than or equal to.",
            "The function returns True whenever the distance is at most the limit, including equality.", "Enter the missing Python operator");
    }

    function inventory(have, needed) {
        const ready = Object.keys(needed).every(id => (have[id] || 0) >= needed[id]);
        return lesson("Dictionaries", "inventory.py", "From scratch, could these raw materials cover the full list? Ignore finished and queued batches for this exercise.",
            `stock = ${JSON.stringify(have)}\nrequired = ${JSON.stringify(needed)}\nready = all(stock.get(item, 0) >= amount\n            for item, amount in required.items())\nprint(ready)`,
            ready ? "TRUE" : "FALSE", "Look up each ingredient by name. all() needs every comparison to pass.",
            ready ? "Every ingredient is available in the required amount." : "At least one ingredient is below its required amount.");
    }

    function loading(quantity) {
        return { ...lesson("Accumulating a total", "load_truck.py", "Put the loading report in order. Add one for each packed product.",
            "", "2,3,1,0", "Set the starting value, start the loop, add inside it, and print at the end.",
            "The indented addition runs once per product. The print outside the loop reports the total."),
            lines: ["print(packed)", "    packed += 1", "packed = 0", "for box in range(" + quantity + "):"] };
    }

    return { consumption, shortage, signal, algorithm, coverage, inventory, loading };
})();
