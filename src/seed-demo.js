require("dotenv").config();

const bcrypt = require("bcryptjs");
const { connectToDatabase, getCollection, closeDatabaseConnection } = require("./db");

async function seedDemoAccount() {
  const connectionString = process.env.MONGODB_URI;
  const databaseName = process.env.MONGODB_DB || "matchupLab";

  if (!connectionString) {
    throw new Error("Add MONGODB_URI to .env before creating the demo account.");
  }

  await connectToDatabase(connectionString, databaseName);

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

  console.log("Demo account is ready: username test, password test.");
}

seedDemoAccount()
  .catch((error) => {
    console.error("Could not seed the demo account:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDatabaseConnection();
  });
