// Piano editoriale (FASE 08). Modulo puro: unisce il piano dei contenuti del motore keyword (piano-contenuti.ts, nel repository) con lo
// stato REALE delle pagine nel Master Registry e con i contenuti del CMS. Gli obiettivi delle tappe restano quelli approvati (≈50, ≈98,
// ≈193, ≈318): qui si misura l'avanzamento, non si cambiano gli obiettivi.
import { CLUSTER, FAMIGLIE, PAGINE, type PaginaPiano } from "@/lib/seo/keyword-intelligence/piano-contenuti";
import { REGISTRO } from "@/lib/seo/registro";
import { OMNIA_AI_ROUTES } from "@/app/sitemap";
import { vociSitemapEstese } from "@/lib/seo/sitemap-estesa";
import type { ContenutoCms } from "./cms/tipi";

/** Riga del CMS per il piano (dall'elenco dell'archivio: testata + titolo e keyword della versione di lavoro). */
export type RigaPianoCms = ContenutoCms & { titolo: string; keyword: string };

/** Pagine pubbliche del sito che non stanno nel registro e che il piano conta (come nel documento 10). */
export const PUBBLICHE_FUORI_REGISTRO = 17;

export const OBIETTIVI_TAPPE = [
  { tappa: 1, obiettivo: 50, nota: "superata: 53 URL in sitemap dal 01/12/2026" },
  { tappa: 2, obiettivo: 98, nota: "" },
  { tappa: 3, obiettivo: 193, nota: "" },
  { tappa: 4, obiettivo: 318, nota: "obiettivo strategico" },
] as const;

export type VocePiano = {
  url: string;
  tipo: string;
  cluster: string;
  nomeCluster: string;
  tappa: number;
  priorita: string;
  stato: string; // stato reale: pubblicata / in revisione (registro) / stato CMS / pianificata
  origine: "registro" | "cms" | "piano";
  dataPrevista: string | null;
  dipendenze: string[];
  keywordPrincipale: string;
};

export function vociPiano(cms: RigaPianoCms[] = []): VocePiano[] {
  const nomeCluster = (id: string) => CLUSTER.find((c) => c.id === id)?.nome ?? id;
  const dalPiano = PAGINE.map((p: PaginaPiano): VocePiano => {
    const r = REGISTRO.find((s) => s.url === p.url);
    const c = cms.find((x) => x.url === p.url);
    return {
      url: p.url,
      tipo: p.tipo,
      cluster: p.cluster,
      nomeCluster: nomeCluster(p.cluster),
      tappa: p.tappa,
      priorita: r?.priorita ?? c?.priorita ?? (p.tappa === 1 ? "P1" : p.tappa === 2 ? "P2" : "P3"),
      stato: r ? (r.stato === "pubblicata" ? "pubblicata" : "in revisione") : c ? c.stato : p.stato === "bloccata" ? "bloccata" : "pianificata",
      origine: r ? "registro" : c ? "cms" : "piano",
      dataPrevista: c?.dataPrevista ?? null,
      dipendenze: p.dipendenze,
      keywordPrincipale: p.keywordPrincipale,
    };
  });
  // contenuti del CMS che il piano non elencava
  const extra = cms
    .filter((c) => !PAGINE.some((p) => p.url === c.url))
    .map((c): VocePiano => ({ url: c.url, tipo: c.tipo, cluster: "vari", nomeCluster: "Contenuti del CMS", tappa: 2, priorita: c.priorita, stato: c.stato, origine: "cms", dataPrevista: c.dataPrevista ?? null, dipendenze: [], keywordPrincipale: c.keyword }));
  return [...dalPiano, ...extra];
}

/** Riconciliazione dei numeri che si confondono facilmente. */
export function riconciliazione() {
  const pubblicate = REGISTRO.filter((s) => s.stato === "pubblicata");
  const inSitemapRegistro = pubblicate.filter((s) => s.indicizzabile).length;
  const famiglie = (t: number) => FAMIGLIE.filter((f) => f.tappa <= t).reduce((s, f) => s + f.quota, 0);
  return {
    schedeRegistro: REGISTRO.length,
    pubblicateRegistro: pubblicate.length,
    urlSitemap: OMNIA_AI_ROUTES.length + inSitemapRegistro + vociSitemapEstese([]).length,
    urlSitemapFissi: OMNIA_AI_ROUTES.length,
    urlSitemapCategorie: vociSitemapEstese([]).length,
    pagineDelPiano: PAGINE.length,
    tappe: OBIETTIVI_TAPPE.map((o) => ({ ...o, pianificateSingolarmente: PAGINE.filter((p) => p.tappa <= o.tappa).length, daFamiglie: famiglie(o.tappa), conteggioPiano: PAGINE.filter((p) => p.tappa <= o.tappa).length + famiglie(o.tappa) + PUBBLICHE_FUORI_REGISTRO })),
  };
}
