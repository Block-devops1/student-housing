import { NextRequest, NextResponse } from "next/server";
import { getMongoClient } from "@/lib/mongodb";
import { hashPassword, validatePasswordStrength } from "@/lib/password";
import { createSession } from "@/lib/session";
import { setSessionCookie } from "@/lib/auth";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, email, phone, companyName, password } = body;
    const role =
      body.role ?? (body.userType === "student" ? "buyer" : "seller");
    const userType = role === "seller" ? "landlord" : "student";

    if (
      (body.role !== undefined && !["buyer", "seller"].includes(body.role)) ||
      (body.userType !== undefined &&
        !["student", "landlord"].includes(body.userType)) ||
      (body.userType !== undefined &&
        body.userType !== (role === "seller" ? "landlord" : "student")) ||
      !["buyer", "seller"].includes(role) ||
      typeof name !== "string" ||
      !name.trim() ||
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string"
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid account details" },
        { status: 400 },
      );
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Validate password strength
    const passwordValidation = validatePasswordStrength(password);
    if (!passwordValidation.isValid) {
      return NextResponse.json(
        {
          success: false,
          message: "Password too weak",
          errors: passwordValidation.errors,
        },
        { status: 400 },
      );
    }

    const client = await getMongoClient();
    const db = client.db(process.env.MONGODB_DB);

    // Check if email already exists
    const existingUser = await db
      .collection("users")
      .findOne({
        email: {
          $regex: `^${normalizedEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
          $options: "i",
        },
      });
    if (existingUser) {
      return NextResponse.json(
        { success: false, message: "Email already registered" },
        { status: 400 },
      );
    }

    // Hash password
    const passwordHash = await hashPassword(password);

    // Create user with password hash
    const result = await db.collection("users").insertOne({
      name,
      email: normalizedEmail,
      phone: phone || "",
      companyName: companyName || "",
      userType,
      authMethod: "email",
      passwordHash,
      properties: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Get IP and user agent
    const ipAddress =
      request.headers.get("x-forwarded-for") ||
      request.headers.get("x-real-ip") ||
      "unknown";
    const userAgent = request.headers.get("user-agent") || "unknown";

    // Create session immediately after registration
    const token = await createSession(
      String(result.insertedId),
      normalizedEmail,
      userType,
      ipAddress,
      userAgent,
    );

    const response = NextResponse.json({
      success: true,
      data: {
        _id: result.insertedId,
        name,
        email: normalizedEmail,
        phone,
        companyName,
        userType,
        role,
      },
      message: "Account registered successfully",
    });
    setSessionCookie(response, token);
    return response;
  } catch (error) {
    console.error("Error registering account:", error);
    return NextResponse.json(
      {
        success: false,
        message:
          "Error: " +
          (error instanceof Error ? error.message : "Unknown error"),
      },
      { status: 500 },
    );
  }
}
