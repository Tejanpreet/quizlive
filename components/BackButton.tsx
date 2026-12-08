import Link from "next/link";

export default function BackButton({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-purple-700 hover:underline"
    >
      ← {label}
    </Link>
  );
}