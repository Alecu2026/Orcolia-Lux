"use client";

import { useRef } from "react";
import { MSG_LIMITS, renderIssueTemplate, smsSegments, type IssueMessage } from "@/lib/issue-messages";
import { stripLatinDiacritics } from "@/lib/payer-notify";
import { useT } from "@/lib/i18n/context";

const fld = "w-full rounded-xl border border-[var(--color-line)] bg-[var(--color-surface-2)] px-3 text-sm outline-none focus:border-brand";

type Field = keyof IssueMessage;

/**
 * Câmpurile unui mesaj automat (SMS, subiect, email): butoane care inserează tokenuri în câmpul activ, previzualizare cu date de exemplu (exact cum ajunge la client)
 * și avertisment pentru un token scris greșit, care altfel ar ajunge la client ca atare.
 */
export default function MessageFields({
  value,
  tokens,
  vars,
  canEdit,
  onChange,
}: {
  value: IssueMessage;
  tokens: { key: string; label: string }[];
  vars: Record<string, string>;
  canEdit: boolean;
  onChange: (field: Field, v: string) => void;
}) {
  const t = useT();
  const smsRef = useRef<HTMLTextAreaElement>(null);
  const subjRef = useRef<HTMLInputElement>(null);
  const mailRef = useRef<HTMLTextAreaElement>(null);
  const focused = useRef<Field>("sms");
  const smsText = stripLatinDiacritics(renderIssueTemplate(value.sms, vars));
  const unknown = [...new Set([...`${value.sms}\n${value.subject}\n${value.email}`.matchAll(/\{(\w+)\}/g)].filter((m) => !Object.hasOwn(vars, m[1])).map((m) => m[0]))];

  function insertToken(tok: string) {
    const f = focused.current;
    const el = f === "sms" ? smsRef.current : f === "subject" ? subjRef.current : mailRef.current;
    if (!el) return;
    const a = el.selectionStart ?? el.value.length;
    const b = el.selectionEnd ?? a;
    onChange(f, `${el.value.slice(0, a)}{${tok}}${el.value.slice(b)}`);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + tok.length + 2, a + tok.length + 2); });
  }

  return (
    <>
      {canEdit && (
        <div className="mb-3 flex flex-wrap items-center gap-1" data-tokens="">
          <span className="text-xs text-ink-soft">{t("Inserează:")}</span>
          {tokens.map((x) => (
            <button key={x.key} type="button" onClick={() => insertToken(x.key)} title={t(x.label)} className="tap h-6 cursor-pointer rounded-md border border-[var(--color-line)] px-1.5 font-mono text-[11px] hover:bg-brand-soft">{`{${x.key}}`}</button>
          ))}
        </div>
      )}
      {unknown.length > 0 && <p className="mb-2 text-xs text-st-progress" data-unknown-tokens="">⚠ {t("Câmp necunoscut, ar ajunge la client așa cum e scris:")} <span className="font-mono">{unknown.join(" ")}</span></p>}

      {/* SMS */}
      <label className="mb-1 block text-xs font-semibold text-ink-soft" htmlFor="im-sms">{t("SMS")}</label>
      <textarea id="im-sms" name="sms" ref={smsRef} value={value.sms} rows={3} maxLength={MSG_LIMITS.sms} disabled={!canEdit} onFocus={() => (focused.current = "sms")} onChange={(e) => onChange("sms", e.target.value)} className={`${fld} py-2`} />
      <div className="mt-1 rounded-lg border border-dashed border-[var(--color-line)] bg-[var(--color-surface-2)]/40 px-3 py-2 text-sm" data-sms-preview="">
        <p className="whitespace-pre-wrap break-words">{smsText || "—"}</p>
        <p className="mt-1 text-[11px] text-ink-soft">{t("Așa ajunge la client (fără diacritice, cu date de exemplu).")} · {smsText.length} {t("caractere")} · {smsSegments(smsText.length)} {t("SMS")}</p>
      </div>

      {/* email */}
      <label className="mb-1 mt-4 block text-xs font-semibold text-ink-soft" htmlFor="im-subj">{t("Email: subiect")}</label>
      <input id="im-subj" name="subject" ref={subjRef} value={value.subject} maxLength={MSG_LIMITS.subject} disabled={!canEdit} onFocus={() => (focused.current = "subject")} onChange={(e) => onChange("subject", e.target.value)} className={`${fld} h-10`} />
      <label className="mb-1 mt-3 block text-xs font-semibold text-ink-soft" htmlFor="im-mail">{t("Email: mesaj")}</label>
      <textarea id="im-mail" name="email" ref={mailRef} value={value.email} rows={9} maxLength={MSG_LIMITS.email} disabled={!canEdit} onFocus={() => (focused.current = "email")} onChange={(e) => onChange("email", e.target.value)} className={`${fld} py-2 font-mono text-[13px]`} />
      <details className="mt-1 rounded-lg border border-dashed border-[var(--color-line)] bg-[var(--color-surface-2)]/40 px-3 py-2 text-sm" data-mail-preview="">
        <summary className="cursor-pointer text-xs font-semibold text-brand">{t("Previzualizare email")}</summary>
        <p className="mt-1 font-semibold">{renderIssueTemplate(value.subject, vars)}</p>
        <p className="mt-1 whitespace-pre-wrap break-words text-[13px]">{renderIssueTemplate(value.email, vars)}</p>
      </details>
    </>
  );
}
