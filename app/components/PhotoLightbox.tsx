"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n/context";
import { IconX } from "./icons";

const MIN = 1;
const MAX = 10;
type View = { s: number; x: number; y: number };
const FIT: View = { s: 1, x: 0, y: 0 };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * Poza pe tot ecranul, într-o fereastră separată: se mărește cu rotița, cu butoanele +/−, cu dublu click / dublu tap sau ciupind cu două degete, și se mută trăgând.
 * Se închide cu Esc, cu butonul X sau apăsând pe fundal. Se randează în `document.body`, deasupra oricărei alte ferestre.
 */
export default function PhotoLightbox({ src, alt, caption, onClose }: { src: string; alt: string; caption?: string; onClose: () => void }) {
  const t = useT();
  const [view, setView] = useState<View>(FIT);
  const [drag, setDrag] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  /** degetele / mouse-ul apăsate acum (pentru mutare și ciupire) */
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ dist: number; s: number; moved: boolean }>({ dist: 0, s: 1, moved: false });
  /** ținta de închidere: apăsarea pe fundal închide doar dacă nu a fost o mutare */
  const downOnBackdrop = useRef(false);

  /** mărire / micșorare în jurul unui punct al ecranului (față de centrul ferestrei), ca poza să rămână sub deget / cursor */
  const zoomAt = useCallback((factor: number, cx = 0, cy = 0) => {
    setView((v) => {
      const s = clamp(v.s * factor, MIN, MAX);
      if (s === v.s) return v;
      if (s === MIN) return FIT;
      const k = s / v.s;
      return limit({ s, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k }, stageRef.current, imgRef.current);
    });
  }, []);

  useEffect(() => {
    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    closeRef.current?.focus();
    // Esc închide doar poza (nu și fereastra contorului de dedesubt): ascultătorul în faza de captură oprește evenimentul
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); onClose(); }
      else if (e.key === "+" || e.key === "=") zoomAt(1.4);
      else if (e.key === "-") zoomAt(1 / 1.4);
      else if (e.key === "0") setView(FIT);
    };
    window.addEventListener("keydown", onKey, true);
    return () => { window.removeEventListener("keydown", onKey, true); document.documentElement.style.overflow = prevOverflow; };
  }, [onClose, zoomAt]);

  // rotița trebuie să poată opri derularea paginii (ascultător ne-pasiv)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  const centre = (e: { clientX: number; clientY: number }) => {
    const r = stageRef.current?.getBoundingClientRect();
    return r ? { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 } : { x: 0, y: 0 };
  };

  const onDown = (e: React.PointerEvent) => {
    downOnBackdrop.current = e.target === e.currentTarget;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    gesture.current.moved = false;
    if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()];
      gesture.current.dist = Math.hypot(a.x - b.x, a.y - b.y);
      downOnBackdrop.current = false;
    }
  };
  const onMove = (e: React.PointerEvent) => {
    const p = ptrs.current.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.current.size === 2) {
      // ciupire: mărirea urmează distanța dintre degete, în jurul punctului de mijloc
      const [a, b] = [...ptrs.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (gesture.current.dist > 0 && d > 0) { const m = centre({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }); zoomAt(d / gesture.current.dist, m.x, m.y); }
      gesture.current.dist = d;
      gesture.current.moved = true;
      return;
    }
    if (Math.abs(dx) + Math.abs(dy) > 0) {
      if (Math.abs(dx) + Math.abs(dy) > 2) gesture.current.moved = true;
      setDrag(true);
      setView((v) => (v.s > MIN ? limit({ ...v, x: v.x + dx, y: v.y + dy }, stageRef.current, imgRef.current) : v));
    }
  };
  const onUp = (e: React.PointerEvent) => {
    ptrs.current.delete(e.pointerId);
    setDrag(false);
    gesture.current.dist = 0;
    if (e.type === "pointerup" && downOnBackdrop.current && !gesture.current.moved && ptrs.current.size === 0) onClose();
    downOnBackdrop.current = false;
  };
  const onDouble = (e: React.MouseEvent) => {
    const m = centre(e);
    if (view.s > 1.05) setView(FIT);
    else zoomAt(3, m.x, m.y);
  };

  const btn = "tap grid size-10 place-items-center rounded-lg bg-white/10 text-lg font-semibold text-white hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white disabled:opacity-40";
  return createPortal(
    <div className="fixed inset-0 z-[100] flex flex-col bg-black/95" role="dialog" aria-modal="true" aria-label={alt}>
      <div className="flex items-center gap-2 px-3 py-2 text-white" style={{ paddingTop: "max(8px, env(safe-area-inset-top))" }}>
        <div className="min-w-0 flex-1 truncate text-sm">{caption || alt}</div>
        <button type="button" className={btn} onClick={() => zoomAt(1 / 1.5)} disabled={view.s <= MIN} aria-label={t("Micșorează")} title={t("Micșorează")}>−</button>
        <button type="button" className="hidden h-10 min-w-14 rounded-lg bg-white/10 px-2 text-sm tabular-nums text-white hover:bg-white/20 sm:block" onClick={() => setView(FIT)} title={t("Mărime inițială")}>{Math.round(view.s * 100)}%</button>
        <button type="button" className={btn} onClick={() => zoomAt(1.5)} disabled={view.s >= MAX} aria-label={t("Mărește")} title={t("Mărește")}>+</button>
        <button ref={closeRef} type="button" className={btn} onClick={onClose} aria-label={t("Închide")} title={`${t("Închide")} (Esc)`}><IconX className="size-5" /></button>
      </div>
      <div
        ref={stageRef}
        className={`relative min-h-0 flex-1 select-none overflow-hidden ${drag ? "cursor-grabbing" : view.s > 1 ? "cursor-grab" : "cursor-zoom-in"}`}
        style={{ touchAction: "none" }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onDoubleClick={onDouble}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- poza e servită autentificat de aplicație */}
        <img
          ref={imgRef}
          src={src}
          alt={alt}
          draggable={false}
          className="absolute left-1/2 top-1/2 max-h-full max-w-full object-contain"
          style={{ transform: `translate(-50%, -50%) translate(${view.x}px, ${view.y}px) scale(${view.s})`, transition: drag ? "none" : "transform 80ms ease-out" }}
        />
      </div>
      <div className="px-3 pb-2 text-center text-[11px] text-white/60" style={{ paddingBottom: "max(8px, env(safe-area-inset-bottom))" }}>
        {t("Rotiță, dublu click sau două degete = mărire; trage ca să muți poza.")}
      </div>
    </div>,
    document.body,
  );
}

/** poza nu poate fi mutată în afara ferestrei: marginea ei mărită rămâne cel puțin la marginea ferestrei */
function limit(v: View, stage: HTMLElement | null, img: HTMLElement | null): View {
  if (!stage || !img) return v;
  const sw = stage.clientWidth, sh = stage.clientHeight, w = img.offsetWidth * v.s, h = img.offsetHeight * v.s;
  const mx = Math.max(0, (w - sw) / 2), my = Math.max(0, (h - sh) / 2);
  return { s: v.s, x: clamp(v.x, -mx, mx), y: clamp(v.y, -my, my) };
}
