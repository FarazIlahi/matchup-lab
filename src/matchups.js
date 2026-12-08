const express = require("express");
const { ObjectId } = require("mongodb");
const { getCollection, isDatabaseConnected } = require("./db");
const { createGeminiAnalysis } = require("./gemini");

function requireLogin(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ error: "Sign in to continue." });
  }

  return next();
}

function cleanTeam(team) {
  if (!Array.isArray(team) || team.length !== 5) {
    return null;
  }

  const cleanedPlayers = team.map((player, index) => {
    const agent = String(player.agent || "").trim();
    return {
      name: String(player.name || "").trim() || agent || `Player ${index + 1}`,
      rank: String(player.rank || "").trim(),
      agent,
      playstyleNote: String(player.playstyleNote || "").trim().slice(0, 180)
    };
  });

  if (cleanedPlayers.some((player) => !player.rank || !player.agent)) {
    return null;
  }

  return cleanedPlayers;
}

function createMatchupRouter() {
  const router = express.Router();

  router.use(requireLogin);

  router.get("/", async (req, res) => {
    if (!isDatabaseConnected()) {
      return res.status(503).json({ error: "Database is not set up yet." });
    }

    try {
      const matchups = await getCollection("matchups")
        .find({ userId: new ObjectId(req.session.user.id) })
        .sort({ createdAt: -1 })
        .toArray();

      return res.json({ matchups });
    } catch (error) {
      console.error("Could not load matchups:", error.message);
      return res.status(500).json({ error: "Could not load saved matchups." });
    }
  });

  router.delete("/:id", async (req, res) => {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: "That matchup ID is not valid." });
    }

    if (!isDatabaseConnected()) {
      return res.status(503).json({ error: "Database is not set up yet." });
    }

    try {
      const result = await getCollection("matchups").deleteOne({
        _id: new ObjectId(req.params.id),
        userId: new ObjectId(req.session.user.id)
      });

      if (result.deletedCount === 0) {
        return res.status(404).json({ error: "Matchup not found." });
      }

      return res.json({ message: "Matchup deleted." });
    } catch (error) {
      console.error("Could not delete matchup:", error.message);
      return res.status(500).json({ error: "Could not delete the matchup." });
    }
  });

  router.post("/", async (req, res) => {
    if (!isDatabaseConnected()) {
      return res.status(503).json({ error: "Database is not set up yet." });
    }

    const title = String(req.body.title || "").trim().slice(0, 60);
    const map = String(req.body.map || "").trim().slice(0, 40);
    const teamA = cleanTeam(req.body.teamA);
    const teamB = cleanTeam(req.body.teamB);

    if (!map || !teamA || !teamB) {
      return res.status(400).json({
        error: "Enter a map and choose a rank and agent for all five players on each team. Player names are optional."
      });
    }

    const teamAHasDuplicates = new Set(teamA.map((player) => player.agent.toLowerCase())).size !== 5;
    const teamBHasDuplicates = new Set(teamB.map((player) => player.agent.toLowerCase())).size !== 5;
    if (teamAHasDuplicates || teamBHasDuplicates) {
      return res.status(400).json({ error: "Each team must use five different agents. Change any repeated agent and try again." });
    }

    const matchup = {
      userId: new ObjectId(req.session.user.id),
      title: title || `${map} matchup`,
      map,
      teamA,
      teamB,
      analysis: null,
      createdAt: new Date()
    };

    try {
      const result = await getCollection("matchups").insertOne(matchup);
      return res.status(201).json({ matchup: { ...matchup, _id: result.insertedId } });
    } catch (error) {
      console.error("Could not save matchup:", error.message);
      return res.status(500).json({ error: "Could not save the matchup." });
    }
  });

  router.get("/:id", async (req, res) => {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: "That matchup ID is not valid." });
    }

    try {
      const matchup = await getCollection("matchups").findOne({
        _id: new ObjectId(req.params.id),
        userId: new ObjectId(req.session.user.id)
      });

      if (!matchup) {
        return res.status(404).json({ error: "Matchup not found." });
      }

      return res.json({ matchup });
    } catch (error) {
      console.error("Could not load matchup:", error.message);
      return res.status(500).json({ error: "Could not load the matchup." });
    }
  });

  router.post("/:id/analyze", async (req, res) => {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: "That matchup ID is not valid." });
    }

    if (!isDatabaseConnected()) {
      return res.status(503).json({ error: "Database is not set up yet." });
    }

    try {
      const matchups = getCollection("matchups");
      const matchup = await matchups.findOne({
        _id: new ObjectId(req.params.id),
        userId: new ObjectId(req.session.user.id)
      });

      if (!matchup) {
        return res.status(404).json({ error: "Matchup not found." });
      }

      const analysis = await createGeminiAnalysis(matchup);
      await matchups.updateOne(
        { _id: matchup._id, userId: matchup.userId },
        { $set: { analysis, analyzedAt: new Date() } }
      );

      return res.json({ analysis });
    } catch (error) {
      console.error("Analysis error:", error.message);
      const statusCode = error.statusCode || 500;
      return res.status(statusCode).json({ error: error.message || "Could not analyze this matchup." });
    }
  });

  return router;
}

module.exports = createMatchupRouter;
