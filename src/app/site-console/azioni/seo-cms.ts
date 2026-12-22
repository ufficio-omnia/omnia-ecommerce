"use server";

// Azioni del CMS della sezione SEO & GEO (FASE 08 BIS). OGNI azione verifica per prima cosa l'amministratore (richiediAdminAzione);
// l'archivio (funzioni SQL a regime) ricontrolla amministratore, revisione e regole. Approvazione, pubblicazione, ripubblicazione,
// ripristino e archiviazione richiedono una persona amministratrice e la frase di conferma. Nessuna azione chiama modelli AI.
// Le azioni server di Next sono protette dall'origine (Origin/Host) contro le richieste da altri siti (CSRF).
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { ErroreCms } from "@/lib/seo-console/cms/archivio";
import { archivioCms } from "@/lib/seo-console/cms/contesto";
import { invalidaCache, verificaUrl } from "@/lib/seo-console/cms/pubblicazione";
import { controllaStruttura, controllaContenuto } from "@/lib/seo-console/cms/sanitizza";
import { datiVuoti, impronta, MESSAGGIO_PUBBLICAZIONE_SPENTA, pubblicazioneSulSitoAttiva, SLUG, TIPI_CMS, urlDi, urlValido, type Attore, type DatiVersione, type EsitoArchiviazione, type StatoCms, type TipoCms } from "@/lib/seo-console/cms/tipi";
import { bloccanti, confrontiDalRegistro, controlli, FRASE_ARCHIVIA, FRASE_PUBBLICA, FRASE_RIPUBBLICA, regola } from "@/lib/seo-console/cms/workflow";
import { REGISTRO } from "@/lib/seo/registro";
import type { EsitoAzione } from "./seo-geo";

const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const attoreDa = (a: { userId: string; email: string }): Attore => ({ tipo: "amministratore", id: a.userId, email: a.email });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function messaggio(e: unknown): EsitoAzione {
  if (e instanceof ErroreCms) return { ok: false, messaggio: e.message };
  return { ok: false, messaggio: "Operazione non riuscita: archivio non disponibile. Riprova." };
}
const intero = (v: FormDataEntryValue | null) => (typeof v === "string" && /^\d{1,9}$/.test(v) ? Number(v) : NaN);
const ricarica = (id?: string) => {
  revalidatePath("/seo-geo/contenuti");
  if (id) revalidatePath(`/seo-geo/contenuti/${id}`);
};

/** Dati arrivati dall'editor visuale: forma, sanitizzazione e limiti ricontrollati QUI (mai fidarsi del client). */
function leggiDati(grezzo: FormDataEntryValue | null): { dati?: DatiVersione; errore?: string } {
  if (typeof grezzo !== "string" || grezzo.length > 300_000) return { errore: "Contenuto mancante o troppo grande." };
  let d: DatiVersione;
  try {
    d = JSON.parse(grezzo) as DatiVersione;
  } catch {
    return { errore: "Dati non leggibili." };
  }
  const testi = ["title", "description", "h1", "etichetta", "riassunto", "keywordPrincipale", "intento", "cluster"] as const;
  if (!d || typeof d !== "object" || testi.some((k) => typeof d[k] !== "string") || !Array.isArray(d.keywordSecondarie) || !Array.isArray(d.collegamenti) || !Array.isArray(d.fonti) || !Array.isArray(d.cta) || typeof d.indicizzabile !== "boolean")
    return { errore: "Dati della pagina incompleti." };
  if (d.title.length > 200 || d.description.length > 400 || d.h1.length > 200 || d.etichetta.length > 120 || d.riassunto.length > 400 || d.keywordSecondarie.length > 20 || d.collegamenti.length > 12 || d.fonti.length > 30 || d.cta.length > 2)
    return { errore: "Uno o più campi oltre i limiti." };
  if (!["informativo", "commerciale", "comparativo", "transazionale", "navigazionale"].includes(d.intento)) return { errore: "Intento non valido." };
  if (d.cta.some((c) => !["demo", "piani", "abbonati", "contatti", "ricerca-gare", "scopri", "accedi"].includes(c))) return { errore: "Pulsante non ammesso." };
  const forma = controllaStruttura(d.contenuto);
  if (forma.length) return { errore: `Struttura non valida: ${forma[0].percorso} – ${forma[0].messaggio}` };
  // markup, codice e collegamenti esterni non entrano nemmeno nelle bozze (anche nei campi SEO)
  const nelTesto = controllaContenuto({ occhiello: d.contenuto.occhiello, sottotitolo: `${d.contenuto.sottotitolo} ${d.title} ${d.description} ${d.h1} ${d.etichetta} ${d.riassunto}`, blocchi: d.contenuto.blocchi }, new Set(REGISTRO.map((s) => s.id))).filter((p) =>
    /struttura non valida|markup|collegamento non ammesso|non ammesso nell'editor/.test(p.messaggio),
  );
  if (nelTesto.length) return { errore: `Contenuto rifiutato: ${nelTesto.slice(0, 3).map((p) => `${p.percorso} – ${p.messaggio}`).join("; ")}` };
  // campi «solo dati» ricostruiti: niente proprietà estranee nella versione salvata
  return {
    dati: {
      title: d.title.trim(),
      description: d.description.trim(),
      h1: d.h1.trim(),
      etichetta: d.etichetta.trim(),
      riassunto: d.riassunto.trim(),
      keywordPrincipale: d.keywordPrincipale.trim(),
      keywordSecondarie: d.keywordSecondarie.map((x) => String(x).trim().slice(0, 120)).filter(Boolean),
      intento: d.intento,
      cluster: d.cluster.trim().slice(0, 60) || "vari",
      ...(typeof d.categoria === "string" && d.categoria ? { categoria: d.categoria } : {}),
      collegamenti: d.collegamenti.map(String).filter((r) => r.startsWith("/") || REGISTRO.some((s) => s.id === r)),
      fonti: d.fonti.map((f) => ({ titolo: String(f.titolo ?? "").slice(0, 300), url: String(f.url ?? "").slice(0, 400), verificataIl: String(f.verificataIl ?? "").slice(0, 10) })),
      indicizzabile: d.indicizzabile,
      cta: d.cta,
      contenuto: d.contenuto,
      ...(typeof d.autorizzazione === "string" && d.autorizzazione.trim() ? { autorizzazione: d.autorizzazione.trim().slice(0, 300) } : {}),
    },
  };
}

export async function creaContenuto(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  const tipo = String(form.get("tipo") ?? "") as TipoCms;
  if (!(tipo in TIPI_CMS)) return { ok: false, messaggio: "Tipo non ammesso." };
  const slug = String(form.get("slug") ?? "").trim();
  const url = urlDi(tipo, slug);
  if (!SLUG.test(slug) || !urlValido(tipo, url)) return { ok: false, messaggio: "Slug non valido (minuscole, cifre e trattini; «pagina» e «categoria» riservati)." };
  if (REGISTRO.some((s) => s.url === url)) return { ok: false, messaggio: "URL già gestito dal Master Registry: un URL ha una sola fonte di verità." };
  const h1 = String(form.get("h1") ?? "").trim().slice(0, 160);
  if (!h1) return { ok: false, messaggio: "Titolo principale mancante." };
  const priorita = (["P1", "P2", "P3"].includes(String(form.get("priorita"))) ? String(form.get("priorita")) : "P2") as "P1" | "P2" | "P3";
  const data = String(form.get("data") ?? "");
  try {
    const { archivio } = await archivioCms();
    const c = await archivio.crea({ url, tipo, dati: datiVuoti(tipo, h1), priorita, dataPrevista: /^\d{4}-\d{2}-\d{2}$/.test(data) ? data : null, collaudo: process.env.SEO_CMS_COLLAUDO === "1" }, attoreDa(admin));
    ricarica(c.id);
    return { ok: true, messaggio: `Contenuto creato (pianificato): ${url}.` };
  } catch (e) {
    return messaggio(e);
  }
}

export async function salvaContenuto(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const revisione = intero(form.get("revisione"));
  if (!UUID.test(id) || Number.isNaN(revisione)) return { ok: false, messaggio: "Richiesta non valida." };
  const { dati, errore } = leggiDati(form.get("dati"));
  if (!dati) return { ok: false, messaggio: errore ?? "Dati non validi." };
  try {
    const { archivio } = await archivioCms();
    const attuale = await archivio.leggi(id);
    if (!attuale) return { ok: false, messaggio: "Contenuto inesistente." };
    const slug = String(form.get("slug") ?? "");
    const t = attuale.contenuto.tipo;
    // una pagina del registro trasferita conserva SEMPRE il suo URL
    const nuovoUrl = t !== "pagina_registro" && slug && urlDi(t, slug) !== attuale.contenuto.url ? urlDi(t, slug) : undefined;
    if (nuovoUrl && REGISTRO.some((s) => s.url === nuovoUrl)) return { ok: false, messaggio: "URL già gestito dal Master Registry." };
    // FASE 09 TER: immagini e composizione si modificano solo dalle loro azioni (Visual Design, impaginazione): l'editor le conserva
    const conVisuali: DatiVersione = { ...dati, ...(attuale.lavoro.immagini?.length ? { immagini: attuale.lavoro.immagini } : {}), ...(attuale.lavoro.composizione ? { composizione: attuale.lavoro.composizione } : {}),
      // 86-bis: rappresentazioni previste e schemi del motore restano con la pagina (il controllo qualità li usa)
      ...(attuale.lavoro.rappresentazioni?.length ? { rappresentazioni: attuale.lavoro.rappresentazioni } : {}),
      ...(attuale.lavoro.schemi?.length ? { schemi: attuale.lavoro.schemi } : {}),
    };
    const c = await archivio.salva(id, revisione, conVisuali, attoreDa(admin), nuovoUrl);
    ricarica(id);
    return { ok: true, messaggio: `Salvato: versione ${c.versioneLavoro} (bozza).` };
  } catch (e) {
    return messaggio(e);
  }
}

/** Passaggi del workflow. Verso verifica, approvazione: controlli SEO bloccanti superati; approvazione legata all'impronta esaminata. */
export async function passaStato(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const revisione = intero(form.get("revisione"));
  const a = String(form.get("a") ?? "") as StatoCms;
  if (!UUID.test(id) || Number.isNaN(revisione)) return { ok: false, messaggio: "Richiesta non valida." };
  try {
    const { archivio } = await archivioCms();
    const x = await archivio.leggi(id);
    if (!x) return { ok: false, messaggio: "Contenuto inesistente." };
    const r = regola(x.contenuto.stato, a);
    if (!r) return { ok: false, messaggio: "Passaggio non previsto." };
    if (r.conferma && String(form.get("conferma") ?? "").trim() !== r.conferma) return { ok: false, messaggio: `Conferma mancante: scrivi «${r.conferma}».` };
    if (r.controlli) {
      const problemi = bloccanti(controlli(id, x.contenuto.tipo, x.contenuto.url, x.lavoro, [...confrontiDalRegistro(), ...(await archivio.confronti())]));
      if (problemi.length) return { ok: false, messaggio: `Controlli non superati: ${problemi.slice(0, 3).map((p) => `${p.percorso} – ${p.messaggio}`).join("; ")}` };
    }
    // l'approvazione vale per la versione ESAMINATA: l'impronta arriva dalla pagina che l'amministratore stava guardando
    const improntaEsaminata = a === "approvato" ? String(form.get("impronta") ?? "") : undefined;
    if (a === "approvato" && improntaEsaminata !== impronta(x.lavoro)) return { ok: false, messaggio: "La versione è cambiata mentre la esaminavi: ricarica e ricontrolla prima di approvare." };
    await archivio.passa(id, revisione, a, attoreDa(admin), improntaEsaminata);
    ricarica(id);
    return { ok: true, messaggio: a === "approvato" ? `Approvata la versione ${x.contenuto.versioneLavoro}.` : `Stato: ${a}.` };
  } catch (e) {
    return messaggio(e);
  }
}

/** Pubblicazione: frase «PUBBLICA», controlli rieseguiti sulla versione APPROVATA, transazione, cache, verifica dell'URL. */
export async function pubblicaContenuto(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  if (!pubblicazioneSulSitoAttiva()) return { ok: false, messaggio: MESSAGGIO_PUBBLICAZIONE_SPENTA };
  if (String(form.get("conferma") ?? "").trim() !== FRASE_PUBBLICA) return { ok: false, messaggio: `Conferma mancante: scrivi «${FRASE_PUBBLICA}».` };
  const id = String(form.get("id") ?? "");
  const revisione = intero(form.get("revisione"));
  if (!UUID.test(id) || Number.isNaN(revisione)) return { ok: false, messaggio: "Richiesta non valida." };
  try {
    const { archivio } = await archivioCms();
    const x = await archivio.leggi(id);
    if (!x) return { ok: false, messaggio: "Contenuto inesistente." };
    const c = x.contenuto;
    if (c.stato !== "approvato" || c.versioneApprovata === null || c.improntaApprovata === null) return { ok: false, messaggio: "Si pubblica solo un contenuto approvato." };
    if (c.collaudo && process.env.VERCEL_ENV === "production") return { ok: false, messaggio: "Un contenuto di collaudo non si pubblica in produzione." };
    const v = await archivio.versione(id, c.versioneApprovata);
    if (!v || v.impronta !== c.improntaApprovata || impronta(v.dati) !== c.improntaApprovata) return { ok: false, messaggio: "La versione approvata non corrisponde alla sua impronta: pubblicazione bloccata." };
    const problemi = bloccanti(controlli(id, c.tipo, c.url, v.dati, [...confrontiDalRegistro(), ...(await archivio.confronti())]));
    if (problemi.length) return { ok: false, messaggio: `Controlli non superati: ${problemi.slice(0, 3).map((p) => `${p.percorso} – ${p.messaggio}`).join("; ")}` };
    const pid = await archivio.pubblica(id, revisione, c.versioneApprovata, c.improntaApprovata, attoreDa(admin));
    const cache = await invalidaCache(archivio, { id: pid, operazione: "pubblicazione", url: c.url, versione: c.versioneApprovata, contenutoId: id, redirect: null, indicizzabile: v.dati.indicizzabile }, attoreDa(admin));
    ricarica(id);
    // NON si dichiara riuscita: la verifica dell'URL parte subito dopo (fase 2) e il suo esito compare in «Pubblicazioni sul sito»
    return cache === "invalidata"
      ? { ok: true, messaggio: `Versione ${c.versioneApprovata} registrata come pubblicata e cache invalidata. Verifica dell'URL ${c.url} in corso: l'esito reale compare in «Pubblicazioni sul sito».` }
      : { ok: false, messaggio: `Transazione riuscita, ma l'invalidazione della cache è fallita: riprova da «Pubblicazioni sul sito».` };
  } catch (e) {
    return messaggio(e);
  }
}

/** Rollback del sito: ripubblica una versione già pubblicata in passato (frase «RIPUBBLICA»). */
export async function ripubblicaVersione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  if (!pubblicazioneSulSitoAttiva()) return { ok: false, messaggio: MESSAGGIO_PUBBLICAZIONE_SPENTA };
  if (String(form.get("conferma") ?? "").trim() !== FRASE_RIPUBBLICA) return { ok: false, messaggio: `Conferma mancante: scrivi «${FRASE_RIPUBBLICA}».` };
  const id = String(form.get("id") ?? "");
  const revisione = intero(form.get("revisione"));
  const numero = intero(form.get("numero"));
  if (!UUID.test(id) || Number.isNaN(revisione) || Number.isNaN(numero)) return { ok: false, messaggio: "Richiesta non valida." };
  try {
    const { archivio } = await archivioCms();
    const x = await archivio.leggi(id);
    const v = await archivio.versione(id, numero);
    if (!x || !v) return { ok: false, messaggio: "Contenuto o versione inesistente." };
    const pid = await archivio.ripubblica(id, revisione, numero, attoreDa(admin));
    const cache = await invalidaCache(archivio, { id: pid, operazione: "ripubblicazione", url: x.contenuto.url, versione: numero, contenutoId: id, redirect: null, indicizzabile: v.dati.indicizzabile }, attoreDa(admin));
    ricarica(id);
    return cache === "invalidata" ? { ok: true, messaggio: `Versione ${numero} registrata di nuovo come online e cache invalidata: verifica dell'URL in corso.` } : { ok: false, messaggio: "Ripubblicazione registrata, invalidazione della cache fallita: riprova." };
  } catch (e) {
    return messaggio(e);
  }
}

/** Ripristino: copia una versione in una NUOVA versione di lavoro (bozza). Non cambia il sito. */
export async function ripristinaVersione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const revisione = intero(form.get("revisione"));
  const numero = intero(form.get("numero"));
  if (!UUID.test(id) || Number.isNaN(revisione) || Number.isNaN(numero)) return { ok: false, messaggio: "Richiesta non valida." };
  try {
    const { archivio } = await archivioCms();
    const c = await archivio.ripristina(id, revisione, numero, attoreDa(admin));
    ricarica(id);
    return { ok: true, messaggio: `Versione ${numero} ripristinata come nuova versione ${c.versioneLavoro} (bozza). Il sito non cambia finché non la pubblichi.` };
  } catch (e) {
    return messaggio(e);
  }
}

/** Archiviazione: fuori dal sito con 404 o con un reindirizzamento 308 verso una pagina PERTINENTE (mai la home in automatico). */
export async function archiviaContenuto(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  if (String(form.get("conferma") ?? "").trim() !== FRASE_ARCHIVIA) return { ok: false, messaggio: `Conferma mancante: scrivi «${FRASE_ARCHIVIA}».` };
  const id = String(form.get("id") ?? "");
  const revisione = intero(form.get("revisione"));
  const esito = (form.get("esito") === "redirect" ? "redirect" : "404") as EsitoArchiviazione;
  const redirect = esito === "redirect" ? String(form.get("redirect") ?? "").trim() : null;
  if (!UUID.test(id) || Number.isNaN(revisione)) return { ok: false, messaggio: "Richiesta non valida." };
  if (redirect !== null && (!/^\/[a-z0-9/-]*$/.test(redirect) || redirect === "/")) return { ok: false, messaggio: "Indica una pagina di destinazione pertinente del sito (non la home)." };
  try {
    const { archivio } = await archivioCms();
    const x = await archivio.leggi(id);
    if (!x) return { ok: false, messaggio: "Contenuto inesistente." };
    const pid = await archivio.archivia(id, revisione, esito, redirect, attoreDa(admin));
    if (pid === null) {
      ricarica(id);
      return { ok: true, messaggio: "Archiviato (non era mai stato online: il sito non cambia)." };
    }
    const cache = await invalidaCache(archivio, { id: pid, operazione: "archiviazione", url: x.contenuto.url, versione: x.contenuto.versionePubblicata, contenutoId: id, redirect, indicizzabile: false }, attoreDa(admin));
    ricarica(id);
    return cache === "invalidata" ? { ok: true, messaggio: "Archiviato e cache invalidata: verifica dell'uscita dal sito in corso." } : { ok: false, messaggio: "Archiviazione registrata, invalidazione della cache fallita: riprova." };
  } catch (e) {
    return messaggio(e);
  }
}

/** Operazione registrata in una riga di pubblicazione (per la ripresa e la verifica). */
async function operazione(archivio: Awaited<ReturnType<typeof archivioCms>>["archivio"], pid: number, id: string) {
  const p = (await archivio.pubblicazioni(id)).find((x) => x.id === pid);
  const x = await archivio.leggi(id);
  if (!p || !x) return null;
  const v = p.versione ? await archivio.versione(id, p.versione) : null;
  return { id: p.id, operazione: p.operazione, url: p.url, versione: p.versione, contenutoId: id, redirect: x.contenuto.redirectA, indicizzabile: p.operazione !== "archiviazione" && (v?.dati.indicizzabile ?? true) };
}

/** Ripresa: rifà l'invalidazione della cache (idempotente); la verifica dell'URL riparte da sola subito dopo. */
export async function riprendiPubblicazione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  if (!pubblicazioneSulSitoAttiva()) return { ok: false, messaggio: MESSAGGIO_PUBBLICAZIONE_SPENTA };
  const pid = intero(form.get("pubblicazione"));
  const id = String(form.get("contenuto") ?? "");
  if (Number.isNaN(pid) || !UUID.test(id)) return { ok: false, messaggio: "Richiesta non valida." };
  try {
    const { archivio } = await archivioCms();
    const op = await operazione(archivio, pid, id);
    if (!op) return { ok: false, messaggio: "Operazione inesistente." };
    const cache = await invalidaCache(archivio, op, attoreDa(admin));
    ricarica(id);
    return cache === "invalidata" ? { ok: true, messaggio: "Cache invalidata di nuovo: verifica dell'URL in corso." } : { ok: false, messaggio: "Invalidazione della cache ancora non riuscita." };
  } catch (e) {
    return messaggio(e);
  }
}

/** Fase 2: verifica REALE dell'URL pubblico e della sitemap, dopo che l'invalidazione della fase 1 è diventata effettiva. */
export async function verificaPubblicazione(pid: number, id: string): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  if (!pubblicazioneSulSitoAttiva()) return { ok: false, messaggio: MESSAGGIO_PUBBLICAZIONE_SPENTA };
  if (!Number.isInteger(pid) || !UUID.test(id)) return { ok: false, messaggio: "Richiesta non valida." };
  try {
    const { archivio } = await archivioCms();
    const op = await operazione(archivio, pid, id);
    if (!op) return { ok: false, messaggio: "Operazione inesistente." };
    // copia di una pagina del registro (FASE 09): finché il trasferimento non è ATTIVO il sito serve il registro, quindi la verifica del
    // marcatore fallirebbe sempre. Si rinvia (da verificare) con il motivo; dopo «Attiva» si ripete con «Riprova».
    const x = await archivio.leggi(id);
    if (x?.contenuto.tipo === "pagina_registro" && op.operazione !== "archiviazione") {
      const { data } = await (await createClient()).from("seo_trasferimenti").select("stato").eq("url", op.url).maybeSingle();
      if (data?.stato !== "attivo") {
        const dettaglio = "copia di una pagina del registro: il sito serve il registro finché il trasferimento non è attivo; verifica da ripetere dopo l'attivazione";
        await archivio.esitoPubblicazione(pid, null, "da_verificare", dettaglio, attoreDa(admin));
        ricarica(id);
        return { ok: true, messaggio: `Verifica rinviata: ${dettaglio}.` };
      }
    }
    const r = await verificaUrl(archivio, op, attoreDa(admin));
    ricarica(id);
    return r.verifica === "ok" ? { ok: true, messaggio: `URL verificato: ${r.dettaglio}.` } : { ok: false, messaggio: `Verifica NON superata: ${r.dettaglio}.` };
  } catch (e) {
    return messaggio(e);
  }
}
