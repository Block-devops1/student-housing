import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getMongoClient } from "@/lib/mongodb";
import { verifyPassword } from "@/lib/password";
import { createSession } from "@/lib/session";
import { User } from "@/lib/types";
import { setSessionCookie } from "@/lib/auth";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, password } = body;
    if (body.role !== undefined && !["buyer", "seller"].includes(body.role)) {
      return NextResponse.json(
        { success: false, message: "Invalid account role" },
        { status: 400 },
      );
    }
    const role = body.role === "buyer" ? "buyer" : "seller";
    const userType = role === "seller" ? "landlord" : "student";

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return NextResponse.json(
        { success: false, message: "Email and password required" },
        { status: 400 },
      );
    }

    const client = await getMongoClient();
    const db = client.db(process.env.MONGODB_DB);

    // Find user by email
    const escapedEmail = email.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const user = await db
      .collection<User>("users")
      .findOne({
        email: { $regex: `^${escapedEmail}$`, $options: "i" },
        userType,
      });

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Email or password incorrect" },
        { status: 401 },
      );
    }

    // Verify password
    if (
      !user.passwordHash ||
      !(await verifyPassword(password, user.passwordHash))
    ) {
      return NextResponse.json(
        { success: false, message: "Email or password incorrect" },
        { status: 401 },
      );
    }

    // Get IP and user agent
    const ipAddress =
      request.headers.get("x-forwarded-for") ||
      request.headers.get("x-real-ip") ||
      "unknown";
    const userAgent = request.headers.get("user-agent") || "unknown";

    // Create session
    const token = await createSession(
      String(user._id),
      user.email,
      userType,
      ipAddress,
      userAgent,
    );

    // Update last login
    await db
      .collection("users")
      .updateOne(
        { _id: new ObjectId(String(user._id)) },
        { $set: { lastLogin: new Date() } },
      );

    // Return user data (without password hash)
    const userWithoutPassword = { ...user };
    delete userWithoutPassword.passwordHash;

    const response = NextResponse.json({
      success: true,
      message: "Login successful",
      data: { ...userWithoutPassword, role },
    });
    setSessionCookie(response, token);
    return response;
  } catch (error) {
    console.error("Error logging in:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Failed to login",
        error: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    );
  }
}
