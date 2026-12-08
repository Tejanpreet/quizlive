import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

// Signs a bot in and returns the Cookie header that proves it, exactly the way a
// browser would after signing in. Our API routes read the signed-in user from
// those cookies (the @supabase/ssr package writes them), so a script that wants
// to call the API as "player 7" must send the same cookies.

type Auth = SupabaseClient["auth"];

interface SignInResult {
  data: { user: { id: string } | null };
  error: { message: string; status?: number } | null;
}

export class SignInError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

export const signInAndGetCookie = async(
  supabaseUrl: string,
  anonKey: string,
  signIn: (auth: Auth) => Promise<SignInResult>,
  fetchImpl?: typeof fetch, // only tests pass this
): Promise<{ cookie: string; userId: string }> => {
  // The cookies this "browser" holds. The auth library calls setAll(...) after signing in.
  const jar = new Map<string, string>();

  const supabase = createServerClient(supabaseUrl, anonKey, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (cookies) => {
        for (const { name, value } of cookies) {
          if (value === "") jar.delete(name); // an empty value means "delete this cookie"
          else jar.set(name, value);
        }
      },
    },
    global: fetchImpl ? { fetch: fetchImpl } : undefined,
  });

  const { data, error } = await signIn(supabase.auth);
  if (error || !data.user) throw new SignInError(error?.message ?? "Sign-in returned no user", error?.status);

  return { cookie: toCookieHeader(jar), userId: data.user.id };
}

// "name=value; name2=value2", the format of a request's Cookie header.
export function toCookieHeader(jar: Map<string, string>): string {
  return [...jar].map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join("; ");
}

// The reverse: Cookie header -> list of cookies (what a server does when a request arrives).
export function parseCookieHeader(header: string): { name: string; value: string }[] {
  return header
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const at = part.indexOf("=");
      return { name: part.slice(0, at), value: decodeURIComponent(part.slice(at + 1)) };
    });
}