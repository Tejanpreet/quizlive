import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/roles";
import LogoutButton from "@/components/LogoutButton";

const AdminGate = async({children} : {children: React.ReactNode}) => {
  const profile = await requireRole(["admin"]);
  if (!profile) {
    redirect("/login");
  }

   return (
    <>
      <header className="flex items-center justify-between border-b p-4">
        <h1 className="font-bold">Host Dashboard</h1>
        <LogoutButton />
      </header>
      {children}
    </>
  );
}

const AdminLayout =({ children }: { children: React.ReactNode }) => {
   return (
    <Suspense fallback={<p className="p-4">Loading...</p>}>
      <AdminGate>{children}</AdminGate>
    </Suspense>
   )
  }

export default AdminLayout;