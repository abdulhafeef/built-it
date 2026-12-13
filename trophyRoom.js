// The collection, HUD and records all read their counts from the same catalog.
const TrophyRoom = (() => {
    "use strict";

    const byId = id => document.getElementById(id);
    const categoryOf = achievement => achievement.category || "Python";
    const summaries = {
        sharp_mind: "Score 9/10 or better without a hint.", perfect_builder: "Finish a flawless level.",
        challenge_master: "Solve five of each eligible challenge type.",
        clutch_builder: "Recover from one life and finish the level.",
        world_builder: "Finish three levels and build 27 pieces.",
        python_master: "Score at least 28/30 across the three levels.",
        flawless_world: "Finish all three levels without a mistake or hint.",
        secret_last_spark: "Finish with one life after using a hint."
    };
    let getLegacyProgress;
    let category = "all";
    let status = "all";

    function countLabel() {
        return unlockedAchievements.size + "/" + ACHIEVEMENTS.length;
    }

    function updateCounts() {
        document.querySelectorAll("[data-achievement-count]").forEach(node => {
            node.textContent = countLabel();
        });
    }

    function badge(achievement) {
        return '<span class="trophy-medallion" aria-hidden="true"><svg viewBox="0 0 36 36">' +
            '<path d="' + TROPHY_ARTWORK[achievement.id] + '"/>' + '</svg></span>';
    }

    function card(achievement, state) {
        const unlocked = unlockedAchievements.has(achievement.id);
        const measure = achievement.measure?.(state);
        const legacy = !measure && achievement.getProgressText?.(state);
        const progress = unlocked ? "" : measure
            ? '<progress aria-label="' + escapeHtml(achievement.title) + ' progress" value="' +
                Math.min(measure[0], measure[1]) + '" max="' + measure[1] + '"></progress>' +
                '<small>' + measure[0] + ' / ' + measure[1] + '</small>'
            : legacy ? '<small>' + escapeHtml(legacy) + '</small>' : "";
        const reward = achievement.rewardId && REWARDS[achievement.rewardId];
        const animate = unlocked && MayorLegacy.consumeAnimation(achievement.id);
        return '<article id="ach-card-' + achievement.id + '" class="trophy-card trophy-' +
            achievement.rarity.toLowerCase() + (unlocked ? ' is-unlocked' : '') + (animate ? ' trophy-new' : '') +
            '">' + badge(achievement) + '<div class="trophy-card-copy"><div class="trophy-meta"><span>' +
            escapeHtml(achievement.rarity) + '</span><span>' + (unlocked ? "Unlocked" : "Locked") +
            '</span></div><h3>' + escapeHtml(achievement.title) + '</h3><p>' +
            escapeHtml(summaries[achievement.id] || achievement.description) + '</p>' + progress +
            (reward ? '<small>Cosmetic: ' + escapeHtml(reward.title) + '</small>' : '') +
            '<details><summary>Requirements</summary><p><strong>' + escapeHtml(categoryOf(achievement)) +
            '</strong> · ' + escapeHtml(achievement.condition) + '</p>' +
            (["bug_hunter", "output_master", "challenge_master"].includes(achievement.id)
                ? '<p>City exercises count once. Accuracy uses the first answer to each city exercise.</p>' : '') +
            '</details></div></article>';
    }

    function render() {
        updateCounts();
        const dialog = byId("achievements-screen");
        if (!dialog?.open) return;
        const state = { ...getLegacyProgress(), ...MayorLegacy.getAchievementFacts() };
        const total = byId("trophy-total-progress");
        total.max = ACHIEVEMENTS.length;
        total.value = unlockedAchievements.size;
        const recent = ACHIEVEMENTS.filter(a => unlockedAchievements.has(a.id));
        const byAchievement = new Map(recent.map(a => [a.id, a]));
        const list = byId("trophy-recent-list");
        const names = MayorLegacy.recent().map(id => byAchievement.get(id)).filter(Boolean);
        list.replaceChildren(...names.map(achievement => {
            const item = document.createElement("li");
            item.textContent = achievement.title;
            return item;
        }));
        byId("trophy-recent-empty").hidden = names.length > 0;
        const shown = ACHIEVEMENTS.filter(a => {
            const unlocked = unlockedAchievements.has(a.id);
            return (!a.hidden || unlocked) && (category === "all" || categoryOf(a) === category) &&
                (status === "all" || (status === "unlocked") === unlocked);
        });
        const grid = byId("world-achievements-grid");
        const openDetails = new Set([...grid.querySelectorAll("details[open]")].map(node => node.closest("article").id));
        grid.innerHTML = shown.map(a => card(a, state)).join("");
        for (const id of openDetails) {
            const details = byId(id)?.querySelector("details");
            if (details) details.open = true;
        }
        byId("trophy-empty").hidden = shown.length > 0;
    }

    function open() {
        const dialog = byId("achievements-screen");
        if (!dialog || dialog.open) return;
        dialog.style.display = "flex";
        dialog.showModal();
        render();
        byId("achievements-modal-close").focus();
    }

    function close() {
        const dialog = byId("achievements-screen");
        if (!dialog?.open) return;
        dialog.close();
        dialog.style.display = "none";
    }

    function init(progress) {
        getLegacyProgress = progress;
        const dialog = byId("achievements-screen");
        if (!dialog) return;
        dialog.addEventListener("cancel", e => {
            e.preventDefault();
            close();
        });
        dialog.addEventListener("keydown", e => e.stopPropagation());
        dialog.addEventListener("wheel", e => e.stopPropagation(), { passive: true });
        const select = byId("trophy-category");
        select.replaceChildren(new Option("All categories", "all"),
            ...Array.from(new Set(ACHIEVEMENTS.map(categoryOf)), name => new Option(name, name)));
        select.onchange = () => {
            category = select.value;
            render();
        };
        const filters = byId("trophy-status");
        filters.onclick = e => {
            const button = e.target.closest("button[data-status]");
            if (!button) return;
            status = button.dataset.status;
            filters.querySelectorAll("button").forEach(item => item.setAttribute("aria-pressed", String(item === button)));
            render();
        };
        render();
    }

    return { init, open, close, render, countLabel };
})();
