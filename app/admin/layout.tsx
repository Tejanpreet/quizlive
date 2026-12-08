
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/roles";
import LogoutButton from "@/components/LogoutButton";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await requireRole(["admin"]);

  if (!profile) {
    redirect("/login");
  }

  return (
    <>
      <header className="flex items-center justify-between border-b p-4">
        <h1 className="font-bold">Admin Dashboard</h1>
        <LogoutButton />
      </header>

      {children}
    </>
  );
}
