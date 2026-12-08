async function loadDashboard() {
  const message = document.getElementById("dashboard-message");
  const list = document.getElementById("recent-matchups");

  try {
    const result = await window.MatchupLab.apiRequest("/api/matchups");
    const matchups = result.matchups;
    document.getElementById("matchup-count").textContent = matchups.length;
    document.getElementById("recent-map").textContent = matchups[0]?.map || "—";
    message.textContent = matchups.length ? "" : "No saved matchups yet. Create one to get started.";

    for (const matchup of matchups.slice(0, 3)) {
      list.append(createMatchupLink(matchup));
    }
  } catch (error) {
    message.textContent = error.message;
  }
}

function createMatchupLink(matchup) {
  const link = document.createElement("a");
  link.className = "matchup-list-item";
  link.href = `/matchup.html?id=${encodeURIComponent(matchup._id)}`;

  const info = document.createElement("span");
  info.className = "list-main";
  const title = document.createElement("strong");
  title.textContent = matchup.title;
  const meta = document.createElement("small");
  meta.textContent = `${matchup.map} · ${new Date(matchup.createdAt).toLocaleDateString()}`;
  info.append(title, meta);

  const result = document.createElement("span");
  result.className = "list-result";
  result.textContent = matchup.analysis
    ? `${matchup.analysis.predictedWinner} · ${matchup.analysis.advantage} edge`
    : "Analysis pending";

  link.append(info, result);
  return link;
}

loadDashboard();
