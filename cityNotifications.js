// Notification timing never controls gameplay, persistence or rewards.
const CityNotifications = (() => {
    const queue = [];
    const recent = new Map();
    let active;
    let timer;
    let placementActive = false;
    const compact = matchMedia("(max-width: 460px)");

    function position() {
        const container = document.getElementById("toast-container");
        if (!container) return;
        const hudBottom = document.querySelector(".coc-corner-top-right")?.getBoundingClientRect().bottom || 0;
        container.style.top = compact.matches && hudBottom > 0 ? Math.ceil(hudBottom + 5) + "px" : "";
    }

    function placementChanged(activePlacement = placementActive) {
        placementActive = activePlacement;
        if (placementActive && compact.matches && active) {
            clearTimeout(timer);
            queue.unshift(active.notice);
            active.item.remove();
            active = null;
        }
        if (active) position();
        showNext();
    }

    compact.addEventListener("change", () => placementChanged());
    window.addEventListener("resize", position);


    function showNext() {
        if (active || !queue.length || (placementActive && compact.matches)) return;
        const container = document.getElementById("toast-container");
        if (!container) return;
        const notice = queue.shift();
        const item = document.createElement("div");
        item.className = "toast-item toast-" + (notice.type || "info");
        const content = document.createElement("div");
        content.className = "toast-content";
        content.setAttribute("role", notice.type === "warning" ? "alert" : "status");
        for (const [part, value] of [["tag", notice.tag], ["title", notice.title], ["desc", notice.desc]]) {
            if (!value) continue;
            const span = document.createElement("span");
            span.className = "toast-" + part;
            span.textContent = value;
            content.append(span);
        }
        const close = document.createElement("button");
        close.type = "button";
        close.className = "toast-dismiss";
        close.setAttribute("aria-label", "Dismiss notification");
        close.textContent = "×";
        close.onclick = dismiss;
        item.append(content, close);
        if (notice.action) {
            const action = document.createElement("button");
            action.type = "button";
            action.className = "toast-action";
            action.textContent = "Trophy Room";
            action.onclick = () => { notice.action(); dismiss(); };
            item.append(action);
        }
        container.replaceChildren(item);
        position();
        active = { item, key: notice.key, notice };
        timer = setTimeout(dismiss, notice.type === "warning" ? 5500 : 3900);
        item.addEventListener("focusin", () => clearTimeout(timer));
        item.addEventListener("focusout", event => {
            if (!item.contains(event.relatedTarget) && !item.classList.contains("toast-leave")) {
                timer = setTimeout(dismiss, 3900);
            }
        });
    }

    function dismiss() {
        if (!active || active.item.classList.contains("toast-leave")) return;
        clearTimeout(timer);
        active.item.classList.add("toast-leave");
        const finish = () => {
            active.item.remove();
            active = null;
            showNext();
        };
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) finish();
        else timer = setTimeout(finish, 180);
    }

    function enqueue(type, tag, title, desc, action) {
        if (!document.getElementById("toast-container")) return;
        const key = [type, tag, title, desc].join("|");
        const now = Date.now();
        for (const [seen, time] of recent) if (now - time > 9000) recent.delete(seen);
        if (recent.has(key) || key === active?.key || queue.some(notice => notice.key === key)) return;
        recent.set(key, now);
        const notice = { type, tag, title, desc, action, key };
        const nextOrdinary = type === "warning" ? queue.findIndex(item => item.type !== "warning") : -1;
        if (nextOrdinary < 0) queue.push(notice);
        else queue.splice(nextOrdinary, 0, notice);
        showNext();
    }

    return { enqueue, placementChanged };
})();
