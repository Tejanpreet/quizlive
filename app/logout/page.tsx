"use client";

import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LogoutPage() {
  const router = useRouter();

  async function handleLogout() {
    await createClient().auth.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <main className="site-shell">
      <section className="start-section">
        <div className="start-card">
          <div className="section-heading">
            <h2>Log out?</h2>
            <p>You will need to sign in again to manage your quizzes.</p>
          </div>
          <button className="button button-primary" onClick={handleLogout}>
            Log out
          </button>
        </div>
      </section>
    </main>
  );
}