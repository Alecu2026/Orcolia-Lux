import "server-only";
import type { Document } from "mongodb";
import { KM_EDGES, NO_QUERY, bandOf, passes, queryActive, queryString, type GwQuery } from "../gw-filter";
import { col } from "../mongo-raw";
import { validPos } from "../scada-meters";
import type { GwDetail, GwDevice, GwLines, GwRow, GwState, GwSummary } from "./gateways";
import { SCADA_COLLECTION } from "./scada-meters";

/**
 * Pagina „Antene” (test, doar super-admin): antenele și contoarele auzite de fiecare, din datele aduse din SCADA (ThingsBoard) pentru TOATE contoarele: pentru fiecare contor, antena care i-a auzit
 * ultimul mesaj (nume, poziție, semnal, ora) și distanța contor ↔ antenă (vezi lib/services/scada-meters.ts). Acoperire imediată pentru toate contoarele, fără să așteptăm să se adune mesaje prin API.
 * Formele răspunsurilor sunt cele ale hărții de antene din moldovagaz (GwSummary / GwDetail), ca să meargă aceeași componentă. Doar citire din baza noastră; nu atinge SCADA.
 *  - o antenă = un grup de contoare al căror ultim mesaj a trecut prin ea; „contoare auzite” = câte sunt în grup (nu și cele pe care le aude uneori, dar nu ultima dată);
 *  - starea antenei: după cel mai nou „ultim mesaj” din grup (activă < 1 h, lentă < 24 h, altfel oprită).
 */
const ONLINE_MS = 3_600_000, SLOW_MS = 24 * 3_600_000;
const MAX_LINES = 10_000;
const stateOf = (last: number, now: number): GwState => (now - last < ONLINE_MS ? "on" : now - last < SLOW_MS ? "slow" : "off");
const r1 = (x: number) => Math.round(x * 10) / 10;

let sumCache: { at: number; v: GwSummary } | null = null;

/** Lista antenelor cu câte contoare aud, semnalul mediu și ultima activitate. Se reține 30 s. */
export async function antenneSummary(): Promise<GwSummary> {
  const now = Date.now();
  if (sumCache && now - sumCache.at < 30_000) return sumCache.v;
  const coll = await col<Document>(SCADA_COLLECTION);
  const groups = await coll
    .aggregate([
      { $match: { "gw.id": { $type: "string" } } },
      { $group: { _id: "$gw.id", name: { $first: "$gw.name" }, n: { $sum: 1 }, last: { $max: "$gw.at" }, rssi: { $avg: "$gw.rssi" }, snr: { $avg: "$gw.snr" }, la: { $avg: "$gw.la" }, lo: { $avg: "$gw.lo" } } },
    ])
    .toArray();
  const rows: GwRow[] = groups.map((g): GwRow => {
    const pos = validPos(g.la, g.lo);
    const last = Number(g.last) || 0;
    return {
      id: String(g._id), name: String(g.name || g._id), la: pos?.[0] ?? null, lo: pos?.[1] ?? null, n: g.n, last, state: stateOf(last, now),
      devices: g.n, primary: g.n, exclusive: 0, rssi: typeof g.rssi === "number" ? r1(g.rssi) : null, snr: typeof g.snr === "number" ? r1(g.snr) : null,
    };
  });
  rows.sort((a, b) => b.devices - a.devices);
  const c = (s: GwState) => rows.filter((r) => r.state === s).length;
  const v: GwSummary = { total: rows.length, located: rows.filter((r) => r.la !== null).length, on: c("on"), slow: c("slow"), off: c("off"), rows, at: now };
  sumCache = { at: now, v };
  return v;
}

export type AntenneMeters = {
  /** antenele care apar la contoare (indicele din `g`) */
  gw: { id: string; name: string }[];
  /** coloane paralele, un contor pe poziție: poziție (la ~1 m), numărul contorului, indicele antenei care l-a auzit (-1 = niciuna) și semnalul (0 = necunoscut), distanța până la ea în km (-1 = necunoscută) și ora ultimului mesaj (ms, 0 = necunoscută), pentru filtrul hărții */
  la: number[]; lo: number[]; n: string[]; g: number[]; rs: number[]; km: number[]; t: number[];
};
let ptsCache: { at: number; v: AntenneMeters } | null = null;
/** Toate contoarele cu poziție din SCADA (≈8 000), pentru punctele și grupurile de pe hartă. Se reține 5 minute. */
export async function antenneMeters(): Promise<AntenneMeters> {
  const now = Date.now();
  if (ptsCache && now - ptsCache.at < 300_000) return ptsCache.v;
  const docs = await (await col<Document>(SCADA_COLLECTION)).find({ la: { $type: "number" } }, { projection: { la: 1, lo: 1, name: 1, gw: 1, km: 1 } }).limit(60_000).toArray();
  const v: AntenneMeters = { gw: [], la: [], lo: [], n: [], g: [], rs: [], km: [], t: [] };
  const at = new Map<string, number>();
  for (const d of docs) {
    const pos = validPos(d.la, d.lo);
    if (!pos) continue;
    let gi = -1;
    const gid = typeof d.gw?.id === "string" && d.gw.id ? d.gw.id : null;
    if (gid) { gi = at.get(gid) ?? -1; if (gi < 0) { gi = v.gw.length; at.set(gid, gi); v.gw.push({ id: gid, name: String(d.gw.name || gid) }); } }
    v.la.push(Math.round(pos[0] * 1e5) / 1e5); v.lo.push(Math.round(pos[1] * 1e5) / 1e5);
    v.n.push(String(d.name ?? d._id).replace(/^s(?=d)/i, "")); v.g.push(gi); v.rs.push(typeof d.gw?.rssi === "number" ? Math.round(d.gw.rssi) : 0);
    v.km.push(typeof d.km === "number" ? d.km : -1); v.t.push(Number(d.gw?.at) || 0);
  }
  ptsCache = { at: now, v };
  return v;
}

const matchCache = new Map<string, { at: number; v: Record<string, number> }>();
/** Câte contoare din filtru (rază + perioadă) are fiecare antenă; antenele fără niciun contor în filtru lipsesc. */
export async function antenneMatches(q: GwQuery): Promise<Record<string, number>> {
  const key = queryString(q), hit = matchCache.get(key);
  if (hit && Date.now() - hit.at < 10_000) return hit.v;
  const out: Record<string, number> = {};
  for (const d of await (await col<Document>(SCADA_COLLECTION)).find({ "gw.id": { $type: "string" } }, { projection: { "gw.id": 1, "gw.at": 1, km: 1 } }).toArray()) {
    if (passes(q, typeof d.km === "number" ? d.km : null, Number(d.gw?.at) || 0)) out[String(d.gw.id)] = (out[String(d.gw.id)] ?? 0) + 1;
  }
  matchCache.set(key, { at: Date.now(), v: out });
  if (matchCache.size > 40) matchCache.delete(matchCache.keys().next().value as string);
  return out;
}

/** Tablourile pentru linii (contoarele cele mai apropiate primele): coordonate la ~1 m și RSSI întreg (0 = necunoscut). */
function linesOf(byKm: GwDevice[]): GwLines {
  const n = Math.min(byKm.length, MAX_LINES), la = new Array<number>(n), lo = new Array<number>(n), rs = new Array<number>(n);
  for (let i = 0; i < n; i++) { const d = byKm[i]; la[i] = Math.round((d.la as number) * 1e5) / 1e5; lo[i] = Math.round((d.lo as number) * 1e5) / 1e5; rs[i] = d.rssi === null ? 0 : Math.round(d.rssi); }
  return { la, lo, rs };
}

/** Detaliile unei antene: contoarele auzite (cu poziție, distanță, semnal), liniile spre ele, cel mai apropiat / îndepărtat, cel mai bun / slab semnal. Filtrul (rază + perioadă) restrânge liniile și numărătorile. */
export async function antenneDetail(id: string, lite = false, q: GwQuery = NO_QUERY): Promise<GwDetail | null> {
  const row = (await antenneSummary()).rows.find((r) => r.id === id);
  if (!row) return null;
  const docs = await (await col<Document>(SCADA_COLLECTION)).find({ "gw.id": id }, { projection: { gw: 1, la: 1, lo: 1, km: 1, act: 1, name: 1 } }).limit(20_000).toArray();
  const all: GwDevice[] = docs.map((d) => {
    const pos = validPos(d.la, d.lo);
    return {
      id: String(d._id), name: String(d.name ?? d._id).replace(/^s(?=\d)/i, ""), branch: null, la: pos?.[0] ?? null, lo: pos?.[1] ?? null, km: typeof d.km === "number" ? d.km : null,
      rssi: typeof d.gw?.rssi === "number" ? d.gw.rssi : null, snr: typeof d.gw?.snr === "number" ? d.gw.snr : null, n: 1, last: Number(d.gw?.at) || 0, ts: Number(d.act) || 0, volume: null,
    };
  });
  const inF = queryActive(q) ? all.filter((d) => passes(q, d.km, d.last)) : all;
  const bands = new Array<number>(KM_EDGES.length + 1).fill(0);
  let bandsUnknown = 0;
  const pq: GwQuery = { ...q, kmin: 0, kmax: null };
  for (const d of all) { if (!passes(pq, d.km, d.last)) continue; if (d.km === null) bandsUnknown++; else bands[bandOf(d.km)]++; }
  const byKm = inF.filter((d) => d.km !== null && d.la !== null).sort((a, b) => (a.km as number) - (b.km as number));
  const withRssi = inF.filter((d) => d.rssi !== null).sort((a, b) => (b.rssi as number) - (a.rssi as number));
  return {
    gateway: row, devicesTotal: all.length, devicesIn: inF.length, bands, bandsUnknown, recent: [],
    nearest: byKm[0] ?? null, farthest: byKm.length ? byKm[byKm.length - 1] : null,
    strongest: withRssi[0] ?? null, weakest: withRssi.length ? withRssi[withRssi.length - 1] : null,
    lines: linesOf(byKm), linesTotal: byKm.length,
    list: lite ? [] : [...inF].sort((a, b) => b.last - a.last).slice(0, 3000),
  };
}
