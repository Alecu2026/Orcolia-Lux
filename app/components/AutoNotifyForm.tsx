"use client";

import { useState, useTransition } from "react";
import { saveAutoNotifyAction } from "@/app/actions/auto-notify";
import { AUTO_NOTIFY_KINDS, AUTO_NOTIFY_LABELS, type AutoNotifySettings } from "@/lib/auto-notify";
import type { IssueMessages } from "@/lib/issue-messages";
import type { PayerMessages, PayerMsgKey } from "@/lib/payer-messages";
import { useT } from "@/lib/i18n/context";
import { useToast } from "./toast";
import IssueMessagesDialog from "./IssueMessagesDialog";
import PayerMessageDialog from "./PayerMessageDialog";

/**
 * Setări → „Mesaje automate”: pentru fiecare mesaj automat către plătitori (expirarea contractului, verificarea metrologică, termenul neregulilor) se alege dacă se trimite și pe ce canal,
 * iar textul lui se modifică din butonul „Textul mesajului”.
 * SMS-ul costă bani, emailul nu: se pot bifa separat. Personalul primește oricum notificările interne; fără canal către client, el vede „de contactat personal”.
 */
export default function AutoNotifyForm({
  initial,
  payerMessages,
  issueMessages,
  isSuper,
  emailEnabled,
  smsEnabled,
}: {
  initial: AutoNotifySettings;
  payerMessages: PayerMessages;
  issueMessages: IssueMessages;
  isSuper: boolean;
  emailEnabled: boolean;
  smsEnabled: boolean;
}) {
  const t = useT();
  const toast = useToast();
  const [s, setS] = useState<AutoNotifySettings>(initial);
  const [saved, setSaved] = useState<AutoNotifySettings>(initial); // ce e în baza de date (fereastra neregulilor salvează peste el, nu peste bifele nesalvate)
  const [editing, setEditing] = useState<(typeof AUTO_NOTIFY_KINDS)[number] | null>(null);
  const [pending, start] = useTransition();
  const set = (k: (typeof AUTO_NOTIFY_KINDS)[number], patch: Partial<AutoNotifySettings[typeof k]>) => setS((x) => ({ ...x, [k]: { ...x[k], ...patch } }));

  function save() {
    start(async () => {
      const r = await saveAutoNotifyAction(s);
      if (r.error) return toast.error(t(r.error));
      setSaved(s);
      toast.success(t("Notificările automate au fost salvate."));
    });
  }

  return (
    <div className="card flex flex-col gap-4 p-5" data-auto-notify="">
      <div>
        <h2 className="text-base font-bold">{t("Mesaje automate către clienți")}</h2>
        <p className="text-sm text-ink-soft">{t("Alege ce se trimite automat clienților, pe ce canal și cu ce text. SMS-ul costă bani, emailul nu — le poți activa separat. Personalul primește oricum notificările interne.")}</p>
        {(!emailEnabled || !smsEnabled) && (
          <p className="mt-1 text-xs text-st-progress">
            {!emailEnabled && `⚠ ${t("Emailul nu este configurat pe server (SMTP).")} `}
            {!smsEnabled && `⚠ ${t("SMS-ul nu este configurat pe server.")}`}
          </p>
        )}
      </div>
      <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-2)]/50 p-3" data-send-window="">
        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          {t("Se trimit doar între")}
          {(["from", "to"] as const).map((f) => (
            <span key={f} className="flex items-center gap-2">
              {f === "to" && t("și")}
              <input type="time" name={`window-${f}`} aria-label={f === "from" ? t("Ora de început") : t("Ora de sfârșit")} value={s.window[f]} onChange={(e) => setS((x) => ({ ...x, window: { ...x.window, [f]: e.target.value } }))} className="h-9 rounded-lg border border-[var(--color-line)] bg-[var(--color-surface)] px-2 text-sm outline-none focus:border-brand" />
            </span>
          ))}
        </div>
        <p className="mt-1 text-xs text-ink-soft">{t("Ora Moldovei. Un mesaj care devine scadent în afara intervalului pleacă după începutul următorului interval. Codurile de verificare și confirmările cerute de client pleacă oricând.")}</p>
      </div>
      <div className="flex flex-col gap-3">
        {AUTO_NOTIFY_KINDS.map((k) => {
          const r = s[k];
          return (
            <div key={k} className="border-b border-[var(--color-line)] pb-3 last:border-0 last:pb-0" data-auto={k}>
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" name={`${k}-enabled`} checked={r.enabled} onChange={(e) => set(k, { enabled: e.target.checked })} className="size-4 rounded accent-brand" />
                {t(AUTO_NOTIFY_LABELS[k].title)}
              </label>
              <p className="ml-6 text-xs text-ink-soft">{t(AUTO_NOTIFY_LABELS[k].desc)}</p>
              <div className="ml-6 mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                <label className={`flex items-center gap-1.5 ${r.enabled ? "" : "opacity-50"}`}>
                  <input type="checkbox" name={`${k}-email`} checked={r.email} disabled={!r.enabled} onChange={(e) => set(k, { email: e.target.checked })} className="size-4 rounded accent-brand" />
                  {t("Email")} <span className="text-xs text-ink-soft">({t("gratuit")})</span>
                </label>
                <label className={`flex items-center gap-1.5 ${r.enabled ? "" : "opacity-50"}`}>
                  <input type="checkbox" name={`${k}-sms`} checked={r.sms} disabled={!r.enabled} onChange={(e) => set(k, { sms: e.target.checked })} className="size-4 rounded accent-brand" />
                  {t("SMS")} <span className="text-xs text-ink-soft">({t("costă bani")})</span>
                </label>
              </div>
              <button type="button" onClick={() => setEditing(k)} className="tap ml-6 mt-2 h-8 cursor-pointer rounded-lg border border-[var(--color-line)] px-3 text-xs font-semibold text-brand hover:bg-[var(--color-surface-2)]" data-edit-text={k}>
                ✎ {t("Textul mesajului")}
              </button>
            </div>
          );
        })}
      </div>
      <button type="button" onClick={save} disabled={pending} className="tap h-9 self-start rounded-lg bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-strong disabled:opacity-60">
        {pending ? t("Se salvează…") : t("Salvează")}
      </button>
      {(editing === "contract" || editing === "metrology") && (
        <PayerMessageDialog title={t(AUTO_NOTIFY_LABELS[editing].title)} keys={(editing === "contract" ? ["contract"] : ["metrologyOne", "metrologyMany"]) as PayerMsgKey[]} initial={payerMessages} onClose={() => setEditing(null)} />
      )}
      {editing === "issue" && (
        <IssueMessagesDialog
          initial={issueMessages}
          autoNotify={saved}
          canEdit
          isSuper={isSuper}
          emailEnabled={emailEnabled}
          smsEnabled={smsEnabled}
          settingsLink={false}
          onSaved={(rule) => { setSaved((x) => ({ ...x, issue: rule })); setS((x) => ({ ...x, issue: rule })); }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
