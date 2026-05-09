const FOCUS_STATE_KEY = "focusState";
const TOTAL_TIME_KEY = "totalFocusTime";
const BLOCKLIST_KEY = "blocklist";
const DYNAMIC_RULE_LIMIT = 1000;

let focusTimeoutId = null;

chrome.runtime.onInstalled.addListener(() => {
    restoreFocusSession();
});

chrome.runtime.onStartup.addListener(() => {
    restoreFocusSession();
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === "focus-start") {
        startFocusSession(message).catch((error) => {
            console.error("Unable to start focus session:", error);
        });
        return;
    }

    if (message.type === "focus-end") {
        endFocusSession({ triggeredByTimer: false })
            .then((result) => sendResponse(result))
            .catch((error) => {
                console.error("Unable to end focus session:", error);
                sendResponse({ error: "Failed to end focus session." });
            });
        return true;
    }
});

async function startFocusSession({ duration, allowBreak }) {
    const focusState = {
        isFocusMode: true,
        focusStart: Date.now(),
        focusDuration: duration * 60 * 1000,
        allowBreak: Boolean(allowBreak),
    };

    await chrome.storage.local.set({ [FOCUS_STATE_KEY]: focusState });
    await syncBlockingRules();
    scheduleSessionTimeout(focusState);

    chrome.runtime.sendMessage({
        type: "focus-state-updated",
        focusState,
    });
}

async function endFocusSession({ triggeredByTimer }) {
    const { focusState } = await chrome.storage.local.get(FOCUS_STATE_KEY);
    if (!focusState || !focusState.isFocusMode) {
        return { ok: true };
    }

    const elapsed = Math.max(Date.now() - focusState.focusStart, 0);
    const remaining = Math.max(focusState.focusDuration - elapsed, 0);

    if (!triggeredByTimer && !focusState.allowBreak && remaining > 0) {
        return { error: "This focus session is locked until the timer finishes." };
    }

    clearScheduledTimeout();
    await clearBlockingRules();
    await chrome.storage.local.set({ [FOCUS_STATE_KEY]: null });
    await updateTotalFocusTime(elapsed);

    chrome.runtime.sendMessage({ type: "focus-ended" });
    return { ok: true };
}

async function restoreFocusSession() {
    const { focusState } = await chrome.storage.local.get(FOCUS_STATE_KEY);
    if (!focusState || !focusState.isFocusMode) {
        clearScheduledTimeout();
        await clearBlockingRules();
        return;
    }

    const elapsed = Date.now() - focusState.focusStart;
    const remaining = Math.max(focusState.focusDuration - elapsed, 0);

    if (remaining === 0) {
        await endFocusSession({ triggeredByTimer: true });
        return;
    }

    await syncBlockingRules();
    scheduleSessionTimeout(focusState);
}

async function syncBlockingRules() {
    const redirectUrl = chrome.runtime.getURL("src/redirect/redirect.html");
    const { blocklist } = await chrome.storage.sync.get(BLOCKLIST_KEY);
    const sites = Array.isArray(blocklist) ? blocklist : [];

    const addRules = sites.slice(0, DYNAMIC_RULE_LIMIT).map((site, index) => ({
        id: index + 1,
        priority: 1,
        action: {
            type: "redirect",
            redirect: { url: redirectUrl },
        },
        condition: {
            urlFilter: site,
            resourceTypes: ["main_frame"],
        },
    }));

    await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: buildRuleIds(),
        addRules,
    });
}

async function clearBlockingRules() {
    await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: buildRuleIds(),
    });
}

function scheduleSessionTimeout(focusState) {
    clearScheduledTimeout();

    const elapsed = Date.now() - focusState.focusStart;
    const remaining = Math.max(focusState.focusDuration - elapsed, 0);

    focusTimeoutId = setTimeout(() => {
        endFocusSession({ triggeredByTimer: true }).catch((error) => {
            console.error("Automatic session ending failed:", error);
        });
    }, remaining);
}

function clearScheduledTimeout() {
    if (focusTimeoutId) {
        clearTimeout(focusTimeoutId);
        focusTimeoutId = null;
    }
}

async function updateTotalFocusTime(elapsed) {
    const { totalFocusTime } = await chrome.storage.local.get(TOTAL_TIME_KEY);
    const updatedTotal = (totalFocusTime || 0) + elapsed;

    await chrome.storage.local.set({ [TOTAL_TIME_KEY]: updatedTotal });
    chrome.runtime.sendMessage({
        type: "update-total-time",
        total: updatedTotal,
    });
}

function buildRuleIds() {
    return Array.from({ length: DYNAMIC_RULE_LIMIT }, (_, index) => index + 1);
}
