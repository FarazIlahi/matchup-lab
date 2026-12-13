require("dotenv").config();

const bcrypt = require("bcryptjs");
const { connectToDatabase, getCollection, closeDatabaseConnection } = require("./db");

async function ensureDemoAccount() {
  const passwordHash = await bcrypt.hash("test", 12);
  await getCollection("users").updateOne(
    { username: "test" },
    {
      $set: { passwordHash },
      $setOnInsert: {
        username: "test",
        email: "test@example.com",
        createdAt: new Date()
      }
    },
    { upsert: true }
  );
}

async function runSeedCommand() {
  const connectionString = process.env.MONGODB_URI;
  const databaseName = process.env.MONGODB_DB || "matchupLab";

  if (!connectionString) {
    throw new Error("Add MONGODB_URI to .env before creating the demo account.");
  }

  await connectToDatabase(connectionString, databaseName);
  await ensureDemoAccount();
  console.log("Demo account is ready.");
}

if (require.main === module) {
  runSeedCommand()
    .catch((error) => {
      console.error("Could not seed the demo account:", error.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      await closeDatabaseConnection();
    });
}

module.exports = { ensureDemoAccount };
