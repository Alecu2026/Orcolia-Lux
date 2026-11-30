import "server-only";
import { createHash } from "node:crypto";
import type { Document } from "mongodb";
import { DEMO } from "../demo";
import { LORAWAN_LABEL, lwIndex, normalizeMeterName } from "../lorawan";
import type { MeterTuple } from "../meters";
import { scadaKey, scadaKeysFor } from "../scada-meters";
import { col } from "../mongo-raw";

/**
 * Contoarele LoRaWAN care transmit prin API (lib/services/integration.ts), dar NU sunt încă în CRM (nu au abonat în 1C): ultimul lor volum așteaptă un plătitor (`integration_seen`, `pend: true`).
 * Apar în lista „Contoare” ca rânduri cu sursa „LoRaWAN fără abonat în 1C” (id „l:<număr>”, fără plătitor, doar de citit) și dispar singure de acolo când contorul apare în 1C (rândul 1C îl înlocuiește).
 * Lista se reține 60 s; versiunea ei (care intră în versiunea listei de contoare) se schimbă când se schimbă mulțimea contoarelor și, cât timp există contoare în așteptare, din 30 în 30 de minute
 * (ca volumele să se actualizeze fără ca lista de 49.000 de contoare să fie refăcută la fiecare mesaj).
 */
const SEEN = process.env.INTEGRATION_SEEN_COLLECTION || "integration_seen";
const SCADA = "scada_meters";
const TTL_MS = 60_000;
const BUCKET_MS = 30 * 60_000;

export type PendingMeter = { key: string; contor: string; vol: number; vt: number; addr: string | null };
export type PendingMap = { version: string; rows: PendingMeter[] };

const g = globalThis as unknown as { __pendingMeters?: { at: number; val: PendingMap; p: Promise<PendingMap> | null } };
const EMPTY: PendingMap = { version: "p0", rows: [] };

async function load(): Promise<PendingMap> {
  const seen = await col<Document>(SEEN);
  const docs = await seen.find({ pend: true, vol: { $type: "number" }, vt: { $type: "number" } }, { projection: { name: 1, vol: 1, vt: 1 } }).limit(20_000).toArray();
  if (!docs.length) return EMPTY;
  const keys = docs.map((d) => scadaKey(String(d._id)));
  const addr = new Map<string, string>();
  try {
    for (const d of await (await col<Document>(SCADA)).find({ _id: { $in: keys } as never, addr: { $type: "string" } }, { projection: { addr: 1 } }).toArray()) addr.set(String(d._id), String(d.addr));
  } catch {
    /* fără SCADA: rămân fără adresă */
  }
  const rows: PendingMeter[] = docs
    .map((d): PendingMeter => ({ key: String(d._id), contor: normalizeMeterName(String(d.name ?? d._id)), vol: Number(d.vol), vt: Number(d.vt), addr: addr.get(scadaKey(String(d._id))) ?? null }))
    .sort((a, b) => a.contor.localeCompare(b.contor, "ro", { numeric: true }));
  const bucket = Math.floor(Date.now() / BUCKET_MS);
  const version = `p${rows.length}.${createHash("sha1").update(rows.map((r) => r.key).join("|") + ":" + bucket).digest("hex").slice(0, 10)}`;
  return { version, rows };
}

/** Contoarele în așteptare (cu volum), din memorie; o eroare de citire nu strică lista de contoare (se folosește ultima valoare bună, sau nimic). */
export async function getPendingMeters(): Promise<PendingMap> {
  if (DEMO || !process.env.DATABASE_URL) return EMPTY;
  const s = g.__pendingMeters;
  if (s && Date.now() - s.at < TTL_MS) return s.val;
  if (s?.p) return s.p;
  const p = load()
    .catch((e) => {
      console.error("[lorawan-pending] citirea a eșuat:", e instanceof Error ? e.message : e);
      return g.__pendingMeters?.val ?? EMPTY;
    })
    .then((val) => {
      g.__pendingMeters = { at: Date.now(), val, p: null };
      return val;
    });
  g.__pendingMeters = { at: s?.at ?? 0, val: s?.val ?? EMPTY, p };
  return p;
}

const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Chisinau", year: "numeric", month: "2-digit", day: "2-digit" });

/** Cheile (numărul contorului, fără „S” și fără zerouri) ale contoarelor deja existente în lista de contoare: un contor în așteptare care a apărut între timp în 1C nu se mai arată de două ori. */
export function existingKeys(rows: ArrayLike<{ 2: string }>): Set<string> {
  const have = new Set<string>();
  for (let i = 0; i < rows.length; i++) for (const k of scadaKeysFor(rows[i][2])) have.add(k);
  return have;
}

/** Rândul din lista de contoare pentru un contor LoRaWAN fără abonat în 1C (sursa 2). Indexul e volumul rotunjit la întreg, ca la orice citire LoRaWAN. */
export function pendingTuple(p: PendingMeter, metro: Map<string, string>, issues: Map<string, string>): MeterTuple {
  const id = `l:${p.key}`;
  return [
    id, null, p.contor, "Fără abonat în 1C", null, null,
    p.addr, null, null, null, null, null,
    null, null, lwIndex(p.vol), dayFmt.format(new Date(p.vt)), null,
    LORAWAN_LABEL, null, null, null, null,
    null, 1, 2,
    // partea plătitorului: nimic (telefon, email, cont portal, casnic, factură…), apoi sector, sector 1C, verificare metrologică, neregulă
    null, null, 0, 0,
    null, null, null, null, null,
    null,
    null,
    metro.get(id) ?? null,
    issues.get(id) ?? null,
  ];
}
