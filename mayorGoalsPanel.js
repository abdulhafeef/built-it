// Assignment view for optional goals. A story quest always owns the panel when active.
const MayorGoalsPanel = (() => {
    "use strict";

    const byId = id => document.getElementById(id);
    let showPicker = false;
    let showHonors = false;
    let renderedHonors = "";

    function render(quest = window.CityQuestManager?.getActiveQuest()) {
        const panel = byId("mayor-goals");
        if (!panel) return;
        const standalone = byId("living-goals")?.open;
        panel.hidden = Boolean(quest) && !standalone;
        if (panel.hidden) return;
        const { pinnedGoal, completedGoals } = MayorLegacy.getData();
        const city = MayorLegacy.getCity();
        const goal = MAYOR_GOALS.find(item => item.id === pinnedGoal);
        const completed = goal && completedGoals.includes(goal.id);
        const description = goal?.description || "Choose an optional goal for your city.";
        const text = goal ? (completed ? goal.completedText(city) : goal.progressText(city))
            : completedGoals.length + " / " + MAYOR_GOALS.length + " goals complete";
        const [progress, target] = goal ? goal.progress(city) : [completedGoals.length, MAYOR_GOALS.length];
        const percent = completed ? 100 : Math.min(100, Math.round(100 * progress / target));
        if (standalone) {
            byId("living-goals-title").textContent = goal?.title || "Mayor’s Goals";
            byId("standalone-goal-description").textContent = description;
            byId("standalone-goal-progress").textContent = text;
            byId("standalone-goal-bar").value = percent;
        } else {
            byId("city-quest-card").querySelector(".city-quest-kicker").textContent = "Mayor's Legacy";
            byId("city-quest-title").textContent = goal?.title || "Mayor's Goals";
            byId("city-quest-desc").textContent = description;
            byId("city-quest-icon").textContent = "🏅";
            byId("city-quest-pill-icon").textContent = "🏅";
            byId("city-quest-pill-badge").textContent = completedGoals.length + "/" + MAYOR_GOALS.length;
            byId("city-quest-bar").style.width = percent + "%";
            byId("city-quest-progress").textContent = text;
            byId("city-quest-reward").textContent = completed ? "Earned · " + goal.recognition
                : goal?.recognition || "Cosmetic recognition for each goal";
        }
        byId("mayor-goal-action").hidden = !goal || completed;
        if (goal && !completed) byId("mayor-goal-action").textContent = goal.actionLabel(city);
        byId("mayor-goal-picker").hidden = Boolean(goal) && !showPicker;
        byId("mayor-goal-change").hidden = !goal;
        byId("mayor-goal-change").textContent = completed ? "Choose Next Goal" : "Change Goal";
        byId("mayor-view-honors").hidden = !completed;
        byId("mayor-view-honors").setAttribute("aria-expanded", String(showHonors));
        byId("mayor-goal-change").setAttribute("aria-expanded", String(showPicker));
        byId("mayor-goal-feedback").textContent = completed ? "Goal completed! Your city earned the " + goal.recognition + "." : "";
        const select = byId("mayor-goal-select");
        for (const option of select.options) {
            const item = MAYOR_GOALS.find(candidate => candidate.id === option.value);
            const label = item.title + (completedGoals.includes(item.id) ? " (completed)" : "");
            if (option.textContent !== label) option.textContent = label;
        }
        if (document.activeElement !== select) select.value = pinnedGoal || MAYOR_GOALS[0].id;

        const honors = byId("mayor-goal-honors");
        const honorsKey = completedGoals.join();
        if (renderedHonors !== honorsKey) {
            const ribbons = MAYOR_GOALS.filter(item => completedGoals.includes(item.id)).map(item => {
                const ribbon = document.createElement("li");
                ribbon.dataset.goal = item.id;
                ribbon.textContent = item.recognition;
                return ribbon;
            });
            honors.replaceChildren(...ribbons);
            renderedHonors = honorsKey;
        }
        honors.hidden = !completedGoals.length || (!showPicker && !showHonors);
    }

    function init() {
        const select = byId("mayor-goal-select");
        if (!select) return;
        const panel = byId("mayor-goals");
        const parent = panel.parentNode;
        const next = panel.nextSibling;
        byId("living-goals")?.addEventListener("close", () => {
            if (byId("living-goals").open) return;
            parent.insertBefore(panel, next);
            render();
        });
        select.replaceChildren(...MAYOR_GOALS.map(goal => new Option(goal.title, goal.id)));
        byId("mayor-goal-change").onclick = () => {
            showPicker = !showPicker;
            render();
            if (showPicker) select.focus();
        };
        byId("mayor-view-honors").onclick = () => {
            showHonors = !showHonors;
            render();
        };
        byId("mayor-goal-pin").onclick = () => {
            if (!MayorLegacy.pinGoal(select.value)) return;
            showPicker = false;
            render();
            byId("mayor-goal-change").focus();
        };
        byId("mayor-goal-action").onclick = () => {
            const { pinnedGoal, completedGoals } = MayorLegacy.getData();
            const goal = MAYOR_GOALS.find(item => item.id === pinnedGoal);
            if (goal && (CityBudget.active() || !window.CityQuestManager.getActiveQuest()) && !completedGoals.includes(goal.id)) {
                if (byId("living-goals")?.open) byId("living-goals").close();
                goal.act(MayorLegacy.getCity());
            }
        };
    }

    function openStandalone() {
        if (!CityBudget.active()) return;
        byId("standalone-goal-controls").append(byId("mayor-goals"));
        byId("living-goals").showModal();
        render();
    }

    return { init, render, openStandalone, reset: () => { showPicker = false; showHonors = false; } };
})();
