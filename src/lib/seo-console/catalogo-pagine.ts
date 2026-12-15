// AUT-5 QUATER — catalogo delle pagine di OMNIA AI per l'abbinamento delle proposte: registro delle pagine (pubblicate), piano dei
// contenuti (tipologia, cluster, intento, keyword e stato), pagine pubblicate dal CMS e Magazine, voci del piano in console.
// Distingue le pagine PUBBLICATE da quelle soltanto PIANIFICATE.
import { REGISTRO } from "@/lib/seo/registro";
import { PAGINE } from "@/lib/seo/keyword-intelligence/piano-contenuti";
import { costruisciCatalogo, type PaginaCatalogo, type VoceCatalogo } from "./abbinamento";
import type { PaginaConfronto } from "./cannibalizzazione";

/** Voci statiche: registro delle pagine (con stato) e piano dei contenuti (tipologia, cluster, intento, keyword, stato). */
export const vociStatiche = (): VoceCatalogo[] => [
  ...REGISTRO.map((s) => ({ url: s.url, titolo: s.etichetta, tipo: s.tipo, stato: s.stato })),
  ...PAGINE.map((p) => ({ url: p.url, titolo: null, tipo: p.tipo, stato: p.stato, cluster: p.cluster, intento: p.intento, keyword: p.keywordPrincipale, secondarie: p.keywordSecondarie })),
];

/**
 * Catalogo completo per le azioni della console: voci statiche più le pagine pubblicate lette dal database (CMS, Magazine) e le voci
 * del piano in console (senza stato: «pianificata» salvo che un'altra fonte le dia pubblicate).
 */
export function catalogoOmnia(dinamiche: { pagine?: { url: string; titolo: string; magazine?: boolean }[]; vociPiano?: { url: string; keyword: string | null }[] } = {}): PaginaCatalogo[] {
  return costruisciCatalogo([
    ...vociStatiche(),
    ...(dinamiche.pagine ?? []).map((p) => ({ url: p.url, titolo: p.titolo, tipo: p.magazine ? "magazine" : null, stato: "pubblicata" })),
    ...(dinamiche.vociPiano ?? []).map((v) => ({ url: v.url, keyword: v.keyword, stato: "pianificata" })),
  ]);
}

/** Catalogo ricavato dalle sole pagine di confronto (compatibilità: chi non passa un catalogo). Registro, CMS e Magazine = pubblicate. */
export function catalogoDaConfronto(pagine: PaginaConfronto[]): PaginaCatalogo[] {
  return costruisciCatalogo(
    pagine.map((p) => ({
      url: p.url,
      titolo: p.fonte === "piano" ? null : p.titolo,
      tipo: p.fonte === "magazine" ? "magazine" : null,
      stato: p.fonte === "piano" ? "pianificata" : "pubblicata",
      cluster: p.cluster ?? null,
      intento: p.intento ?? null,
      keyword: p.keyword ?? (p.fonte === "piano" ? p.titolo : null),
    })),
  );
}
