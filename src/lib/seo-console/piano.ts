// Piano editoriale (FASE 08). Modulo puro: unisce il piano dei contenuti del motore keyword (piano-contenuti.ts, nel repository) con lo
// stato REALE delle pagine nel Master Registry e con i contenuti del CMS. Gli obiettivi delle tappe restano quelli approvati (≈50, ≈98,
// ≈193, ≈318): qui si misura l'avanzamento, non si cambiano gli obiettivi.
import { CLUSTER, FAMIGLIE, PAGINE, type PaginaPiano } from "@/lib/seo/keyword-intelligence/piano-contenuti";
import { REGISTRO } from "@/lib/seo/registro";
import { OMNIA_AI_ROUTES } from "@/app/sitemap";
import { vociSitemapOmniaAi } from "@/lib/seo/sitemap-estesa";
import type { PubblicatoCms } from "@/lib/seo/ambito";
import { TIPI_CMS, urlValido, type ContenutoCms, type TipoCms } from "./cms/tipi";
import type { OrigineVoce, RigaPianoDb } from "./piano-archivio";
import { censimentoTrasferibili } from "./trasferimento";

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
  stato: string; // stato reale: pubblicata / in revisione (registro) / stato CMS / pianificata / bloccata
  origine: "registro" | "cms" | "piano";
  dataPrevista: string | null;
  dipendenze: string[];
  keywordPrincipale: string;
  // FASE 09 M1: piano operativo
  keywordSecondarie: string[];
  intento: string | null;
  note: string | null;
  motivazione: string | null;
  /** chi ha proposto la voce: piano del codice, console, Competitor Intelligence, GEO, motore, report */
  origineVoce: OrigineVoce;
  /** revisione della pianificazione salvata (null = mai modificata dalla console) */
  revisionePiano: number | null;
  contenutoId: string | null;
  revisioneCms: number | null;
  /** tipologia del CMS ricavata dall'URL, se l'URL appartiene a una tipologia gestita dal CMS */
  tipoCms: TipoCms | null;
  azioni: AzionePiano[];
};

/**
 * Azioni ammesse dallo STATO reale (nessuna azione «finta»): la pagina mostra solo queste. Approvare e pubblicare si fanno nella scheda del
 * contenuto, dove si vede l'impronta della versione approvata; agenti AI e lotti non approvano né pubblicano.
 */
export type AzionePiano = "visualizza" | "pianifica" | "crea_bozza" | "modifica" | "anteprima" | "invia_in_verifica" | "approva" | "pubblica" | "archivia" | "trasferisci" | "genera";

let _trasferibili: Set<string> | null = null;
/** id delle schede del registro trasferibili al CMS (censimento puro, calcolato una volta). */
function trasferibili(): Set<string> {
  return (_trasferibili ??= new Set(censimentoTrasferibili().filter((c) => c.trasferibile).map((c) => c.id)));
}

export function tipoCmsDaUrl(url: string): TipoCms | null {
  for (const [t, d] of Object.entries(TIPI_CMS) as [TipoCms, (typeof TIPI_CMS)[TipoCms]][]) {
    if (url.startsWith(d.prefisso) && urlValido(t, url)) return t;
  }
  return null;
}

export function azioniPerStato(v: Pick<VocePiano, "origine" | "stato" | "tipoCms" | "contenutoId"> & { trasferibile?: boolean }): AzionePiano[] {
  if (v.origine === "registro") {
    // «Trasferisci» solo per le pagine che il censimento dichiara trasferibili (mai HUB, strumenti o pagine con blocchi non gestiti)
    const tr: AzionePiano[] = v.trasferibile ? ["trasferisci"] : [];
    return v.stato === "pubblicata" ? ["visualizza", "pianifica", ...tr] : ["pianifica", ...tr];
  }
  if (v.origine === "cms" && v.contenutoId) {
    const base: AzionePiano[] = ["modifica", "anteprima", "pianifica"];
    if (v.stato === "pianificato" || v.stato === "bozza" || v.stato === "da_aggiornare") base.push("genera");
    if (v.stato === "bozza") base.push("invia_in_verifica"); // regola del workflow: solo dalla bozza (da «pianificato» si passa dalla modifica)
    if (v.stato === "verifica" || v.stato === "in_approvazione") base.push("approva");
    if (v.stato === "approvato") base.push("pubblica");
    if (v.stato === "pubblicato") base.push("visualizza");
    if (v.stato !== "archiviato") base.push("archivia");
    return base;
  }
  if (v.stato === "bloccata") return ["pianifica"];
  return v.tipoCms ? ["pianifica", "crea_bozza", "genera"] : ["pianifica"];
}

export function vociPiano(cms: RigaPianoCms[] = [], db: RigaPianoDb[] = []): VocePiano[] {
  const nomeCluster = (id: string) => CLUSTER.find((c) => c.id === id)?.nome ?? id;
  const perUrl = new Map(db.map((d) => [d.url, d]));
  const cmsPerUrl = new Map(cms.map((c) => [c.url, c]));
  const costruisci = (base: { url: string; tipo: string; cluster: string; tappa: number; dipendenze: string[]; keywordPrincipale: string; keywordSecondarie: string[]; intento: string | null; statoPiano: string | null }): VocePiano => {
    const r = REGISTRO.find((s) => s.url === base.url);
    const d = perUrl.get(base.url);
    const c = (d?.contenutoId ? cms.find((x) => x.id === d.contenutoId) : undefined) ?? cmsPerUrl.get(base.url);
    const tipoCms = tipoCmsDaUrl(base.url);
    const cluster = d?.cluster ?? base.cluster;
    const voce: VocePiano = {
      url: base.url,
      tipo: d?.tipo ?? base.tipo,
      cluster,
      nomeCluster: nomeCluster(cluster),
      tappa: base.tappa,
      // un contenuto collegato ha priorità e data allineate dal database; senza collegamento vale la pianificazione salvata
      priorita: r?.priorita ?? c?.priorita ?? d?.priorita ?? (base.tappa === 1 ? "P1" : base.tappa === 2 ? "P2" : "P3"),
      stato: r ? (r.stato === "pubblicata" ? "pubblicata" : "in revisione") : c ? c.stato : base.statoPiano === "bloccata" ? "bloccata" : "pianificata",
      origine: r ? "registro" : c ? "cms" : "piano",
      dataPrevista: c?.dataPrevista ?? d?.dataPrevista ?? null,
      dipendenze: d?.dipendenze ?? base.dipendenze,
      keywordPrincipale: d?.keywordPrincipale ?? base.keywordPrincipale,
      keywordSecondarie: d?.keywordSecondarie ?? base.keywordSecondarie,
      intento: d?.intento ?? base.intento,
      note: d?.note ?? null,
      motivazione: d?.motivazione ?? null,
      origineVoce: d?.origine ?? "piano",
      revisionePiano: d?.revisione ?? null,
      contenutoId: c?.id ?? null,
      revisioneCms: c?.revisione ?? null,
      tipoCms,
      azioni: [],
    };
    voce.azioni = azioniPerStato({ ...voce, trasferibile: !!r && trasferibili().has(r.id) });
    return voce;
  };
  const dalPiano = PAGINE.map((p: PaginaPiano) => costruisci({ url: p.url, tipo: p.tipo, cluster: p.cluster, tappa: p.tappa, dipendenze: p.dipendenze, keywordPrincipale: p.keywordPrincipale, keywordSecondarie: p.keywordSecondarie, intento: p.intento, statoPiano: p.stato }));
  const noti = new Set(PAGINE.map((p) => p.url));
  // voci aggiunte dalla console (o da Competitor/GEO/motore, dopo approvazione) e contenuti del CMS che il piano non elencava
  const dallaConsole = db.filter((d) => !noti.has(d.url)).map((d) => costruisci({ url: d.url, tipo: d.tipo, cluster: d.cluster ?? "vari", tappa: 2, dipendenze: d.dipendenze, keywordPrincipale: d.keywordPrincipale ?? "", keywordSecondarie: d.keywordSecondarie, intento: d.intento, statoPiano: null }));
  for (const d of dallaConsole) noti.add(d.url);
  const extra = cms.filter((c) => !noti.has(c.url)).map((c) => costruisci({ url: c.url, tipo: c.tipo, cluster: "vari", tappa: 2, dipendenze: [], keywordPrincipale: c.keyword, keywordSecondarie: [], intento: null, statoPiano: null }));
  return [...dalPiano, ...dallaConsole, ...extra].map((v) => (v.cluster === "vari" && v.origine === "cms" && !perUrl.has(v.url) ? { ...v, nomeCluster: "Contenuti del CMS" } : v));
}

/**
 * Riconciliazione dei numeri che si confondono facilmente. 86-bis: gli URL in sitemap si contano con la STESSA funzione della sitemap
 * pubblica (vociSitemapOmniaAi) e con i contenuti CMS pubblicati: prima il conteggio vedeva solo il registro (59 contro 67 reali).
 */
export function riconciliazione(pubblicati: PubblicatoCms[] = []) {
  const pubblicate = REGISTRO.filter((s) => s.stato === "pubblicata");
  const famiglie = (t: number) => FAMIGLIE.filter((f) => f.tappa <= t).reduce((s, f) => s + f.quota, 0);
  const voci = vociSitemapOmniaAi(pubblicati, OMNIA_AI_ROUTES);
  const conta = (o: string) => voci.filter((v) => v.origine === o).length;
  return {
    schedeRegistro: REGISTRO.length,
    pubblicateRegistro: pubblicate.length,
    urlSitemap: voci.length,
    urlSitemapFissi: conta("fissa"),
    urlSitemapCategorie: conta("categoria_guide"),
    urlSitemapCms: conta("cms"),
    urlSitemapHubDinamici: conta("indice_cms") + conta("categoria_magazine"),
    pagineDelPiano: PAGINE.length,
    tappe: OBIETTIVI_TAPPE.map((o) => ({ ...o, pianificateSingolarmente: PAGINE.filter((p) => p.tappa <= o.tappa).length, daFamiglie: famiglie(o.tappa), conteggioPiano: PAGINE.filter((p) => p.tappa <= o.tappa).length + famiglie(o.tappa) + PUBBLICHE_FUORI_REGISTRO })),
  };
}
