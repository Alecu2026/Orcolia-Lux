"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { savePayerMessagesAction } from "@/app/actions/auto-notify";
import { DEFAULT_PAYER_MESSAGES, PAYER_MSG_LABELS, PAYER_MSG_TOKENS, samplePayerVars, type PayerMessages, type PayerMsgKey } from "@/lib/payer-messages";
import { useT } from "@/lib/i18n/context";
import { useToast } from "./toast";
import { IconX } from "./icons";
import MessageFields from "./MessageFields";

/** Textul mesajului de expirare a contractului sau de verificare metrologică (aici: variantele „un contor” / „mai multe contoare”). */
export default function PayerMessageDialog({
  title,
  keys,
  initial,
  onClose,
}: {
  title: string;
  keys: PayerMsgKey[];
  initial: PayerMessages;
  onClose: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const [msgs, setMsgs] = useState<PayerMessages>(initial);
  const [key, setKey] = useState<PayerMsgKey>(keys[0]);
  const [pending, start] = useTransition();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const cur = msgs[key];
  const def = DEFAULT_PAYER_MESSAGES[key];
  const vars = useMemo(() => samplePayerVars(key), [key]);
  const changed = keys.filter((k) => JSON.stringify(msgs[k]) !== JSON.stringify(initial[k]));

  function save() {
    start(async () => {
      const r = await savePayerMessagesAction(Object.fromEntries(changed.map((k) => [k, msgs[k]])));
      if (r.error) return toast.error(t(r.error));
      toast.success(t("Mesajele automate au fost salvate."));
      onClose();
    });
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-label={title} className="card flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-b-none rounded-t-2xl sm:rounded-2xl" data-payer-message="">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--color-line)] p-4">
          <h2 className="min-w-0 text-base font-bold">{title}</h2>
          <button type="button" onClick={onClose} className="tap grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-ink-soft hover:bg-[var(--color-surface-2)]" aria-label={t("Închide")}><IconX className="size-4" /></button>
        </div>

        <div className="min-h-0 flex-1 overflow-auto p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {keys.length > 1 && (
              <div role="tablist" className="inline-flex rounded-xl border border-[var(--color-line)] p-0.5 text-sm">
                {keys.map((k) => (
                  <button key={k} type="button" role="tab" aria-selected={k === key} onClick={() => setKey(k)} data-msg-key={k} className={`cursor-pointer rounded-lg px-3 py-1 ${k === key ? "bg-brand text-white" : "text-ink-soft hover:bg-[var(--color-surface-2)]"}`}>
                    {t(PAYER_MSG_LABELS[k])}
                  </button>
                ))}
              </div>
            )}
            {(cur.sms !== def.sms || cur.subject !== def.subject || cur.email !== def.email) && (
              <button type="button" onClick={() => setMsgs((m) => ({ ...m, [key]: { ...def } }))} className="tap ml-auto h-7 cursor-pointer rounded-lg border border-[var(--color-line)] px-2 text-xs hover:bg-[var(--color-surface-2)]" data-reset="">{t("Revino la textul implicit")}</button>
            )}
          </div>
          <MessageFields value={cur} tokens={PAYER_MSG_TOKENS[key]} vars={vars} canEdit onChange={(f, v) => setMsgs((m) => ({ ...m, [key]: { ...m[key], [f]: v } }))} />
        </div>

        <div className="flex justify-end gap-2 border-t border-[var(--color-line)] p-3">
          <button type="button" onClick={onClose} className="tap h-10 cursor-pointer rounded-xl border border-[var(--color-line)] px-4 text-sm hover:bg-[var(--color-surface-2)]">{t("Anulează")}</button>
          <button type="button" onClick={save} disabled={pending || changed.length === 0} className="tap h-10 cursor-pointer rounded-xl bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-strong disabled:opacity-50" data-save="">{pending ? t("Se salvează…") : t("Salvează")}</button>
        </div>
      </div>
    </div>
  );
}
