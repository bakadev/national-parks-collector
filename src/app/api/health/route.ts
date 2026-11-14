// Liveness probe for the container healthcheck. Deliberately touches nothing
// else: no NPS call, no env var.
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(
    { status: "ok" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
