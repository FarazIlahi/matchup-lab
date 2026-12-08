const { MongoClient } = require("mongodb");

let database;
let client;

async function connectToDatabase(connectionString, databaseName) {
  client = new MongoClient(connectionString);
  await client.connect();
  database = client.db(databaseName);

  await database.collection("users").createIndex({ email: 1 }, { unique: true });
  await database.collection("users").createIndex({ username: 1 }, { unique: true });

  return database;
}

function getCollection(collectionName) {
  if (!database) {
    throw new Error("Database is not connected. Check MONGODB_URI.");
  }

  return database.collection(collectionName);
}

function isDatabaseConnected() {
  return Boolean(database);
}

async function closeDatabaseConnection() {
  if (client) {
    await client.close();
    client = null;
    database = null;
  }
}

module.exports = { connectToDatabase, getCollection, isDatabaseConnected, closeDatabaseConnection };
