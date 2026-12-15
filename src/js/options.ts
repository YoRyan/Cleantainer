import { createTextWithAnchors } from "./i18n.js";
import {
    Options,
    readExtensionShortcuts,
    readLocalOptions,
    readOptions,
    Shortcut,
    writeExtensionShortcuts,
    writeLocalOptions,
} from "./storage.js";

async function optionsMain() {
    setupAppearanceSection();
    setupShortcutsSection();
    setupShortcutsDescription();
    setupImportExport();
    setupReviewText();
}

async function setupAppearanceSection() {
    const options = await readLocalOptions();
    const { uiDensity } = options;

    const defaultDensity = document.querySelector(
        "#appearance-density-default",
    ) as HTMLInputElement;
    defaultDensity.checked = uiDensity === "default";
    defaultDensity.addEventListener("change", uiDensityRadioHandler);

    const touchDensity = document.querySelector(
        "#appearance-density-touch",
    ) as HTMLInputElement;
    touchDensity.checked = uiDensity === "touch";
    touchDensity.addEventListener("change", uiDensityRadioHandler);
}

async function uiDensityRadioHandler(this: HTMLInputElement, ev: Event) {
    let options = await readLocalOptions();
    options.uiDensity = this.value === "touch" ? "touch" : "default";
    await writeLocalOptions(options);
}

async function setupShortcutsSection() {
    // Initialize container metadata and attach event listeners.
    const ci = await browser.contextualIdentities.query({});
    const fieldset = document.querySelector("#clean-shortcut") as HTMLElement;

    const defaultChecked = fieldset.querySelector(
        "[data-cookie-store-id='firefox-default']",
    ) as HTMLInputElement;
    defaultChecked.addEventListener("change", containerCheckboxHandler);

    const privateChecked = fieldset.querySelector(
        "[data-cookie-store-id='firefox-private']",
    ) as HTMLInputElement;
    privateChecked.addEventListener("change", containerCheckboxHandler);

    const template = document.querySelector(
        "#clean-shortcut-container",
    ) as HTMLTemplateElement;
    const parent = fieldset.querySelector("ul") as Element;
    const insertBefore = fieldset.querySelector(
        ".divider-regex",
    ) as HTMLElement;
    for (const { cookieStoreId, name, icon, color } of ci) {
        const cloned = template.content.cloneNode(true) as Element;

        const label = cloned.querySelector("label") as HTMLElement;
        const checkboxId = "container-enable_" + cookieStoreId;
        label.setAttribute("for", checkboxId);

        const checkbox = cloned.querySelector("input") as HTMLInputElement;
        checkbox.id = checkboxId;
        checkbox.dataset.cookieStoreId = cookieStoreId;
        checkbox.addEventListener("change", containerCheckboxHandler);

        const iconElement = cloned.querySelector(
            ".container-icon",
        ) as HTMLElement;
        iconElement.dataset.identityIcon = icon;
        iconElement.dataset.identityColor = color;

        const nameElement = cloned.querySelector(
            ".container-name",
        ) as HTMLElement;
        nameElement.innerText = name;

        parent.insertBefore(cloned, insertBefore);
    }

    const regexChecked = fieldset.querySelector(
        "#regex-enable",
    ) as HTMLInputElement;
    regexChecked.addEventListener("change", regexCheckboxHandler);

    const regexInput = fieldset.querySelector(
        "#regex-input",
    ) as HTMLTextAreaElement;
    regexInput.addEventListener("change", regexTextareaHandler);

    // Attach event listener to shortcut select menu.
    const select = document.querySelector(
        "#clean-shortcut-select",
    ) as HTMLSelectElement;
    select.addEventListener("change", shortcutSelectHandler);

    // Initialize the input element states to be consistent with storage.
    await setShortcutsSectionForCurrentSelection();
}

async function containerCheckboxHandler(this: HTMLInputElement, ev: Event) {
    let options = await readLocalOptions(),
        shortcut = getSelectedShortcut(options);

    const { cookieStoreId } = this.dataset;
    const { checked } = this;
    switch (cookieStoreId) {
        case "firefox-default":
            shortcut.defaultContainer = checked;
            break;
        case "firefox-private":
            shortcut.privateContainer = checked;
            break;
        case undefined:
            break;
        default:
            const ucSet = new Set(shortcut.userContainerIds);
            if (checked) {
                ucSet.add(cookieStoreId);
            } else {
                ucSet.delete(cookieStoreId);
            }
            shortcut.userContainerIds = Array.from(ucSet);
            break;
    }
    await writeLocalOptions(options);
}

async function regexCheckboxHandler(this: HTMLInputElement, ev: Event) {
    let options = await readLocalOptions(),
        shortcut = getSelectedShortcut(options);

    const { checked } = this;
    shortcut.userContainerNames.enabled = checked;

    const regexInput = document.querySelector(
        "#regex-input",
    ) as HTMLTextAreaElement;
    regexInput.disabled = !checked;

    await writeLocalOptions(options);
}

async function regexTextareaHandler(this: HTMLTextAreaElement, ev: Event) {
    let options = await readLocalOptions(),
        shortcut = getSelectedShortcut(options);

    shortcut.userContainerNames.regex = this.value;

    await writeLocalOptions(options);
}

async function shortcutSelectHandler(this: HTMLSelectElement, ev: Event) {
    const options = await readLocalOptions();
    const shortcut = getSelectedShortcutForSelectValue(options, this.value);
    await setShortcutsSectionFor(shortcut);
}

async function setShortcutsSectionForCurrentSelection() {
    const options = await readLocalOptions();
    await setShortcutsSectionFor(getSelectedShortcut(options));
}

function getSelectedShortcut(options: Options) {
    const select = document.querySelector(
        "#clean-shortcut-select",
    ) as HTMLSelectElement;
    return getSelectedShortcutForSelectValue(options, select.value);
}

function getSelectedShortcutForSelectValue(options: Options, value: string) {
    switch (value) {
        case "on-startup":
            return options.onStartupShortcut;
        default:
            const idx = parseInt(value) - 1;
            return options.shortcuts[idx];
    }
}

async function setShortcutsSectionFor(shortcut: Shortcut) {
    const ucSet = new Set(shortcut.userContainerIds);

    const fieldset = document.querySelector("#clean-shortcut") as HTMLElement;
    const containerCheckboxes = fieldset.querySelectorAll(
        ".container-enable",
    ) as NodeListOf<HTMLInputElement>;
    for (const checkbox of containerCheckboxes) {
        const { cookieStoreId } = checkbox.dataset;
        let checked: boolean;
        switch (cookieStoreId) {
            case "firefox-default":
                checked = shortcut.defaultContainer;
                break;
            case "firefox-private":
                checked = shortcut.privateContainer;
                break;
            default:
                checked = ucSet.has(cookieStoreId as string);
                break;
        }
        checkbox.checked = checked;
    }

    const regexEnable = shortcut.userContainerNames.enabled;
    const regexCheckbox = fieldset.querySelector(
        "#regex-enable",
    ) as HTMLInputElement;
    regexCheckbox.checked = regexEnable;

    const regexInput = fieldset.querySelector(
        "#regex-input",
    ) as HTMLTextAreaElement;
    regexInput.disabled = !regexEnable;
    regexInput.value = shortcut.userContainerNames.regex;
}

function setupShortcutsDescription() {
    const [toAppend, [a]] = createTextWithAnchors(
        "cleanShortcutDescription",
        "cleanShortcutDescriptionShortcutAnchor",
    );

    const p = document.querySelector(
        "#clean-shortcut-description",
    ) as HTMLElement;
    p.append(...toAppend);

    a.href = "#";
    a.addEventListener("click", async ev =>
        browser.commands.openShortcutSettings(),
    );
}

function setupImportExport() {
    const importButton = document.querySelector("#import-json") as HTMLElement;
    importButton.addEventListener("click", importJsonClickHandler);

    const importPicker = document.querySelector(
        "#import-json-picker",
    ) as HTMLInputElement;
    importPicker.addEventListener("change", importJsonChangeHandler);

    const exportButton = document.querySelector("#export-json") as HTMLElement;
    exportButton.addEventListener("click", exportJsonClickHandler);
}

async function importJsonClickHandler(this: HTMLElement, ev: Event) {
    const picker = document.querySelector(
        "#import-json-picker",
    ) as HTMLInputElement;
    picker.showPicker();
}

async function importJsonChangeHandler(this: HTMLInputElement, ev: Event) {
    const fileList = this.files as FileList;
    if (fileList.length < 1) {
        return;
    }

    notJson: {
        const [file] = fileList;
        if (file.type !== "application/json") {
            break notJson;
        }

        let json: object;
        try {
            json = JSON.parse(await file.text());
        } catch {
            break notJson;
        }

        if (typeof json !== "object" || !("options" in json)) {
            break notJson;
        }

        const options = readOptions(json.options);
        await writeLocalOptions(options);

        if ("shortcuts" in json) {
            const { shortcuts } = json;
            if (typeof shortcuts === "object" && shortcuts !== null) {
                await writeExtensionShortcuts(
                    shortcuts as { [k: string]: string }, // Not a big deal if this cast fails.
                );
            }
        }

        alert(browser.i18n.getMessage("importFromFileSuccessful", file.name));

        // Make controls reflect the restored settings.
        await setShortcutsSectionForCurrentSelection();

        return;
    }
    alert(browser.i18n.getMessage("importErrorNotJson"));
}

async function exportJsonClickHandler(this: HTMLElement, ev: Event) {
    const json = {
        options: await readLocalOptions(),
        shortcuts: await readExtensionShortcuts(),
    };
    const url = URL.createObjectURL(
        new Blob([JSON.stringify(json, null, 2)], { type: "application/json" }),
    );

    const a = document.createElement("a");
    a.href = url;
    a.download = browser.i18n.getMessage("exportFilename", ".json");
    a.click();

    URL.revokeObjectURL(url);
    a.remove();
}

function setupReviewText() {
    const [toAppend, [a]] = createTextWithAnchors(
        "reviewExtension",
        "reviewExtensionAnchor",
    );

    const p = document.querySelector("#review-extension") as HTMLElement;
    p.append(...toAppend);

    a.href = "https://addons.mozilla.org/firefox/addon/cleantainer/reviews/";
}

class ShortcutSelect extends HTMLSelectElement {
    constructor() {
        super();
    }

    async connectedCallback() {
        const commands = await browser.commands.getAll();
        const unassigned = browser.i18n.getMessage(
            "cleanShortcutSelectUnassigned",
        );
        const shortcuts = new Map<string, string>(
            commands.map(c => [c.name as string, c.shortcut || unassigned]),
        );
        const options = this.querySelectorAll("option");
        options.forEach(o => {
            let text: string;
            switch (o.value) {
                case "on-startup":
                    text = browser.i18n.getMessage(
                        "cleanShortcutSelectOnStartup",
                    );
                    break;
                default:
                    const i = o.value;
                    const message = "cleanShortcutSelect" + i;
                    const shortcut = shortcuts.get(
                        "clean-shortcut-" + i,
                    ) as string;
                    text = browser.i18n.getMessage(message, [shortcut]);
                    break;
            }
            o.textContent = text;
        });
    }
}
customElements.define("shortcut-select", ShortcutSelect, { extends: "select" });

optionsMain();
