const seedCases = [
  { id: "BL-2024-084", name: "Harbor Logistics v. Northstar", type: "Commercial", status: "In progress", date: "Nov 22", dateNote: "4 days", icon: "↗", color: "" },
  { id: "BL-2024-081", name: "Chen v. Northstar Equipment", type: "Employment", status: "Review", date: "Nov 25", dateNote: "7 days", icon: "⌂", color: "icon-blue" },
  { id: "BL-2024-077", name: "People v. Alder (Demo)", type: "Administrative", status: "Hearing", date: "Dec 02", dateNote: "14 days", icon: "§", color: "icon-amber" },
  { id: "BL-2024-072", name: "Morrow Contract Dispute", type: "Contract", status: "In progress", date: "Dec 05", dateNote: "17 days", icon: "◈", color: "" },
  { id: "BL-2024-068", name: "Estate of R. Vale", type: "Probate", status: "Filed", date: "Dec 11", dateNote: "23 days", icon: "✳", color: "icon-violet" },
  { id: "BL-2024-061", name: "Union District Review", type: "Administrative", status: "Review", date: "Dec 18", dateNote: "30 days", icon: "▧", color: "icon-blue" }
];

const seedDeadlines = [
  { day: "22", month: "NOV", title: "Response due", matter: "Harbor v. Northstar", urgent: true },
  { day: "25", month: "NOV", title: "Evidence review", matter: "Chen v. Northstar", urgent: false },
  { day: "02", month: "DEC", title: "Preliminary hearing", matter: "People v. Alder (Demo)", urgent: false }
];

const statusClass = {
  "In progress": "",
  "Review": "status-review",
  "Hearing": "status-hearing",
  "Filed": "status-filed"
};
const statusLabel = { "In progress": "In progress", "Review": "In review", "Hearing": "Hearing set", "Filed": "Filed" };

function readStored(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch (error) {
    console.warn(`Could not read ${key} from local storage.`, error);
    return fallback;
  }
}

let cases = readStored("blocklaw-cases", seedCases);
let deadlines = readStored("blocklaw-deadlines", seedDeadlines);

function saveWorkspace() {
  try {
    localStorage.setItem("blocklaw-cases", JSON.stringify(cases));
    localStorage.setItem("blocklaw-deadlines", JSON.stringify(deadlines));
  } catch (error) {
    showToast("Changes could not be saved in this browser. Check available storage.");
    console.error("Could not save the Blocklaw demo workspace.", error);
  }
}

function renderCases() {
  const search = document.getElementById("case-search").value.trim().toLowerCase();
  const filter = document.getElementById("status-filter").value;
  const matches = cases.filter((item) => {
    const matchesText = `${item.name} ${item.type} ${item.id}`.toLowerCase().includes(search);
    return matchesText && (filter === "all" || item.status === filter);
  });
  const body = document.getElementById("case-table-body");
  body.innerHTML = matches.map((item) => `
    <tr data-id="${escapeHtml(item.id)}" tabindex="0" aria-label="Open ${escapeHtml(item.name)}">
      <td><div class="matter-name"><span class="matter-icon ${escapeHtml(item.color || "")}">${escapeHtml(item.icon || "▤")}</span><span>${escapeHtml(item.name)}<span class="matter-id">${escapeHtml(item.id)}</span></span></div></td>
      <td>${escapeHtml(item.type)}</td>
      <td><span class="status-pill ${statusClass[item.status] || ""}">${statusLabel[item.status] || escapeHtml(item.status)}</span></td>
      <td><span class="date-main">${escapeHtml(item.date || "—")}</span><span class="date-note">${escapeHtml(item.dateNote || "Milestone")}</span></td>
      <td><button class="row-more" aria-label="Open case details">···</button></td>
    </tr>`).join("");
  document.getElementById("empty-state").hidden = matches.length > 0;
  document.getElementById("showing-count").textContent = `Showing ${matches.length} of ${cases.length} matters`;
  document.getElementById("active-count").textContent = String(cases.length).padStart(2, "0");
  document.getElementById("case-total-label").textContent = String(cases.length).padStart(2, "0");
  document.getElementById("nav-case-count").textContent = String(cases.length).padStart(2, "0");
}

function renderDeadlines() {
  document.getElementById("deadline-list").innerHTML = deadlines.slice(0, 4).map((item) => `
    <div class="deadline-item">
      <div class="date-block"><span>${escapeHtml(item.month)}</span><strong>${escapeHtml(item.day)}</strong></div>
      <div class="deadline-copy"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.matter)}</span></div>
    </div>`).join("");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

let toastTimeout;
function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove("visible"), 3200);
}

function openModal() {
  const backdrop = document.getElementById("modal-backdrop");
  backdrop.hidden = false;
  document.getElementById("matter-name").focus();
}

function closeModal() {
  document.getElementById("modal-backdrop").hidden = true;
}

const analysisBackdrop = document.getElementById("analysis-backdrop");
const analysisForm = document.getElementById("analysis-form");
const modelSelect = document.getElementById("scenario-model");
const openAnalysisButton = document.getElementById("open-analysis");
const modelStatus = document.getElementById("model-connection-status");
const modelStatusDot = document.getElementById("model-state-dot");
let availableModels = [];

async function refreshLocalModels() {
  modelStatus.textContent = "Checking local Ollama…";
  modelStatusDot.classList.remove("connected", "failed");
  openAnalysisButton.disabled = true;
  modelSelect.replaceChildren();
  if (location.protocol !== "http:" && location.protocol !== "https:") {
    modelStatus.textContent = "Start Blocklaw with npm start to connect to local Ollama.";
    modelStatusDot.classList.add("failed");
    return;
  }
  try {
    const response = await fetch("/api/models");
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Could not check local models.");
    if (!payload.connected) {
      modelStatus.textContent = payload.error || "Ollama is not available on this computer.";
      modelStatusDot.classList.add("failed");
      return;
    }
    availableModels = payload.models;
    if (!availableModels.length) {
      modelStatus.textContent = "Ollama is running, but no models are installed.";
      modelStatusDot.classList.add("failed");
      return;
    }
    availableModels.forEach(({ name }) => {
      const option = document.createElement("option");
      option.value = name;
      option.textContent = name;
      modelSelect.append(option);
    });
    modelStatus.textContent = `${availableModels.length} local model${availableModels.length === 1 ? "" : "s"} ready`;
    modelStatusDot.classList.add("connected");
    openAnalysisButton.disabled = false;
  } catch (error) {
    availableModels = [];
    modelStatus.textContent = error.message.includes("Failed to fetch")
      ? "Start Blocklaw with npm start and run Ollama locally."
      : error.message;
    modelStatusDot.classList.add("failed");
  }
}

function openAnalysis() {
  if (!availableModels.length) return;
  document.getElementById("analysis-status").textContent = "";
  document.getElementById("analysis-results").hidden = true;
  analysisBackdrop.hidden = false;
  document.getElementById("scenario-party-a").focus();
}

function closeAnalysis() {
  analysisBackdrop.hidden = true;
  analysisForm.reset();
  document.getElementById("scenario-party-a").value = "Side A";
  document.getElementById("scenario-party-b").value = "Side B";
  document.getElementById("analysis-results").hidden = true;
  document.getElementById("analysis-result-content").replaceChildren();
  document.getElementById("analysis-status").textContent = "";
}

function appendResultList(parent, title, values, emptyMessage) {
  const section = document.createElement("div");
  section.className = "result-list";
  const heading = document.createElement("h4");
  heading.textContent = title;
  section.append(heading);
  const list = document.createElement("ul");
  const entries = values.length ? values : [emptyMessage];
  entries.forEach((value) => {
    const item = document.createElement("li");
    item.textContent = value;
    list.append(item);
  });
  section.append(list);
  parent.append(section);
}

function renderAnalysis(analysis) {
  const partyA = document.getElementById("scenario-party-a").value.trim();
  const partyB = document.getElementById("scenario-party-b").value.trim();
  const result = document.getElementById("analysis-result-content");
  result.replaceChildren();

  const sideLabels = {
    a_advantage: `${partyA} has the stronger argument on this summary`,
    b_advantage: `${partyB} has the stronger argument on this summary`,
    indeterminate: "The available summary is inconclusive"
  };
  const heading = document.createElement("div");
  heading.className = "result-heading";
  const title = document.createElement("h3");
  title.textContent = sideLabels[analysis.assessment] || sideLabels.indeterminate;
  const strength = document.createElement("span");
  strength.className = "result-strength";
  strength.textContent = `Relative strength: ${analysis.strength}`;
  heading.append(title, strength);
  result.append(heading);

  const summary = document.createElement("p");
  summary.className = "result-summary";
  summary.textContent = analysis.summary;
  const reasoning = document.createElement("p");
  reasoning.className = "result-reasoning";
  reasoning.textContent = analysis.reasoning;
  result.append(summary, reasoning);

  const columns = document.createElement("div");
  columns.className = "result-columns";
  appendResultList(columns, `Points for ${partyA}`, analysis.factorsForA, "No supporting point was identified.");
  appendResultList(columns, `Points for ${partyB}`, analysis.factorsForB, "No supporting point was identified.");
  appendResultList(columns, "Uncertainties", analysis.uncertainties, "The model did not identify specific uncertainties.");
  appendResultList(columns, "Assumptions", analysis.assumptions, "No assumptions were stated.");
  result.append(columns);

  const disclaimer = document.createElement("p");
  disclaimer.className = "result-footnote";
  disclaimer.textContent = "AI-generated, qualitative scenario analysis—not a calibrated probability, legal advice, or a prediction of what a court will decide. Check every point with qualified counsel. Your prompt and result are not saved by Blocklaw.";
  result.append(disclaimer);
  document.getElementById("analysis-results").hidden = false;
}

document.getElementById("new-case-button").addEventListener("click", openModal);
document.getElementById("modal-close").addEventListener("click", closeModal);
document.getElementById("analysis-close").addEventListener("click", closeAnalysis);
document.getElementById("refresh-models").addEventListener("click", refreshLocalModels);
openAnalysisButton.addEventListener("click", openAnalysis);
document.getElementById("modal-backdrop").addEventListener("click", (event) => {
  if (event.target.id === "modal-backdrop") closeModal();
});
analysisBackdrop.addEventListener("click", (event) => {
  if (event.target === analysisBackdrop) closeAnalysis();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeModal();
    closeAnalysis();
    document.getElementById("sidebar").classList.remove("open");
  }
});

document.getElementById("new-case-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const name = String(form.get("name")).trim();
  if (!name) return;
  const nextId = `BL-2024-${String(85 + cases.length - seedCases.length).padStart(3, "0")}`;
  const rawDate = String(form.get("date") || "");
  const date = rawDate
    ? new Date(`${rawDate}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "2-digit" })
    : "—";
  cases.unshift({
    id: nextId, name, type: String(form.get("type")), status: "In progress",
    date, dateNote: rawDate ? "Milestone" : "No date set", icon: "▤", color: ""
  });
  saveWorkspace();
  renderCases();
  event.currentTarget.reset();
  closeModal();
  showToast("Case file created in your local demo workspace.");
});

document.getElementById("case-search").addEventListener("input", renderCases);
document.getElementById("status-filter").addEventListener("change", renderCases);
document.getElementById("filter-button").addEventListener("click", () => {
  document.getElementById("case-search").value = "";
  document.getElementById("status-filter").value = "all";
  renderCases();
});
document.getElementById("case-table-body").addEventListener("click", (event) => {
  const row = event.target.closest("tr[data-id]");
  if (!row) return;
  const item = cases.find((candidate) => candidate.id === row.dataset.id);
  if (item) showToast(`${item.id} · ${item.name} · ${item.status}. Demo case details are stored locally.`);
});
document.getElementById("case-table-body").addEventListener("keydown", (event) => {
  if ((event.key === "Enter" || event.key === " ") && event.target.matches("tr[data-id]")) {
    event.preventDefault();
    event.target.click();
  }
});
analysisForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = document.getElementById("run-analysis");
  const status = document.getElementById("analysis-status");
  const results = document.getElementById("analysis-results");
  const form = new FormData(analysisForm);
  button.disabled = true;
  results.hidden = true;
  status.textContent = "Asking the selected local model to compare both sides…";
  try {
    const response = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        partyA: String(form.get("partyA")),
        partyB: String(form.get("partyB")),
        context: String(form.get("context")),
        facts: String(form.get("facts")),
        argumentsA: String(form.get("argumentsA")),
        argumentsB: String(form.get("argumentsB")),
        model: String(form.get("model"))
      })
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "The local model could not complete the analysis.");
    renderAnalysis(payload.analysis);
    status.textContent = "Comparison complete. Review the assumptions and uncertainties.";
  } catch (error) {
    status.textContent = error.message.includes("Failed to fetch")
      ? "Cannot reach Blocklaw. Start it with npm start and confirm Ollama is running."
      : error.message;
  } finally {
    button.disabled = availableModels.length === 0;
  }
});
document.getElementById("ledger-info-button").addEventListener("click", () => {
  showToast("On-chain records should contain hashes only; keep documents and identifying details in protected off-chain storage.");
});
document.getElementById("privacy-link").addEventListener("click", (event) => {
  event.preventDefault();
  showToast("Demo data stays in this browser. Do not submit confidential or identifying information.");
});
document.getElementById("mobile-menu").addEventListener("click", () => {
  document.getElementById("sidebar").classList.toggle("open");
});
document.querySelectorAll(".nav-link").forEach((link) => {
  link.addEventListener("click", () => {
    document.querySelectorAll(".nav-link").forEach((item) => item.classList.remove("active"));
    link.classList.add("active");
    document.getElementById("sidebar").classList.remove("open");
  });
});

renderCases();
renderDeadlines();
refreshLocalModels();
