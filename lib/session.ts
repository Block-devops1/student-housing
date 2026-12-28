import { getMongoClient } from "./mongodb";
import { ObjectId } from "mongodb";
import { Session } from "./types";
import crypto from "crypto";

export const SESSION_COOKIE_NAME = "session";
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;
const SESSION_DURATION = SESSION_MAX_AGE_SECONDS * 1000;

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function createSession(
  userId: string,
  email: string,
  userType: "student" | "landlord",
  ipAddress: string,
  userAgent: string,
): Promise<string> {
  try {
    const client = await getMongoClient();
    const db = client.db(process.env.MONGODB_DB);

    const token = crypto.randomBytes(32).toString("hex");
    const session: Session = {
      userId,
      email,
      userType,
      token: hashToken(token),
      ipAddress,
      userAgent,
      expiresAt: new Date(Date.now() + SESSION_DURATION),
      createdAt: new Date(),
    };

    await db.collection<Session>("sessions").insertOne(session);

    return token;
  } catch (error) {
    console.error("Error creating session:", error);
    throw error;
  }
}

export async function verifySession(token: string): Promise<Session | null> {
  const client = await getMongoClient();
  const db = client.db(process.env.MONGODB_DB);
  const session = await db.collection<Session>("sessions").findOne({
    token: hashToken(token),
    expiresAt: { $gt: new Date() },
  });

  if (!session || !ObjectId.isValid(String(session.userId))) return null;

  const user = await db.collection("users").findOne({
    _id: new ObjectId(String(session.userId)),
    userType: session.userType,
  });

  return user ? session : null;
}

export async function deleteSession(token: string): Promise<boolean> {
  const client = await getMongoClient();
  const db = client.db(process.env.MONGODB_DB);
  const result = await db
    .collection<Session>("sessions")
    .deleteOne({ token: hashToken(token) });

  return result.deletedCount > 0;
}

export async function cleanupExpiredSessions(): Promise<number> {
  try {
    const client = await getMongoClient();
    const db = client.db(process.env.MONGODB_DB);

    const result = await db
      .collection("sessions")
      .deleteMany({ expiresAt: { $lt: new Date() } });

    return result.deletedCount || 0;
  } catch (error) {
    console.error("Error cleaning up sessions:", error);
    return 0;
  }
}
