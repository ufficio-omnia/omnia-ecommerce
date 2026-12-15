// Anteprima PRIVATA completa (AUT-2 BIS). Modulo PURO: costruisce l'ambito di rendering di una bozza con le STESSE funzioni del sito
// (ambitoConCms, schedaDaCms, schedaTrasferita, visualiValidi), così la console mostra la pagina con PaginaRegistro e CorpoComposto:
// un solo sistema grafico. Nulla di quello che si costruisce qui arriva al sito pubblico: serve solo alla pagina /anteprima-seo.
import { ambitoConCms, idSchedaCms, type Ambito, type FiguraPubblica, type PubblicatoCms } from "@/lib/seo/ambito";
import { REGISTRO } from "@/lib/seo/registro";
import type { ContenutoCms, DatiVersione } from "./cms/tipi";

/** Figure della console: la rotta PRIVATA (solo amministratori, anche in bozza), mai /media/seo. */
export const SRC_FIGURA_PRIVATA = (id: string) => `/seo-geo/visual/${id}`;

/**
 * Ambito di una bozza del CMS (versione di lavoro o una versione precisa). Le date sono quelle di oggi: una bozza non ha date di
 * pubblicazione. Una «pagina_registro» si mostra come pagina trasferita (scheda del registro + testi della bozza), le altre come schede
 * del CMS; registro e altre pagine restano quelli del sito.
 */
export function ambitoAnteprimaCms(x: Pick<ContenutoCms, "id" | "url" | "tipo">, dati: DatiVersione, versione: number, oggi: string): { ambito: Ambito; id: string } {
  const p: PubblicatoCms = {
    id: x.id,
    tipo: x.tipo as PubblicatoCms["tipo"],
    url: x.url,
    versione,
    pubblicatoIl: oggi,
    aggiornatoIl: oggi,
    dati: { ...dati, immagini: dati.immagini as FiguraPubblica[] | undefined },
  };
  if (x.tipo === "pagina_registro") {
    const base = REGISTRO.find((s) => s.url === x.url);
    if (!base) throw new Error(`pagina del registro inesistente: ${x.url}`);
    const ambito = ambitoConCms([p], [], [{ url: x.url, contenutoId: x.id, pubblicataIl: base.pubblicataIl ?? null, aggiornataIl: base.aggiornataIl, genitore: base.genitore ?? null }]);
    return { ambito, id: base.id };
  }
  const avvisi: string[] = [];
  const ambito = ambitoConCms([p], avvisi);
  if (avvisi.length) throw new Error(avvisi[0]);
  return { ambito, id: idSchedaCms(p) };
}
