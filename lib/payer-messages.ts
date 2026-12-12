// Mesajele AUTOMATE către plătitori pentru expirarea contractului și verificarea metrologică: șabloane cu SMS, subiect și text de email, modificabile din Setări → „Mesaje automate”
// (cod partajat server / browser). Ce nu e modificat rămâne la textul implicit de mai jos. Mesajele pentru termenele neregulilor sunt în `issue-messages.ts`.

import { MSG_LIMITS, renderIssueTemplate, type IssueMessage } from "./issue-messages";
import { METROLOGY_YEARS } from "./metrology";
import { stripLatinDiacritics } from "./payer-notify";

export const PAYER_MSG_KEYS = ["contract", "metrologyOne", "metrologyMany"] as const;
export type PayerMsgKey = (typeof PAYER_MSG_KEYS)[number];
export type PayerMessages = Record<PayerMsgKey, IssueMessage>;

export const PAYER_MSG_LABELS: Record<PayerMsgKey, string> = {
  contract: "Expirarea contractului",
  metrologyOne: "Un singur contor",
  metrologyMany: "Mai multe contoare",
};

type Token = { key: string; label: string };
const COMMON: Token[] = [{ key: "nume", label: "Numele clientului" }, { key: "companie", label: "Numele companiei" }];
const DAYS: Token[] = [{ key: "zile", label: "Cât mai e (română)" }, { key: "zile_ru", label: "Cât mai e (rusă)" }];
const LISTS: Token[] = [{ key: "lista", label: "Lista contoarelor (română)" }, { key: "lista_ru", label: "Lista contoarelor (rusă)" }];
const YEARS: Token = { key: "ani", label: "La câți ani se repetă verificarea" };

export const PAYER_MSG_TOKENS: Record<PayerMsgKey, Token[]> = {
  contract: [...COMMON, { key: "data", label: "Data expirării contractului" }, ...DAYS],
  metrologyOne: [...COMMON, { key: "contor", label: "Nr. contor" }, { key: "data", label: "Data scadenței" }, ...DAYS, ...LISTS, YEARS],
  metrologyMany: [...COMMON, { key: "nr", label: "Numărul de contoare" }, { key: "data", label: "Cea mai apropiată scadență" }, ...DAYS, ...LISTS, YEARS],
};

const metrologySubject = "Verificarea metrologică a contorului expiră {zile} / Срок метрологической поверки счётчика истекает {zile_ru}";
const metrologyEmail = (ro: string, ru: string) =>
  `Stimate(ă) {nume},\n\nVă informăm că verificarea metrologică ${ro} ({zile}):\n{lista}\n\n` +
  `Verificarea metrologică se repetă la fiecare {ani} ani. Vă rugăm să ne contactați din timp, pentru a programa verificarea.\n\nCu respect,\n{companie}\n\n— — —\n\n` +
  `Уважаемый(ая) {nume},\n\nСообщаем, что срок метрологической поверки ${ru} ({zile_ru}):\n{lista_ru}\n\n` +
  `Метрологическая поверка проводится каждые {ani} лет. Пожалуйста, свяжитесь с нами заблаговременно, чтобы назначить поверку.\n\nС уважением,\n{companie}`;

export const DEFAULT_PAYER_MESSAGES: PayerMessages = {
  contract: {
    subject: "Contractul dumneavoastră expiră {zile} / Срок действия договора истекает {zile_ru}",
    sms: "{companie}: contractul dvs. expira la {data} ({zile}). Contactati-ne pentru prelungire.",
    email:
      "Stimate(ă) {nume},\n\nVă informăm că contractul dumneavoastră cu {companie} expiră la {data} ({zile}). " +
      "Pentru a-l prelungi, vă rugăm să ne contactați din timp.\n\nCu respect,\n{companie}\n\n— — —\n\n" +
      "Уважаемый(ая) {nume},\n\nСообщаем, что срок действия вашего договора с {companie} истекает {data} ({zile_ru}). " +
      "Чтобы продлить договор, пожалуйста, свяжитесь с нами заблаговременно.\n\nС уважением,\n{companie}",
  },
  metrologyOne: {
    subject: metrologySubject,
    sms: "{companie}: verificarea metrologica a contorului {contor} expira la {data} ({zile}). Contactati-ne pentru programare.",
    email: metrologyEmail("a contorului nr. {contor} expiră", "вашего счётчика № {contor} истекает"),
  },
  metrologyMany: {
    subject: metrologySubject,
    sms: "{companie}: verificarea metrologica a {nr} contoare expira in curand (cel mai devreme {data}). Contactati-ne pentru programare.",
    email: metrologyEmail("a contoarelor dumneavoastră expiră", "ваших счётчиков истекает"),
  },
};

const str = (v: unknown, max: number): string | null => (typeof v === "string" && v.trim() !== "" ? v.replace(/\r\n/g, "\n").slice(0, max) : null);

/** Suprascrierile salvate (JSON) peste valorile implicite: ce lipsește sau e gol revine la textul implicit. */
export function resolvePayerMessages(raw: unknown): PayerMessages {
  const src = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out = {} as PayerMessages;
  for (const k of PAYER_MSG_KEYS) {
    const d = DEFAULT_PAYER_MESSAGES[k];
    const m = src[k] && typeof src[k] === "object" ? (src[k] as Record<string, unknown>) : {};
    out[k] = { sms: str(m.sms, MSG_LIMITS.sms) ?? d.sms, subject: str(m.subject, MSG_LIMITS.subject) ?? d.subject, email: str(m.email, MSG_LIMITS.email) ?? d.email };
  }
  return out;
}

/** Doar ce diferă de textul implicit (ce se salvează în setări). */
export function diffPayerMessages(msgs: PayerMessages): Record<string, Partial<IssueMessage>> {
  const out: Record<string, Partial<IssueMessage>> = {};
  for (const k of PAYER_MSG_KEYS) {
    for (const f of ["sms", "subject", "email"] as const) {
      if (msgs[k][f] !== DEFAULT_PAYER_MESSAGES[k][f]) (out[k] ??= {})[f] = msgs[k][f];
    }
  }
  return out;
}

/** Mesajul gata de trimis: subiectul pe un rând, SMS-ul fără diacritice. */
export function renderPayerMessage(tpl: IssueMessage, vars: Record<string, string>): { subject: string; emailBody: string; sms: string } {
  return {
    subject: renderIssueTemplate(tpl.subject, vars).replace(/\s+/g, " ").trim(),
    emailBody: renderIssueTemplate(tpl.email, vars),
    sms: stripLatinDiacritics(renderIssueTemplate(tpl.sms, vars)),
  };
}

const fmt = (key: string) => key.split("-").reverse().join(".");
const whenRo = (d: number) => (d <= 0 ? "astăzi" : d === 1 ? "mâine" : `peste ${d} zile`);
const whenRu = (d: number) => (d <= 0 ? "сегодня" : d === 1 ? "завтра" : `через ${d} дн.`);

export function contractVars(name: string, company: string, key: string, days: number): Record<string, string> {
  return { nume: name, companie: company || "Apă-Canal", data: fmt(key), zile: whenRo(days), zile_ru: whenRu(days) };
}

/** Un mesaj pe plătitor, cu toate contoarele lui (primul = cel cu scadența cea mai apropiată): șablonul „un contor” sau „mai multe”. */
export function metrologyVars(name: string, company: string, meters: { contor: string; key: string }[], days: number): { key: "metrologyOne" | "metrologyMany"; vars: Record<string, string> } {
  const first = meters[0];
  return {
    key: meters.length > 1 ? "metrologyMany" : "metrologyOne",
    vars: {
      nume: name,
      companie: company || "Apă-Canal",
      contor: first.contor,
      nr: String(meters.length),
      data: fmt(first.key),
      zile: whenRo(days),
      zile_ru: whenRu(days),
      lista: meters.map((m) => `• contor nr. ${m.contor} — ${fmt(m.key)}`).join("\n"),
      lista_ru: meters.map((m) => `• счётчик № ${m.contor} — ${fmt(m.key)}`).join("\n"),
      ani: String(METROLOGY_YEARS),
    },
  };
}

/** Exemplu pentru previzualizare în editor (scadență peste 30 de zile). */
export function samplePayerVars(key: PayerMsgKey): Record<string, string> {
  const days = 30;
  const due = new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  const name = "Ion Popescu";
  const company = "Apă-Canal Cahul";
  if (key === "contract") return contractVars(name, company, due, days);
  const meters = [{ contor: "123456", key: due }];
  if (key === "metrologyMany") meters.push({ contor: "654321", key: due });
  return metrologyVars(name, company, meters, days).vars;
}
