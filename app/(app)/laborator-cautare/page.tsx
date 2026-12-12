import { notFound } from "next/navigation";
import { requireUser } from "@/lib/dal";
import { canUseSearchLab } from "@/lib/search-lab/access";
import SearchLab from "@/app/components/SearchLab";

export const dynamic = "force-dynamic";

/**
 * „Laborator căutare” — pagina de cercetare a proiectului de curs APA (lib/search-lab/). O vede doar contul din lib/search-lab/access.ts;
 * pentru oricine altcineva răspunsul este 404, ca și cum pagina nu ar exista. Rulează pe date generate în browser, nu citește clienții reali.
 */
export default async function SearchLabPage() {
  const user = await requireUser();
  if (!canUseSearchLab(user.email)) notFound();
  return <SearchLab />;
}
