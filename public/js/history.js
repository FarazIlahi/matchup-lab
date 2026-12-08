let savedMatchups = [];
let matchupPendingDelete = null;

const historyList = document.getElementById("history-list");
const historyMessage = document.getElementById("history-message");
const historyCount = document.getElementById("history-count");
const deleteDialog = document.getElementById("delete-dialog");
const deleteDialogTitle = document.getElementById("delete-dialog-title");
const deleteDialogMessage = document.getElementById("delete-dialog-message");
const confirmDeleteButton = document.getElementById("confirm-delete");

function getResultLabel(matchup) {
  if (!matchup.analysis) return "Analysis pending";
  return `${matchup.analysis.predictedWinner} edge`;
}

function getResultValue(matchup) {
  return matchup.analysis?.predictedWinner || "pending";
}

function getDateKey(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function updateMapOptions() {
  const mapSelect = document.getElementById("history-map");
  const selectedMap = mapSelect.value;
  const maps = [...new Set(savedMatchups.map((matchup) => matchup.map).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));

  mapSelect.replaceChildren(new Option("All maps", ""));
  for (const map of maps) mapSelect.add(new Option(map, map));
  mapSelect.value = maps.includes(selectedMap) ? selectedMap : "";
}

function getFilteredMatchups() {
  const searchText = document.getElementById("history-search").value.trim().toLowerCase();
  const selectedMap = document.getElementById("history-map").value;
  const selectedResult = document.getElementById("history-result").value;
  const fromDate = document.getElementById("history-from").value;
  const toDate = document.getElementById("history-to").value;
  const sortOrder = document.getElementById("history-sort").value;

  const filtered = savedMatchups.filter((matchup) => {
    const searchableParts = [matchup.title, matchup.map];
    for (const player of [...(matchup.teamA || []), ...(matchup.teamB || [])]) {
      searchableParts.push(player.name, player.agent, player.rank);
    }

    const searchMatches = !searchText || searchableParts
      .filter(Boolean)
      .some((part) => String(part).toLowerCase().includes(searchText));
    const dateKey = getDateKey(matchup.createdAt);

    return searchMatches
      && (!selectedMap || matchup.map === selectedMap)
      && (!selectedResult || getResultValue(matchup) === selectedResult)
      && (!fromDate || dateKey >= fromDate)
      && (!toDate || dateKey <= toDate);
  });

  filtered.sort((a, b) => {
    const difference = new Date(b.createdAt) - new Date(a.createdAt);
    return sortOrder === "oldest" ? -difference : difference;
  });
  return filtered;
}

function renderHistory() {
  const filtered = getFilteredMatchups();
  historyList.replaceChildren();

  historyCount.textContent = savedMatchups.length
    ? `Showing ${filtered.length} of ${savedMatchups.length} ${savedMatchups.length === 1 ? "matchup" : "matchups"}`
    : "";

  if (!savedMatchups.length) {
    historyMessage.textContent = "Your saved matchups will appear here.";
    return;
  }

  if (!filtered.length) {
    historyMessage.textContent = "No saved matchups match these filters.";
    return;
  }

  historyMessage.textContent = "";
  for (const matchup of filtered) historyList.append(createMatchupCard(matchup));
}

function createMatchupCard(matchup) {
  const card = document.createElement("article");
  card.className = "matchup-list-item history-card";

  const link = document.createElement("a");
  link.className = "history-card-link";
  link.href = `/matchup.html?id=${encodeURIComponent(matchup._id)}`;

  const info = document.createElement("span");
  info.className = "list-main";
  const title = document.createElement("strong");
  title.textContent = matchup.title || "Untitled matchup";
  const meta = document.createElement("small");
  const createdAt = new Date(matchup.createdAt);
  const formattedDate = Number.isNaN(createdAt.getTime()) ? "Date unavailable" : createdAt.toLocaleDateString();
  meta.textContent = `${matchup.map || "Map not set"} · ${formattedDate}`;
  info.append(title, meta);

  const result = document.createElement("span");
  result.className = "list-result";
  result.textContent = getResultLabel(matchup);
  link.append(info, result);

  const deleteButton = document.createElement("button");
  deleteButton.className = "button button-outline history-delete-button";
  deleteButton.type = "button";
  deleteButton.textContent = "Delete";
  deleteButton.setAttribute("aria-label", `Delete ${matchup.title || "untitled matchup"}`);
  deleteButton.addEventListener("click", () => openDeleteDialog(matchup));

  card.append(link, deleteButton);
  return card;
}

function openDeleteDialog(matchup) {
  matchupPendingDelete = matchup;
  deleteDialogTitle.textContent = `Delete “${matchup.title || "Untitled matchup"}”?`;
  deleteDialogMessage.textContent = "";
  confirmDeleteButton.disabled = false;
  confirmDeleteButton.textContent = "Delete matchup";
  deleteDialog.showModal();
}

async function deleteMatchup() {
  if (!matchupPendingDelete) return;

  confirmDeleteButton.disabled = true;
  confirmDeleteButton.textContent = "Deleting…";
  deleteDialogMessage.textContent = "Deleting this saved matchup.";

  try {
    await window.MatchupLab.apiRequest(`/api/matchups/${encodeURIComponent(matchupPendingDelete._id)}`, {
      method: "DELETE"
    });
    savedMatchups = savedMatchups.filter((matchup) => matchup._id !== matchupPendingDelete._id);
    matchupPendingDelete = null;
    deleteDialog.close();
    updateMapOptions();
    renderHistory();
  } catch (error) {
    deleteDialogMessage.textContent = error.message;
    deleteDialogMessage.classList.add("error");
    confirmDeleteButton.disabled = false;
    confirmDeleteButton.textContent = "Try again";
  }
}

async function loadHistory() {
  historyList.replaceChildren();
  historyCount.textContent = "";
  historyMessage.textContent = "Loading your matchups.";

  try {
    const result = await window.MatchupLab.apiRequest("/api/matchups");
    savedMatchups = result.matchups || [];
    updateMapOptions();
    renderHistory();
  } catch (error) {
    savedMatchups = [];
    historyMessage.textContent = error.message;
  }
}

document.getElementById("refresh-history").addEventListener("click", loadHistory);
document.getElementById("clear-history-filters").addEventListener("click", () => {
  document.getElementById("history-search").value = "";
  document.getElementById("history-map").value = "";
  document.getElementById("history-result").value = "";
  document.getElementById("history-from").value = "";
  document.getElementById("history-to").value = "";
  document.getElementById("history-sort").value = "newest";
  renderHistory();
});

for (const controlId of ["history-search", "history-map", "history-result", "history-from", "history-to", "history-sort"]) {
  document.getElementById(controlId).addEventListener("input", renderHistory);
  document.getElementById(controlId).addEventListener("change", renderHistory);
}

document.getElementById("cancel-delete").addEventListener("click", () => deleteDialog.close());
confirmDeleteButton.addEventListener("click", deleteMatchup);
deleteDialog.addEventListener("close", () => {
  matchupPendingDelete = null;
  deleteDialogMessage.classList.remove("error");
});

loadHistory();
