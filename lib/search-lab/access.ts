/**
 * „Laborator căutare” (proiectul de curs APA): pagină de cercetare vizibilă DOAR pentru acest cont, indiferent de rol sau permisiuni (nici administratorii nu o văd).
 * Verificarea se face pe server (pagina dă 404 pentru oricine altcineva); meniul doar o reflectă.
 * Contul se poate schimba din setările serverului: SEARCH_LAB_EMAIL (o adresă sau mai multe, separate prin virgulă).
 */
export const DEFAULT_SEARCH_LAB_EMAIL = "stefanracu012@gmail.com,test@gmail.com";

const owners = (): string[] =>
  (process.env.SEARCH_LAB_EMAIL || DEFAULT_SEARCH_LAB_EMAIL)
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

export const canUseSearchLab = (email: string | null | undefined): boolean => !!email && owners().includes(email.trim().toLowerCase());
