document.addEventListener("DOMContentLoaded", async () => {
    const STORAGE_KEYS = {
        tasks: "tasks",
        blocklist: "blocklist",
        focusState: "focusState",
        totalFocusTime: "totalFocusTime",
    };

    const elements = {
        quoteText: document.getElementById("quoteText"),
        taskInput: document.getElementById("taskInput"),
        addTaskButton: document.getElementById("addTask"),
        taskList: document.getElementById("taskList"),
        focusDuration: document.getElementById("focusDuration"),
        allowBreak: document.getElementById("allowBreak"),
        focusStatus: document.getElementById("focusStatus"),
        totalTime: document.getElementById("totalTime"),
        toggleFocusButton: document.getElementById("toggleFocus"),
        sessionBadge: document.getElementById("sessionBadge"),
        siteInput: document.getElementById("siteInput"),
        addSiteButton: document.getElementById("addSite"),
        siteList: document.getElementById("siteList"),
    };

    const state = {
        tasks: [],
        blocklist: [],
        totalFocusTime: 0,
        focusState: null,
        countdownId: null,
    };

    bindEvents();
    await hydrateApp();
    fetchQuote();

    chrome.runtime.onMessage.addListener((message) => {
        if (message.type === "focus-state-updated" && message.focusState) {
            state.focusState = message.focusState;
            syncSessionUI();
        }

        if (message.type === "focus-ended") {
            state.focusState = null;
            syncSessionUI();
        }

        if (message.type === "update-total-time") {
            state.totalFocusTime = message.total;
            renderTotalFocusTime();
        }
    });

    async function hydrateApp() {
        const [syncData, localData] = await Promise.all([
            getStorage("sync", [STORAGE_KEYS.tasks, STORAGE_KEYS.blocklist]),
            getStorage("local", [STORAGE_KEYS.focusState, STORAGE_KEYS.totalFocusTime]),
        ]);

        state.tasks = Array.isArray(syncData.tasks) ? syncData.tasks : [];
        state.blocklist = Array.isArray(syncData.blocklist) ? syncData.blocklist : [];
        state.focusState = localData.focusState || null;
        state.totalFocusTime = localData.totalFocusTime || 0;

        renderTasks();
        renderBlockedSites();
        renderTotalFocusTime();
        syncSessionUI();
    }

    function bindEvents() {
        elements.addTaskButton.addEventListener("click", handleAddTask);
        elements.addSiteButton.addEventListener("click", handleAddSite);
        elements.toggleFocusButton.addEventListener("click", handleFocusToggle);

        elements.taskInput.addEventListener("keydown", (event) => {
            if (event.key === "Enter") {
                handleAddTask();
            }
        });

        elements.siteInput.addEventListener("keydown", (event) => {
            if (event.key === "Enter") {
                handleAddSite();
            }
        });
    }

    async function handleAddTask() {
        const taskText = elements.taskInput.value.trim();
        if (!taskText) return;

        state.tasks = [...state.tasks, taskText];
        elements.taskInput.value = "";
        renderTasks();
        await setStorage("sync", { [STORAGE_KEYS.tasks]: state.tasks });
    }

    async function handleAddSite() {
        if (isFocusActive()) {
            alert("You cannot edit your blocked sites during an active focus session.");
            return;
        }

        const site = normalizeSiteEntry(elements.siteInput.value);
        if (!site) return;

        if (state.blocklist.includes(site)) {
            elements.siteInput.value = "";
            return;
        }

        state.blocklist = [...state.blocklist, site];
        elements.siteInput.value = "";
        renderBlockedSites();
        await setStorage("sync", { [STORAGE_KEYS.blocklist]: state.blocklist });
    }

    function normalizeSiteEntry(value) {
        return value.trim().replace(/^https?:\/\//i, "").replace(/\/$/, "");
    }

    async function handleFocusToggle() {
        if (isFocusActive()) {
            chrome.runtime.sendMessage({ type: "focus-end" }, (response) => {
                if (response && response.error) {
                    alert(response.error);
                }
            });
            return;
        }

        const duration = Number.parseInt(elements.focusDuration.value, 10);
        if (!Number.isInteger(duration) || duration < 1) {
            alert("Please enter a valid duration in minutes.");
            return;
        }

        const nextFocusState = {
            isFocusMode: true,
            focusStart: Date.now(),
            focusDuration: duration * 60 * 1000,
            allowBreak: elements.allowBreak.checked,
        };

        state.focusState = nextFocusState;
        syncSessionUI();

        chrome.runtime.sendMessage({
            type: "focus-start",
            duration,
            allowBreak: elements.allowBreak.checked,
        });
    }

    function renderTasks() {
        renderList(elements.taskList, state.tasks, {
            emptyMessage: "Add a task and it will appear here.",
            subtitle: () => "Task to complete",
            onRemove: async (task) => {
                state.tasks = state.tasks.filter((item, index) => {
                    const firstMatch = state.tasks.indexOf(task);
                    return !(item === task && index === firstMatch);
                });
                renderTasks();
                await setStorage("sync", { [STORAGE_KEYS.tasks]: state.tasks });
            },
        });
    }

    function renderBlockedSites() {
        renderList(elements.siteList, state.blocklist, {
            emptyMessage: "Blocked sites will show up here.",
            subtitle: () => isFocusActive() ? "Locked for this session" : "Blocked during focus time",
            removable: !isFocusActive(),
            onRemove: async (site) => {
                state.blocklist = state.blocklist.filter((item) => item !== site);
                renderBlockedSites();
                await setStorage("sync", { [STORAGE_KEYS.blocklist]: state.blocklist });
            },
        });
    }

    function renderList(container, items, options) {
        container.innerHTML = "";

        if (items.length === 0) {
            container.dataset.emptyMessage = options.emptyMessage;
            return;
        }

        delete container.dataset.emptyMessage;

        items.forEach((item) => {
            const listItem = document.createElement("li");
            listItem.className = "list-item";

            const copy = document.createElement("div");
            copy.className = "list-copy";

            const title = document.createElement("span");
            title.className = "list-title";
            title.textContent = item;

            const subtitle = document.createElement("span");
            subtitle.className = "list-subtitle";
            subtitle.textContent = options.subtitle(item);

            copy.append(title, subtitle);
            listItem.appendChild(copy);

            if (options.removable !== false) {
                const removeButton = document.createElement("button");
                removeButton.className = "remove-btn";
                removeButton.type = "button";
                removeButton.innerHTML = "&times;";
                removeButton.addEventListener("click", () => options.onRemove(item));
                listItem.appendChild(removeButton);
            }

            container.appendChild(listItem);
        });
    }

    function renderTotalFocusTime() {
        const hours = Math.floor(state.totalFocusTime / 3600000);
        const minutes = Math.floor((state.totalFocusTime % 3600000) / 60000);
        elements.totalTime.textContent = `${hours}h ${minutes}m`;
    }

    function syncSessionUI() {
        const active = isFocusActive();

        elements.sessionBadge.textContent = active ? "ON" : "OFF";
        elements.sessionBadge.classList.toggle("session-on", active);
        elements.sessionBadge.classList.toggle("session-off", !active);

        elements.toggleFocusButton.textContent = active ? "End focus session" : "Start focus session";
        elements.siteInput.disabled = active;
        elements.addSiteButton.disabled = active;
        elements.allowBreak.disabled = active;
        elements.focusDuration.disabled = active;

        if (active && state.focusState) {
            elements.allowBreak.checked = Boolean(state.focusState.allowBreak);
            updateCountdownLabel();
            startCountdown();
        } else {
            stopCountdown();
            elements.focusStatus.textContent = "Focus mode is off";
        }

        renderBlockedSites();
    }

    function updateCountdownLabel() {
        if (!state.focusState) {
            elements.focusStatus.textContent = "Focus mode is off";
            return;
        }

        const now = Date.now();
        const elapsed = now - state.focusState.focusStart;
        const remaining = Math.max(state.focusState.focusDuration - elapsed, 0);
        const minutes = Math.floor(remaining / 60000);
        const seconds = Math.floor((remaining % 60000) / 1000);

        if (remaining === 0) {
            elements.focusStatus.textContent = "Session is wrapping up...";
            return;
        }

        elements.focusStatus.textContent = `${minutes}m ${seconds}s remaining`;
    }

    function startCountdown() {
        stopCountdown();
        state.countdownId = window.setInterval(updateCountdownLabel, 1000);
    }

    function stopCountdown() {
        if (state.countdownId) {
            window.clearInterval(state.countdownId);
            state.countdownId = null;
        }
    }

    function isFocusActive() {
        return Boolean(state.focusState && state.focusState.isFocusMode);
    }

    async function fetchQuote() {
        try {
            const env = await loadEnv();
            const apiKey = env.API_NINJAS_KEY;

            if (!apiKey) {
                elements.quoteText.textContent = "Add API_NINJAS_KEY to .env to show a daily quote here.";
                return;
            }

            const response = await fetch("https://api.api-ninjas.com/v1/quotes", {
                headers: {
                    "X-Api-Key": apiKey,
                },
            });

            if (!response.ok) {
                throw new Error(`Quote request failed with status ${response.status}`);
            }

            const payload = await response.json();
            const quote = payload[0];
            elements.quoteText.textContent = quote ? `"${quote.quote}"` : "A good quote will show up here soon.";
        } catch (error) {
            console.error("Failed to fetch quote:", error);
            elements.quoteText.textContent = "Small steps count. Protect this hour and keep going.";
        }
    }

    async function loadEnv() {
        const response = await fetch(chrome.runtime.getURL(".env"));
        if (!response.ok) {
            throw new Error(`Unable to load .env (${response.status})`);
        }

        const envText = await response.text();
        return envText
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter((line) => line && !line.startsWith("#"))
            .reduce((accumulator, line) => {
                const separatorIndex = line.indexOf("=");
                if (separatorIndex === -1) {
                    return accumulator;
                }

                const key = line.slice(0, separatorIndex).trim();
                const value = line.slice(separatorIndex + 1).trim();
                accumulator[key] = value;
                return accumulator;
            }, {});
    }

    function getStorage(area, keys) {
        return chrome.storage[area].get(keys);
    }

    function setStorage(area, value) {
        return chrome.storage[area].set(value);
    }
});
