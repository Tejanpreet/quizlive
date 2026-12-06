import Link from "next/link";

export default function NavBar() {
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
        <Link className="login-link" href="/login">
          Log in
        </Link>
        <Link className="button button-small button-dark" href="/signup">
          Get started ↗
        </Link>
      </div>
    </header>
  );
}