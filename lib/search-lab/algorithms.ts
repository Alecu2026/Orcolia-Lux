/**
 * Laborator de cercetare (proiect de curs APA): generatorul de clienți fictivi și cei patru algoritmi de căutare comparați.
 * Algoritmul B reproduce logica din lib/services/client-search.ts (index sortat după nume + oprire la k potriviri), dar rulează în browser, pe date generate:
 * NU citește baza de date și NU atinge clienții reali.
 * Nop (numărul de operații) = rânduri verificate + comparații + elemente de listă parcurse.
 */

export type Data = { names: string[]; phones: string[] };
export type Sorted = { names: string[]; lower: string[]; phones: string[] };
export type AlgoId = "A" | "B" | "C" | "D";

export class Counter {
  rows = 0;
  comp = 0;
  post = 0;
  get nop() {
    return this.rows + this.comp + this.post;
  }
}

// ------------------------------------------------------------------ generator determinist (mulberry32, sămânța 2026)
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = ["Ion", "Maria", "Vasile", "Elena", "Gheorghe", "Ana", "Nicolae", "Tatiana", "Andrei", "Natalia", "Mihai", "Svetlana",
  "Alexandru", "Olga", "Sergiu", "Irina", "Victor", "Galina", "Dumitru", "Valentina", "Petru", "Lilia", "Vladimir", "Ludmila",
  "Ștefan", "Cristina", "Igor", "Larisa", "Pavel", "Nadejda", "Iurie", "Ecaterina", "Valeriu", "Aurelia", "Constantin", "Diana",
  "Oleg", "Zinaida", "Anatol", "Raisa", "Dmitri", "Veronica", "Radu", "Ala", "Vitalie", "Inna", "Eugen", "Mariana", "Grigore", "Liuba"];
const LAST = ["Popescu", "Rusu", "Ceban", "Ciobanu", "Turcanu", "Cojocaru", "Lungu", "Munteanu", "Rotari", "Moraru", "Cebotari", "Botnari",
  "Sârbu", "Croitoru", "Bivol", "Melnic", "Țurcan", "Gutu", "Ursu", "Rusnac", "Popa", "Bălan", "Roșca", "Guțu", "Cazac", "Grosu",
  "Racu", "Pascal", "Stratan", "Mocanu", "Chiriac", "Ivanov", "Petrov", "Sidorenco", "Bondarenco", "Coval", "Tcaci", "Morari", "Lisnic",
  "Ababii", "Donică", "Postică", "Vrabie", "Ungureanu", "Dodon", "Țâcu", "Cucu", "Nistor", "Prodan", "Butnaru", "Spânu", "Gaina",
  "Zaharia", "Olaru", "Platon", "Vieru", "Bejenari", "Cușnir", "Tabuncic", "Ganea", "Cotruță", "Ostafi", "Pîrlog", "Lupu", "Bodiu",
  "Andronic", "Arama", "Babără", "Balan", "Bârcă", "Bostan", "Bucătaru", "Burlacu", "Caraman", "Casian", "Cazacu", "Cernei", "Ciorici",
  "Codreanu", "Crăciun", "Cucoș", "Dabija", "Damian", "Dănilă", "Darie", "Dobrea", "Drăgan", "Enache", "Esanu", "Fală", "Frunze",
  "Gaidarji", "Ghețu", "Gîrlea", "Golub", "Gorea", "Guzun", "Hâncu", "Iachim", "Ignat", "Jardan", "Leahu", "Lozan", "Malai", "Mardari",
  "Mereuță", "Mihăilă", "Mîndru", "Muntean", "Negru", "Nicolaev", "Onofrei", "Paladi", "Panciuc", "Pântea", "Pleșca", "Popov", "Raileanu",
  "Rață", "Rotaru", "Sandu", "Scutaru", "Secrieru", "Sîrbu", "Socolov", "Soltan", "Stavilă", "Stoian", "Șestacov", "Taran", "Tofan",
  "Tomșa", "Toma", "Ursachi", "Vasilache", "Verdeș", "Vlas", "Zubco", "Zaporojan"];
const FIRMS = ["SRL", "ÎI", "SA", "GȚ"];
const FIRM_WORDS = ["Apă", "Construct", "Agro", "Market", "Service", "Grup", "Lux", "Nord", "Sud", "Prim", "Vest", "Est", "Lact", "Auto", "Prod"];
const OPS = ["60", "67", "68", "69", "78", "79"];

/** n clienți fictivi: ≈ 82 % „Nume Prenume Prenume”, 10 % „Nume Prenume”, 8 % firme; ≈ 65 % au telefon. */
export function generateClients(n: number, seed = 2026): Data {
  const r = rng(seed);
  const pick = <T,>(a: T[]): T => a[Math.floor(r() * a.length)];
  const names: string[] = new Array(n);
  const phones: string[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const x = r();
    if (x < 0.08) names[i] = `${pick(FIRMS)} „${pick(FIRM_WORDS)}${pick(FIRM_WORDS).toLowerCase()}”`;
    else if (x < 0.9) names[i] = `${pick(LAST)} ${pick(FIRST)} ${pick(FIRST)}`;
    else names[i] = `${pick(LAST)} ${pick(FIRST)}`;
    if (r() < 0.65) {
      const op = pick(OPS);
      let d = "";
      for (let k = 0; k < 6; k++) d += Math.floor(r() * 10);
      phones[i] = r() < 0.5 ? `0${op}${d}` : `+373${op}${d}`;
    } else phones[i] = "";
  }
  return { names, phones };
}

/** Predicatul din aplicație: numele (litere mici) conține textul SAU telefonul conține textul. */
function matches(lowerName: string, phone: string, needle: string, q: string): boolean {
  return lowerName.includes(needle) || (phone !== "" && phone.includes(q));
}

const cmp = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);

// ------------------------------------------------------------------ A. scanare completă + sortare
export function buildScan(data: Data): Sorted {
  return { names: data.names, lower: data.names.map((s) => s.toLowerCase()), phones: data.phones };
}

export function searchScan(ix: Sorted, q: string, k: number, c: Counter): string[] {
  const needle = q.toLowerCase();
  const hits: number[] = [];
  for (let i = 0; i < ix.lower.length; i++) {
    c.rows++;
    if (matches(ix.lower[i], ix.phones[i], needle, q)) hits.push(i);
  }
  hits.sort((a, b) => {
    c.comp++;
    return cmp(ix.names[a], ix.names[b]);
  });
  return hits.slice(0, k).map((i) => ix.names[i]);
}

// ------------------------------------------------------------------ B. index sortat + oprire timpurie (algoritmul din AQUA CRM)
export function buildSorted(data: Data, c?: Counter): Sorted {
  const order = Array.from(data.names.keys());
  order.sort((a, b) => {
    if (c) c.comp++;
    return cmp(data.names[a], data.names[b]);
  });
  return {
    names: order.map((i) => data.names[i]),
    lower: order.map((i) => data.names[i].toLowerCase()),
    phones: order.map((i) => data.phones[i]),
  };
}

export function searchSorted(ix: Sorted, q: string, k: number, c: Counter): string[] {
  const needle = q.toLowerCase();
  const out: string[] = [];
  for (let i = 0; i < ix.lower.length && out.length < k; i++) {
    c.rows++;
    if (matches(ix.lower[i], ix.phones[i], needle, q)) out.push(ix.names[i]);
  }
  return out;
}

/** Pentru afișare: aceleași potriviri ca B, dar cu numele și telefonul fiecărui client. */
export function suggestions(ix: Sorted, q: string, k: number): { name: string; phone: string }[] {
  const needle = q.toLowerCase();
  const out: { name: string; phone: string }[] = [];
  for (let i = 0; i < ix.lower.length && out.length < k; i++) {
    if (matches(ix.lower[i], ix.phones[i], needle, q)) out.push({ name: ix.names[i], phone: ix.phones[i] });
  }
  return out;
}

// ------------------------------------------------------------------ C. căutare binară pe prefix
export type PrefixIx = { names: string[]; lower: string[] };

export function buildPrefix(data: Data, c?: Counter): PrefixIx {
  const order = Array.from(data.names.keys());
  const lower = data.names.map((s) => s.toLowerCase());
  order.sort((a, b) => {
    if (c) c.comp++;
    return cmp(lower[a], lower[b]);
  });
  return { names: order.map((i) => data.names[i]), lower: order.map((i) => lower[i]) };
}

export function searchPrefix(ix: PrefixIx, q: string, k: number, c: Counter): string[] {
  const needle = q.toLowerCase();
  let lo = 0;
  let hi = ix.lower.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    c.comp++;
    if (ix.lower[mid] < needle) lo = mid + 1;
    else hi = mid;
  }
  const out: string[] = [];
  for (let i = lo; i < ix.lower.length && out.length < k; i++) {
    c.rows++;
    if (!ix.lower[i].startsWith(needle)) break;
    out.push(ix.names[i]);
  }
  return out;
}

// ------------------------------------------------------------------ D. index invers de trigrame
export type TrigramIx = { base: Sorted; lists: Map<string, Int32Array>; postings: number; keys: number };
const SEP = "\u0001";

function trigramsOf(s: string): Set<string> {
  const set = new Set<string>();
  for (let i = 0; i + 3 <= s.length; i++) set.add(s.slice(i, i + 3));
  return set;
}

export function buildTrigram(sorted: Sorted): TrigramIx {
  const map = new Map<string, number[]>();
  for (let i = 0; i < sorted.lower.length; i++) {
    for (const t of trigramsOf(sorted.lower[i] + SEP + sorted.phones[i])) {
      let a = map.get(t);
      if (!a) map.set(t, (a = []));
      a.push(i);
    }
  }
  let postings = 0;
  const lists = new Map<string, Int32Array>();
  for (const [t, a] of map) {
    lists.set(t, Int32Array.from(a));
    postings += a.length;
  }
  return { base: sorted, lists, postings, keys: lists.size };
}

export function searchTrigram(tx: TrigramIx, q: string, k: number, c: Counter): string[] {
  const needle = q.toLowerCase();
  if (needle.length < 3) return searchSorted(tx.base, q, k, c);
  const pickShortest = (s: string): Int32Array => {
    let best: Int32Array | null = null;
    for (const t of trigramsOf(s)) {
      c.comp++;
      const a = tx.lists.get(t);
      if (!a) return new Int32Array(0);
      if (!best || a.length < best.length) best = a;
    }
    return best ?? new Int32Array(0);
  };
  const la = pickShortest(needle);
  const lb = q === needle ? la : pickShortest(q);
  const out: string[] = [];
  const { lower, phones, names } = tx.base;
  let i = 0;
  let j = 0;
  while ((i < la.length || j < lb.length) && out.length < k) {
    let r: number;
    if (j >= lb.length || (i < la.length && la[i] <= lb[j])) {
      r = la[i];
      if (j < lb.length && lb[j] === r) j++;
      i++;
    } else {
      r = lb[j];
      j++;
    }
    c.post++;
    c.rows++;
    if (matches(lower[r], phones[r], needle, q)) out.push(names[r]);
  }
  return out;
}

// ------------------------------------------------------------------ ansamblu
export const ALGORITHMS: { id: AlgoId; label: string; badge?: string; note: string }[] = [
  { id: "A", label: "A · Scanare completă", note: "parcurge toți clienții" },
  { id: "B", label: "B · Index sortat", badge: "în AQUA CRM", note: "oprire la a 8-a potrivire" },
  { id: "C", label: "C · Prefix binar", badge: "doar prefix", note: "altă semantică" },
  { id: "D", label: "D · Trigrame", note: "index invers" },
];

export type Built = {
  A: { ix: Sorted; ms: number };
  B: { ix: Sorted; ms: number };
  C: { ix: PrefixIx; ms: number };
  D: { ix: TrigramIx; ms: number };
};

export function buildAll(data: Data): Built {
  let t = performance.now();
  const A = { ix: buildScan(data), ms: performance.now() - t };
  t = performance.now();
  const B = { ix: buildSorted(data), ms: performance.now() - t };
  t = performance.now();
  const C = { ix: buildPrefix(data), ms: performance.now() - t };
  t = performance.now();
  const D = { ix: buildTrigram(B.ix), ms: performance.now() - t };
  return { A, B, C, D };
}

export function runSearch(id: AlgoId, built: Built, q: string, k: number, c: Counter): string[] {
  if (id === "A") return searchScan(built.A.ix, q, k, c);
  if (id === "B") return searchSorted(built.B.ix, q, k, c);
  if (id === "C") return searchPrefix(built.C.ix, q, k, c);
  return searchTrigram(built.D.ix, q, k, c);
}
