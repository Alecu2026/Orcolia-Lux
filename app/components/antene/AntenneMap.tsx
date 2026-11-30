"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import "../integration/integration.css";
import type { GwQuery } from "@/lib/gw-filter";
import "./antene.css";
import AntenneTable from "./AntenneTable";
import GatewayLayer from "./GatewayLayer";
import MeterDots from "./MeterDots";

/**
 * HARTA DE TEST a antenelor (aceeași ca în moldovagaz): antenele ca romburi colorate după activitate (verde < 1 h, galben < 24 h, roșu mai vechi), iar la click pe o antenă se trag linii
 * spre contoarele auzite (verde = semnal bun, galben = mediu, roșu = slab; liniile se desenează pe un singur canvas, rapid și la mii de contoare), cu cardul antenei (eficiență, cel mai apropiat /
 * îndepărtat contor, ultimele cereri) și filtrul pe rază și perioadă. Nu e legată de harta principală. Datele vin din SCADA (ThingsBoard): pentru fiecare contor, antena ultimului lui mesaj,
 * cu poziția contorului și distanța (fără ele antenele apar, dar liniile spre contoare lipsesc); dedesubt, lista tuturor antenelor.
 */
const TILE = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

/** harta se aduce sub antet: pe telefon încape întreagă între antet și bara de jos, inclusiv cardul din josul ei */
const showMap = (box: HTMLElement | null) => box?.closest(".mapwrap")?.scrollIntoView({ behavior: "smooth", block: "start" });
/** la deschidere și la click pe hartă pagina se mișcă doar pe telefon */
const alignMap = (box: HTMLElement | null) => {
  if (window.matchMedia("(max-width: 640px)").matches) showMap(box);
};

export default function AntenneMap() {
  const router = useRouter();
  const boxRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const [sideEl, setSideEl] = useState<HTMLDivElement | null>(null);
  // pe telefon legenda pornește închisă (altfel acoperă jumătate din hartă); pe calculator e deschisă
  const [legend, setLegend] = useState(() => !window.matchMedia("(max-width: 640px)").matches);
  /** antena aleasă (click pe hartă sau pe un rând din tabel) și cererea de alegere din tabel */
  const [selected, setSelected] = useState<string | null>(null);
  const [pick, setPick] = useState<{ id: string; n: number } | null>(null);

  /** filtrul pornit al hărții (rază / perioadă), pentru punctele contoarelor */
  const [query, setQuery] = useState<GwQuery | null>(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    // Cahul: toate antenele sunt în jurul orașului; harta se poate muta și mări liber
    const m = L.map(box, { center: [45.905, 28.2], zoom: 12, minZoom: 5, maxZoom: 19, zoomControl: true, preferCanvas: true, worldCopyJump: false });
    L.tileLayer(TILE, { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>' }).addTo(m);
    setMap(m);
    const t0 = setTimeout(() => alignMap(box), 300);
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(box);
    return () => { clearTimeout(t0); ro.disconnect(); m.remove(); setMap(null); };
  }, []);

  return (
    <div className="integ antene">
      {/* înălțimea se pune pe cadru: cadrul hărții (flex: 1) o umple; pe telefon harta are cel puțin 60 % din ecran */}
      <div className="mapwrap" style={{ height: "calc(100dvh - 200px)", minHeight: 520 }}>
        <div className="map-stage">
          <div ref={boxRef} className="map-leaflet" role="application" aria-label="Harta antenelor" />
          <MeterDots map={map} selected={selected} query={query} onOpen={(name) => router.push(`/contoare?q=${encodeURIComponent(name)}`)} />
          <GatewayLayer
            map={map}
            enabled
            meterId={null}
            meterName=""
            meterLa={null}
            meterLo={null}
            onOpen={(id) => router.push(`/contoare?q=${encodeURIComponent(id)}`)}
            onPickGateway={() => undefined}
            legend={legend}
            onCloseLegend={() => setLegend(false)}
            sideEl={sideEl}
            api="/api/antene"
            scada
            pick={pick}
            onQuery={setQuery}
            onSelect={(id) => { setSelected(id); if (id) alignMap(boxRef.current); }}
          />
          <div ref={setSideEl} className="map-side" />
        </div>
      </div>
      <AntenneTable
        selected={selected}
        onPick={(id) => {
          setPick((p) => ({ id, n: (p?.n ?? 0) + 1 }));
          showMap(boxRef.current); // harta e deasupra tabelului: se aduce în vedere ca alegerea să se vadă
        }}
      />
    </div>
  );
}
