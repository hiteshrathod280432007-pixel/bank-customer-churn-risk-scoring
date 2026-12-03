"use strict";

const fileInput = document.getElementById("csv-file");
const sampleButton = document.getElementById("sample-button");
const statusNode = document.getElementById("csv-status");
const targetSelect = document.getElementById("target-column");
const positiveSelect = document.getElementById("positive-value");
const groupSelect = document.getElementById("group-column");
const qualityBody = document.querySelector("#quality-table tbody");
const groupChart = document.getElementById("group-chart");
let activeRows = [];
let activeHeaders = [];

const syntheticCsv = [
  "Exited,Age,Geography,IsActiveMember,NumOfProducts,CreditScore",
  "1,52,France,0,1,610",
  "0,34,Germany,1,2,720",
  "0,41,Spain,1,2,680",
  "1,63,Germany,0,1,590",
  "0,29,France,1,3,740",
  "1,48,Spain,0,1,640"
].join("\n");

function normalize(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]/g, "");
}

function parseCsv(text) {
  const input = text.replace(/^\uFEFF/, "");
  const grid = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (quoted) {
      if (char === '"' && input[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"' && cell.length === 0) {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell.replace(/\r$/, ""));
      if (row.some(value => value.trim() !== "")) grid.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  row.push(cell.replace(/\r$/, ""));
  if (row.some(value => value.trim() !== "")) grid.push(row);
  if (grid.length < 2) throw new Error("The CSV needs a header row and at least one data row.");

  const headers = grid[0].map((value, index) => value.trim() || "Field " + (index + 1));
  const records = grid.slice(1).map(values => {
    const record = {};
    headers.forEach((header, index) => { record[header] = (values[index] || "").trim(); });
    return record;
  });
  return { headers, records };
}

function setOptions(select, values, chosen) {
  select.replaceChildren();
  values.forEach(value => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.append(option);
  });
  if (chosen && values.includes(chosen)) select.value = chosen;
}

function setStatus(message, state) {
  statusNode.textContent = message;
  statusNode.dataset.state = state || "ready";
}

function loadDataset(headers, records, message) {
  activeHeaders = headers;
  activeRows = records;
  const guesses = new Set(["exited", "churn", "churned", "attrition", "customerstatus", "left"]);
  const targetGuess = headers.find(header => guesses.has(normalize(header))) || headers[headers.length - 1];
  const groupGuess = headers.find(header => header !== targetGuess) || headers[0];
  setOptions(targetSelect, headers, targetGuess);
  setOptions(groupSelect, headers.filter(header => header !== targetGuess), groupGuess);
  targetSelect.disabled = false;
  groupSelect.disabled = groupSelect.options.length === 0;
  updatePositiveOptions();
  setStatus(message, "ready");
  renderDataset();
}

function updatePositiveOptions() {
  const target = targetSelect.value;
  const values = Array.from(new Set(activeRows.map(row => row[target]).filter(value => value !== "")));
  const positiveNames = new Set(["1", "yes", "true", "churn", "churned", "exited", "left", "attritedcustomer"]);
  const guess = values.find(value => positiveNames.has(normalize(value))) || values[values.length - 1];
  setOptions(positiveSelect, values, guess);
  positiveSelect.disabled = values.length === 0;
}

function cellText(value) {
  return value === "" ? "Blank" : value;
}

function renderQuality() {
  qualityBody.replaceChildren();
  activeHeaders.forEach(header => {
    const tr = document.createElement("tr");
    const missing = activeRows.filter(row => row[header] === "").length;
    const unique = new Set(activeRows.map(row => row[header]).filter(value => value !== "")).size;
    [header, String(missing), String(unique)].forEach(value => {
      const td = document.createElement("td");
      td.textContent = value;
      tr.append(td);
    });
    qualityBody.append(tr);
  });
}

function renderGroups(target, positive, feature) {
  groupChart.replaceChildren();
  document.getElementById("group-title").textContent = "Churn rate by " + feature;
  const totals = new Map();
  activeRows.forEach(row => {
    if (row[target] === "") return;
    const label = row[feature] === "" ? "(blank)" : row[feature];
    if (!totals.has(label)) totals.set(label, { total: 0, churned: 0 });
    const item = totals.get(label);
    item.total += 1;
    if (row[target] === positive) item.churned += 1;
  });
  const items = Array.from(totals, ([label, value]) => ({
    label,
    total: value.total,
    rate: value.total ? value.churned / value.total : 0
  })).sort((a, b) => b.rate - a.rate || b.total - a.total).slice(0, 10);
  if (items.length === 0) {
    const message = document.createElement("p");
    message.textContent = "No usable groups in this field.";
    groupChart.append(message);
    return;
  }
  items.forEach(item => {
    const row = document.createElement("div");
    row.className = "group-row";
    const name = document.createElement("span");
    name.className = "group-row__label";
    name.textContent = item.label;
    const track = document.createElement("span");
    track.className = "group-row__bar";
    track.setAttribute("aria-hidden", "true");
    const fill = document.createElement("span");
    fill.style.width = Math.max(0, Math.min(100, item.rate * 100)) + "%";
    track.append(fill);
    const value = document.createElement("strong");
    value.className = "group-row__value";
    value.textContent = (item.rate * 100).toFixed(1) + "%";
    row.append(name, track, value);
    groupChart.append(row);
  });
}

function renderDataset() {
  if (!activeRows.length || !activeHeaders.length) return;
  const target = targetSelect.value;
  const positive = positiveSelect.value;
  const feature = groupSelect.value || activeHeaders.find(header => header !== target) || target;
  const missing = activeRows.reduce((sum, row) => sum + activeHeaders.filter(header => row[header] === "").length, 0);
  const classes = Array.from(new Set(activeRows.map(row => row[target]).filter(value => value !== "")));
  const labeledRows = activeRows.filter(row => row[target] !== "");
  const churned = labeledRows.filter(row => row[target] === positive).length;
  document.getElementById("row-count").textContent = activeRows.length.toLocaleString();
  document.getElementById("column-count").textContent = activeHeaders.length.toLocaleString();
  document.getElementById("missing-count").textContent = missing.toLocaleString();
  document.getElementById("churn-count").textContent = churned.toLocaleString();
  document.getElementById("churn-rate").textContent = labeledRows.length ? ((churned / labeledRows.length) * 100).toFixed(1) + "%" : "—";
  document.getElementById("class-count").textContent = classes.length.toLocaleString();
  renderQuality();
  renderGroups(target, positive, feature);
}

fileInput.addEventListener("change", async event => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  if (file.size > 10000000) {
    setStatus("This demo accepts CSV files up to 10 MB.", "error");
    return;
  }
  try {
    const text = await file.text();
    const result = parseCsv(text);
    loadDataset(result.headers, result.records, "Loaded " + file.name + " in this browser.");
  } catch (error) {
    setStatus(error.message || "Could not read that CSV.", "error");
  }
});

sampleButton.addEventListener("click", () => {
  try {
    const result = parseCsv(syntheticCsv);
    loadDataset(result.headers, result.records, "Loaded 6 fictional sample rows; they are not benchmark data.");
  } catch (error) {
    setStatus(error.message || "Could not load the sample.", "error");
  }
});

targetSelect.addEventListener("change", () => {
  const previousFeature = groupSelect.value;
  setOptions(groupSelect, activeHeaders.filter(header => header !== targetSelect.value), previousFeature);
  groupSelect.disabled = groupSelect.options.length === 0;
  updatePositiveOptions();
  renderDataset();
});
positiveSelect.addEventListener("change", renderDataset);
groupSelect.addEventListener("change", renderDataset);

const probability = document.getElementById("probability");
function updateThreshold() {
  const value = Number(probability.value);
  const output = document.getElementById("threshold-output");
  let band = "Priority";
  if (value < 10) band = "Low";
  else if (value < 20) band = "Watch";
  else if (value < 40) band = "Elevated";
  const atCutoff = value >= 29.3;
  document.getElementById("probability-value").textContent = value + "%";
  document.getElementById("risk-band").textContent = band;
  document.getElementById("risk-flag").textContent = atCutoff ? "At or above the validation cutoff." : "Below the validation cutoff.";
  output.dataset.band = band.toLowerCase();
}
probability.addEventListener("input", updateThreshold);
updateThreshold();
