/**
 * Best-effort client identity for in-process rate limits.
 * Prefer x-forwarded-for / x-real-ip when present (proxied deploys).
 */

export function clientKeyFromHeaders(
  headerList: Headers,
  prefix = "ip",
): string {
  const forwarded = headerList.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return `${prefix}:${first}`;
  }
  const realIp = headerList.get("x-real-ip")?.trim();
  if (realIp) return `${prefix}:${realIp}`;
  return `${prefix}:anonymous`;
}

export function clientKeyFromRequest(
  request: Request,
  prefix = "ip",
): string {
  return clientKeyFromHeaders(request.headers, prefix);
}
