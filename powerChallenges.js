// The workshop uses one grid reading for the whole set, even while the city grows.
function makePowerChallenges({ demand, capacity }) {
    const shortage = demand > capacity;
    return [
        {
            id: "power_diagnosis", title: "Diagnose the shortage", topic: "Subtraction",
            filename: "grid_audit.py",
            task: shortage
                ? "This grid reading shows an overload. How many more MW does the city need to meet demand?"
                : "The grid can meet demand. Before maintenance, how many MW of capacity can the crew take offline while still serving everyone?",
            code: `demand = ${demand}\ncapacity = ${capacity}`,
            inputLabel: "Enter the number of MW",
            answer: String(Math.abs(demand - capacity)),
            hint: shortage ? "Subtract available capacity from demand." : "Subtract demand from capacity to find the available reserve.",
            explanation: shortage
                ? `Demand minus capacity is ${demand} − ${capacity} = ${demand - capacity} MW. That's the missing supply.`
                : `Capacity minus demand is ${capacity} − ${demand} = ${capacity - demand} MW. That's how much can go offline before demand exceeds capacity.`
        },
        {
            id: "power_controller", title: "Fix the grid controller", topic: "Conditions",
            filename: "grid_controller.py",
            task: "The controller reports a shortage when there is spare power. Find the faulty line and choose the condition that flags a shortage only when demand exceeds capacity.",
            code: 'def check_grid(demand, capacity):\n    if demand < capacity:\n        print("SHORTAGE")\n    else:\n        print("READY")',
            answer: 1,
            repairs: ["if demand >= capacity:", "if demand > capacity:", "if demand == capacity:"],
            repairAnswer: 1,
            hint: "Compare demand and capacity on line 2. If they are equal, the grid serves everyone.",
            explanation: "Use demand > capacity. The shortage branch runs only when the city needs more power than the grid can supply."
        },
        {
            id: "power_generators", title: "Test the generators", topic: "Loops",
            filename: "generators.py",
            task: "Three generators produce 20 MW each. Put the code in order to add their output and print the total.",
            lines: ["print(total_mw)", "    total_mw += 20", "total_mw = 0", "for generator in range(3):"],
            answer: "2,3,1,0",
            hint: "Initialize the total, start the loop, add 20 inside it, and print after the loop.",
            explanation: "range(3) runs the indented addition three times. The print outside the loop runs once and displays 60 MW."
        }
    ];
}
