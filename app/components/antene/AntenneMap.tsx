"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import "../integration/integration.css";
import "./antene.css";
import GatewayLayer from "./GatewayLayer";

/**
 * HARTA DE TEST a antenelor (aceeași ca în moldovagaz): antenele ca romburi colorate după activitate (verde < 1 h, galben < 24 h, roșu mai vechi), iar la click pe o antenă se trag linii
 * spre contoarele auzite (verde = semnal bun, galben = mediu, roșu = slab; liniile se desenează pe un singur canvas, rapid și la mii de contoare), cu cardul antenei (eficiență, cel mai apropiat /
 * îndepărtat contor, ultimele cereri) și filtrul pe rază și perioadă. Nu e legată de harta principală. Datele vin din mesajele primite prin API-ul de integrare;
 * poziția contoarelor vine din SCADA (fără ea antenele apar, dar liniile spre contoare lipsesc).
 */
const TILE = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

export default function AntenneMap() {
  const router = useRouter();
  const boxRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const [sideEl, setSideEl] = useState<HTMLDivElement | null>(null);
  const [legend, setLegend] = useState(true);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    // Cahul: toate antenele sunt în jurul orașului; harta se poate muta și mări liber
    const m = L.map(box, { center: [45.905, 28.2], zoom: 12, minZoom: 5, maxZoom: 19, zoomControl: true, preferCanvas: true, worldCopyJump: false });
    L.tileLayer(TILE, { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>' }).addTo(m);
    setMap(m);
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(box);
    return () => { ro.disconnect(); m.remove(); setMap(null); };
  }, []);

  return (
    <div className="integ antene">
      {/* înălțimea se pune pe cadru: cadrul hărții (flex: 1) o umple; pe telefon harta are cel puțin 60 % din ecran */}
      <div className="mapwrap" style={{ height: "calc(100dvh - 200px)", minHeight: 520 }}>
        <div className="map-stage">
          <div ref={boxRef} className="map-leaflet" role="application" aria-label="Harta antenelor" />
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
          />
          <div ref={setSideEl} className="map-side" />
        </div>
      </div>
    </div>
  );
}
