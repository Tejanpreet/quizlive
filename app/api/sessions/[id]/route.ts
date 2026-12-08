import { ok, fail, requireUser } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const { supabase, error } = await requireUser();
  if (error) return error;

  const { data, error: dbError } = await supabase
    .from("sessions")
    .select("*, players(*)")
    .eq("id", id)
    .maybeSingle();

  if (dbError) return fail(dbError.message, 500);
  if (!data) return fail("Not found", 404);
  return ok(data);
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const { supabase, user, error } = await requireUser();
  if (error) return error;

  const { data: session } = await supabase
    .from("sessions")
    .select("id, status")
    .eq("id", id)
    .eq("host_id", user.id)
    .maybeSingle();
  if (!session) return fail("Not found", 404);
  if (session.status !== "lobby") {
    return fail("Only a session that has not started can be cancelled", 409);
  }

  // players are removed with it (their rows cascade from the session)
  const { error: dbError } = await supabase.from("sessions").delete().eq("id", id);
  if (dbError) return fail(dbError.message, 500);
  return ok({ id });
}