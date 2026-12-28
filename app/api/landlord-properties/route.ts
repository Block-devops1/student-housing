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
    const properties = await db
      .collection("properties")
      .find({ landlordId: session.userId })
      .toArray();

    return NextResponse.json({ success: true, data: properties });
  } catch (error) {
    console.error("Error fetching landlord properties:", error);
    return NextResponse.json(
      {
        success: false,
        message:
          "Error fetching properties: " +
          (error instanceof Error ? error.message : "Unknown error"),
      },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireRole(request, "seller");
    if (!session) {
      return NextResponse.json(
        { success: false, message: "Seller authentication required" },
        { status: 401 },
      );
    }

    const body = await request.json();
    const {
      title,
      description,
      address,
      price,
      bedrooms,
      bathrooms,
      amenities,
      availabilityDate,
      isActive,
    } = body;

    // Validate required fields - allow 0 for bedrooms/bathrooms (studio apartments)
    if (
      !title ||
      !description ||
      !address ||
      price === undefined ||
      bedrooms === undefined ||
      bathrooms === undefined
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Missing required fields. Title, description, address, price, bedrooms, and bathrooms are required.",
        },
        { status: 400 },
      );
    }

    // Validate address structure
    if (!address.street || !address.city || !address.state) {
      return NextResponse.json(
        {
          success: false,
          message: "Address must include street, city, and state.",
        },
        { status: 400 },
      );
    }

    // Validate numeric fields
    const numPrice = Number(price);
    const numBedrooms = Number(bedrooms);
    const numBathrooms = Number(bathrooms);

    if (isNaN(numPrice) || numPrice <= 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Price must be a positive number.",
        },
        { status: 400 },
      );
    }

    if (isNaN(numBedrooms) || numBedrooms < 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Bedrooms must be a non-negative number.",
        },
        { status: 400 },
      );
    }

    if (isNaN(numBathrooms) || numBathrooms < 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Bathrooms must be a non-negative number.",
        },
        { status: 400 },
      );
    }

    const client = await getMongoClient();
    const db = client.db(process.env.MONGODB_DB);

    const newProperty = {
      title,
      description,
      address,
      price: numPrice,
      bedrooms: numBedrooms,
      bathrooms: numBathrooms,
      amenities: amenities || [],
      landlordId: session.userId,
      images: [],
      availabilityDate: availabilityDate
        ? new Date(availabilityDate)
        : new Date(),
      isActive: isActive !== false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const result = await db.collection("properties").insertOne(newProperty);

    return NextResponse.json({
      success: true,
      data: { ...newProperty, _id: result.insertedId },
    });
  } catch (error) {
    console.error("Error creating property:", error);
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      {
        success: false,
        message: "Failed to create property: " + errorMessage,
      },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await requireRole(request, "seller");
    if (!session) {
      return NextResponse.json(
        { success: false, message: "Seller authentication required" },
        { status: 401 },
      );
    }

    const body = await request.json();
    const { id } = body;

    if (!id) {
      return NextResponse.json(
        { success: false, message: "Property ID required" },
        { status: 400 },
      );
    }
    if (!ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid property ID" },
        { status: 400 },
      );
    }

    const client = await getMongoClient();
    const db = client.db(process.env.MONGODB_DB);

    const result = await db
      .collection("properties")
      .deleteOne({ _id: new ObjectId(id), landlordId: session.userId });

    if (result.deletedCount === 0) {
      return NextResponse.json(
        { success: false, message: "Property not found" },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting property:", error);
    return NextResponse.json(
      {
        success: false,
        message:
          "Error deleting property: " +
          (error instanceof Error ? error.message : "Unknown error"),
      },
      { status: 500 },
    );
  }
}
