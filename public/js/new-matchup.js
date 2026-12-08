const maps = [
  "Abyss", "Ascent", "Bind", "Breeze", "Corrode", "Fracture", "Haven",
  "Icebox", "Lotus", "Pearl", "Split", "Summit", "Sunset"
];

const agentRoles = {
  Astra: "Controller", Breach: "Initiator", Brimstone: "Controller", Chamber: "Sentinel",
  Clove: "Controller", Cypher: "Sentinel", Deadlock: "Sentinel", Fade: "Initiator",
  Gekko: "Initiator", Harbor: "Controller", Hush: "Duelist", Iso: "Duelist", Jett: "Duelist",
  "KAY/O": "Initiator", Killjoy: "Sentinel", Miks: "Controller", Neon: "Duelist",
  Omen: "Controller", Phoenix: "Duelist", Raze: "Duelist", Reyna: "Duelist", Sage: "Sentinel",
  Skye: "Initiator", Sova: "Initiator", Tejo: "Initiator", Veto: "Sentinel", Viper: "Controller",
  Vyse: "Sentinel", Waylay: "Duelist", Yoru: "Duelist"
};

const agents = Object.keys(agentRoles).sort((first, second) => first.localeCompare(second));
const roles = ["All roles", "Duelist", "Initiator", "Controller", "Sentinel"];
const tiers = ["Iron", "Bronze", "Silver", "Gold", "Platinum", "Diamond", "Ascendant", "Immortal", "Radiant", "Unranked"];
const divisions = ["1", "2", "3"];
const ranks = tiers.flatMap((tier) => tier === "Radiant" || tier === "Unranked"
  ? [tier]
  : divisions.map((division) => `${tier} ${division}`));
const agentAssets = new Map();
const mapAssets = new Map();
let analysisTimer = null;

function randomItem(items, current = "") {
  const choices = items.filter((item) => item !== current);
  const source = choices.length ? choices : items;
  return source[Math.floor(Math.random() * source.length)];
}

function shuffled(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

function getBalancedRandomAgents() {
  const extraRole = randomItem(["Duelist", "Initiator"]);
  const roleList = shuffled(["Duelist", "Initiator", "Controller", "Sentinel", extraRole]);
  const selectedAgents = [];

  for (const role of roleList) {
    const choices = agents.filter((agent) => agentRoles[agent] === role && !selectedAgents.includes(agent));
    selectedAgents.push(randomItem(choices));
  }

  return selectedAgents;
}

function agentsAlreadyPicked(teamName, exceptCard) {
  return new Set(teamCards(teamName)
    .filter((card) => card !== exceptCard)
    .map((card) => playerValue(card, "agent"))
    .filter(Boolean));
}

function addOptions(select, values, placeholder) {
  const firstOption = document.createElement("option");
  firstOption.value = "";
  firstOption.textContent = placeholder;
  select.append(firstOption);

  for (const value of values) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.append(option);
  }
}

function closePicker(picker) {
  if (!picker) return;
  const panel = picker.querySelector(".agent-popover, .rank-popover");
  const trigger = picker.querySelector(".agent-trigger, .rank-trigger");
  if (panel) panel.hidden = true;
  if (trigger) trigger.setAttribute("aria-expanded", "false");
}

function closeOtherPickers(except) {
  document.querySelectorAll(".agent-choice-wrap, .rank-choice-wrap").forEach((picker) => {
    if (picker !== except) closePicker(picker);
  });
}

function updatePlayerCard(card) {
  const ui = card._playerUi;
  const agent = playerValue(card, "agent");
  const rank = playerValue(card, "rank");
  const customName = playerValue(card, "name");
  const details = agentAssets.get(agent);
  const role = details?.role || agentRoles[agent] || "";

  ui.agentTriggerName.textContent = agent || "Choose agent";
  ui.rankTrigger.textContent = rank || "Choose rank";
  ui.summaryName.textContent = customName || agent || `Player ${card.dataset.player}`;
  ui.summaryMeta.textContent = agent
    ? `${rank || "Choose rank"}${role ? ` · ${role}` : ""}`
    : "Choose an agent and rank";

  if (details?.icon) {
    ui.agentImage.src = details.icon;
    ui.agentImage.hidden = false;
    ui.agentFallback.hidden = true;
    ui.agentFallback.textContent = agent.slice(0, 1);
    ui.summaryImage.src = details.icon;
    ui.summaryImage.hidden = false;
    ui.summaryFallback.hidden = true;
  } else {
    ui.agentImage.removeAttribute("src");
    ui.agentImage.hidden = true;
    ui.agentFallback.hidden = false;
    ui.agentFallback.textContent = agent ? agent.slice(0, 1) : "+";
    ui.summaryImage.removeAttribute("src");
    ui.summaryImage.hidden = true;
    ui.summaryFallback.hidden = false;
    ui.summaryFallback.textContent = agent ? agent.slice(0, 1) : "+";
  }

  ui.agentTrigger.setAttribute("aria-label", agent ? `Selected agent: ${agent}. Change agent` : "Choose an agent");
  ui.rankTrigger.setAttribute("aria-label", rank ? `Selected rank: ${rank}. Change rank` : "Choose a rank");
}

function playerValue(card, field) {
  return card.querySelector(`[data-field="${field}"]`).value.trim();
}

function renderAgentChoices(card) {
  const ui = card._playerUi;
  const roleFilter = ui.agentPanel.dataset.activeRole || "All roles";
  const searchText = ui.agentSearch.value.trim().toLowerCase();
  const filteredAgents = agents.filter((agent) => {
    const role = agentAssets.get(agent)?.role || agentRoles[agent] || "";
    const matchesRole = roleFilter === "All roles" || role === roleFilter;
    return matchesRole && agent.toLowerCase().includes(searchText);
  });

  ui.agentRoleFilters.querySelectorAll("button").forEach((button) => {
    const selected = button.dataset.role === roleFilter;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });

  ui.agentGrid.replaceChildren();
  if (!filteredAgents.length) {
    const empty = document.createElement("p");
    empty.className = "picker-empty";
    empty.textContent = "No agents match that search.";
    ui.agentGrid.append(empty);
    return;
  }

  for (const agent of filteredAgents) {
    const details = agentAssets.get(agent);
    const alreadyOnTeam = agentsAlreadyPicked(card.dataset.team, card).has(agent);
    const button = document.createElement("button");
    button.className = "agent-option";
    button.type = "button";
    button.disabled = alreadyOnTeam;
    if (alreadyOnTeam) button.classList.add("agent-option-unavailable");
    button.setAttribute("aria-pressed", String(playerValue(card, "agent") === agent));

    const icon = document.createElement("span");
    icon.className = "agent-option-icon";
    if (details?.icon) {
      const image = document.createElement("img");
      image.src = details.icon;
      image.alt = "";
      image.onerror = () => image.remove();
      icon.append(image);
    } else {
      icon.textContent = agent.slice(0, 1);
    }

    const copy = document.createElement("span");
    copy.className = "agent-option-copy";
    const name = document.createElement("strong");
    name.textContent = agent;
    const role = document.createElement("small");
    role.textContent = alreadyOnTeam
      ? `${details?.role || agentRoles[agent]} · Already on this team`
      : details?.role || agentRoles[agent];
    copy.append(name, role);
    button.append(icon, copy);
    button.addEventListener("click", () => {
      if (agentsAlreadyPicked(card.dataset.team, card).has(agent)) return;
      card.querySelector('[data-field="agent"]').value = agent;
      closePicker(ui.agentPicker);
      updatePlayerCard(card);
      updateTeamProgress(card.dataset.team);
    });
    ui.agentGrid.append(button);
  }
}

function setAgentPanelOpen(card, open) {
  const ui = card._playerUi;
  closeOtherPickers(open ? ui.agentPicker : null);
  ui.agentPanel.hidden = !open;
  ui.agentTrigger.setAttribute("aria-expanded", String(open));
  if (open) {
    renderAgentChoices(card);
    ui.agentSearch.focus();
  }
}

function setRank(card, rank) {
  card.querySelector('[data-field="rank"]').value = rank;
  closePicker(card._playerUi.rankPicker);
  updatePlayerCard(card);
  updateTeamProgress(card.dataset.team);
}

function createPlayerCard(teamName, playerNumber, container) {
  const card = document.createElement("details");
  card.className = "player-card";
  card.dataset.team = teamName;
  card.dataset.player = String(playerNumber);
  card.open = playerNumber === 1;

  const summary = document.createElement("summary");
  summary.className = "player-card-summary";
  const number = document.createElement("span");
  number.className = "player-number";
  number.textContent = String(playerNumber).padStart(2, "0");

  const summaryIcon = document.createElement("span");
  summaryIcon.className = "player-summary-icon";
  const summaryImage = document.createElement("img");
  summaryImage.alt = "";
  summaryImage.hidden = true;
  const summaryFallback = document.createElement("span");
  summaryFallback.textContent = "+";
  summaryIcon.append(summaryImage, summaryFallback);

  const summaryCopy = document.createElement("span");
  summaryCopy.className = "player-summary-copy";
  const summaryName = document.createElement("strong");
  summaryName.textContent = `Player ${playerNumber}`;
  const summaryMeta = document.createElement("small");
  summaryMeta.textContent = "Choose an agent and rank";
  summaryCopy.append(summaryName, summaryMeta);

  const summaryChevron = document.createElement("span");
  summaryChevron.className = "player-card-chevron";
  summaryChevron.setAttribute("aria-hidden", "true");
  summaryChevron.textContent = "⌄";
  summary.append(number, summaryIcon, summaryCopy, summaryChevron);

  const fields = document.createElement("div");
  fields.className = "player-card-fields";

  const agentLabel = document.createElement("div");
  agentLabel.className = "builder-field agent-field";
  const agentTitle = document.createElement("span");
  agentTitle.textContent = "Agent";
  const agentControl = document.createElement("div");
  agentControl.className = "picker-control-row";
  const agentPicker = document.createElement("div");
  agentPicker.className = "agent-choice-wrap";
  const agentValue = document.createElement("input");
  agentValue.type = "hidden";
  agentValue.name = `${teamName}-${playerNumber}-agent`;
  agentValue.dataset.field = "agent";
  const agentTrigger = document.createElement("button");
  agentTrigger.type = "button";
  agentTrigger.className = "agent-trigger";
  agentTrigger.setAttribute("aria-haspopup", "dialog");
  agentTrigger.setAttribute("aria-expanded", "false");
  const agentIcon = document.createElement("span");
  agentIcon.className = "agent-icon-frame";
  const agentImage = document.createElement("img");
  agentImage.alt = "";
  agentImage.hidden = true;
  const agentFallback = document.createElement("span");
  agentFallback.className = "agent-icon-fallback";
  agentFallback.textContent = "+";
  agentIcon.append(agentImage, agentFallback);
  const agentTriggerName = document.createElement("span");
  agentTriggerName.className = "picker-trigger-name";
  agentTriggerName.textContent = "Choose agent";
  const agentChevron = document.createElement("span");
  agentChevron.className = "picker-chevron";
  agentChevron.setAttribute("aria-hidden", "true");
  agentChevron.textContent = "⌄";
  agentTrigger.append(agentIcon, agentTriggerName, agentChevron);

  const agentPanel = document.createElement("div");
  agentPanel.className = "agent-popover";
  agentPanel.setAttribute("role", "dialog");
  agentPanel.setAttribute("aria-label", `Choose an agent for ${teamName}, player ${playerNumber}`);
  agentPanel.hidden = true;
  const search = document.createElement("input");
  search.type = "search";
  search.className = "agent-search";
  search.placeholder = "Search agents";
  search.setAttribute("aria-label", `Search agents for ${teamName}, player ${playerNumber}`);
  const roleFilters = document.createElement("div");
  roleFilters.className = "agent-role-filters";
  for (const role of roles) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = role;
    button.dataset.role = role;
    button.className = role === "All roles" ? "is-selected" : "";
    button.setAttribute("aria-pressed", String(role === "All roles"));
    button.addEventListener("click", () => {
      agentPanel.dataset.activeRole = role;
      renderAgentChoices(card);
    });
    roleFilters.append(button);
  }
  const agentGrid = document.createElement("div");
  agentGrid.className = "agent-options-grid";
  agentPanel.append(search, roleFilters, agentGrid);
  search.addEventListener("input", () => renderAgentChoices(card));
  agentTrigger.addEventListener("click", () => setAgentPanelOpen(card, agentPanel.hidden));
  agentPicker.append(agentValue, agentTrigger, agentPanel);
  const randomAgentButton = document.createElement("button");
  randomAgentButton.type = "button";
  randomAgentButton.className = "picker-random-button";
  randomAgentButton.dataset.randomize = "agent";
  randomAgentButton.title = "Randomize agent";
  randomAgentButton.setAttribute("aria-label", `Randomize agent for ${teamName}, player ${playerNumber}`);
  randomAgentButton.textContent = "⤨";
  agentControl.append(agentPicker, randomAgentButton);
  agentLabel.append(agentTitle, agentControl);

  const rankLabel = document.createElement("div");
  rankLabel.className = "builder-field rank-field";
  const rankTitle = document.createElement("span");
  rankTitle.textContent = "Rank";
  const rankControl = document.createElement("div");
  rankControl.className = "picker-control-row";
  const rankPicker = document.createElement("div");
  rankPicker.className = "rank-choice-wrap";
  const rankValue = document.createElement("input");
  rankValue.type = "hidden";
  rankValue.name = `${teamName}-${playerNumber}-rank`;
  rankValue.dataset.field = "rank";
  const rankTrigger = document.createElement("button");
  rankTrigger.type = "button";
  rankTrigger.className = "rank-trigger";
  rankTrigger.textContent = "Choose rank";
  rankTrigger.setAttribute("aria-haspopup", "dialog");
  rankTrigger.setAttribute("aria-expanded", "false");

  const rankPanel = document.createElement("div");
  rankPanel.className = "rank-popover";
  rankPanel.setAttribute("role", "dialog");
  rankPanel.setAttribute("aria-label", `Choose a rank for ${teamName}, player ${playerNumber}`);
  rankPanel.hidden = true;
  const rankPanelTitle = document.createElement("strong");
  rankPanelTitle.className = "rank-popover-title";
  rankPanelTitle.textContent = "Choose a tier";
  const tierGrid = document.createElement("div");
  tierGrid.className = "rank-tier-grid";
  const divisionPanel = document.createElement("div");
  divisionPanel.className = "rank-division-panel";
  divisionPanel.hidden = true;
  const divisionTitle = document.createElement("strong");
  divisionTitle.className = "rank-division-title";
  const divisionGrid = document.createElement("div");
  divisionGrid.className = "rank-division-grid";
  divisionPanel.append(divisionTitle, divisionGrid);

  for (const tier of tiers) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "rank-tier-option";
    button.dataset.tier = tier;
    const tierMark = document.createElement("span");
    tierMark.className = "rank-tier-mark";
    tierMark.textContent = tier.slice(0, 1);
    const tierName = document.createElement("span");
    tierName.textContent = tier;
    button.append(tierMark, tierName);
    button.addEventListener("click", () => {
      if (tier === "Radiant" || tier === "Unranked") {
        setRank(card, tier);
        return;
      }
      rankPanel.dataset.activeTier = tier;
      rankPanelTitle.textContent = `${tier} selected`;
      divisionTitle.textContent = `Choose a ${tier} division`;
      divisionGrid.replaceChildren();
      for (const division of divisions) {
        const divisionButton = document.createElement("button");
        divisionButton.type = "button";
        divisionButton.textContent = division;
        divisionButton.setAttribute("aria-label", `${tier} ${division}`);
        divisionButton.addEventListener("click", () => setRank(card, `${tier} ${division}`));
        divisionGrid.append(divisionButton);
      }
      divisionPanel.hidden = false;
      tierGrid.querySelectorAll("button").forEach((tierButton) => {
        tierButton.classList.toggle("is-selected", tierButton.dataset.tier === tier);
      });
    });
    tierGrid.append(button);
  }
  rankPanel.append(rankPanelTitle, tierGrid, divisionPanel);
  rankTrigger.addEventListener("click", () => {
    const open = rankPanel.hidden;
    closeOtherPickers(open ? rankPicker : null);
    rankPanel.hidden = !open;
    rankTrigger.setAttribute("aria-expanded", String(open));
    if (open) {
      const selectedTier = rankValue.value.split(" ")[0];
      const selectedTierButton = tierGrid.querySelector(`[data-tier="${selectedTier}"]`);
      if (selectedTierButton && selectedTier !== "Radiant" && selectedTier !== "Unranked") {
        selectedTierButton.click();
      }
    }
  });
  rankPicker.append(rankValue, rankTrigger, rankPanel);
  const randomRankButton = document.createElement("button");
  randomRankButton.type = "button";
  randomRankButton.className = "picker-random-button";
  randomRankButton.dataset.randomize = "rank";
  randomRankButton.title = "Randomize rank";
  randomRankButton.setAttribute("aria-label", `Randomize rank for ${teamName}, player ${playerNumber}`);
  randomRankButton.textContent = "⤨";
  rankControl.append(rankPicker, randomRankButton);
  rankLabel.append(rankTitle, rankControl);

  const nameLabel = document.createElement("label");
  nameLabel.className = "builder-field player-name-field";
  nameLabel.append("Player name ");
  const optionalHint = document.createElement("span");
  optionalHint.className = "label-hint";
  optionalHint.textContent = "optional";
  nameLabel.append(optionalHint);
  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.name = `${teamName}-${playerNumber}-name`;
  nameInput.dataset.field = "name";
  nameInput.maxLength = 40;
  nameInput.placeholder = "Leave blank to use the agent name";
  nameInput.setAttribute("aria-label", `${teamName}, player ${playerNumber}, optional name`);
  nameLabel.append(nameInput);

  const noteDetails = document.createElement("details");
  noteDetails.className = "player-note-details";
  const noteSummary = document.createElement("summary");
  noteSummary.textContent = "+ Add a playstyle note";
  const noteLabel = document.createElement("label");
  noteLabel.className = "builder-field";
  noteLabel.textContent = "Optional note for the analysis";
  const noteInput = document.createElement("input");
  noteInput.type = "text";
  noteInput.name = `${teamName}-${playerNumber}-playstyleNote`;
  noteInput.dataset.field = "playstyleNote";
  noteInput.maxLength = 180;
  noteInput.placeholder = "For example: likes to take early space";
  noteLabel.append(noteInput);
  noteDetails.append(noteSummary, noteLabel);

  fields.append(agentLabel, rankLabel, nameLabel, noteDetails);
  card.append(summary, fields);
  card._playerUi = {
    agentPicker, agentPanel, agentRoleFilters: roleFilters, agentSearch: search,
    agentGrid, agentTrigger, agentTriggerName, agentImage, agentFallback,
    rankPicker, rankPanel, rankTrigger, summaryImage, summaryFallback, summaryName, summaryMeta
  };
  card.addEventListener("input", () => updatePlayerCard(card));
  card.addEventListener("change", () => {
    updatePlayerCard(card);
    updateTeamProgress(teamName);
  });
  card.addEventListener("toggle", () => {
    card.classList.toggle("is-open", card.open);
    if (!card.open && card._playerUi) {
      closePicker(card._playerUi.agentPicker);
      closePicker(card._playerUi.rankPicker);
    }
  });
  card.classList.toggle("is-open", card.open);
  container.append(card);
  updatePlayerCard(card);
}

function teamCards(teamName) {
  return [...document.querySelectorAll(`.player-card[data-team="${teamName}"]`)];
}

function updateTeamProgress(teamName) {
  const cards = teamCards(teamName);
  const readyCards = cards.filter((card) => playerValue(card, "agent") && playerValue(card, "rank"));
  const countId = teamName === "teamA" ? "team-a-count" : "team-b-count";
  const noteId = teamName === "teamA" ? "team-a-note" : "team-b-note";
  const count = document.getElementById(countId);
  const note = document.getElementById(noteId);
  count.textContent = `${readyCards.length} / 5 ready`;
  count.classList.toggle("is-complete", readyCards.length === 5);

  if (readyCards.length === 0) {
    note.textContent = "Pick agents and ranks to fill this side.";
  } else if (readyCards.length === 5) {
    note.textContent = "Full lineup. Looking good.";
  } else {
    note.textContent = `${5 - readyCards.length} more ${5 - readyCards.length === 1 ? "player" : "players"} to complete this side.`;
  }
}

function updateMapPreview() {
  const mapName = document.getElementById("map-input").value;
  const preview = document.getElementById("map-preview");
  const image = document.getElementById("map-art");
  const name = document.getElementById("map-preview-name");
  const caption = document.getElementById("map-preview-caption");
  const mapInfo = mapAssets.get(mapName);

  name.textContent = mapName || "Choose your battleground";
  caption.textContent = mapName ? "Map locked in. Now build the teams." : "A map makes the matchup yours.";
  preview.classList.toggle("has-map", Boolean(mapName));

  if (mapInfo?.image) {
    image.src = mapInfo.image;
    image.hidden = false;
    image.onerror = () => {
      image.hidden = true;
      preview.classList.remove("has-art");
    };
    preview.classList.add("has-art");
  } else {
    image.removeAttribute("src");
    image.hidden = true;
    preview.classList.remove("has-art");
  }
}

async function loadValorantArtwork() {
  const results = await Promise.allSettled([
    fetch("https://valorant-api.com/v1/agents?isPlayableCharacter=true"),
    fetch("https://valorant-api.com/v1/maps")
  ]);

  const agentResult = results[0];
  const mapResult = results[1];

  if (agentResult.status === "fulfilled" && agentResult.value.ok) {
    try {
      const agentPayload = await agentResult.value.json();
      for (const agent of agentPayload.data || []) {
        agentAssets.set(agent.displayName, { icon: agent.displayIcon, role: agent.role?.displayName || "" });
      }
      document.querySelectorAll(".player-card").forEach(updatePlayerCard);
    } catch {
      // Names and role filters remain available if the art catalog is unavailable.
    }
  }

  if (mapResult.status === "fulfilled" && mapResult.value.ok) {
    try {
      const mapPayload = await mapResult.value.json();
      for (const map of mapPayload.data || []) {
        mapAssets.set(map.displayName, { image: map.splash || map.listViewIcon || "" });
      }
      updateMapPreview();
    } catch {
      // The selected map name still displays without map artwork.
    }
  }
}

function readTeam(teamName) {
  return teamCards(teamName).map((card) => {
    const agent = playerValue(card, "agent");
    return {
      name: playerValue(card, "name") || agent || `Player ${card.dataset.player}`,
      rank: playerValue(card, "rank"),
      agent,
      playstyleNote: playerValue(card, "playstyleNote")
    };
  });
}

function setMap(map) {
  document.getElementById("map-input").value = map;
  updateMapPreview();
}

function fillSampleMatchup() {
  document.querySelector('[name="title"]').value = "Friday night showdown";
  setMap("Ascent");

  const sampleTeams = {
    teamA: [
      ["Alex", "Platinum 2", "Jett", "Takes early space"],
      ["Jordan", "Gold 3", "Sova", "Shares information"],
      ["Sam", "Platinum 1", "Omen", "Flexible smokes"],
      ["Taylor", "Gold 2", "Killjoy", "Holds a site"],
      ["Casey", "Gold 1", "Sage", "Supports the group"]
    ],
    teamB: [
      ["Morgan", "Platinum 1", "Raze", "Likes fast entries"],
      ["Jamie", "Gold 2", "Cypher", "Watches flanks"],
      ["Drew", "Gold 1", "Brimstone", "Coordinates executes"],
      ["Riley", "Platinum 2", "Skye", "Plays with the team"],
      ["Avery", "Gold 3", "Omen", "Can switch roles"]
    ]
  };

  for (const [teamName, players] of Object.entries(sampleTeams)) {
    players.forEach((player, index) => {
      const card = teamCards(teamName)[index];
      card.querySelector('[data-field="name"]').value = player[0];
      card.querySelector('[data-field="rank"]').value = player[1];
      card.querySelector('[data-field="agent"]').value = player[2];
      card.querySelector('[data-field="playstyleNote"]').value = player[3];
      card.open = index === 0;
      card.classList.toggle("is-open", card.open);
      updatePlayerCard(card);
    });
    updateTeamProgress(teamName);
  }

  window.MatchupLab.showMessage(document.getElementById("submit-message"), "Sample lineup loaded. Swap anything you like.");
}

function randomizeTeam(teamName) {
  const shuffledAgents = getBalancedRandomAgents();
  teamCards(teamName).forEach((card, index) => {
    card.querySelector('[data-field="agent"]').value = shuffledAgents[index];
    card.querySelector('[data-field="rank"]').value = randomItem(ranks);
    card.open = index === 0;
    card.classList.toggle("is-open", card.open);
    updatePlayerCard(card);
  });
  updateTeamProgress(teamName);
  const label = teamName === "teamA" ? "Team A" : "Team B";
  window.MatchupLab.showMessage(document.getElementById("submit-message"), `${label} randomized with one agent from every role and an extra Duelist or Initiator. Existing names and notes were kept.`);
}

function randomizePlayerField(card, field) {
  if (field === "agent") {
    const alreadyPicked = agentsAlreadyPicked(card.dataset.team, card);
    const choices = agents.filter((agent) => !alreadyPicked.has(agent) && agent !== playerValue(card, "agent"));
    card.querySelector('[data-field="agent"]').value = randomItem(choices.length ? choices : agents.filter((agent) => !alreadyPicked.has(agent)));
  } else {
    card.querySelector('[data-field="rank"]').value = randomItem(ranks, playerValue(card, "rank"));
  }
  updatePlayerCard(card);
  updateTeamProgress(card.dataset.team);
}

function findFirstIncompletePlayer() {
  for (const teamName of ["teamA", "teamB"]) {
    for (const card of teamCards(teamName)) {
      if (!playerValue(card, "agent") || !playerValue(card, "rank")) {
        card.open = true;
        card.classList.add("is-open");
        const missingField = !playerValue(card, "agent") ? "agent" : "rank";
        card.scrollIntoView({ behavior: "smooth", block: "center" });
        const trigger = card._playerUi[missingField === "agent" ? "agentTrigger" : "rankTrigger"];
        trigger.focus({ preventScroll: true });
        if (missingField === "agent") setAgentPanelOpen(card, true);
        else trigger.click();
        const teamLabel = teamName === "teamA" ? "Team A" : "Team B";
        window.MatchupLab.showMessage(
          document.getElementById("submit-message"),
          `Finish ${teamLabel}, Player ${card.dataset.player}: choose a ${missingField}.`,
          true
        );
        return true;
      }
    }
  }
  return false;
}

function startAnalysisTimer(progress, title, detail) {
  window.clearInterval(analysisTimer);
  const startTime = Date.now();
  const titleElement = document.getElementById("analysis-progress-title");
  const detailElement = document.getElementById("analysis-progress-detail");
  const elapsedElement = document.getElementById("analysis-elapsed");
  progress.hidden = false;

  function updateTime() {
    const totalSeconds = Math.floor((Date.now() - startTime) / 1000);
    elapsedElement.textContent = `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
  }

  titleElement.textContent = title;
  detailElement.textContent = detail;
  updateTime();
  analysisTimer = window.setInterval(updateTime, 1000);
}

function updateAnalysisStage(title, detail) {
  document.getElementById("analysis-progress-title").textContent = title;
  document.getElementById("analysis-progress-detail").textContent = detail;
}

function stopAnalysisTimer() {
  window.clearInterval(analysisTimer);
  analysisTimer = null;
  document.getElementById("analysis-progress").hidden = true;
}

const mapSelect = document.getElementById("map-input");
addOptions(mapSelect, maps, "Pick a map");

for (let playerNumber = 1; playerNumber <= 5; playerNumber += 1) {
  createPlayerCard("teamA", playerNumber, document.getElementById("team-a-players"));
  createPlayerCard("teamB", playerNumber, document.getElementById("team-b-players"));
}

updateTeamProgress("teamA");
updateTeamProgress("teamB");
updateMapPreview();
loadValorantArtwork();

document.addEventListener("click", (event) => {
  if (!event.target.closest(".agent-choice-wrap")) {
    document.querySelectorAll(".agent-choice-wrap").forEach((picker) => closePicker(picker));
  }
  if (!event.target.closest(".rank-choice-wrap")) {
    document.querySelectorAll(".rank-choice-wrap").forEach((picker) => closePicker(picker));
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    document.querySelectorAll(".agent-choice-wrap, .rank-choice-wrap").forEach(closePicker);
  }
});

mapSelect.addEventListener("change", updateMapPreview);
document.getElementById("randomize-map").addEventListener("click", () => {
  const map = randomItem(maps, mapSelect.value);
  setMap(map);
  window.MatchupLab.showMessage(document.getElementById("submit-message"), `${map} selected at random.`);
});

document.querySelectorAll("[data-randomize-team]").forEach((button) => {
  button.addEventListener("click", () => randomizeTeam(button.dataset.randomizeTeam));
});

document.querySelectorAll(".player-form-list").forEach((list) => {
  list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-randomize]");
    if (button) randomizePlayerField(button.closest(".player-card"), button.dataset.randomize);
  });
});

document.getElementById("sample-button").addEventListener("click", fillSampleMatchup);

document.getElementById("matchup-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (findFirstIncompletePlayer()) return;

  const form = event.currentTarget;
  const submitButton = document.getElementById("submit-matchup-button");
  const submitText = submitButton.firstChild;
  const message = document.getElementById("submit-message");
  const savedLink = document.getElementById("saved-matchup-link");
  submitButton.disabled = true;
  submitText.textContent = "Saving… ";
  savedLink.hidden = true;
  startAnalysisTimer(
    document.getElementById("analysis-progress"),
    "Saving your lineup…",
    "Usually just a few seconds. Some responses take longer; the timer shows elapsed time."
  );
  window.MatchupLab.showMessage(message, "Saving matchup.");

  const map = mapSelect.value;
  const title = form.elements.title.value.trim() || `${map} matchup`;
  const matchup = { title, map, teamA: readTeam("teamA"), teamB: readTeam("teamB") };
  let savedMatchup;

  try {
    const result = await window.MatchupLab.apiRequest("/api/matchups", {
      method: "POST",
      body: JSON.stringify(matchup)
    });
    savedMatchup = result.matchup;
  } catch (error) {
    stopAnalysisTimer();
    window.MatchupLab.showMessage(message, error.message, true);
    submitButton.disabled = false;
    submitText.textContent = "Analyze matchup ";
    return;
  }

  try {
    submitText.textContent = "Thinking… ";
    updateAnalysisStage("Gemini is reading the matchup…", "Usually a few seconds. The app retries once if Gemini is slow or temporarily busy. Keep this page open.");
    window.MatchupLab.showMessage(message, "Your lineup is saved. Gemini is reviewing the matchup.");
    await window.MatchupLab.apiRequest(`/api/matchups/${savedMatchup._id}/analyze`, { method: "POST" });
    updateAnalysisStage("Analysis ready", "Opening the breakdown now.");
    window.location.assign(`/matchup.html?id=${encodeURIComponent(savedMatchup._id)}`);
  } catch (error) {
    stopAnalysisTimer();
    window.MatchupLab.showMessage(message, `Your matchup was saved, but the analysis could not be generated: ${error.message}`, true);
    savedLink.href = `/matchup.html?id=${encodeURIComponent(savedMatchup._id)}`;
    savedLink.hidden = false;
    submitButton.disabled = false;
    submitText.textContent = "Analyze matchup ";
  }
});
