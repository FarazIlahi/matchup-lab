const matchupId = new URLSearchParams(window.location.search).get("id");
let currentMatchup = null;
let analysisTimer = null;
const reportAgentIcons = new Map();

async function loadReportAgentIcons() {
  try {
    const response = await fetch("https://valorant-api.com/v1/agents?isPlayableCharacter=true");
    if (!response.ok) return;

    const payload = await response.json();
    for (const agent of payload.data || []) {
      reportAgentIcons.set(agent.displayName, agent.displayIcon);
    }
  } catch (error) {
    // The report remains readable if the optional agent artwork is unavailable.
  }
}

function createAgentAvatar(agentName, className = "report-agent-avatar") {
  const avatar = document.createElement("span");
  avatar.className = className;
  avatar.setAttribute("aria-label", `${agentName} icon`);

  const fallback = document.createElement("span");
  fallback.className = "report-agent-fallback";
  fallback.textContent = agentName.slice(0, 1).toUpperCase() || "?";
  fallback.setAttribute("aria-hidden", "true");
  avatar.append(fallback);

  const iconUrl = reportAgentIcons.get(agentName);
  if (iconUrl) {
    const image = document.createElement("img");
    image.src = iconUrl;
    image.alt = `${agentName} agent icon`;
    image.loading = "lazy";
    image.addEventListener("error", () => image.remove(), { once: true });
    avatar.append(image);
  }

  return avatar;
}

function renderLineupSnapshot() {
  if (!currentMatchup) return;

  const teams = [
    [currentMatchup.teamA, "analysis-team-a-agents"],
    [currentMatchup.teamB, "analysis-team-b-agents"]
  ];

  for (const [team, elementId] of teams) {
    const list = document.getElementById(elementId);
    list.replaceChildren();
    team.forEach((player) => {
      const agent = player.agent || "Agent";
      const avatar = createAgentAvatar(agent, "snapshot-agent-avatar");
      avatar.title = agent;
      list.append(avatar);
    });
  }

  document.getElementById("analysis-map-name").textContent = currentMatchup.map || "MAP";
}

function addRosterRows(elementId, players) {
  const list = document.getElementById(elementId);
  list.replaceChildren();

  players.forEach((player, index) => {
    const row = document.createElement("article");
    row.className = "report-player";

    const name = document.createElement("strong");
    name.textContent = player.name || player.agent || `Player ${index + 1}`;
    const details = document.createElement("span");
    details.textContent = `${player.rank} · ${player.agent}`;
    row.append(name, details);
    row.prepend(createAgentAvatar(player.agent || "Agent"));

    if (player.playstyleNote) {
      const note = document.createElement("small");
      note.textContent = player.playstyleNote;
      row.append(note);
    }

    list.append(row);
  });
}

function addAnalysisList(elementId, entries) {
  const list = document.getElementById(elementId);
  list.replaceChildren();
  const fallback = elementId === "analysis-factors"
    ? "No additional factor stood out from the details provided."
    : "No specific win condition was returned for this team.";
  const items = entries?.length ? entries : elementId === "analysis-factors" ? [] : [fallback];

  for (const [index, text] of items.entries()) {
    const item = document.createElement("li");
    if (elementId === "analysis-factors") {
      const number = document.createElement("span");
      number.className = "factor-number";
      number.textContent = String(index + 2).padStart(2, "0");
      const copy = document.createElement("span");
      copy.textContent = text;
      item.append(number, copy);
    } else {
      item.textContent = text;
    }
    list.append(item);
  }
}

function showAnalysis(analysis) {
  const winnerText = analysis.predictedWinner === "Even"
    ? "The teams look evenly matched"
    : `${analysis.predictedWinner} has the edge`;
  const winnerSide = analysis.predictedWinner === "Team A"
    ? "team-a"
    : analysis.predictedWinner === "Team B" ? "team-b" : "even";
  const sideBadge = analysis.predictedWinner === "Even"
    ? "EVEN MATCHUP"
    : `${analysis.predictedWinner.toUpperCase()} EDGE`;
  const advantage = analysis.advantage.charAt(0).toUpperCase() + analysis.advantage.slice(1);
  document.getElementById("analysis-verdict").dataset.winner = winnerSide;
  document.getElementById("analysis-winner").textContent = winnerText;
  document.getElementById("analysis-side-badge").textContent = sideBadge;
  document.getElementById("analysis-advantage").textContent = analysis.predictedWinner === "Even" ? "No clear edge" : `${advantage} edge`;
  const meter = document.getElementById("verdict-meter");
  const strength = analysis.predictedWinner === "Even" ? 0 : ({ slight: 1, moderate: 2, strong: 3 }[analysis.advantage] || 1);
  meter.setAttribute("aria-label", analysis.predictedWinner === "Even" ? "No clear edge" : `${analysis.advantage} edge for ${analysis.predictedWinner}`);
  meter.querySelectorAll("i").forEach((segment, index) => {
    segment.classList.toggle("is-active", index < strength);
  });

  const summary = document.getElementById("analysis-summary");
  summary.textContent = analysis.summary;

  renderLineupSnapshot();
  const factors = analysis.keyFactors || [];
  document.getElementById("analysis-biggest-factor").textContent = factors[0]
    || "The lineup details do not point to one clear deciding factor.";
  addAnalysisList("analysis-factors", factors.slice(1));
  addAnalysisList("analysis-team-a", analysis.teamAWinConditions);
  addAnalysisList("analysis-team-b", analysis.teamBWinConditions);
  document.getElementById("analysis-panel").hidden = false;
  document.getElementById("analysis-empty").hidden = true;
}

function startAnalysisTimer() {
  const progress = document.getElementById("analysis-progress");
  const elapsed = document.getElementById("analysis-elapsed");
  const startTime = Date.now();
  progress.hidden = false;

  function updateTime() {
    const seconds = Math.floor((Date.now() - startTime) / 1000);
    elapsed.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }

  window.clearInterval(analysisTimer);
  updateTime();
  analysisTimer = window.setInterval(updateTime, 1000);
}

function stopAnalysisTimer() {
  window.clearInterval(analysisTimer);
  analysisTimer = null;
  document.getElementById("analysis-progress").hidden = true;
}

async function loadMatchup() {
  const message = document.getElementById("page-message");

  if (!matchupId) {
    window.MatchupLab.showMessage(message, "No matchup was selected. Open one from your history.", true);
    return;
  }

  try {
    const result = await window.MatchupLab.apiRequest(`/api/matchups/${encodeURIComponent(matchupId)}`);
    currentMatchup = result.matchup;
    document.title = `${currentMatchup.title} · Matchup Lab`;
    document.getElementById("matchup-title").textContent = currentMatchup.title;
    document.getElementById("matchup-meta").textContent = `${currentMatchup.map} · Saved ${new Date(currentMatchup.createdAt).toLocaleString()}`;
    addRosterRows("report-team-a", currentMatchup.teamA);
    addRosterRows("report-team-b", currentMatchup.teamB);

    loadReportAgentIcons().then(() => {
      if (!currentMatchup) return;
      addRosterRows("report-team-a", currentMatchup.teamA);
      addRosterRows("report-team-b", currentMatchup.teamB);
      if (currentMatchup.analysis) renderLineupSnapshot();
    });

    if (currentMatchup.analysis) {
      showAnalysis(currentMatchup.analysis);
    } else {
      document.getElementById("analysis-empty").hidden = false;
    }
  } catch (error) {
    window.MatchupLab.showMessage(message, error.message, true);
  }
}

document.getElementById("analyze-button").addEventListener("click", async (event) => {
  if (!currentMatchup) return;

  const button = event.currentTarget;
  const message = document.getElementById("page-message");
  button.disabled = true;
  button.textContent = "Thinking…";
  window.MatchupLab.showMessage(message, "Gemini is reviewing the matchup.");
  startAnalysisTimer();

  try {
    const result = await window.MatchupLab.apiRequest(`/api/matchups/${currentMatchup._id}/analyze`, { method: "POST" });
    currentMatchup.analysis = result.analysis;
    stopAnalysisTimer();
    showAnalysis(result.analysis);
    window.MatchupLab.showMessage(message, "Analysis saved.");
  } catch (error) {
    stopAnalysisTimer();
    window.MatchupLab.showMessage(message, error.message, true);
    button.disabled = false;
    button.textContent = "Try analysis again";
  }
});

loadMatchup();
