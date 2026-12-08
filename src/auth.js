const express = require("express");
const bcrypt = require("bcryptjs");
const { getCollection, isDatabaseConnected } = require("./db");

function createAuthRouter() {
  const router = express.Router();

  router.post("/signup", async (req, res) => {
    if (!isDatabaseConnected()) {
      return res.status(503).json({ error: "Account storage is not set up yet." });
    }

    const username = String(req.body.username || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    if (username.length < 2 || !email.includes("@") || password.length < 8) {
      return res.status(400).json({
        error: "Enter a username, valid email, and password with at least 8 characters."
      });
    }

    try {
      const passwordHash = await bcrypt.hash(password, 12);
      const result = await getCollection("users").insertOne({
        username,
        email,
        passwordHash,
        createdAt: new Date()
      });

      req.session.user = { id: result.insertedId.toString(), username };
      return res.status(201).json({ user: req.session.user });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({ error: "That username or email is already in use." });
      }

      console.error("Signup error:", error.message);
      return res.status(500).json({ error: "Could not create the account." });
    }
  });

  router.post("/login", async (req, res) => {
    if (!isDatabaseConnected()) {
      return res.status(503).json({ error: "Account storage is not set up yet." });
    }

    const identifier = String(req.body.username || req.body.email || "").trim();
    const password = String(req.body.password || "");

    try {
      const user = await getCollection("users").findOne({
        $or: [
          { username: identifier },
          { email: identifier.toLowerCase() }
        ]
      });
      const passwordMatches = user && await bcrypt.compare(password, user.passwordHash);

      if (!passwordMatches) {
        return res.status(401).json({ error: "Email or password is incorrect." });
      }

      req.session.user = { id: user._id.toString(), username: user.username };
      return res.json({ user: req.session.user });
    } catch (error) {
      console.error("Login error:", error.message);
      return res.status(500).json({ error: "Could not sign in." });
    }
  });

  router.post("/logout", (req, res) => {
    req.session.destroy((error) => {
      if (error) {
        return res.status(500).json({ error: "Could not sign out." });
      }

      res.clearCookie("connect.sid");
      return res.json({ message: "Signed out." });
    });
  });

  router.get("/me", (req, res) => {
    if (!req.session.user) {
      return res.status(401).json({ error: "Sign in to continue." });
    }

    return res.json({ user: req.session.user });
  });

  return router;
}

module.exports = createAuthRouter;
