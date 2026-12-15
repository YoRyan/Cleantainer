import { cleanContainer } from "./browsing-data.js";
import { readLocalOptions, Shortcut } from "./storage.js";

type ContextualIdentity = browser.contextualIdentities.ContextualIdentity;

const badgeTimeoutMs = 3000;
const badgeBgColor = "red";
const badgeColor = "white";

browser.runtime.onStartup.addListener(async () => {
    const identities = browser.contextualIdentities.query({});
    const shortcut = (await readLocalOptions()).onStartupShortcut;
    const storeIds = await shortcutCookieStoreIds(identities, shortcut);
    if (storeIds.length > 0) {
        await doClean(identities, storeIds);
    }
});

browser.commands.onCommand.addListener(async command => {
    switch (command) {
        case "clean-shortcut-1":
            return cleanShortcutIdx(0);
        case "clean-shortcut-2":
            return cleanShortcutIdx(1);
        case "clean-shortcut-3":
            return cleanShortcutIdx(2);
        case "clean-shortcut-4":
            return cleanShortcutIdx(3);
        default:
            return;
    }
});

async function cleanShortcutIdx(idx: number) {
    const identities = browser.contextualIdentities.query({});
    const shortcut = (await readLocalOptions()).shortcuts[idx];
    const storeIds = await shortcutCookieStoreIds(identities, shortcut);
    if (storeIds.length > 0) {
        await doClean(identities, storeIds, idx);
    }
}

async function shortcutCookieStoreIds(
    contextualIdentities: Promise<ContextualIdentity[]>,
    shortcut: Shortcut,
) {
    let set = new Set<string>(shortcut.userContainerIds);
    if (shortcut.defaultContainer) {
        set.add("firefox-default");
    }
    if (shortcut.privateContainer) {
        set.add("firefox-private");
    }
    if (shortcut.userContainerNames.enabled) {
        let re: RegExp;
        try {
            re = RegExp(shortcut.userContainerNames.regex);
        } catch {
            re = /$impossible/;
        }
        (await contextualIdentities)
            .filter(({ name }) => re.test(name))
            .map(({ cookieStoreId }) => cookieStoreId)
            .forEach(set.add);
    }
    return Array.from(set);
}

async function doClean(
    contextualIdentities: Promise<ContextualIdentity[]>,
    cookieStoreIds: string[],
    badgeNumber?: number,
) {
    const idToName = new Map<string, string>([
        ["firefox-default", browser.i18n.getMessage("containerDefault")],
        ["firefox-private", browser.i18n.getMessage("containerPrivate")],
        ...(await contextualIdentities).map(
            ci => [ci.cookieStoreId, ci.name] as [string, string],
        ),
    ]);
    const names = Array.from(cookieStoreIds)
        .map(id => idToName.get(id) ?? id)
        .sort();

    const doCleans = cookieStoreIds.map(cleanContainer);
    const doNotification = showNotification(names);
    const doBadge =
        badgeNumber !== undefined ? [showBadgeNumber(badgeNumber)] : [];
    await Promise.all([...doCleans, doNotification, ...doBadge]);
}

async function showNotification(names: string[]) {
    const containers = new Intl.ListFormat(browser.i18n.getUILanguage(), {
        style: "long",
        type: "conjunction",
    }).format(names);
    const title = browser.i18n.getMessage("cleanShortcutNotifyTitle");
    const message = browser.i18n.getMessage(
        "cleanShortcutNotifyMessage",
        containers,
    );
    await browser.notifications.create({ type: "basic", title, message });
}

async function showBadgeNumber(idx: number) {
    const { setBadgeBackgroundColor, setBadgeTextColor, setBadgeText } =
        browser.action;
    const text = "" + (idx + 1);
    await Promise.all([
        setBadgeBackgroundColor({ color: badgeBgColor }),
        setBadgeTextColor({ color: badgeColor }),
        setBadgeText({ text }),
    ]);

    await sleep(badgeTimeoutMs);
    await setBadgeText({ text: null });
}

/** Pause execution for the provided time period. */
async function sleep(ms: number) {
    const { promise, resolve } = Promise.withResolvers();
    setTimeout(resolve, ms);
    return promise as Promise<void>;
}
