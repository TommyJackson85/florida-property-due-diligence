import { NextResponse } from "next/server";
import { clientKeyFromRequest } from "@/lib/guardrails/client-key";
import {
  TERMS_SESSION_COOKIE,
  findAcceptance,
  hashClientIp,
  newSessionId,
  recordTermsAcceptance,
  sessionIdFromCookieHeader,
} from "@/lib/terms/acceptance";
import { TERMS_VERSION } from "@/lib/terms/document";

export const runtime = "nodejs";

function ipFromRequest(request: Request): string | null {
  const key = clientKeyFromRequest(request, "ip");
  const ip = key.replace(/^ip:/, "");
  return ip && ip !== "anonymous" ? ip : null;
}

function withSessionCookie(response: NextResponse, sessionId: string) {
  response.cookies.set(TERMS_SESSION_COOKIE, sessionId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
  });
  return response;
}

export async function GET(request: Request) {
  const sessionId = sessionIdFromCookieHeader(request.headers.get("cookie"));
  const record = findAcceptance(sessionId, TERMS_VERSION);
  return NextResponse.json({
    version: TERMS_VERSION,
    accepted: record != null,
    acceptedAt: record?.acceptedAt ?? null,
  });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Send JSON with the current terms version." },
      { status: 400 },
    );
  }

  const version =
    typeof body === "object" &&
    body !== null &&
    "version" in body &&
    typeof (body as { version: unknown }).version === "string"
      ? (body as { version: string }).version
      : null;

  if (version !== TERMS_VERSION) {
    return NextResponse.json(
      { error: "Accept the current terms version.", version: TERMS_VERSION },
      { status: 409 },
    );
  }

  const sessionId =
    sessionIdFromCookieHeader(request.headers.get("cookie")) ?? newSessionId();
  const record = recordTermsAcceptance({
    sessionId,
    termsVersion: TERMS_VERSION,
    ipHash: hashClientIp(ipFromRequest(request)),
  });

  return withSessionCookie(
    NextResponse.json({
      version: record.termsVersion,
      accepted: true,
      acceptedAt: record.acceptedAt,
    }),
    sessionId,
  );
}
