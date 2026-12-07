
import { requireRole, UserRole } from "@/lib/auth/roles";
import { NextResponse } from "next/server";

export async function authorizeApi(
  allowedRoles: UserRole[]
) {
  const profile = await requireRole(allowedRoles);

  if (!profile) {
    return {
      profile: null,
      response: NextResponse.json(
        { error: "Unauthorized access" },
        { status: 401 }
      ),
    };
  }

  return {
    profile,
    response: null,
  };
}
