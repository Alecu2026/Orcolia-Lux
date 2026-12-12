"use client";

import { useState } from "react";
import {
  ALGORITHMS,
  Counter,
  buildAll,
  generateClients,
  runSearch,
  suggestions,
  type AlgoId,
  type Built,
} from "@/lib/search-lab/algorithms";

const SIZES = [1_000, 10_000, 50_000, 100_000, 190_000, 250_000];
const COLORS: Record<AlgoId, string> = { A: "#e11d48", B: "#0b5bd3", C: "#9333ea", D: "#059669" };
const K = 8;

const fmt = (x: number) => x.toLocaleString("ro-RO");

type Run = { ms: number; nop: number; hits: number; ids: string[] };
type Result = { runs: Record<AlgoId, Run>; sug: { name: string; phone: string }[]; same: boolean };
type TypingRow = { q: string; nop: Record<"A" | "B" | "D", number>; ms: Record<"A" | "B" | "D", number> };

function compute(built: Built, q: string): Result {
  const runs = {} as Record<AlgoId, Run>;
  for (const a of ALGORITHMS) {
    const c = new Counter();
    const t = performance.now();
    const ids = runSearch(a.id, built, q, K, c);
    runs[a.id] = { ms: performance.now() - t, nop: c.nop, hits: ids.length, ids };
  }
  return {
    runs,
    sug: suggestions(built.B.ix, q, K),
    same: JSON.stringify(runs.B.ids) === JSON.stringify(runs.D.ids),
  };
}

function Hl({ text, q }: { text: string; q: string }) {
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded bg-amber-200 px-0.5 text-slate-900">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}

export default function SearchLab() {
  const [n, setN] = useState(50_000);
  const [busy, setBusy] = useState(false);
  const [built, setBuilt] = useState<Built | null>(null);
  const [count, setCount] = useState(0);
  const [q, setQ] = useState("");
  const [res, setRes] = useState<Result | null>(null);
  const [typing, setTyping] = useState<TypingRow[] | null>(null);

  function generate() {
    setBusy(true);
    setRes(null);
    setTyping(null);
    // lăsăm browserul să afișeze „Se generează…” înainte de lucrul greu
    setTimeout(() => {
      const b = buildAll(generateClients(n));
      setBuilt(b);
      setCount(n);
      setBusy(false);
      if (q) setRes(compute(b, q));
    }, 30);
  }

  function onQuery(v: string) {
    setQ(v);
    setRes(built && v ? compute(built, v) : null);
  }

  function simulateTyping() {
    if (!built) return;
    const word = q.trim() || "cojocaru ana";
    const rows: TypingRow[] = [];
    for (let L = 1; L <= word.length; L++) {
      const part = word.slice(0, L);
      const row: TypingRow = { q: part, nop: { A: 0, B: 0, D: 0 }, ms: { A: 0, B: 0, D: 0 } };
      for (const id of ["A", "B", "D"] as const) {
        const c = new Counter();
        const t = performance.now();
        runSearch(id, built, part, K, c);
        row.ms[id] = performance.now() - t;
        row.nop[id] = c.nop;
      }
      rows.push(row);
    }
    setTyping(rows);
  }

  const maxNop = res ? Math.max(1, ...ALGORITHMS.map((a) => res.runs[a.id].nop)) : 1;
  const total = typing
    ? {
        nop: { A: sum(typing, (r) => r.nop.A), B: sum(typing, (r) => r.nop.B), D: sum(typing, (r) => r.nop.D) },
        ms: { A: sum(typing, (r) => r.ms.A), B: sum(typing, (r) => r.ms.B), D: sum(typing, (r) => r.ms.D) },
      }
    : null;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4">
      <div>
        <h1 className="text-xl font-bold">Laborator căutare</h1>
        <p className="mt-0.5 text-sm text-ink-soft">
          Algoritmul de căutare al clienților din AQUA CRM (B) comparat cu trei alternative, pe aceleași date.{" "}
          <span className="font-semibold text-amber-700">Date generate în browser — nu se citesc clienții reali.</span>
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
        <section className="card p-4">
          <label className="mb-1.5 block text-xs font-semibold text-ink-soft" htmlFor="lab-q">
            Client
          </label>
          <input
            id="lab-q"
            value={q}
            onChange={(e) => onQuery(e.target.value)}
            disabled={!built}
            placeholder={built ? "Nume sau telefon…" : "Generează mai întâi datele"}
            autoComplete="off"
            className="w-full rounded-xl border-[1.5px] border-brand bg-[var(--color-surface)] px-3.5 py-3 text-base outline-none ring-4 ring-brand-soft disabled:opacity-60"
          />
          {res && (
            <div className="mt-2 overflow-hidden rounded-xl border border-[var(--color-line)] shadow-md">
              {res.sug.length === 0 && <div className="px-3 py-3.5 text-sm text-ink-soft">Niciun client găsit.</div>}
              {res.sug.map((s, i) => (
                <div
                  key={`${s.name}-${i}`}
                  className={`flex items-center gap-2.5 border-b border-[var(--color-line)] px-3 py-2 last:border-b-0 ${i === 0 ? "bg-brand-soft" : ""}`}
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-soft text-[11px] font-bold text-brand-strong">
                    {s.name.replace(/[„”"]/g, "").split(" ").slice(0, 2).map((w) => w[0] ?? "").join("").toUpperCase()}
                  </span>
                  <span className="font-semibold">
                    <Hl text={s.name} q={q} />
                  </span>
                  <span className="ml-auto font-mono text-xs text-ink-soft">{s.phone ? <Hl text={s.phone} q={q} /> : "—"}</span>
                </div>
              ))}
              <div className="flex justify-between bg-[var(--color-surface-2)] px-3 py-1.5 text-xs text-ink-soft">
                <span>{res.sug.length} sugestii · algoritmul B (ca în AQUA CRM)</span>
                <span>
                  {res.runs.B.ms.toFixed(2)} ms · {fmt(res.runs.B.nop)} operații
                </span>
              </div>
            </div>
          )}
        </section>

        <section className="card p-4">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={n}
              onChange={(e) => setN(Number(e.target.value))}
              className="rounded-lg border border-[var(--color-line)] bg-[var(--color-surface)] px-3 py-2 text-sm"
            >
              {SIZES.map((s) => (
                <option key={s} value={s}>
                  {fmt(s)} clienți
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={generate}
              disabled={busy}
              className="tap rounded-lg bg-brand px-3.5 py-2 text-sm font-semibold text-white hover:bg-brand-strong disabled:opacity-60"
            >
              {busy ? "Se generează…" : "Generează datele"}
            </button>
          </div>
          {built && (
            <div className="mt-3 flex flex-wrap gap-1.5 text-xs text-ink-soft">
              <Chip>
                <b>{fmt(count)}</b> clienți
              </Chip>
              <Chip>
                B · sortare <b>{built.B.ms.toFixed(0)} ms</b>
              </Chip>
              <Chip>
                C · sortare <b>{built.C.ms.toFixed(0)} ms</b>
              </Chip>
              <Chip>
                D · index <b>{built.D.ms.toFixed(0)} ms</b>
              </Chip>
              <Chip>
                D · <b>{fmt(built.D.ix.postings)}</b> intrări
              </Chip>
            </div>
          )}
          <p className="mt-3 text-xs text-ink-soft">
            Fiecare literă tastată rulează toți cei patru algoritmi. B și D trebuie să dea aceleași sugestii; C caută doar la începutul numelui.
          </p>
          <h3 className="mb-1 mt-4 text-sm font-semibold">Cum caută B (algoritmul din AQUA CRM)</h3>
          <ol className="space-y-1 text-[13px] text-ink-soft">
            <li>
              <b className="text-ink">O singură dată:</b> clienții sunt sortați după nume (litere mici) — O(n log n).
            </li>
            <li>
              <b className="text-ink">La fiecare literă:</b> lista sortată e parcursă de la început; se verifică dacă numele <b className="text-ink">sau</b> telefonul conține textul.
            </li>
            <li>
              <b className="text-ink">Oprire</b> imediat după a 8-a potrivire — rezultatele ies deja în ordine alfabetică.
            </li>
          </ol>
          <div className="mt-3 grid grid-cols-3 gap-2 text-xs text-ink-soft">
            <Cx label="Cel mai bun caz" v="O(k)" />
            <Cx label="Cel mai rău caz" v="O(n)" />
            <Cx label="Memorie" v="O(n)" />
          </div>
        </section>
      </div>

      {res && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {ALGORITHMS.map((a) => {
            const x = res.runs[a.id];
            const w = Math.max(2, (Math.log10(x.nop + 1) / Math.log10(maxNop + 1)) * 100);
            const main = a.id === "B";
            return (
              <div
                key={a.id}
                className={`card relative p-3.5 ${main ? "border-2 !border-brand ring-4 ring-brand-soft" : ""}`}
              >
                {a.badge && (
                  <span
                    className={`absolute right-3 top-3 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      main ? "bg-brand text-white" : "bg-purple-100 text-purple-700"
                    }`}
                  >
                    {a.badge}
                  </span>
                )}
                <div className="flex items-center gap-2 text-[13px] font-semibold">
                  <span className="size-2.5 rounded-full" style={{ background: COLORS[a.id] }} />
                  {a.label}
                </div>
                <div className="mt-2 text-2xl font-bold tracking-tight">
                  {fmt(x.nop)} <small className="text-xs font-medium text-ink-soft">operații</small>
                </div>
                <div className="mt-0.5 text-xs text-ink-soft">
                  {x.ms.toFixed(2)} ms · {x.hits} rezultate · {a.id === "D" ? (res.same ? "aceleași sugestii ca B ✓" : "diferă de B!") : a.note}
                </div>
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[var(--color-surface-2)]">
                  <div className="h-full rounded-full" style={{ width: `${w}%`, background: COLORS[a.id] }} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      <section className="card overflow-x-auto p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="text-sm">
            <b>Simularea tastării</b> <span className="text-ink-soft">— costul căutărilor declanșate literă cu literă</span>
          </div>
          <button
            type="button"
            onClick={simulateTyping}
            disabled={!built}
            className="tap rounded-lg bg-[var(--color-surface-2)] px-3 py-2 text-sm font-semibold hover:bg-brand-soft disabled:opacity-60"
          >
            Simulează tastarea
          </button>
        </div>
        <table className="w-full min-w-[560px] border-collapse text-[13px]">
          <thead>
            <tr className="bg-[var(--color-surface-2)] text-xs text-ink-soft">
              {["Text tastat", "A · Nop", "B · Nop", "D · Nop", "A · ms", "B · ms", "D · ms"].map((h, i) => (
                <th key={h} className={`px-2.5 py-2 font-semibold ${i === 0 ? "text-left" : "text-right"}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!typing && (
              <tr>
                <td colSpan={7} className="px-2.5 py-3 text-ink-soft">
                  Tastează un nume și apasă „Simulează tastarea” (fără text se folosește „cojocaru ana”).
                </td>
              </tr>
            )}
            {typing?.map((r) => (
              <tr key={r.q} className="border-b border-[var(--color-line)]">
                <td className="px-2.5 py-2">„{r.q}”</td>
                <Num v={fmt(r.nop.A)} />
                <Num v={fmt(r.nop.B)} brand />
                <Num v={fmt(r.nop.D)} />
                <Num v={r.ms.A.toFixed(2)} />
                <Num v={r.ms.B.toFixed(2)} brand />
                <Num v={r.ms.D.toFixed(2)} />
              </tr>
            ))}
            {total && (
              <tr className="font-bold">
                <td className="px-2.5 py-2">Total</td>
                <Num v={fmt(total.nop.A)} />
                <Num v={fmt(total.nop.B)} brand />
                <Num v={fmt(total.nop.D)} />
                <Num v={total.ms.A.toFixed(2)} />
                <Num v={total.ms.B.toFixed(2)} brand />
                <Num v={total.ms.D.toFixed(2)} />
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function sum<T>(a: T[], f: (x: T) => number): number {
  return a.reduce((s, x) => s + f(x), 0);
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-[var(--color-surface-2)] px-2.5 py-1">{children}</span>;
}

function Cx({ label, v }: { label: string; v: string }) {
  return (
    <div className="rounded-xl bg-[var(--color-surface-2)] px-2.5 py-2">
      {label}
      <b className="block text-base text-brand-strong">{v}</b>
    </div>
  );
}

function Num({ v, brand }: { v: string; brand?: boolean }) {
  return <td className={`px-2.5 py-2 text-right tabular-nums ${brand ? "font-semibold text-brand" : ""}`}>{v}</td>;
}
