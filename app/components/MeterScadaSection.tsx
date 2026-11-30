"use client";

import { useState } from "react";
import { mapLinks, type ScadaInfo } from "@/lib/scada-meters";
import { useLocale, useT } from "@/lib/i18n/context";
import { dateTag } from "@/lib/i18n/t";
import { Item, Section } from "./MeterBits";

const link = "font-medium text-brand underline-offset-2 hover:underline";

/**
 * „Locație, antenă și poză (SCADA)”: ce se știe din ThingsBoard despre contor (după numărul lui) — poziția pe hartă, adresa de montare, antena care îl aude (nume, semnal, distanță),
 * ultima transmisie și poza contorului. Nu apare deloc dacă contorul nu e în SCADA. Folosit în pop-up-ul contorului și pe pagina lui.
 */
export default function MeterScadaSection({ scada }: { scada: ScadaInfo | null | undefined }) {
  const t = useT();
  const tag = dateTag(useLocale());
  const [big, setBig] = useState(false);
  if (!scada) return null;
  const when = (ms: number | null) => (ms && ms > 0 ? new Date(ms).toLocaleString(tag, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : null);
  const links = scada.la !== null && scada.lo !== null ? mapLinks(scada.la, scada.lo) : null;
  const photo = `/api/contoare/scada/photo?key=${encodeURIComponent(scada.key)}${scada.photoAt ? `&v=${scada.photoAt}` : ""}`;
  return (
    <Section title={t("Locație, antenă și poză (SCADA)")}>
      <Item label={t("Locație")} value={scada.la !== null && scada.lo !== null ? <span className="font-mono">{scada.la.toFixed(6)}, {scada.lo.toFixed(6)}</span> : null} />
      {links && (
        <Item
          label={t("Deschide în hartă")}
          value={
            <span className="inline-flex flex-wrap justify-end gap-x-3 gap-y-1">
              <a className={link} href={links.osm} target="_blank" rel="noopener noreferrer">OpenStreetMap</a>
              <a className={link} href={links.google} target="_blank" rel="noopener noreferrer">Google Maps</a>
              <a className={link} href={links.waze} target="_blank" rel="noopener noreferrer">Waze</a>
            </span>
          }
        />
      )}
      <Item label={t("Adresa montării (SCADA)")} value={scada.address} />
      <Item label={t("Antenă")} value={scada.gw?.name} />
      <Item label={t("Semnal (RSSI / SNR)")} value={scada.gw && scada.gw.rssi !== null ? `${scada.gw.rssi} dBm${scada.gw.snr !== null ? ` / ${scada.gw.snr} dB` : ""}` : null} />
      <Item label={t("Distanță până la antenă")} value={scada.gw?.km != null ? `${scada.gw.km.toLocaleString(tag)} km` : null} />
      <Item label={t("Ultima transmisie (la preluarea din SCADA)")} value={when(scada.gw?.at ?? null) ?? when(scada.lastActivity)} />
      <div className="px-3 py-2">
        {scada.hasPhoto ? (
          <button type="button" onClick={() => setBig((v) => !v)} className="block w-full cursor-zoom-in text-left" aria-expanded={big} title={t("Mărește / micșorează poza")}>
            {/* eslint-disable-next-line @next/next/no-img-element -- poza e servită autentificat de aplicație, deja micșorată */}
            <img src={photo} alt={t("Poza contorului")} loading="lazy" className={`rounded-lg border border-[var(--color-line)] object-cover ${big ? "w-full" : "h-40 w-full sm:w-64"}`} />
            <span className="mt-1 block text-[11px] text-ink-soft">{scada.photoAt ? t("Poza din {date}", { date: when(scada.photoAt) ?? "" }) : t("Poza contorului")}</span>
          </button>
        ) : (
          <p className="text-[12px] text-ink-soft">{t("Poza contorului nu a fost adusă încă din SCADA.")}</p>
        )}
      </div>
    </Section>
  );
}
