import { ObjectId } from "mongodb";
import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getMongoClient } from "@/lib/mongodb";

export async function GET(request: NextRequest) {
  try {
    const session = await requireRole(request, "buyer");
    if (!session) {
      return NextResponse.json(
        { success: false, message: "Buyer authentication required." },
        { status: 401 },
      );
    }

    const client = await getMongoClient();
    const db = client.db(process.env.MONGODB_DB);
    const user = await db.collection("users").findOne(
      {
        _id: new ObjectId(String(session.userId)),
        userType: "student",
      },
      {
        projection: {
          _id: 1,
          name: 1,
          email: 1,
          phone: 1,
          university: 1,
          preferences: 1,
        },
      },
    );

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Buyer profile not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      data: { ...user, _id: String(user._id) },
    });
  } catch (error) {
    console.error("Error fetching buyer profile:", error);
    return NextResponse.json(
      { success: false, message: "Unable to load buyer profile." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireRole(request, "buyer");
    if (!session) {
      return NextResponse.json(
        { success: false, message: "Buyer authentication required." },
        { status: 401 },
      );
    }

    const body = await request.json();
    const { name, phone, university, preferences } = body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      (phone !== undefined && typeof phone !== "string") ||
      (university !== undefined && typeof university !== "string") ||
      !preferences ||
      typeof preferences !== "object" ||
      Array.isArray(preferences) ||
      !Number.isFinite(Number(preferences.maxPrice)) ||
      Number(preferences.maxPrice) < 0 ||
      !Number.isInteger(Number(preferences.minBedrooms)) ||
      Number(preferences.minBedrooms) < 0 ||
      !Array.isArray(preferences.preferredAmenities) ||
      !preferences.preferredAmenities.every(
        (amenity: unknown) => typeof amenity === "string",
      ) ||
      (preferences.preferredLocation !== undefined &&
        typeof preferences.preferredLocation !== "string")
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid profile details." },
        { status: 400 },
      );
    }

    const client = await getMongoClient();
    const db = client.db(process.env.MONGODB_DB);
    const result = await db.collection("users").updateOne(
      {
        _id: new ObjectId(String(session.userId)),
        userType: "student",
      },
      {
        $set: {
          name: name.trim(),
          phone: phone?.trim() || "",
          university: university?.trim() || "",
          preferences: {
            maxPrice: Number(preferences.maxPrice),
            minBedrooms: Number(preferences.minBedrooms),
            preferredAmenities: preferences.preferredAmenities,
            preferredLocation:
              preferences.preferredLocation?.trim() || "",
          },
          updatedAt: new Date(),
        },
      },
    );

    if (result.matchedCount === 0) {
      return NextResponse.json(
        { success: false, message: "Buyer profile not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      message: "Buyer profile saved successfully.",
    });
  } catch (error) {
    console.error("Error saving buyer profile:", error);
    return NextResponse.json(
      { success: false, message: "Unable to save buyer profile." },
      { status: 500 },
    );
  }
}
