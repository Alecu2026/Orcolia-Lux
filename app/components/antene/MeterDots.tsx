"use client";

import L from "leaflet";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildClusters, mercX, mercY, worldSize, type Clusters } from "@/lib/geo";
import { passes, type GwQuery } from "@/lib/gw-filter";
import { gwGet } from "./gw-fetch";

/**
 * Contoarele pe harta antenelor, ca în moldovagaz: grupuri cu NUMĂRUL de contoare (click = mărește), iar la zoom 17 și peste fiecare contor e un punct.
 * Totul se desenează pe canvas, nu ca elemente separate (rapid și la mii de contoare). Când e aleasă o antenă, contoarele ei apar ca puncte colorate după semnal
 * (verde ≥ −105 dBm, galben ≥ −115, roșu mai slab, gri necunoscut), exact la capetele liniilor, iar restul rămân grupate, estompate.
 */
type Pts = { gw: { id: string; name: string }[]; la: number[]; lo: number[]; n: string[]; g: number[]; rs: number[]; km: number[]; t: number[] };
/** contorul i e auzit de antena `sel` și trece de filtrul pornit */
const isHeard = (p: Pts, i: number, sel: number, q: GwQuery | null): boolean => sel >= 0 && p.g[i] === sel && (!q || passes(q, p.km[i] < 0 ? null : p.km[i], p.t[i]));

const CELL = 46;
const NO_CLUSTER_ZOOM = 17;
const BAND = ["#0ca30c", "#fab219", "#d03b3b", "#898781"];
const band = (r: number): number => (r === 0 ? 3 : r >= -105 ? 0 : r >= -115 ? 1 : 2);
const compact = (n: number) => (n >= 10_000 ? `${Math.round(n / 1000)}K` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(".0", "")}K` : String(n));
const radiusFor = (n: number): number => {
  let w = 0;
  for (const ch of compact(n)) w += ch === "." ? 3 : ch === "K" ? 7.5 : 6.7;
  return Math.max(8.5, w / 2 + 4.5);
};
const nf = new Intl.NumberFormat("ro-RO");

export default function MeterDots({ map, selected, query, onOpen }: { map: L.Map | null; selected: string | null; query: GwQuery | null; onOpen: (name: string) => void }) {
  /* două canvasuri: grupurile stau SUB liniile antenei, punctele antenei alese DEASUPRA lor (la capetele liniilor) */
  const cvRef = useRef<HTMLCanvasElement>(null);
  const topRef = useRef<HTMLCanvasElement>(null);
  const [pts, setPts] = useState<Pts | null>(null);
  const live = useRef<{ pts: Pts | null; sel: number; rest: Int32Array; heard: Int32Array }>({ pts: null, sel: -1, rest: new Int32Array(0), heard: new Int32Array(0) });
  const cache = useRef<{ zoom: number; cl: Clusters }[]>([]);
  const raf = useRef(0);
  /** contorul pe care s-a apăsat: cardul lui în colțul hărții + un inel în jurul punctului */
  const [picked, setPicked] = useState<number | null>(null);
  const ring = useRef<number | null>(null);

  const draw = useCallback(() => {
    raf.current = 0;
    const cv = cvRef.current, top = topRef.current, { pts: p, sel, rest, heard } = live.current;
    if (!map || !cv || !top || !p) return;
    const size = map.getSize(), dpr = window.devicePixelRatio || 1;
    const prepare = (c: HTMLCanvasElement) => {
      if (c.width !== Math.round(size.x * dpr) || c.height !== Math.round(size.y * dpr)) {
        c.width = Math.round(size.x * dpr); c.height = Math.round(size.y * dpr); c.style.width = `${size.x}px`; c.style.height = `${size.y}px`;
      }
      const ctx = c.getContext("2d");
      if (!ctx) return null;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.x, size.y);
      ctx.lineWidth = 1.75; ctx.strokeStyle = "#ffffff";
      return ctx;
    };
    const ctx = prepare(cv), tx = prepare(top);
    if (!ctx || !tx) return;
    const z = map.getZoom();
    let cl = cache.current.find((c) => c.zoom === z)?.cl;
    if (!cl) { cl = buildClusters(p.la, p.lo, rest, z, z >= NO_CLUSTER_ZOOM ? 0 : CELL); cache.current = [{ zoom: z, cl }, ...cache.current].slice(0, 4); }
    const c0 = map.project(map.getCenter(), z), ox = c0.x - size.x / 2, oy = c0.y - size.y / 2;
    const dot = z >= 15 ? 6.5 : 5;
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = "600 11px system-ui, sans-serif";
    ctx.globalAlpha = sel >= 0 ? 0.45 : 1;
    for (let c = 0; c < cl.n; c++) {
      const sx = cl.x[c] - ox, sy = cl.y[c] - oy;
      if (sx < -30 || sx > size.x + 30 || sy < -30 || sy > size.y + 30) continue;
      const n = cl.cnt[c];
      ctx.beginPath();
      if (n === 1) { ctx.arc(sx, sy, dot, 0, 6.2832); ctx.fillStyle = "#2a78d6"; ctx.fill(); ctx.stroke(); }
      else { ctx.arc(sx, sy, radiusFor(n), 0, 6.2832); ctx.fillStyle = "rgba(42,120,214,0.88)"; ctx.fill(); ctx.stroke(); ctx.fillStyle = "#ffffff"; ctx.fillText(compact(n), sx, sy + 0.5); }
    }
    ctx.globalAlpha = 1;
    // contoarele auzite de antena aleasă: puncte colorate după semnal
    const w = worldSize(z);
    for (let k = 0; k < heard.length; k++) {
      const i = heard[k], sx = mercX(p.lo[i], w) - ox, sy = mercY(p.la[i], w) - oy;
      if (sx < -10 || sx > size.x + 10 || sy < -10 || sy > size.y + 10) continue;
      tx.beginPath(); tx.arc(sx, sy, dot, 0, 6.2832); tx.fillStyle = BAND[band(p.rs[i])]; tx.fill(); tx.stroke();
    }
    const m = ring.current;
    if (m !== null && m < p.la.length) {
      const sx = mercX(p.lo[m], w) - ox, sy = mercY(p.la[m], w) - oy;
      tx.beginPath(); tx.arc(sx, sy, dot + 5, 0, 6.2832);
      tx.lineWidth = 4; tx.strokeStyle = "#ffffff"; tx.stroke();
      tx.lineWidth = 2.5; tx.strokeStyle = "#2a78d6"; tx.stroke();
    }
  }, [map]);
  const schedule = useCallback(() => { if (!raf.current) raf.current = requestAnimationFrame(draw); }, [draw]);

  useEffect(() => { ring.current = picked; schedule(); }, [picked, schedule]);

  /** câte contoare sunt pe hartă și, cu o antenă aleasă, câte aude ea */
  const stat = useMemo(() => {
    if (!pts) return null;
    const sel = selected ? pts.gw.findIndex((g) => g.id === selected) : -1;
    let heard = 0;
    for (let i = 0; i < pts.la.length; i++) if (isHeard(pts, i, sel, query)) heard++;
    return { total: pts.la.length, heard, name: sel >= 0 ? pts.gw[sel].name : "" };
  }, [pts, selected, query]);

  useEffect(() => {
    const ac = new AbortController();
    void gwGet<Pts>("/api/antene?points=1", ac.signal, 300_000).then((d) => { if (d && Array.isArray(d.la)) setPts(d); });
    return () => ac.abort();
  }, []);

  /* indecșii: contoarele auzite de antena aleasă (puncte colorate) și restul (grupate) */
  useEffect(() => {
    if (!pts) return;
    const sel = selected ? pts.gw.findIndex((g) => g.id === selected) : -1;
    const rest: number[] = [], heard: number[] = [];
    for (let i = 0; i < pts.la.length; i++) (isHeard(pts, i, sel, query) ? heard : rest).push(i);
    live.current = { pts, sel, rest: Int32Array.from(rest), heard: Int32Array.from(heard) };
    cache.current = [];
    schedule();
  }, [pts, selected, query, schedule]);

  useEffect(() => {
    const cv = cvRef.current, top = topRef.current;
    if (!map || !cv || !top) return;
    const clear = () => { for (const c of [cv, top]) { const x = c.getContext("2d"); if (x) { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); } } };
    map.on("move zoom viewreset resize zoomend", schedule);
    map.on("zoomstart", clear);
    /* click pe un grup: se mărește pe el; click pe un contor: cardul lui mic */
    const onClick = (e: L.LeafletMouseEvent) => {
      const { pts: p, heard } = live.current;
      const z = map.getZoom(), cl = cache.current.find((c) => c.zoom === z)?.cl;
      if (!p) return;
      const c0 = map.project(map.getCenter(), z), size = map.getSize(), ox = c0.x - size.x / 2, oy = c0.y - size.y / 2;
      const px = e.containerPoint.x, py = e.containerPoint.y;
      let best: { d: number; at: L.LatLngExpression; n: number; i: number } | null = null;
      const consider = (sx: number, sy: number, r: number, n: number, i: number, at: L.LatLngExpression) => {
        const d = Math.hypot(sx - px, sy - py);
        if (d <= r + 4 && (!best || d < best.d)) best = { d, at, n, i };
      };
      for (let k = 0; k < heard.length; k++) { const i = heard[k], pt = map.project([p.la[i], p.lo[i]], z); consider(pt.x - ox, pt.y - oy, z >= 15 ? 6.5 : 5, 1, i, [p.la[i], p.lo[i]]); }
      if (cl) for (let c = 0; c < cl.n; c++) {
        const n = cl.cnt[c], sx = cl.x[c] - ox, sy = cl.y[c] - oy;
        if (Math.abs(sx - px) > 40 || Math.abs(sy - py) > 40) continue;
        consider(sx, sy, n === 1 ? (z >= 15 ? 6.5 : 5) : radiusFor(n), n, cl.rep[c], map.unproject([cl.x[c], cl.y[c]], z));
      }
      const b = best as { d: number; at: L.LatLngExpression; n: number; i: number } | null;
      if (!b) { setPicked(null); return; }
      if (b.n > 1) { setPicked(null); map.flyTo(b.at, Math.min(map.getMaxZoom(), z + (z >= NO_CLUSTER_ZOOM ? 1 : 2)), { duration: 0.4 }); return; }
      setPicked(b.i);
    };
    map.on("click", onClick);
    schedule();
    return () => { map.off("move zoom viewreset resize zoomend", schedule); map.off("zoomstart", clear); map.off("click", onClick); if (raf.current) cancelAnimationFrame(raf.current); raf.current = 0; clear(); };
  }, [map, schedule]);

  const card = pts && picked !== null && picked < pts.la.length ? { name: pts.n[picked], gw: pts.g[picked] >= 0 ? pts.gw[pts.g[picked]].name : null, rssi: pts.rs[picked] } : null;

  return (
    <>
      <canvas ref={cvRef} className="gw-meters" aria-hidden="true" />
      <canvas ref={topRef} className="gw-meters gw-heard" aria-hidden="true" />
      {card && (
        <div className="gw-mcard" role="dialog" aria-label={`Contor ${card.name}`}>
          <button type="button" className="gw-mclose" aria-label="Închide" onClick={() => setPicked(null)}>×</button>
          <b>Contor {card.name}</b>
          <div>{card.gw ? `Antenă: ${card.gw}${card.rssi ? ` · ${card.rssi} dBm` : ""}` : "Nicio antenă (încă)"}</div>
          <button type="button" className="btn btn-sm" onClick={() => onOpen(card.name)}>Deschide în Contoare</button>
        </div>
      )}
      {stat && (
        <div className="gw-count" role="status" aria-live="polite">
          {stat.name ? `${nf.format(stat.heard)} din ${nf.format(stat.total)} contoare auzite de ${stat.name}` : `${nf.format(stat.total)} contoare pe hartă`}
        </div>
      )}
    </>
  );
}
