import "server-only";
import { getCurrentUser, type CurrentUser } from "./dal";
import { can } from "./permissions";

/**
 * Accesul la pagina Integrare API și la rutele ei de citire / administrare (răspunde cu JSON, nu cu redirect):
 *  - „view” / „edit” (vezi starea, reia datele păstrate): permisiunea „Administrare contoare” (meters.manage), ca pagina LoRaWAN;
 *  - „delete” (șterge datele păstrate, resetează verificarea continuității): doar administratorii.
 * Ruta de primire `POST /api/integration` NU trece pe aici: are tokenul ei (INTEGRATION_TOKEN).
 */
export type IntegrationAction = "view" | "edit" | "delete";
export type Guard = { user: CurrentUser } | { res: Response };

export const isIntegrationAdmin = (u: Pick<CurrentUser, "role" | "permissions">): boolean => u.role === "ADMIN" || u.permissions.includes("admin");

export function integrationCan(u: CurrentUser): { view: boolean; edit: boolean; delete: boolean } {
  const view = can(u, "meters.manage");
  return { view, edit: view, delete: view && isIntegrationAdmin(u) };
}

export async function integrationGuard(action: IntegrationAction = "view"): Promise<Guard> {
  const user = await getCurrentUser();
  if (!user) return { res: Response.json({ error: "Autentificare necesară." }, { status: 401 }) };
  if (!integrationCan(user)[action]) return { res: Response.json({ error: "Fără permisiune." }, { status: 403 }) };
  return { user };
}

export const actorOf = (u: CurrentUser) => ({ id: u.id, name: u.name, role: u.role, isSuperAdmin: u.isSuperAdmin });
