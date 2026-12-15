export const SESSION_COOKIE = "lola_session";

/** Reads the session token from a Cookie header. */
export function readSessionToken(cookieHeader?: string): string | undefined {
  const cookie = cookieHeader?.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  return cookie?.slice(SESSION_COOKIE.length + 1);
}
