
import { createClient } from "@/lib/supabase/server";

export type UserRole = "host" | "admin" | "player";

export async function getCurrentProfile() {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return null;
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (error || !profile || !profile.is_active) {
    return null;
  }

  return {
    ...profile,
    user,
  };
}

export async function requireRole(
  allowedRoles: UserRole[]
) {
  const profile = await getCurrentProfile();

  if (!profile || !allowedRoles.includes(profile.role)) {
    return null;
  }

  return profile;
}
