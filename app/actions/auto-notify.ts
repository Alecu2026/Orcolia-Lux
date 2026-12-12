"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { DEMO } from "@/lib/demo";
import { logAudit } from "@/lib/services/audit";
import { getAutoNotify, getIssueMessages, getPayerMessages } from "@/lib/services/auto-notify";
import { AUTO_NOTIFY_KINDS, isValidSendWindow, sanitizeAutoNotify, type AutoNotifySettings } from "@/lib/auto-notify";
import { diffFromDefaults, MSG_KEYS, MSG_LIMITS, MSG_STAGES, resolveIssueMessages, type IssueMessages } from "@/lib/issue-messages";
import { diffPayerMessages, PAYER_MSG_KEYS, PAYER_MSG_LABELS, resolvePayerMessages } from "@/lib/payer-messages";

type Res = { ok?: boolean; error?: string };

const actor = (u: { id: string; name: string; role: string; isSuperAdmin?: boolean }) => ({ id: u.id, name: u.name, role: u.role, isSuperAdmin: u.isSuperAdmin });

/** Notificările automate către clienți: pornit / oprit și canalele (email / SMS) pentru fiecare tip. Cer dreptul „Mesaje automate” (administratorii îl au mereu). */
export async function saveAutoNotifyAction(settings: unknown): Promise<Res> {
  const user = await requireUser();
  if (!can(user, "messages.manage")) return { error: "Nu ai dreptul să modifici mesajele automate." };
  if (DEMO) return { error: "Mod demo: conectează o bază de date." };
  if (!isValidSendWindow((settings as Partial<AutoNotifySettings> | null)?.window)) return { error: "Interval orar greșit: ora de început trebuie să fie înaintea orei de sfârșit." };
  const clean = sanitizeAutoNotify(settings);
  const old = await getAutoNotify();
  await prisma.companySettings.upsert({
    where: { singleton: "main" },
    create: { singleton: "main", autoNotify: clean as unknown as object },
    update: { autoNotify: clean as unknown as object },
  });
  const changes = AUTO_NOTIFY_KINDS.flatMap((k) =>
    (["enabled", "email", "sms"] as const)
      .filter((f) => old[k][f] !== clean[k][f])
      .map((f) => ({ field: `${k}.${f}`, label: `${k}: ${f === "enabled" ? "trimitere automată" : f === "email" ? "email" : "SMS"}`, old: old[k][f] ? "da" : "nu", new: clean[k][f] ? "da" : "nu" })),
  );
  const span = (w: AutoNotifySettings["window"]) => `${w.from}–${w.to}`;
  if (span(old.window) !== span(clean.window)) changes.push({ field: "window", label: "Interval de trimitere", old: span(old.window), new: span(clean.window) });
  if (changes.length) await logAudit(actor(user), { action: "settings.auto_notify", module: "Settings", objectName: "Notificări automate către clienți", details: { changes } });
  revalidatePath("/settings");
  revalidatePath("/contoare/nereguli");
  return { ok: true };
}

/** Mesajele automate (SMS, subiect, email) pentru termenele neregulilor, pe tip și etapă. Se salvează doar ce diferă de textul implicit. Cer dreptul „Mesaje automate”. */
export async function saveIssueMessagesAction(messages: unknown): Promise<Res> {
  const user = await requireUser();
  if (!can(user, "messages.manage")) return { error: "Nu ai dreptul să modifici mesajele automate." };
  if (DEMO) return { error: "Mod demo: conectează o bază de date." };
  const clean = resolveIssueMessages(messages);
  // un mesaj golit sau depășit ca lungime nu se salvează tăcut
  const src = (messages && typeof messages === "object" ? messages : {}) as Record<string, Record<string, Record<string, unknown>> | undefined>;
  for (const k of MSG_KEYS) for (const st of MSG_STAGES) {
    const m = src[k]?.[st];
    if (!m) continue;
    for (const f of ["sms", "subject", "email"] as const) {
      const v = m[f];
      if (typeof v !== "string" || v.trim() === "") return { error: "Mesajul nu poate fi gol." };
      if (v.length > MSG_LIMITS[f]) return { error: "Mesajul este prea lung." };
    }
  }
  const old: IssueMessages = await getIssueMessages();
  const diff = diffFromDefaults(clean);
  await prisma.companySettings.upsert({
    where: { singleton: "main" },
    create: { singleton: "main", issueMessages: diff as unknown as object },
    update: { issueMessages: diff as unknown as object },
  });
  const changes = MSG_KEYS.flatMap((k) =>
    MSG_STAGES.flatMap((st) =>
      (["sms", "subject", "email"] as const)
        .filter((f) => old[k][st][f] !== clean[k][st][f])
        .map((f) => ({ field: `${k}.${st}.${f}`, label: `Mesaj ${k} · ${st === "before" ? "înainte de termen" : "termen depășit"} · ${f}`, old: old[k][st][f].slice(0, 200), new: clean[k][st][f].slice(0, 200) })),
    ),
  );
  if (changes.length) await logAudit(actor(user), { action: "settings.auto_notify", module: "Settings", objectName: "Mesaje automate: termene nereguli", details: { changes } });
  revalidatePath("/settings");
  revalidatePath("/contoare/nereguli");
  return { ok: true };
}

/** Textele mesajelor de expirare a contractului / verificării metrologice. Primește doar șabloanele editate (restul rămân cum sunt). Cer dreptul „Mesaje automate”. */
export async function savePayerMessagesAction(patch: unknown): Promise<Res> {
  const user = await requireUser();
  if (!can(user, "messages.manage")) return { error: "Nu ai dreptul să modifici mesajele automate." };
  if (DEMO) return { error: "Mod demo: conectează o bază de date." };
  const src = (patch && typeof patch === "object" ? patch : {}) as Record<string, Record<string, unknown> | undefined>;
  for (const k of PAYER_MSG_KEYS) {
    const m = src[k];
    if (!m) continue;
    for (const f of ["sms", "subject", "email"] as const) {
      const v = m[f];
      if (typeof v !== "string" || v.trim() === "") return { error: "Mesajul nu poate fi gol." };
      if (v.length > MSG_LIMITS[f]) return { error: "Mesajul este prea lung." };
    }
  }
  const old = await getPayerMessages();
  const clean = resolvePayerMessages({ ...old, ...Object.fromEntries(PAYER_MSG_KEYS.filter((k) => src[k]).map((k) => [k, src[k]])) });
  const diff = diffPayerMessages(clean);
  await prisma.companySettings.upsert({
    where: { singleton: "main" },
    create: { singleton: "main", payerMessages: diff as unknown as object },
    update: { payerMessages: diff as unknown as object },
  });
  const changes = PAYER_MSG_KEYS.flatMap((k) =>
    (["sms", "subject", "email"] as const)
      .filter((f) => old[k][f] !== clean[k][f])
      .map((f) => ({ field: `${k}.${f}`, label: `Mesaj ${PAYER_MSG_LABELS[k]} · ${f}`, old: old[k][f].slice(0, 200), new: clean[k][f].slice(0, 200) })),
  );
  if (changes.length) await logAudit(actor(user), { action: "settings.auto_notify", module: "Settings", objectName: "Mesaje automate: contract și verificare metrologică", details: { changes } });
  revalidatePath("/settings");
  return { ok: true };
}

export type { AutoNotifySettings };
