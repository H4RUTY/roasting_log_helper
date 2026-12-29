"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const script = html.split("<script>")[1].split("</script>")[0];
new vm.Script(script);
const context = vm.createContext({
    document: { querySelectorAll: () => [] },
    assert
});
vm.runInContext(script.split("let state =")[0] + `
    const row = { ...blankRow(), Experiment: "003", Date: "15 Jan, 2030", Fan: "8 → 5(1:00) → 7(7:00)", Power: "8 → 7(5:00)", "Green Weight": "100", "Roasted Weight": "86.5", "Dry End": "3:00", "FC-start": "7:55", FCs: "8:50", Drop: "9:00", Note: "a | b" };
    const computed = calculate(row);
    assert.equal(formatLocalDate(new Date(2030, 0, 5)), "05 Jan, 2030");
    assert.equal(formatLocalDate(new Date(2031, 11, 29)), "29 Dec, 2031");
    assert.equal(containsJapanese("Coffee Roasting Log Helper"), false);
    assert.equal(containsJapanese("8 → 7(5:00)"), false);
    assert.equal(containsJapanese("FCの時刻"), true);
    assert.equal(containsJapanese("香り、甘さ"), true);
    assert.equal(computed.row["Weight Loss"], "13.5%");
    assert.equal(computed.row["Development Time"], "0:10");
    assert.equal(computed.row.DTR, "1.9%");
    assert.equal(computed.errors.length, 0);
    assert.equal(parseTable(markdown([computed.row]))[0].Note, "a | b");
    assert.equal(parseTable(markdown([computed.row]))[0].Experiment, "003");
    assert.equal(parseTable(markdown([computed.row]))[0].Fan, row.Fan);
    assert.equal(parseTable(tsv([computed.row]))[0].Power, row.Power);
    assert.ok(markdown([computed.row]).startsWith("| Experiment | Date | Fan | Power | Green Weight | Roasted Weight | Weight Loss | Dry End | FC-start | FCs | Drop | Development Time | DTR | Note |\\n"));
    assert.equal(parseTable("")[0], undefined);
    const partial = parseTable("| Experiment | Weight Loss | FCs | Drop |\\n| --- | --- | --- | --- |\\n| 001 | 12.7% | null | 9:00 |")[0];
    assert.equal(partial.FCs, "");
    assert.equal(calculate(partial, true).row["Weight Loss"], "12.7%");
    assert.equal(calculate(partial, true).row["Development Time"], "");
    assert.equal(calculate({ ...row, FCs: "", Drop: "9:00" }).row.DTR, "");
    assert.equal(calculate({ ...row, FCs: "8:50", Drop: "9:50" }).row.DTR, "10.2%");
    assert.equal(combineTime("2", "0").value, "2:00");
    assert.equal(combineTime("2", "").value, "2:00");
    assert.equal(combineTime("", "5").value, "0:05");
    assert.equal(combineTime("", "").value, "");
    assert.equal(combineTime("0", "0").value, "0:00");
    assert.equal(combineTime("08", "05").value, "8:05");
    assert.equal(combineTime("2", "60").valid, false);
    assert.equal(combineTime("-1", "0").valid, false);
    assert.equal(combineTime("2.5", "0").valid, false);
    assert.equal(combineTime("2", "1.2").valid, false);
    assert.equal(combineTime("1e2", "0").valid, false);
    assert.equal(targetPlan("8:50", "12").drop, "10:02");
    assert.equal(targetPlan("8:50", "12").devTime, "1:12");
    assert.equal(targetPlan("7:48", "12%").drop, "8:52");
    assert.equal(targetPlan("7:48", "12.5").devTime, "1:07");
    assert.equal(targetPlan("", "12").drop, "");
    assert.equal(targetPlan("8:50", "").devTime, "");
    assert.ok(targetPlan("8:50", "100").error);
    assert.ok(targetPlan("8:50", "-1").error);
    assert.ok(targetPlan("8:50", "abc").error);
    assert.equal(actualTiming("8:50", "9:50", "", "drop").devTime, "1:00");
    assert.equal(actualTiming("8:50", "", "1:30", "devTime").drop, "10:20");
    assert.equal(actualTiming("8:50", "", "", "devTime").drop, "");
    assert.ok(actualTiming("", "", "1:00", "devTime").error);
    assert.ok(actualTiming("8:50", "", "1:70", "devTime").error);
    assert.ok(!COLUMNS.includes("Target DTR"));

    assert.ok(calculate({ ...row, FCs: "8:70" }).errors.length);
    assert.ok(calculate({ ...row, FCs: "9:01" }).errors.length);
    assert.ok(calculate({ ...row, "Roasted Weight": "101" }).errors.length);
    assert.throws(() => parseTable("| Experiment | Note |\\n| --- | --- |\\n| 01 | too | many |"));
    assert.throws(() => parseTable("not a table"));
    assert.equal(parseTable(markdown([{ ...row, Note: "a\\\\b | c" }]))[0].Note, "a\\\\b | c");
`, context);
// Run the whole script, including event handlers and rendering, on a minimal DOM.
class Element {
    constructor(id = "") {
        this.id = id;
        this.value = "";
        this.placeholder = "";
        this.textContent = "";
        this.children = [];
        this.dataset = {};
        this.listeners = {};
        this.className = "";
        this.classList = {
            contains: (name) => this.className.split(/\s+/).includes(name),
            toggle: (name, force) => {
                const classes = new Set(this.className.split(/\s+/).filter(Boolean));
                const enabled = force === undefined ? !classes.has(name) : force;
                if (enabled) classes.add(name);
                else classes.delete(name);
                this.className = [...classes].join(" ");
                return enabled;
            }
        };
    }
    addEventListener(type, listener) { this.listeners[type] = listener; }
    replaceChildren() { this.children = []; }
    append(child) { this.children.push(child); }
    createTHead() { return new Element(); }
    createTBody() { return new Element(); }
    insertRow() { const row = new Element(); this.append(row); return row; }
    insertCell() { const cell = new Element(); this.append(cell); return cell; }
    focus() {}
}
const elements = new Map();
const get = (id) => {
    if (!elements.has(id)) elements.set(id, new Element(id));
    return elements.get(id);
};
const inputFields = [...html.matchAll(/id="([^"]+)" data-col="([^"]+)"/g)].map(([, id, column]) => {
    const field = get(id);
    field.dataset.col = column;
    return field;
});
for (const match of html.matchAll(/<(?:input|textarea)\b[^>]*\bid="([^"]+)"[^>]*\bplaceholder="([^"]*)"[^>]*>/g)) {
    get(match[1]).placeholder = match[2].replace(/&#10;/g, "\n");
}
get("targetDtr").value = "12";
const timeIds = ["dryEnd", "fcStart", "fcs", "drop", "devTime"];
get("entry").reset = () => {
    for (const field of inputFields) field.value = "";
    for (const id of timeIds) {
        get(id + "-min").value = "";
        get(id + "-sec").value = "";
    }
    get("targetDtr").value = "12";
};
const savedPreferences = new Map();
const storageKey = "coffee-roasting-log-helper.targetDtr";
const browserStorage = {
    getItem: (key) => savedPreferences.has(key) ? savedPreferences.get(key) : null,
    setItem: (key, value) => savedPreferences.set(key, String(value))
};
const windowMock = { confirm: () => true, localStorage: browserStorage };
function newPageContext(browser = windowMock) {
    return vm.createContext({
        document: {
            querySelectorAll: () => inputFields,
            getElementById: get,
            createElement: () => new Element()
        },
        window: browser
    });
}
const domContext = newPageContext();
vm.runInContext(script, domContext);
function input(id, value) {
    get(id).value = value;
    get("entry").listeners.input({ target: get(id) });
}
function timeInput(id, minutes, seconds) {
    input(id + "-min", minutes);
    input(id + "-sec", seconds);
}
function timeText(id, property = "value") {
    const min = get(id + "-min")[property];
    const sec = get(id + "-sec")[property];
    return min || sec ? min + ":" + sec : "";
}
const placeholders = [...html.matchAll(/placeholder="([^"]*)"/g)].map((match) => match[1]);
assert.equal(placeholders.length, 5);
assert.ok(placeholders[0].startsWith("| Experiment | Date | Fan | Power |"));
assert.ok(placeholders[0].includes("| Development Time | DTR | Note |&#10;| --- |"));
assert.deepEqual(placeholders.slice(1), ["001", "1-8", "1-8", "香り、豆の色、試飲結果など"]);
assert.match(html, /<html lang="ja">/);
assert.match(html, /fonts\.googleapis\.com\/css2\?family=IBM\+Plex\+Mono/);
assert.match(html, /family=Zen\+Kaku\+Gothic\+New/);
assert.ok(html.includes('"Zen Kaku Gothic New", "Hiragino Sans"'));
assert.ok(html.includes("wght@300;400;500;700"));
assert.ok(html.includes("font: 300 15px/1.65"));
assert.ok(html.includes("--ink: #111111"));
assert.ok(html.includes('--font-en: "IBM Plex Mono"'));
assert.ok(html.includes('.font-en { font-family: var(--font-en); }'));
assert.ok(html.includes('.font-ja { font-family: var(--font-ja); }'));
assert.ok(html.includes('<title>Coffee Roasting Log Helper</title>'));
assert.ok(html.includes('<h1 class="font-en" lang="en">Coffee Roasting Log Helper'));
assert.ok(html.includes('for="date" class="font-en"'));
assert.ok(!html.includes("26 Dec, 2026"));
assert.ok(!html.includes("27 Dec, 2026"));
assert.ok(html.includes("既存ログ"));
assert.ok(!html.includes("Notionの焙煎記録を貼り付け、新しいログを追加する。"));
assert.ok(!html.includes("Notionへ貼り付けるときは、必要に応じてTSVも試せます。"));
assert.equal(get("existing").value, "");
assert.equal(get("targetDtr").value, "12");
assert.equal(savedPreferences.size, 0);
assert.ok(get("output").value.startsWith("| Experiment |"));
assert.equal(timeText("drop", "placeholder"), "");
assert.equal(timeText("devTime", "placeholder"), "");
assert.equal(get("experiment").placeholder, "001");
assert.equal(get("fan").placeholder, "1-8");
assert.equal(get("power").placeholder, "1-8");
assert.equal(get("date").placeholder, vm.runInContext("formatLocalDate()", domContext));
assert.equal(get("date").value, "");
assert.ok(get("date").classList.contains("font-en"));
assert.ok(get("note").classList.contains("font-ja"));
assert.ok(get("output").classList.contains("font-en"));
const dateField = get("date");
const tabFromDate = (options = {}) => dateField.listeners.keydown({
    key: "Tab",
    currentTarget: dateField,
    preventDefault: () => assert.fail("Tab should move focus normally"),
    ...options
});
tabFromDate({ shiftKey: true });
assert.equal(dateField.value, "");
tabFromDate();
assert.equal(dateField.value, dateField.placeholder);
assert.ok(get("output").value.includes(`| ${dateField.value} |`));
input("date", "15 Jan, 2030");
tabFromDate();
assert.equal(dateField.value, "15 Jan, 2030");
input("date", "");
input("experiment", "004");
input("note", "Fruity aroma");
assert.ok(get("note").classList.contains("font-en"));
assert.ok(get("output").classList.contains("font-en"));
input("note", "Fruityな香り");
assert.ok(get("note").classList.contains("font-ja"));
assert.ok(get("output").classList.contains("font-ja"));
input("note", "");
timeInput("dryEnd", "2", "");
timeInput("fcs", "8", "50");
assert.equal(timeText("drop", "placeholder"), "10:02");
assert.equal(timeText("devTime", "placeholder"), "1:12");
assert.equal(timeText("drop"), "");
assert.equal(timeText("devTime"), "");
assert.equal(get("dtrValue").textContent, "—");
assert.ok(get("output").value.includes("| 2:00 |"));
assert.ok(get("output").value.includes("| 8:50 |"));
assert.ok(!get("output").value.includes("10:02"));
assert.ok(!get("output").value.includes("Target DTR"));
timeInput("drop", "9", "50");
assert.equal(timeText("devTime"), "1:00");
assert.equal(get("dtrValue").textContent, "10.2%");
assert.equal(timeText("drop", "placeholder"), "");
assert.equal(timeText("devTime", "placeholder"), "");
timeInput("devTime", "1", "30");
assert.equal(timeText("drop"), "10:20");
assert.equal(get("dtrValue").textContent, "14.5%");
input("targetDtr", "15");
assert.equal(savedPreferences.get(storageKey), "15");
assert.equal(savedPreferences.size, 1);
input("targetDtr", "105");
assert.equal(savedPreferences.get(storageKey), "15");
assert.ok(get("targetHint").textContent.includes("100未満"));
input("targetDtr", "15");
assert.equal(timeText("drop"), "10:20");
assert.equal(timeText("drop", "placeholder"), "");
timeInput("devTime", "", "");
assert.equal(timeText("drop"), "");
assert.equal(timeText("drop", "placeholder"), "10:24");
assert.equal(get("devValue").textContent, "—");
timeInput("dryEnd", "3", "60");
assert.equal(get("copy").disabled, true);
assert.ok(get("formStatus").textContent.includes("Dry End"));
timeInput("dryEnd", "3", "15");
assert.equal(get("copy").disabled, false);
assert.ok(get("output").value.includes("| 3:15 |"));
get("fcs-sec").validity = { badInput: true };
input("fcs-sec", "");
assert.equal(get("copy").disabled, true);
assert.equal(timeText("drop", "placeholder"), "");
get("fcs-sec").validity = { badInput: false };
input("fcs-sec", "50");
assert.equal(get("copy").disabled, false);
get("clearForm").listeners.click();
assert.equal(get("targetDtr").value, "15");
for (const id of timeIds) assert.equal(timeText(id), "");
assert.equal(timeText("drop", "placeholder"), "");
assert.equal(timeText("devTime", "placeholder"), "");
// Simulate a reload with the same browser storage.
get("entry").reset();
get("existing").value = "";
vm.runInContext(script, newPageContext());
assert.equal(get("targetDtr").value, "15");
timeInput("fcs", "8", "50");
assert.equal(timeText("drop", "placeholder"), "10:24");
assert.equal(timeText("devTime", "placeholder"), "1:34");
input("targetDtr", "");
assert.equal(savedPreferences.get(storageKey), "");
get("entry").reset();
vm.runInContext(script, newPageContext());
assert.equal(get("targetDtr").value, "");
savedPreferences.set(storageKey, "invalid");
get("entry").reset();
vm.runInContext(script, newPageContext());
assert.equal(get("targetDtr").value, "12");
savedPreferences.delete(storageKey);
savedPreferences.set("coffee-log-helper.targetDtr", "14");
get("entry").reset();
vm.runInContext(script, newPageContext());
assert.equal(get("targetDtr").value, "14");
assert.equal(savedPreferences.get(storageKey), "14");
savedPreferences.set(storageKey, "");
get("entry").reset();
vm.runInContext(script, newPageContext());
assert.equal(get("targetDtr").value, "");
// Storage access may fail on restricted file URLs or in private mode.
const restrictedBrowser = {
    confirm: () => true,
    get localStorage() { throw new Error("Storage unavailable"); }
};
get("entry").reset();
vm.runInContext(script, newPageContext(restrictedBrowser));
assert.equal(get("targetDtr").value, "12");
assert.ok(get("targetHint").textContent.includes("保存できません"));
input("targetDtr", "10");
timeInput("fcs", "8", "50");
assert.equal(timeText("drop", "placeholder"), "9:49");
assert.equal(get("copy").disabled, false);
console.log("All Coffee Roasting Log Helper data, simulated input and storage tests passed.");
