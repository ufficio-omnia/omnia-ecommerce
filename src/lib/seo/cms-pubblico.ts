// Lettura PUBBLICA dei contenuti del CMS (FASE 08 BIS). Solo server.
//
// - SPENTA di base: senza SEO_CMS_PUBBLICO=1 il sito non interroga il database e si comporta esattamente come oggi (solo registro).
// - Chiave anonima e due sole funzioni (seo_cms_elenco_pubblicati, seo_cms_pubblicato): il sito vede SOLO le versioni pubblicate (e gli
//   URL archiviati con il loro esito), mai bozze né tabelle. Nessuna service role nel sito pubblico.
// - INDICE prima di tutto: una pagina /guide/<slug> o /glossario/<slug> interroga il database solo se il suo URL è nell'indice in
//   cache. Un URL inventato risponde 404 senza query e senza riempire la cache.
// - Cache dei dati di Next con tag: «seo-cms» (indice: HUB, correlati, sitemap, instradamento) e «seo-cms:url:<url>» (la pagina).
//   La pubblicazione dalla console li svuota SUBITO (updateTag); nessun polling, nessuna scadenza a tempo.
// - Errori: negli HUB e nella sitemap l'indice in errore → solo registro (le pagine del registro non dipendono mai dal CMS); per una
//   pagina del CMS l'errore temporaneo → eccezione (500, non 404). Le eccezioni non entrano in cache (unstable_cache non le conserva).
import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { ambitoConCms, AMBITO_REGISTRO, type Ambito, type PubblicatoCms, type TipoContenutoCms, type TrasferitoCms } from "./ambito";
import { REGISTRO } from "./registro";

export const TAG_CMS = "seo-cms";
export const tagUrlCms = (url: string) => `seo-cms:url:${url}`;

type Ambiente = Record<string, string | undefined>;
export const cmsPubblicoAttivo = (env: Ambiente = process.env) => env.SEO_CMS_PUBBLICO === "1";

export class ErroreTemporaneoCms extends Error {}

export type Archiviato = { url: string; esito: "404" | "redirect"; redirect: string | null };
/**
 * pubblicati: contenuti del CMS con un URL proprio (mai «pagina_registro»); archiviati: idem; trasferiti: pagine del registro trasferite
 * e attive con la loro versione pubblicata (meta), servite al posto dei testi del registro (FASE 09).
 */
export type IndiceCms = { pubblicati: PubblicatoCms[]; archiviati: Archiviato[]; trasferiti: (TrasferitoCms & { pubblicato: PubblicatoCms })[] };
const INDICE_VUOTO: IndiceCms = { pubblicati: [], archiviati: [], trasferiti: [] };

function db() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** PGRST202 / 42883 = funzione assente (CMS non ancora installato nel database): equivale a «nessun contenuto», non a un guasto. */
const nonInstallato = (codice?: string) => codice === "PGRST202" || codice === "42883";

type RigaIndice = { id: string; tipo: TipoContenutoCms; url: string; versione: number | null; pubblicato_il: string; aggiornato_il: string; meta: PubblicatoCms["dati"] | null; stato: "pubblicato" | "archiviato"; esito: "404" | "redirect" | null; redirect_a: string | null };

const indiceInCache = unstable_cache(
  async (): Promise<IndiceCms> => {
    // FASE 09 TER: interruttore amministrativo «disabilita CMS pubblico» (effetto immediato: la console svuota il tag «seo-cms»).
    // Funzione assente (0149 non installata) = interruttore spento; errore temporaneo = eccezione come per l'indice.
    const spento = await db().rpc("seo_cms_disabilitato");
    if (spento.error && !nonInstallato(spento.error.code)) throw new ErroreTemporaneoCms("interruttore del CMS non disponibile");
    if (spento.data === true) return INDICE_VUOTO;
    const { data, error } = await db().rpc("seo_cms_elenco_pubblicati");
    if (error) {
      if (nonInstallato(error.code)) return INDICE_VUOTO;
      throw new ErroreTemporaneoCms("indice del CMS non disponibile");
    }
    const righe = (data ?? []) as RigaIndice[];
    // trasferimenti attivi (FASE 09): funzione assente (0149 non installata) = nessun trasferimento
    const tr = await db().rpc("seo_trasferimenti_attivi");
    if (tr.error && !nonInstallato(tr.error.code)) throw new ErroreTemporaneoCms("trasferimenti non disponibili");
    const attivi = ((tr.error ? [] : tr.data) ?? []) as { url: string; contenuto_id: string; pubblicata_il: string | null; aggiornata_il: string | null; genitore: string | null }[];
    const pubblicati = righe.filter((r) => r.stato === "pubblicato" && r.meta).map((r) => ({ id: r.id, tipo: r.tipo, url: r.url, versione: r.versione!, pubblicatoIl: r.pubblicato_il, aggiornatoIl: r.aggiornato_il, dati: r.meta! }));
    return {
      pubblicati: pubblicati.filter((p) => p.tipo !== "pagina_registro"),
      archiviati: righe.filter((r) => r.stato === "archiviato" && r.tipo !== "pagina_registro").map((r) => ({ url: r.url, esito: r.esito ?? "404", redirect: r.redirect_a })),
      trasferiti: attivi.flatMap((t) => {
        const p = pubblicati.find((x) => x.id === t.contenuto_id && x.tipo === "pagina_registro" && x.url === t.url);
        return p && REGISTRO.some((s) => s.url === t.url) ? [{ url: t.url, contenutoId: t.contenuto_id, pubblicataIl: t.pubblicata_il, aggiornataIl: t.aggiornata_il, genitore: t.genitore, pubblicato: p }] : [];
      }),
    };
  },
  ["seo-cms-indice"],
  { tags: [TAG_CMS] },
);

/** Indice per le pagine del CMS: l'errore temporaneo passa (500). */
export async function indiceCms(): Promise<IndiceCms> {
  if (!cmsPubblicoAttivo()) return INDICE_VUOTO;
  return indiceInCache();
}

/** Indice per HUB e sitemap: in errore, nessun contenuto del CMS + avviso interno (mai un'eccezione verso le pagine del registro). */
export async function indiceSicuro(): Promise<IndiceCms & { avviso?: string }> {
  if (!cmsPubblicoAttivo()) return INDICE_VUOTO;
  try {
    return await indiceInCache();
  } catch {
    return { ...INDICE_VUOTO, avviso: "CMS non raggiungibile: mostrato il solo Master Registry." };
  }
}

/** Ambito per HUB e correlati: registro + pubblicati del CMS (o solo registro). */
export async function ambitoPubblico(): Promise<Ambito> {
  if (!cmsPubblicoAttivo()) return AMBITO_REGISTRO;
  const { pubblicati, trasferiti, avviso } = await indiceSicuro();
  return ambitoConCms([...pubblicati, ...trasferiti.map((t) => t.pubblicato)], avviso ? [avviso] : [], trasferiti);
}

/**
 * Ambito di UNA pagina del registro (FASE 09). CMS spento o pagina non trasferita → nessuna differenza (registro, o ambito degli HUB).
 * Pagina trasferita e attiva → testo completo della versione pubblicata del CMS. Se il CMS non risponde, la pagina torna al REGISTRO
 * (mai una 500 per una pagina che esiste nel codice): il registro resta sempre la rete di sicurezza.
 */
export async function ambitoPaginaRegistro(url: string): Promise<{ ambito: Ambito; trasferita: PubblicatoCms | null }> {
  if (!cmsPubblicoAttivo()) return { ambito: AMBITO_REGISTRO, trasferita: null };
  const indice = await indiceSicuro();
  const t = indice.trasferiti.find((x) => x.url === url);
  const altri = [...indice.pubblicati, ...indice.trasferiti.filter((x) => x.url !== url).map((x) => x.pubblicato)];
  if (!t) return { ambito: ambitoConCms(altri, indice.avviso ? [indice.avviso] : [], indice.trasferiti), trasferita: null };
  try {
    const p = await testoPubblicato(url);
    if (!p || p.id !== t.contenutoId || p.tipo !== "pagina_registro") return { ambito: ambitoConCms(altri, [], indice.trasferiti.filter((x) => x.url !== url)), trasferita: null };
    return { ambito: ambitoConCms([...altri, p], [], indice.trasferiti), trasferita: p };
  } catch {
    return { ambito: ambitoConCms(altri, ["CMS non raggiungibile: pagina trasferita servita dal registro."], indice.trasferiti.filter((x) => x.url !== url)), trasferita: null };
  }
}

/** Testo completo della versione pubblicata di UNA pagina già presente nell'indice. Errore temporaneo → eccezione (500). */
export async function testoPubblicato(url: string): Promise<PubblicatoCms | null> {
  return unstable_cache(
    async (): Promise<PubblicatoCms | null> => {
      const { data, error } = await db().rpc("seo_cms_pubblicato", { p_url: url });
      if (error) throw new ErroreTemporaneoCms("pagina del CMS non disponibile");
      const r = data as null | { stato: string; id: string; tipo: TipoContenutoCms; url: string; versione: number; pubblicato_il: string; aggiornato_il: string; dati: PubblicatoCms["dati"] };
      if (!r || r.stato !== "pubblicato") return null;
      return { id: r.id, tipo: r.tipo, url: r.url, versione: r.versione, pubblicatoIl: r.pubblicato_il, aggiornatoIl: r.aggiornato_il, dati: r.dati };
    },
    ["seo-cms-testo", url],
    { tags: [TAG_CMS, tagUrlCms(url)] },
  )();
}

/** Esito per un URL foglia (/guide/<slug>, /glossario/<slug>) che NON è nel registro. */
export type EsitoFoglia = { stato: "inesistente" } | { stato: "archiviato"; esito: "404" | "redirect"; redirect: string | null } | { stato: "pubblicato"; pubblicato: PubblicatoCms; ambito: Ambito };

export async function risolviFoglia(url: string): Promise<EsitoFoglia> {
  if (!cmsPubblicoAttivo()) return { stato: "inesistente" };
  const indice = await indiceCms();
  const archiviato = indice.archiviati.find((a) => a.url === url);
  if (archiviato) return { stato: "archiviato", esito: archiviato.esito, redirect: archiviato.redirect };
  if (!indice.pubblicati.some((p) => p.url === url)) return { stato: "inesistente" };
  const p = await testoPubblicato(url);
  if (!p || p.tipo === "pagina_registro") return { stato: "inesistente" }; // ritirato tra l'indice e la lettura: l'indice si aggiorna alla prossima invalidazione
  return { stato: "pubblicato", pubblicato: p, ambito: ambitoConCms([...indice.pubblicati.filter((x) => x.url !== url), p, ...indice.trasferiti.map((t) => t.pubblicato)], [], indice.trasferiti) };
}
