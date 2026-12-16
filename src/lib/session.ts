import { randomBytes } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";

export const SESSION_COOKIE_NAME = "latch_sid";
const SID_REGEX = /^lchs_[0-9a-f]{16}$/;

export function getOrCreateSessionId(request: NextRequest): {
  sessionId: string;
  isNew: boolean;
} {
  const existing = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (existing && SID_REGEX.test(existing)) {
    return { sessionId: existing, isNew: false };
  }
  const sessionId = `lchs_${randomBytes(8).toString("hex")}`;
  return { sessionId, isNew: true };
}

export function attachSessionCookie<T extends NextResponse>(
  response: T,
  sessionId: string,
  isNew: boolean,
): T {
  if (isNew) {
    response.cookies.set(SESSION_COOKIE_NAME, sessionId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
  }
  return response;
}
