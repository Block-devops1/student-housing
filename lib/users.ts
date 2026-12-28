import { getMongoClient } from "./mongodb";

export async function upsertLandlordProfile(profile: {
  name: string;
  email: string;
  phone?: string;
  companyName?: string;
}) {
  const client = await getMongoClient();
  const db = client.db(process.env.MONGODB_DB);
  const usersCollection = db.collection("users");
  const now = new Date();

  const updateDoc = {
    $set: {
      name: profile.name,
      email: profile.email,
      phone: profile.phone || "",
      companyName: profile.companyName || "",
      userType: "landlord" as const,
      updatedAt: now,
    },
    $setOnInsert: {
      properties: [],
      createdAt: now,
    },
  };

  const result = await usersCollection.updateOne(
    { email: profile.email },
    updateDoc,
    { upsert: true },
  );

  return result;
}
