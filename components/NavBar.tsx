import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

export default async function NavBar() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const signedIn = !!user && !user.is_anonymous;

  let role = "host";
  if (signedIn && user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    if (profile?.role) role = profile.role;
  }

  const displayName =
    (user?.user_metadata?.full_name as string | undefined)?.trim() ||
    user?.email ||
    "Account";

  return (
    <header className="topbar">
      <Link className="brand" href="/">
        <span className="brand-mark">Q</span>
        <span>
          Quiz<span className="brand-accent">Live</span>
        </span>
      </Link>

      <nav className="nav-links">
        <a href="#how-it-works">How it works</a>
        <a href="#features">Features</a>
      </nav>

      <div className="nav-actions">
        {signedIn ? (
          <>
            <Link
              className="login-link"
              href={role === "admin" ? "/admin" : "/host"}
            >
              Dashboard
            </Link>
            <Link className="button button-small button-dark" href="/logout">
              {displayName}
            </Link>
          </>
        ) : (
          <>
            <Link className="login-link" href="/login">Log in</Link>
            <Link className="button button-small button-dark" href="/signup">Get started ↗</Link>
          </>
        )}
      </div>
    </header>
  );
}