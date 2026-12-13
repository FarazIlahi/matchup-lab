require("dotenv").config();

const express = require("express");
const path = require("path");
const session = require("express-session");
const MongoStore = require("connect-mongo");
const { connectToDatabase } = require("./src/db");
const { ensureDemoAccount } = require("./src/seed-demo");
const createAuthRouter = require("./src/auth");
const createMatchupRouter = require("./src/matchups");

const app = express();
const port = process.env.PORT || 3000;
const mongoUri = process.env.MONGODB_URI;
const databaseName = process.env.MONGODB_DB || "matchupLab";
const isProduction = process.env.NODE_ENV === "production";

if (isProduction && !process.env.SESSION_SECRET) {
  throw new Error("SESSION_SECRET is required when NODE_ENV is production.");
}

if (!process.env.SESSION_SECRET && !isProduction) {
  console.warn("SESSION_SECRET is missing. Add it to .env before deployment.");
}

if (isProduction) {
  app.set("trust proxy", 1);
}

app.use(express.json());

const sessionOptions = {
  secret: process.env.SESSION_SECRET || "local-preview-secret-change-before-deploy",
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    maxAge: 1000 * 60 * 60 * 24 * 7
  }
};

if (mongoUri) {
  sessionOptions.store = MongoStore.create({
    mongoUrl: mongoUri,
    dbName: databaseName,
    collectionName: "sessions"
  });
} else {
  console.warn("MONGODB_URI is missing. Account and save features are unavailable.");
}

app.use(session(sessionOptions));
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/status", (req, res) => {
  res.json({
    app: "Matchup Lab",
    server: "running",
    databaseConfigured: Boolean(mongoUri),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL)
  });
});

app.use("/api/auth", createAuthRouter());
app.use("/api/matchups", createMatchupRouter());

async function startServer() {
  let databaseConnected = false;

  if (mongoUri) {
    try {
      await connectToDatabase(mongoUri, databaseName);
      databaseConnected = true;
      console.log("Connected to MongoDB.");
    } catch (error) {
      console.error("Could not connect to MongoDB:", error.message);
    }
  }

  if (databaseConnected) {
    try {
      await ensureDemoAccount();
      console.log("Demo account is ready.");
    } catch (error) {
      console.error("Could not prepare the demo account:", error.message);
    }
  }

  app.listen(port, "0.0.0.0", () => {
    console.log(`Matchup Lab is running at http://localhost:${port}`);
  });
}

startServer();
