import Link from "next/link";

export default function Footer() {
  return (
    <footer className="footer">
      <Link className="brand" href="/">
        <span className="brand-mark">Q</span>
        <span>
          Quiz<span className="brand-accent">Live</span>
        </span>
      </Link>

      <p>Questions bring us together.</p>

      <span>© 2026 QuizLive. All rights reserved.</span>
    </footer>
  );
}