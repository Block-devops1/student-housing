import { NextRequest, NextResponse } from "next/server";
import { getMongoClient } from "@/lib/mongodb";
import { ObjectId } from "mongodb";
import { requireRole } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const session = await requireRole(request, "seller");
    if (!session) {
      return NextResponse.json(
        { success: false, message: "Seller authentication required" },
        { status: 401 },
      );
    }

    const client = await getMongoClient();
    const db = client.db(process.env.MONGODB_DB);

    // First get landlord's properties
    const properties = await db
      .collection("properties")
      .find(
        { landlordId: session.userId },
        { projection: { _id: 1 } },
      )
      .toArray();
    const propertyIds = properties.map((p) => p._id);

    // Then get applications for those properties
    const applications = await db
      .collection("applications")
      .find({ propertyId: { $in: propertyIds } })
      .toArray();

    return NextResponse.json({ success: true, data: applications });
  } catch (error) {
    console.error("Error fetching applications:", error);
    return NextResponse.json(
      {
        success: false,
        message:
          "Error fetching applications: " +
          (error instanceof Error ? error.message : "Unknown error"),
      },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await requireRole(request, "seller");
    if (!session) {
      return NextResponse.json(
        { success: false, message: "Seller authentication required" },
        { status: 401 },
      );
    }

    const body = await request.json();
    const { id, status } = body;

    if (!id || !status || !["approved", "rejected"].includes(status)) {
      return NextResponse.json(
        { success: false, message: "Invalid request" },
        { status: 400 },
      );
    }
    if (!ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid application ID" },
        { status: 400 },
      );
    }

    const client = await getMongoClient();
    const db = client.db(process.env.MONGODB_DB);
    const applicationId = new ObjectId(id);
    const application = await db
      .collection("applications")
      .findOne({ _id: applicationId });

    if (!application) {
      return NextResponse.json(
        { success: false, message: "Application not found" },
        { status: 404 },
      );
    }

    if (!ObjectId.isValid(String(application.propertyId))) {
      return NextResponse.json(
        { success: false, message: "Application property is invalid" },
        { status: 400 },
      );
    }

    const ownsProperty = await db.collection("properties").findOne({
      _id: new ObjectId(String(application.propertyId)),
      landlordId: session.userId,
    });

    if (!ownsProperty) {
      return NextResponse.json(
        { success: false, message: "Application not found" },
        { status: 404 },
      );
    }

    const result = await db
      .collection("applications")
      .updateOne(
        { _id: applicationId },
        { $set: { status, updatedAt: new Date() } },
      );

    if (result.matchedCount === 0) {
      return NextResponse.json(
        { success: false, message: "Application not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error updating application:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 },
    );
  }
}
