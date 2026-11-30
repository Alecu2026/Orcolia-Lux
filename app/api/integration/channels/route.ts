import { integrationGuard } from "@/lib/integration-guard";
import { channelReport } from "@/lib/services/uplinks";

export const dynamic = "force-dynamic";

/** Comparația canalelor MQTT / HTTP (câte uplink-uri au venit pe ambele, doar pe MQTT, doar pe HTTP), pe ultimele `?hours=` ore (1, 6, 24 sau 168). Doar super-admin. */
export async function GET(req: Request) {
  const guard = await integrationGuard("view");
  if ("res" in guard) return guard.res;
  try {
    return Response.json(await channelReport(Number(new URL(req.url).searchParams.get("hours"))), { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("[integration/channels] eșuat:", e);
    return Response.json({ error: "Nu am putut calcula comparația canalelor." }, { status: 500 });
  }
}
