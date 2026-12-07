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