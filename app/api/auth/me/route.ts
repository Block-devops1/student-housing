import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getAuthenticatedSession } from "@/lib/auth";
import { getMongoClient } from "@/lib/mongodb";

export async function GET(request: NextRequest) {
  try {
    const session = await getAuthenticatedSession(request);
    if (!session) {
      return NextResponse.json(
        { success: false, message: "Authentication required" },
        { status: 401 },
      );
    }

    const client = await getMongoClient();
    const db = client.db(process.env.MONGODB_DB);
    const user = await db.collection("users").findOne(
      { _id: new ObjectId(String(session.userId)), userType: session.userType },
      {
        projection: {
          passwordHash: 0,
          googleId: 0,
        },
      },
    );

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Account not found" },
        { status: 401 },
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        ...user,
        _id: String(user._id),
        role: session.role,
      },
    });
  } catch (error) {
    console.error("Error reading authenticated account:", error);
    return NextResponse.json(
      { success: false, message: "Unable to verify account" },
      { status: 500 },
    );
  }
}
