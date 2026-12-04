import dns from "node:dns";
import { MongoClient } from "mongodb";
import { AppError } from "../middlewares/errorHandler.js";

const GLOBAL_CACHE_KEY = "__buskhujoMongoCache";

function ensureSrvDnsResolver(uri) {
  if (typeof uri !== "string" || !uri.startsWith("mongodb+srv://")) return;
  const servers = dns.getServers();
  const onlyLoopback =
    servers.length > 0 && servers.every((s) => s === "127.0.0.1" || s === "::1");
  if (onlyLoopback) {
    dns.setServers(["8.8.8.8", "1.1.1.1"]);
  }
}

function getCache() {
  if (!globalThis[GLOBAL_CACHE_KEY]) {
    globalThis[GLOBAL_CACHE_KEY] = {
      uri: null,
      client: null,
      connectPromise: null,
    };
  }
  return globalThis[GLOBAL_CACHE_KEY];
}

/**
 * Connects to MongoDB using a globally cached MongoClient pool safe for Vercel serverless reuse.
 *
 * @param {string} uri
 * @param {{ dbName?: string, maxPoolSize?: number, serverSelectionTimeoutMS?: number }} [options]
 * @returns {Promise<{ client: import("mongodb").MongoClient, db: import("mongodb").Db }>}
 */
export async function connectToDatabase(uri, options = {}) {
  if (!uri || typeof uri !== "string") {
    throw new AppError("MONGODB_URI is required to connect to MongoDB", {
      statusCode: 500,
      code: "DB_CONFIG_ERROR",
    });
  }

  const cache = getCache();

  if (cache.client && cache.uri !== uri) {
    await closeDatabase();
  }

  if (!cache.connectPromise) {
    ensureSrvDnsResolver(uri);
    const client = new MongoClient(uri, {
      maxPoolSize: options.maxPoolSize ?? 10,
      serverSelectionTimeoutMS: options.serverSelectionTimeoutMS ?? 5000,
    });
    cache.uri = uri;
    cache.connectPromise = client
      .connect()
      .then((connectedClient) => {
        cache.client = connectedClient;
        return connectedClient;
      })
      .catch((err) => {
        cache.uri = null;
        cache.client = null;
        cache.connectPromise = null;
        throw err;
      });
  }

  const client = await cache.connectPromise;
  const db = options.dbName ? client.db(options.dbName) : client.db();
  return { client, db };
}

/**
 * Returns the active cached Db instance or connects using the provided URI.
 *
 * @param {string} [uri]
 * @param {string} [dbName]
 * @returns {Promise<import("mongodb").Db>}
 */
export async function getDb(uri, dbName) {
  const cache = getCache();
  if (cache.client && (!uri || cache.uri === uri)) {
    return dbName ? cache.client.db(dbName) : cache.client.db();
  }
  const { db } = await connectToDatabase(uri, { dbName });
  return db;
}

/**
 * Pings MongoDB without throwing; used by /api/v1/health.
 *
 * @param {string} uri
 * @returns {Promise<boolean>}
 */
export async function pingDatabase(uri) {
  try {
    const { db } = await connectToDatabase(uri);
    await db.command({ ping: 1 });
    return true;
  } catch {
    return false;
  }
}

/**
 * Closes the cached MongoClient cleanly (primarily for tests & CLI scripts).
 */
export async function closeDatabase() {
  const cache = getCache();
  if (cache.client) {
    try {
      await cache.client.close();
    } finally {
      cache.uri = null;
      cache.client = null;
      cache.connectPromise = null;
    }
  } else {
    cache.uri = null;
    cache.connectPromise = null;
  }
}

/**
 * Executes a callback inside a MongoDB multi-document ACID transaction (`majority` read/write).
 * Requires a MongoDB Replica Set (Atlas M0+ or local `--replSet`).
 *
 * @template T
 * @param {import("mongodb").MongoClient} client
 * @param {(session: import("mongodb").ClientSession) => Promise<T>} fn
 * @returns {Promise<T>}
 */
export async function withTransaction(client, fn) {
  const session = client.startSession();
  try {
    let result;
    await session.withTransaction(
      async () => {
        result = await fn(session);
      },
      {
        readConcern: { level: "majority" },
        writeConcern: { w: "majority" },
        readPreference: "primary",
      }
    );
    return result;
  } catch (err) {
    if (
      err?.code === 20 ||
      (typeof err?.message === "string" &&
        err.message.includes("Transaction numbers are only allowed on a replica set"))
    ) {
      throw new AppError("MongoDB Replica Set is required for multi-document transactions", {
        statusCode: 503,
        code: "REPLICA_SET_REQUIRED",
      });
    }
    throw err;
  } finally {
    await session.endSession();
  }
}
