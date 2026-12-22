// Indicatori interni della crescita organica (FASE 08). Modulo puro: si calcolano dal Master Registry, dall'elenco statico della sitemap
// e dal piano dei contenuti, cioè dalle stesse fonti che generano il sito. Nessuna chiamata esterna, nessun database.
//
// Quattro stati che la console tiene SEPARATI e non confonde mai:
//   pubblicata       la pagina esiste in produzione (stato «pubblicata» nel registro);
//   indicizzabile    pubblicata e senza noindex;
//   in sitemap       compare in /sitemap.xml (pagine fisse, registro, sotto-HUB, HUB dinamici e contenuti del CMS pubblicati):
//                    86-bis: si conta con vociSitemapOmniaAi, la STESSA funzione di src/app/sitemap.ts, con l'elenco dei contenuti CMS
//                    pubblicati (indiceSicuro): ogni pubblicazione, archiviazione o ripristino aggiorna i contatori da sé;
//   indicizzata      presente nell'indice di Google: lo dice SOLO Search Console (URL Inspection o report), mai questo modulo.
import { REGISTRO, daIndicizzare, schedaPerUrl, visibile } from "@/lib/seo/registro";
import { AMBITO_REGISTRO } from "@/lib/seo/ambito";
import type { SchedaPagina } from "@/lib/seo/registro-tipi";
import { lottoDi } from "@/lib/seo/lotti";
import { analisiGrafo, PER_PAGINA_HUB } from "@/lib/seo/grafo-navigazione";
import { totalePagine } from "@/lib/seo/paginazione";
import { OMNIA_AI_ROUTES } from "@/app/sitemap";
import { vociSitemapEstese, vociSitemapOmniaAi, type OrigineSitemap } from "@/lib/seo/sitemap-estesa";
import { ambitoConCms, TIPOLOGIE_CMS, type PubblicatoCms } from "@/lib/seo/ambito";

/** Giorni oltre i quali una fonte normativa va ricontrollata (regola editoriale interna, modificabile qui). */
export const GIORNI_RICONTROLLO_FONTI = 180;

export type Indicatori = {
  pubblicate: number;
  indicizzabili: number;
  urlSitemap: number;
  urlSitemapRegistro: number;
  urlSitemapFissi: number;
  /** sotto-HUB per categoria con almeno una guida: la stessa funzione della sitemap (CMS pubblico spento = nessun contenuto CMS) */
  urlSitemapCategorie: number;
  inRevisione: number;
  bozze: number;
  perTipo: Record<string, { pubblicate: number; totali: number }>;
  fontiDaRicontrollare: { id: string; url: string; fonte: string; verificataIl: string }[];
  verificheMancanti: { id: string; url: string; motivo: string }[];
  hub: { id: string; url: string; figliePubblicate: number; figlieTotali: number; soglia: number; pagine: number }[];
  orfane: string[];
  irraggiungibili: string[];
  profonditaMassima: number;
  /** @deprecated FASE 09: sostituito da riferimentiEditoriali (stesso contenuto, più i collegamenti nei testi). */
  collegamentiNonRisolti: { da: string; verso: string }[];
  /** Riferimenti verso pagine NON pubblicate: il sito NON li mostra (diventano testo semplice o vengono omessi). Promemoria editoriali. */
  riferimentiEditoriali: { da: string; verso: string; dove: "correlati" | "testo" }[];
  /** Collegamenti che il sito RENDEREBBE verso percorsi che non esistono: questi sì sarebbero link rotti pubblici. */
  collegamentiPubbliciRotti: { da: string; verso: string }[];
  // ───── 86-bis: contenuti del CMS ed Editorial Factory, distinti dal registro statico ─────
  /** pagine pubblicate: registro statico (= «pubblicate»), contenuti del CMS, totale (pagine fisse e HUB dinamici esclusi) */
  pubblicateCms: number;
  pubblicateTotali: number;
  indicizzabiliCms: number;
  indicizzabiliTotali: number;
  /** URL della sitemap per origine (somma = urlSitemap) */
  sitemapPerOrigine: Record<OrigineSitemap, number>;
  /** contenuti CMS pubblicati per tipologia del CMS (guida, confronto, Magazine…) */
  perTipoCms: Record<string, { pubblicate: number; indicizzabili: number }>;
  /** HUB dinamici delle tipologie del CMS (/confronti, /magazine…): online solo con almeno un contenuto indicizzabile */
  hubDinamici: { url: string; contenuti: number; online: boolean }[];
  /** URL ripetuti nella sitemap (deve restare vuoto) */
  sitemapDuplicati: string[];
};

const PRODUZIONE = { VERCEL: "1", VERCEL_ENV: "production" };

/** Tutti i collegamenti [testo](/percorso) presenti nel contenuto di una pagina (qualsiasi blocco, qualsiasi profondità). */
function collegamentiNelTesto(valore: unknown, out: string[] = []): string[] {
  if (typeof valore === "string") for (const m of valore.matchAll(/\[[^\]]+\]\((\/[^)\s]*)\)/g)) out.push(m[1]);
  else if (Array.isArray(valore)) for (const v of valore) collegamentiNelTesto(v, out);
  else if (valore && typeof valore === "object") for (const v of Object.values(valore)) collegamentiNelTesto(v, out);
  return out;
}

/**
 * `pubblicati` = contenuti CMS pubblicati, dall'indice pubblico (indiceSicuro): con l'elenco vuoto i numeri sono quelli del solo registro.
 * Le pagine del registro TRASFERITE al CMS (tipo «pagina_registro») restano pagine del registro: l'indice pubblico non le elenca tra i
 * contenuti, quindi non si contano due volte.
 */
export function calcolaIndicatori(oggi: Date, registro: SchedaPagina[] = REGISTRO, pubblicati: PubblicatoCms[] = []): Indicatori {
  const pubblicate = registro.filter((s) => s.stato === "pubblicata");
  const perTipo: Indicatori["perTipo"] = {};
  for (const s of registro) {
    perTipo[s.tipo] ??= { pubblicate: 0, totali: 0 };
    perTipo[s.tipo].totali++;
    if (s.stato === "pubblicata") perTipo[s.tipo].pubblicate++;
  }
  const limite = oggi.getTime() - GIORNI_RICONTROLLO_FONTI * 24 * 60 * 60 * 1000;
  const fontiDaRicontrollare = pubblicate.flatMap((s) =>
    s.fonti.filter((f) => Date.parse(`${f.verificataIl}T00:00:00Z`) < limite).map((f) => ({ id: s.id, url: s.url, fonte: f.titolo, verificataIl: f.verificataIl })),
  );
  // pagine pubblicate con blocchi normativi ma senza controllo documentale o revisione normativa registrati
  const verificheMancanti = pubblicate
    .filter((s) => s.fonti.length > 0 && !(s.controlli ?? []).length && !(s.revisioni ?? []).some((r) => r.ambito === "normativa"))
    .map((s) => ({ id: s.id, url: s.url, motivo: `fonti citate senza controllo documentale registrato (lotto ${lottoDi(s.id) ?? "?"})` }));
  const ids = new Set(registro.map((s) => s.id));
  const pubblicateIds = new Set(pubblicate.map((s) => s.id));
  const collegamentiNonRisolti = pubblicate.flatMap((s) => s.collegamenti.filter((c) => !c.startsWith("/") && (!ids.has(c) || !pubblicateIds.has(c))).map((c) => ({ da: s.url, verso: c })));
  // FASE 09 M1 (3.6): distinguere i promemoria editoriali (non mostrati) dai collegamenti pubblici rotti (mostrati verso il nulla)
  const percorsiPubblici = new Set([...OMNIA_AI_ROUTES.map((r) => r.path), ...registro.filter((s) => visibile(s, PRODUZIONE)).map((s) => s.url), ...vociSitemapEstese(pubblicati).map((v) => v.path)]);
  const riferimentiEditoriali: Indicatori["riferimentiEditoriali"] = [];
  const collegamentiPubbliciRotti: Indicatori["collegamentiPubbliciRotti"] = [];
  for (const s of registro.filter((x) => visibile(x, PRODUZIONE))) {
    for (const c of s.collegamenti) {
      if (c.startsWith("/")) {
        if (!percorsiPubblici.has(c)) collegamentiPubbliciRotti.push({ da: s.url, verso: c });
      } else if (!ids.has(c)) collegamentiPubbliciRotti.push({ da: s.url, verso: c });
      else if (!visibile(registro.find((x) => x.id === c)!, PRODUZIONE)) riferimentiEditoriali.push({ da: s.url, verso: registro.find((x) => x.id === c)!.url, dove: "correlati" });
    }
    let testo: string[] = [];
    try {
      testo = collegamentiNelTesto(AMBITO_REGISTRO.contenutoDi(s.id));
    } catch {
      testo = [];
    }
    for (const u of new Set(testo)) {
      const dest = schedaPerUrl(u);
      if (dest && !visibile(dest, PRODUZIONE)) riferimentiEditoriali.push({ da: s.url, verso: u, dove: "testo" });
      else if (!dest && !percorsiPubblici.has(u)) collegamentiPubbliciRotti.push({ da: s.url, verso: u });
    }
  }
  // 86-bis: schede del CMS pubblicate (stessa conversione del sito), aggiunte al registro per HUB, grafo e collegamenti
  const schedeCms = pubblicati.length ? ambitoConCms(pubblicati).registro.filter((s) => s.id.startsWith("cms-")) : [];
  const conCms = [...registro, ...schedeCms];
  const hub = registro
    .filter((s) => s.tipo === "hub")
    .map((h) => {
      const figlie = conCms.filter((s) => s.genitore === h.id);
      const pub = figlie.filter((s) => s.stato === "pubblicata").length;
      return { id: h.id, url: h.url, figliePubblicate: pub, figlieTotali: figlie.length, soglia: PER_PAGINA_HUB, pagine: totalePagine(pub) };
    });
  // grafo: i contenuti del CMS sotto un HUB dinamico (/confronti, /magazine…) sono collegati dal loro indice, che il grafo del registro non
  // conosce: non sono orfani né irraggiungibili per questo; l'indice stesso è elencato tra gli HUB dinamici
  const g0 = analisiGrafo(conCms);
  const sottoIndice = (u: string) => schedeCms.some((s) => s.url === u) && Object.values(TIPOLOGIE_CMS).some((x) => x.genitore === undefined && u.startsWith(x.prefisso));
  const g = { ...g0, orfane: g0.orfane.filter((u) => !sottoIndice(u)), irraggiungibili: g0.irraggiungibili.filter((u) => !sottoIndice(u)) };
  // sitemap: la STESSA funzione di src/app/sitemap.ts (vociSitemapOmniaAi); per i test con un registro di prova si usa quel registro
  const voci = registro === REGISTRO ? vociSitemapOmniaAi(pubblicati, OMNIA_AI_ROUTES) : [
    ...OMNIA_AI_ROUTES.map((r) => ({ path: r.path, origine: "fissa" as const })),
    ...registro.filter(daIndicizzare).map((s) => ({ path: s.url, origine: "registro" as const })),
    ...vociSitemapOmniaAi(pubblicati, []).filter((v) => v.origine !== "registro"),
  ];
  const sitemapPerOrigine: Record<OrigineSitemap, number> = { fissa: 0, registro: 0, categoria_guide: 0, indice_cms: 0, categoria_magazine: 0, cms: 0 };
  for (const v of voci) sitemapPerOrigine[v.origine]++;
  const visti = new Set<string>();
  const sitemapDuplicati = voci.flatMap((v) => (visti.has(v.path) ? [v.path] : (visti.add(v.path), [])));
  const urlSitemapRegistro = sitemapPerOrigine.registro;
  const urlSitemapCategorie = sitemapPerOrigine.categoria_guide;
  const cmsIndicizzabili = pubblicati.filter((p) => p.tipo !== "pagina_registro" && p.dati.indicizzabile !== false && !registro.some((s) => s.url === p.url));
  const perTipoCms: Indicatori["perTipoCms"] = {};
  for (const p of pubblicati.filter((x) => x.tipo !== "pagina_registro" && !registro.some((s) => s.url === x.url))) {
    perTipoCms[p.tipo] ??= { pubblicate: 0, indicizzabili: 0 };
    perTipoCms[p.tipo].pubblicate++;
    if (p.dati.indicizzabile !== false) perTipoCms[p.tipo].indicizzabili++;
  }
  const pubblicateCms = Object.values(perTipoCms).reduce((s, x) => s + x.pubblicate, 0);
  const hubDinamici = (Object.values(TIPOLOGIE_CMS) as { prefisso: string; genitore: string | undefined }[])
    .filter((x) => x.genitore === undefined)
    .map((x) => {
      const url = x.prefisso.slice(0, -1);
      const contenuti = cmsIndicizzabili.filter((p) => p.url.startsWith(x.prefisso)).length;
      return { url, contenuti, online: voci.some((v) => v.path === url) };
    });
  const indicizzabiliRegistro = pubblicate.filter((s) => s.indicizzabile).length;
  return {
    pubblicate: pubblicate.length,
    indicizzabili: indicizzabiliRegistro,
    urlSitemap: voci.length,
    urlSitemapRegistro,
    urlSitemapFissi: sitemapPerOrigine.fissa,
    urlSitemapCategorie,
    inRevisione: registro.filter((s) => s.stato === "in_revisione").length,
    bozze: registro.filter((s) => s.stato === "bozza").length,
    perTipo,
    fontiDaRicontrollare,
    verificheMancanti,
    hub,
    orfane: g.orfane,
    irraggiungibili: g.irraggiungibili,
    profonditaMassima: g.profonditaMassima,
    collegamentiNonRisolti,
    riferimentiEditoriali,
    collegamentiPubbliciRotti,
    pubblicateCms,
    pubblicateTotali: pubblicate.length + pubblicateCms,
    indicizzabiliCms: cmsIndicizzabili.length,
    indicizzabiliTotali: indicizzabiliRegistro + cmsIndicizzabili.length,
    sitemapPerOrigine,
    perTipoCms,
    hubDinamici,
    sitemapDuplicati,
  };
}
