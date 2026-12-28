import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  verifySession,
} from "./session";
import type { Session } from "./types";

export type MarketplaceRole = "buyer" | "seller";
export type AuthenticatedSession = Session & { role: MarketplaceRole };

function mapRole(userType: Session["userType"]): MarketplaceRole {
  return userType === "landlord" ? "seller" : "buyer";
}

export async function getAuthenticatedSession(
  request: NextRequest,
): Promise<AuthenticatedSession | null> {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const session = await verifySession(token);
  return session ? { ...session, role: mapRole(session.userType) } : null;
}

export async function requireRole(
  request: NextRequest,
  role: MarketplaceRole,
): Promise<AuthenticatedSession | null> {
  const session = await getAuthenticatedSession(request);
  return session?.role === role ? session : null;
}

export function setSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
}
