import type { Metadata } from "next";
import { requireSuperAdmin } from "@/lib/dal";
import { getT } from "@/lib/i18n/server-t";
import { getScadaStatus } from "@/lib/services/scada-meters";
import AntenneMapLazy from "@/app/components/antene/AntenneMapLazy";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Antene" };

/**
 * Antene (pagină de TEST, doar super-administrator): harta antenelor LoRaWAN cu linii spre contoarele auzite, ca în moldovagaz. Nu e legată de harta principală.
 */
export default async function AntenePage() {
  const t = await getT();
  await requireSuperAdmin();
  const scada = await getScadaStatus().catch(() => null);
  const noPos = !scada || scada.withPos === 0;
  return (
    <div className="mx-auto w-full max-w-[1600px]">
      <div className="mb-3">
        <h1 className="text-xl font-bold">{t("Antene")}</h1>
        <p className="mt-0.5 text-sm text-ink-soft">{t("Pagină de test: antenele LoRaWAN pe hartă. Apasă pe o antenă ca să vezi liniile spre contoarele pe care le aude (verde = semnal bun, galben = mediu, roșu = slab).")}</p>
        {noPos && (
          <p className="mt-2 rounded-xl bg-st-progress/10 p-3 text-sm font-medium text-st-progress">
            {t("Poziția contoarelor vine din SCADA, care nu e activată încă (sau n-a adus nicio poziție): antenele apar pe hartă, dar liniile spre contoare vor lipsi până pornește sincronizarea SCADA din pagina LoRaWAN.")}
          </p>
        )}
      </div>
      <AntenneMapLazy />
    </div>
  );
}
