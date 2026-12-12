import "server-only";
import { prisma } from "../prisma";
import { DEMO } from "../demo";
import { effectiveChannels, sanitizeAutoNotify, type AutoNotifyKind, type AutoNotifySettings } from "../auto-notify";
import { resolveIssueMessages, type IssueMessages } from "../issue-messages";
import { resolvePayerMessages, type PayerMessages } from "../payer-messages";
import { isQuietTime } from "../quiet-hours";
import { getQuietHoursSettings } from "../queries/company";
import { DEFAULT_TZ } from "../date";

/** Setările notificărilor automate către clienți (Setări → „Mesaje automate”), cu valorile implicite pentru ce nu e salvat. */
export async function getAutoNotify(): Promise<AutoNotifySettings> {
  if (DEMO) return sanitizeAutoNotify(null);
  const row = await prisma.companySettings.findUnique({ where: { singleton: "main" }, select: { autoNotify: true } }).catch(() => null);
  return sanitizeAutoNotify(row?.autoNotify);
}

/** Canalele către care se trimite automat un tip de notificare (email / SMS). */
export async function autoChannels(kind: AutoNotifyKind): Promise<{ email: boolean; sms: boolean }> {
  return effectiveChannels((await getAutoNotify())[kind]);
}

/** Se pot trimite acum mesajele automate? Doar în intervalul din Setări → „Mesaje automate” și în afara orelor de liniște ale companiei. */
export async function canSendAutoNow(now: Date): Promise<boolean> {
  const [{ window }, quiet] = await Promise.all([getAutoNotify(), getQuietHoursSettings()]);
  // aceeași socoteală de ore ca la orele de liniște: „acum e între început și sfârșit?”
  const inWindow = isQuietTime(now, { quietHoursEnabled: true, quietHoursStart: window.from, quietHoursEnd: window.to, quietHoursTz: DEFAULT_TZ });
  return inWindow && !isQuietTime(now, quiet);
}

/** Mesajele automate pentru termenele neregulilor: textele implicite, cu modificările salvate din „Nereguli contoare” peste ele. */
export async function getIssueMessages(): Promise<IssueMessages> {
  if (DEMO) return resolveIssueMessages(null);
  const row = await prisma.companySettings.findUnique({ where: { singleton: "main" }, select: { issueMessages: true } }).catch(() => null);
  return resolveIssueMessages(row?.issueMessages);
}

/** Mesajele automate pentru expirarea contractului și verificarea metrologică: textele implicite, cu modificările salvate din Setări peste ele. */
export async function getPayerMessages(): Promise<PayerMessages> {
  if (DEMO) return resolvePayerMessages(null);
  const row = await prisma.companySettings.findUnique({ where: { singleton: "main" }, select: { payerMessages: true } }).catch(() => null);
  return resolvePayerMessages(row?.payerMessages);
}
