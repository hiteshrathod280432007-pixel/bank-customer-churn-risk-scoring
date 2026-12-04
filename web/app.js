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
let validationCutoff = 0.293;

const MAX_CSV_FILE_BYTES = 10_000_000;
const MAX_CSV_ROWS = 50_000;
const MAX_CSV_COLUMNS = 100;
const MAX_CSV_CELLS = 250_000;
const MAX_CSV_CELL_CHARS = 5_000;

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
  const appendToCell = value => {
    if (cell.length + value.length > MAX_CSV_CELL_CHARS) {
      throw new Error("A CSV value is too long. Each field must be 5,000 characters or fewer.");
    }
    cell += value;
  };
  const finishCell = () => {
    row.push(cell.replace(/\r$/, ""));
    cell = "";
    if (row.length > MAX_CSV_COLUMNS) {
      throw new Error("This demo accepts up to 100 columns.");
    }
  };
  const finishRow = () => {
    finishCell();
    if (row.some(value => value.trim() !== "")) {
      grid.push(row);
      if (grid.length > MAX_CSV_ROWS + 1) {
        throw new Error("This demo accepts up to 50,000 data rows.");
      }
    }
    row = [];
  };
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (quoted) {
      if (char === '"' && input[i + 1] === '"') {
        appendToCell('"');
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        appendToCell(char);
      }
    } else if (char === '"' && cell.length === 0) {
      quoted = true;
    } else if (char === ",") {
      finishCell();
    } else if (char === "\n") {
      finishRow();
    } else {
      appendToCell(char);
    }
  }
  if (quoted) throw new Error("This CSV has an unclosed quoted field.");
  finishRow();
  if (grid.length < 2) throw new Error("The CSV needs a header row and at least one data row.");

  const headers = grid[0].map((value, index) => value.trim() || "Field " + (index + 1));
  if (new Set(headers.map(header => header.toLowerCase())).size !== headers.length) {
    throw new Error("CSV column names must be unique.");
  }
  if ((grid.length - 1) * headers.length > MAX_CSV_CELLS) {
    throw new Error("This demo accepts up to 250,000 data cells.");
  }
  const records = grid.slice(1).map(values => {
    const record = Object.create(null);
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
  if (file.size > MAX_CSV_FILE_BYTES) {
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

function metricNumber(metrics, key) {
  const value = Number(metrics[key]);
  if (!Number.isFinite(value)) throw new Error("A benchmark metric is missing or invalid.");
  return value;
}

function setText(id, value) {
  const node = document.getElementById(id);
  if (node) node.textContent = String(value);
}

function percent(value, digits = 1) {
  const scaled = value * 100;
  const factor = 10 ** digits;
  const rounded = Math.round((scaled + Number.EPSILON * Math.max(1, Math.abs(scaled))) * factor) / factor;
  return rounded.toFixed(digits) + "%";
}

function renderBenchmarkArtifacts(metrics, comparisonRows, importanceRows) {
  validationCutoff = metricNumber(metrics, "threshold");
  setText("heldout-roc-auc", metricNumber(metrics, "roc_auc").toFixed(3));
  setText("true-negative", metricNumber(metrics, "true_negative").toLocaleString());
  setText("false-positive", metricNumber(metrics, "false_positive").toLocaleString());
  setText("false-negative", metricNumber(metrics, "false_negative").toLocaleString());
  setText("true-positive", metricNumber(metrics, "true_positive").toLocaleString());
  setText("selected-cutoff", percent(validationCutoff));
  setText("validation-cutoff", percent(validationCutoff));
  setText("dataset-rows", metricNumber(metrics, "dataset_rows").toLocaleString() + " rows");
  setText("test-accuracy", percent(metricNumber(metrics, "accuracy")));
  setText("test-recall", percent(metricNumber(metrics, "recall")));
  setText("test-average-precision", percent(metricNumber(metrics, "pr_auc_average_precision")));
  setText("data-split", ["train_rows", "validation_rows", "test_rows"].map(key =>
    metricNumber(metrics, key).toLocaleString() + (key === "train_rows" ? " training rows" : key === "validation_rows" ? " validation rows" : " test rows")
  ).join(", ") + ".");

  const comparisonBody = document.getElementById("comparison-rows");
  comparisonBody.replaceChildren();
  comparisonRows.forEach(result => {
    const score = Number(result.cv_roc_auc_mean);
    if (!Number.isFinite(score) || !result.model) return;
    const row = document.createElement("tr");
    const model = document.createElement("th");
    model.scope = "row";
    model.textContent = result.model;
    const value = document.createElement("td");
    value.className = "comparison__value";
    value.textContent = score.toFixed(3);
    const barCell = document.createElement("td");
    barCell.className = "comparison__bar";
    const track = document.createElement("div");
    track.className = "bar-track";
    const fill = document.createElement("span");
    fill.style.width = Math.max(0, Math.min(100, score * 100)) + "%";
    track.append(fill);
    barCell.append(track);
    row.append(model, value, barCell);
    comparisonBody.append(row);
  });
  if (!comparisonBody.children.length) throw new Error("The model comparison file has no usable rows.");

  const validImportance = importanceRows.map(result => ({
    feature: result.feature,
    drop: Number(result.average_precision_drop_mean)
  })).filter(result => result.feature && Number.isFinite(result.drop));
  if (!validImportance.length) throw new Error("The permutation importance file has no usable rows.");
  const maxDrop = Math.max(0, ...validImportance.map(result => result.drop));
  const importanceList = document.getElementById("importance-list");
  importanceList.replaceChildren();
  validImportance.forEach(result => {
    const row = document.createElement("div");
    row.className = "importance-row";
    const label = document.createElement("span");
    label.textContent = result.feature;
    const track = document.createElement("div");
    track.className = "bar-track";
    const fill = document.createElement("span");
    fill.style.width = maxDrop > 0 ? Math.max(0, Math.min(100, result.drop / maxDrop * 100)) + "%" : "0%";
    track.append(fill);
    const value = document.createElement("strong");
    value.textContent = (result.drop * 100).toFixed(1) + " pp";
    row.append(label, track, value);
    importanceList.append(row);
  });
  updateThreshold();
}

async function readSmallArtifact(response) {
  if (!response.ok) throw new Error("A benchmark file could not be loaded.");
  const declaredSize = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredSize) && declaredSize > 100_000) {
    throw new Error("A benchmark file is larger than expected.");
  }
  const text = await response.text();
  if (text.length > 100_000) throw new Error("A benchmark file is larger than expected.");
  return text;
}

async function loadBenchmarkArtifacts() {
  const status = document.getElementById("benchmark-status");
  try {
    const base = new URL("../artifacts/", window.location.href);
    const responses = await Promise.all([
      fetch(new URL("model_metrics.json", base), { credentials: "omit", mode: "same-origin" }),
      fetch(new URL("model_comparison_cv.csv", base), { credentials: "omit", mode: "same-origin" }),
      fetch(new URL("permutation_importance.csv", base), { credentials: "omit", mode: "same-origin" })
    ]);
    const [metricsText, comparisonText, importanceText] = await Promise.all(responses.map(readSmallArtifact));
    const metrics = JSON.parse(metricsText);
    const comparisonRows = parseCsv(comparisonText).records;
    const importanceRows = parseCsv(importanceText).records;
    renderBenchmarkArtifacts(metrics, comparisonRows, importanceRows);
    status.textContent = "Benchmark figures loaded from this project's public result files (" + document.getElementById("test-accuracy").textContent + " accuracy). Your chosen CSV stays in this browser.";
  } catch {
    status.textContent = "Could not refresh the public benchmark files. The figures shown are the checked-in snapshot; your chosen CSV stays in this browser.";
  }
}
loadBenchmarkArtifacts();

const probability = document.getElementById("probability");
function updateThreshold() {
  const value = Number(probability.value);
  const output = document.getElementById("threshold-output");
  let band = "Priority";
  if (value < 10) band = "Low";
  else if (value < 20) band = "Watch";
  else if (value < 40) band = "Elevated";
  const atCutoff = value >= validationCutoff * 100;
  document.getElementById("probability-value").textContent = value + "%";
  document.getElementById("risk-band").textContent = band;
  document.getElementById("risk-flag").textContent = atCutoff ? "At or above the validation cutoff." : "Below the validation cutoff.";
  output.dataset.band = band.toLowerCase();
}
probability.addEventListener("input", updateThreshold);
updateThreshold();
