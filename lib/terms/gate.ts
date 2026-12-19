import { cookies } from "next/headers";
import {
  TERMS_SESSION_COOKIE,
  hasAcceptedCurrentTerms,
  sessionIdFromCookieHeader,
} from "@/lib/terms/acceptance";

export const TERMS_REQUIRED_ERROR =
  "Accept the current draft terms before using the screening.";

export async function sessionIdFromCookies(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(TERMS_SESSION_COOKIE)?.value ?? null;
}

export async function requestHasAcceptedTerms(
  request?: Request,
): Promise<boolean> {
  const sessionId = request
    ? sessionIdFromCookieHeader(request.headers.get("cookie"))
    : await sessionIdFromCookies();
  return hasAcceptedCurrentTerms(sessionId);
}
