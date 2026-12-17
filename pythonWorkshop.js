// Shared Python dialog and controls for assignments and workshops.
const PythonWorkshop = (() => {
    "use strict";

    const byId = id => document.getElementById(id);
    let session;
    let currentPuzzle;
    let lineOrder;

    function renderWorkshopControls(q) {
        const controls = byId("workshop-controls");
        const input = byId("mission-answer");
        const editor = byId("mission-code").closest(".mission-editor");
        const typed = typeof q.answer === "string" && !q.lines;
        input.hidden = !typed;
        input.required = typed;
        input.disabled = !typed;
        byId("mission-answer-label").hidden = !typed;
        byId("mission-answer-label").textContent = q.inputLabel || "What does this code print?";
        controls.hidden = typed;
        controls.replaceChildren();
        editor.hidden = Boolean(q.lines || !q.code);
        if (typed) return;
        if (q.lines) {
            lineOrder = q.lines.map((line, index) => index);
            const list = document.createElement("ol");
            list.className = "workshop-lines";
            const rows = q.lines.map((line, index) => {
                const row = document.createElement("li");
                const code = document.createElement("code");
                code.textContent = line;
                row.append(code);
                for (const [offset, label] of [[-1, "Up"], [1, "Down"]]) {
                    const button = document.createElement("button");
                    button.type = "button";
                    button.textContent = label;
                    button.setAttribute("aria-label", "Move " + line + " " + label.toLowerCase());
                    button.onclick = () => {
                        const from = lineOrder.indexOf(index);
                        const to = from + offset;
                        if (to < 0 || to >= lineOrder.length) return;
                        [lineOrder[from], lineOrder[to]] = [lineOrder[to], lineOrder[from]];
                        list.replaceChildren(...lineOrder.map(id => rows[id]));
                        button.focus();
                    };
                    row.append(button);
                }
                return row;
            });
            list.append(...rows);
            controls.append(list);
            return;
        }
        if (q.options) addChoices(controls, "Choose an answer", q.options, "workshop-option");
        else addChoices(controls, "Choose the buggy line", q.code.split("\n").map((line, index) => "Line " + (index + 1)), "workshop-option");
        if (q.repairs) addChoices(controls, "Choose the repair", q.repairs, "workshop-repair");
    }

    function addChoices(controls, prompt, labels, name) {
        const choices = document.createElement("fieldset");
        const legend = document.createElement("legend");
        legend.textContent = prompt;
        choices.append(legend);
        labels.forEach((label, index) => {
            const option = document.createElement("input");
            option.type = "radio";
            option.name = name;
            option.value = index;
            option.required = true;
            const row = document.createElement("label");
            row.append(option, label);
            choices.append(row);
        });
        controls.append(choices);
    }

    function renderPicker() {
        const select = byId("workshop-challenge");
        select.replaceChildren(...session.puzzles.map(puzzle => new Option(
            puzzle.title + (session.isSolved(puzzle) ? " (completed)" : ""), puzzle.id
        )));
        select.value = currentPuzzle.id;
    }

    function renderPuzzle(q) {
        const dialog = byId("mission-dialog");
        currentPuzzle = q;
        byId("mission-topic").textContent = "Python  /  " + q.topic;
        byId("mission-title").textContent = session.title;
        dialog.setAttribute("aria-describedby", "mission-task");
        byId("mission-question").hidden = false;
        byId("workshop-completion").hidden = true;
        byId("workshop-picker").hidden = !session.puzzles;
        if (session.puzzles) renderPicker();
        dialog.scrollTop = 0;
        byId("mission-task").textContent = q.task;
        byId("mission-filename").textContent = q.filename;
        byId("mission-prize").textContent = session.prize(q);
        byId("mission-feedback").textContent = "";
        byId("mission-check").disabled = false;
        byId("mission-hint").hidden = false;
        byId("workshop-next").hidden = true;
        const input = byId("mission-answer");
        input.value = "";
        input.maxLength = 120;
        input.inputMode = /^\d+$/.test(q.answer) ? "numeric" : "text";
        input.removeAttribute("aria-invalid");
        const code = byId("mission-code");
        code.replaceChildren();
        for (const line of (q.code || "").split("\n")) {
            const row = document.createElement("span");
            for (const token of line.split(/(\b(?:def|print|range|for|in|else|if)\b|\d+|"\w+")/g)) {
                const part = document.createElement("span");
                part.textContent = token;
                if (/^\d|^"/.test(token)) part.className = "mission-value";
                else if (/^\w/.test(token) && token.trim() === token) part.className = "mission-key";
                row.append(part);
            }
            code.append(row);
        }
        const sprite = byId("mission-sprite");
        sprite.width = 110;
        sprite.height = 100;
        window.CityCanvas.renderShopSpriteThumb(sprite, session.variant);
        renderWorkshopControls(q);
        if (!dialog.open) dialog.showModal();
        const focus = session.puzzles ? byId("workshop-challenge") : input.hidden
            ? byId("workshop-controls").querySelector("input,button") : input;
        focus?.focus({preventScroll:true});
    }

    function showCompletion(completion) {
        byId("mission-title").textContent = completion.title;
        byId("mission-dialog").setAttribute("aria-describedby", "workshop-plans");
        byId("mission-question").hidden = true;
        byId("workshop-completion").hidden = false;
        byId("workshop-xp-earned").textContent = completion.reward || "";
        byId("workshop-plans").textContent = completion.message;
        const action = byId("workshop-place-from-dialog");
        action.hidden = !completion.action;
        action.textContent = completion.label || "";
        action.onclick = completion.action || null;
        (completion.action ? action : byId("mission-close")).focus();
        byId("mission-dialog").scrollTop = 0;
    }

    function showFeedback(text) {
        byId("mission-feedback").textContent = text;
    }

    function chooseAnswer(q, input) {
        if (q.lines) return lineOrder.join() === q.answer;
        const controls = byId("workshop-controls");
        if (typeof q.answer === "number") {
            const line = controls.querySelector('input[name="workshop-option"]:checked');
            const repair = controls.querySelector('input[name="workshop-repair"]:checked');
            return line !== null && Number(line.value) === q.answer &&
                (!q.repairs || (repair !== null && Number(repair.value) === q.repairAnswer));
        }
        return q.exact ? input.value.trim() === q.answer : input.value.trim().toUpperCase() === q.answer.toUpperCase();
    }

    function open(config) {
        session = config;
        renderPuzzle(config.puzzle || config.puzzles.find(q => !config.isSolved(q)) || config.puzzles[0]);
    }

    function close() {
        const dialog = byId("mission-dialog");
        if (session?.academy) window.CityChallengeSession = null;
        if (dialog.open) dialog.close();
    }

    function init() {
        const dialog = byId("mission-dialog");
        if (!dialog) return;
        const input = byId("mission-answer");
        dialog.addEventListener("keydown", e => e.stopPropagation());
        dialog.addEventListener("close", () => {
            if (!dialog.open) {
                if (session?.academy) window.CityChallengeSession = null;
                session = null;
                currentPuzzle = null;
            }
        });
        byId("mission-close").onclick = close;
        byId("mission-hint").onclick = () => {
            showFeedback(currentPuzzle.hint);
            if (!input.hidden) input.focus();
        };
        byId("workshop-challenge").onchange = e => renderPuzzle(session.puzzles.find(q => q.id === e.target.value));
        byId("workshop-next").onclick = () => {
            const index = session.puzzles.indexOf(currentPuzzle);
            renderPuzzle(session.puzzles.find(q => !session.isSolved(q)) || session.puzzles[(index + 1) % session.puzzles.length]);
        };
        byId("mission-form").onsubmit = e => {
            e.preventDefault();
            const q = currentPuzzle;
            const check = byId("mission-check");
            if (!dialog.open || !q || check.disabled || !session.canAnswer()) return;
            const correct = chooseAnswer(q, input);
            if (session.academy) ChallengeCredit.record(q.id,q.type,correct);
            else if (!session.practiceOnly) ChallengeCredit.workshop(q, correct);
            if (!correct) {
                const choice = byId("workshop-controls").querySelector('input[name="workshop-option"]:checked')?.value;
                const answer = q.lines ? lineOrder.map(i => q.lines[i]).join("\n")
                    : choice != null ? q.options?.[choice] || "Line " + (+choice+1) : input.value.trim();
                session.onWrong?.(answer);
                const fix = q.repairs && Number(choice) === q.answer ? "Right line. Check the replacement. " : "";
                showFeedback("Try again. " + fix + (q.notes?.[choice] || q.hint));
                byId("mission-feedback").scrollIntoView({block:"nearest"});
                if (!input.hidden) {
                    input.setAttribute("aria-invalid", "true");
                    input.select();
                }
                return;
            }
            check.disabled = true;
            const result = session.onCorrect(q);
            if (!session.puzzles) {
                if (result?.completion) {
                    showFeedback(result.feedback);
                    showCompletion(result.completion);
                }
                return;
            }
            byId("mission-hint").hidden = true;
            input.removeAttribute("aria-invalid");
            window.AudioManager?.playSound("correct");
            const completed = session.puzzles.filter(session.isSolved).length;
            const progress = completed + "/" + session.puzzles.length + " complete";
            showFeedback(result.feedback || "Correct! " + q.explanation);
            if (result.completion) {
                showFeedback(byId("mission-feedback").textContent + " · " + progress);
                showCompletion(result.completion);
                return;
            }
            renderPicker();
            byId("mission-prize").textContent = progress;
            byId("workshop-next").hidden = false;
            byId("workshop-next").focus();
        };
    }

    return { init, open, close, showFeedback };
})();
