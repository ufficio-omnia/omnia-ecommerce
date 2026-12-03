// FASE 09 M1 — controlli PURI sul lato sito del trasferimento controllato e delle nuove tipologie (richiamati da verifica-seo-console).
// Nessun database, nessuna rete: l'ambito e la sitemap sono funzioni pure.
import fs from "node:fs";
import path from "node:path";
import { ambitoConCms, schedaDaCms, TIPOLOGIE_CMS, trasferibile, type PubblicatoCms, type TrasferitoCms } from "../src/lib/seo/ambito";
import { contenuto } from "../src/lib/seo/contenuti";
import { REGISTRO } from "../src/lib/seo/registro";
import { vociSitemapEstese } from "../src/lib/seo/sitemap-estesa";
import { censimentoTrasferibili, confrontaCopia, copiaDalRegistro } from "../src/lib/seo-console/trasferimento";
import { pagineInRevisione } from "../src/lib/seo-console/revisione";
import { catalogo, COMPONENTI_BLOCCO } from "../src/lib/seo-console/design-system";
import { BLOCCHI_EDITOR } from "../src/lib/seo-console/cms/sanitizza";
import { controllaContenuto, controllaTesto } from "../src/lib/seo-console/cms/sanitizza";
import { bloccanti, confrontiDalRegistro, controlli } from "../src/lib/seo-console/cms/workflow";
import { datiVuoti, impronta, TIPI_CMS, urlValido, type DatiVersione } from "../src/lib/seo-console/cms/tipi";

type Atteso = (n: string, c: boolean, d?: unknown) => void;

const dati = (h1: string, extra: Partial<PubblicatoCms["dati"]> = {}): PubblicatoCms["dati"] => ({
  title: `${h1} | titolo CMS`,
  description: `Descrizione dal CMS per ${h1}`,
  h1,
  etichetta: h1,
  keywordPrincipale: "",
  contenuto: { occhiello: "CMS", sottotitolo: "testo dal CMS", blocchi: [{ tipo: "prosa", paragrafi: ["Paragrafo scritto nel CMS."] }] },
  ...extra,
});

export function provaSitoFase09(atteso: Atteso, radice: string) {
  console.log("--- FASE 09 M1: trasferimento dal registro al CMS e nuove tipologie (lato sito) ---");
  const chi = REGISTRO.find((s) => s.id === "chi-siamo")!;
  const strumento = REGISTRO.find((s) => s.tipo === "strumento")!;
  const copia: PubblicatoCms = { id: "11111111-1111-1111-1111-111111111111", tipo: "pagina_registro", url: chi.url, versione: 1, pubblicatoIl: "2026-12-02T10:00:00Z", aggiornatoIl: "2026-12-02T10:00:00Z", dati: dati("Chi siamo (CMS)") };
  const attivo: TrasferitoCms = { url: chi.url, contenutoId: copia.id, pubblicataIl: "2026-01-15", aggiornataIl: "2026-02-01", genitore: null };

  const senza = ambitoConCms([copia]);
  atteso("pagina_registro SENZA trasferimento attivo: invisibile, nessun avviso, il registro resta la fonte", senza.registro.find((s) => s.id === "chi-siamo")!.h1 === chi.h1 && senza.avvisi.length === 0 && senza.registro.length === REGISTRO.length && !senza.cms.has("chi-siamo"));

  const con = ambitoConCms([copia], [], [attivo]);
  const s = con.registro.find((x) => x.id === "chi-siamo")!;
  atteso("trasferimento attivo: stessa scheda (id, URL, canonical, genitore, sezione) con i TESTI del CMS", s.url === chi.url && s.canonical === chi.canonical && s.genitore === chi.genitore && s.sezione === chi.sezione && s.h1 === "Chi siamo (CMS)" && s.title === "Chi siamo (CMS) | titolo CMS", s);
  atteso("trasferimento attivo: data di pubblicazione ORIGINALE; aggiornamento dall'istantanea finché la versione è la copia fedele", s.pubblicataIl === "2026-01-15" && s.aggiornataIl === "2026-02-01", { p: s.pubblicataIl, a: s.aggiornataIl });
  atteso("trasferimento attivo: il corpo della pagina viene dalla versione pubblicata del CMS", con.contenutoDi("chi-siamo").sottotitolo === "testo dal CMS" && con.cms.get("chi-siamo")?.contenutoId === copia.id);
  atteso("trasferimento attivo: una sola scheda per l'URL (nessun doppione negli indici)", con.registro.filter((x) => x.url === chi.url).length === 1 && con.registro.length === REGISTRO.length);
  const v2 = ambitoConCms([{ ...copia, versione: 2, aggiornatoIl: "2026-12-05T09:00:00Z" }], [], [attivo]).registro.find((x) => x.id === "chi-siamo")!;
  atteso("versione successiva alla copia fedele: data di aggiornamento = pubblicazione della nuova versione", v2.aggiornataIl === "2026-12-05" && v2.pubblicataIl === "2026-01-15");
  atteso("trasferimento con un contenuto DIVERSO da quello pubblicato: ignorato (resta il registro)", ambitoConCms([copia], [], [{ ...attivo, contenutoId: "22222222-2222-2222-2222-222222222222" }]).registro.find((x) => x.id === "chi-siamo")!.h1 === chi.h1);
  atteso("strumenti e HUB non trasferibili: anche con un trasferimento attivo resta il registro", !trasferibile(strumento) && !trasferibile(REGISTRO.find((x) => x.tipo === "hub")!) && ambitoConCms([{ ...copia, url: strumento.url }], [], [{ ...attivo, url: strumento.url }]).registro.find((x) => x.id === strumento.id)!.h1 === strumento.h1);
  atteso("annullamento (nessun trasferimento attivo): il registro torna la fonte, testi e corpo originali", ambitoConCms([copia], [], []).contenutoDi("chi-siamo").sottotitolo === contenuto("chi-siamo").sottotitolo);
  atteso("contenuto ordinario del CMS con l'URL di una pagina del registro: ancora scartato e segnalato", ambitoConCms([{ ...copia, tipo: "guida" }]).avvisi.length === 1);

  // nuove tipologie
  const articolo: PubblicatoCms = { id: "33333333-3333-3333-3333-333333333333", tipo: "articolo", url: "/articoli/prova-articolo", versione: 1, pubblicatoIl: "2026-12-01T10:00:00Z", aggiornatoIl: "2026-12-01T10:00:00Z", dati: dati("Articolo di prova") };
  const sa = schedaDaCms(articolo);
  atteso("tipologia articolo: scheda senza HUB del registro (briciole Home → pagina), sezione risorse", sa.genitore === undefined && sa.sezione === "risorse" && sa.tipo === "guida");
  const settore = schedaDaCms({ ...articolo, tipo: "settore", url: "/settori/prova-settore" });
  atteso("tipologia settore: figlia dell'HUB «settori» del registro", settore.genitore === "settori" && settore.tipo === "settore" && settore.sezione === "settori");
  atteso("ogni tipologia ha un prefisso proprio e distinto (nessuna collisione)", new Set(Object.values(TIPOLOGIE_CMS).map((t) => t.prefisso)).size === Object.keys(TIPOLOGIE_CMS).length);
  const sm = vociSitemapEstese([articolo]).map((v) => v.path);
  atteso("sitemap: l'indice di una tipologia nuova compare solo con almeno un contenuto indicizzabile", sm.includes("/articoli") && sm.includes("/articoli/prova-articolo") && !vociSitemapEstese([]).some((v) => v.path === "/articoli"), sm);
  atteso("sitemap: una pagina del registro trasferita non viene duplicata", !vociSitemapEstese([copia]).some((v) => v.path === chi.url));

  // rotte: le tipologie nuove esistono solo dal CMS (nessuna generateStaticParams, nessun contenuto nel codice)
  const cartelle = ["articoli", "soluzioni", "confronti", "approfondimenti", "domande-frequenti", "casi-studio"];
  atteso("rotte delle tipologie nuove: foglia e indice presenti, instradati dall'indice del CMS", cartelle.every((c) => {
    const f = fs.readFileSync(path.join(radice, "src/app/site-omnia-ai", c, "[slug]/page.tsx"), "utf8");
    const h = fs.readFileSync(path.join(radice, "src/app/site-omnia-ai", c, "page.tsx"), "utf8");
    return f.includes(`<PaginaFoglia prefisso="/${c}/"`) && !f.includes("generateStaticParams") && h.includes("<IndiceTipologia");
  }));
  atteso("prefissi delle rotte = prefissi dei vincoli SQL (proposta 0149)", (() => {
    const sql = fs.readFileSync(path.join(radice, "supabase/proposte/seo_geo_09_crescita.sql"), "utf8");
    return Object.entries(TIPOLOGIE_CMS).every(([t, d]) => sql.includes(`(tipo = '${t}' and url ~ '^${d.prefisso}`));
  })());
}

export function provaConsoleFase09(atteso: Atteso, radice: string) {
  console.log("--- FASE 09 M1: trasferimento (console), tipologie e blocchi dell'editor ---");
  const cens = censimentoTrasferibili();
  atteso("censimento: strumenti e HUB MAI trasferibili", cens.filter((c) => c.tipo === "strumento" || c.tipo === "hub").every((c) => !c.trasferibile));
  atteso("censimento: glossario, guide e settori trasferibili (blocchi «indice» e «flusso» ora nell'editor)", cens.filter((c) => /^\/(glossario|guide|settori)\/./.test(c.url)).every((c) => c.trasferibile), cens.filter((c) => /^\/(glossario|guide|settori)\/./.test(c.url) && !c.trasferibile));
  atteso("censimento: pagine con componenti del codice (schermate, piani, sicurezza) NON trasferibili, con il motivo", ["/software-gare-appalto", "/offerta-tecnica", "/analisi-documenti-gara", "/chi-siamo"].every((u) => { const c = cens.find((x) => x.url === u)!; return !c.trasferibile && c.motivi.some((m) => /non ammesso nell'editor/.test(m)); }));
  const cp = copiaDalRegistro("guida-oepv")!;
  atteso("copia fedele: impronta stabile (due copie = stessa impronta) e confronto tutto «uguale»", cp.improntaDati === copiaDalRegistro("guida-oepv")!.improntaDati && confrontaCopia(cp.dati, cp.dati).every((d) => d.uguale) && cp.improntaDati === impronta(cp.dati));
  const mod: DatiVersione = { ...cp.dati, h1: cp.dati.h1 + " (rivisto)", contenuto: { ...cp.dati.contenuto, blocchi: cp.dati.contenuto.blocchi.slice(1) } };
  const diff = confrontaCopia(cp.dati, mod).filter((d) => !d.uguale).map((d) => d.campo);
  atteso("anteprima comparativa: segnala il campo e i blocchi cambiati", diff.includes("h1") && diff.some((c) => c.startsWith("blocco")), diff);
  atteso("istantanea: date originali, genitore e versione del registro", cp.istantanea.pubblicataIl === cp.scheda.pubblicataIl && cp.istantanea.genitore === "guide" && cp.istantanea.versione === cp.scheda.versione && /^[0-9a-f]{64}$/.test(cp.improntaRegistro));
  const blocchiCopia = bloccanti(controlli("x", "pagina_registro", cp.scheda.url, cp.dati, confrontiDalRegistro()));
  atteso("copia fedele come pagina_registro: l'URL del registro è ammesso (nessun bloccante di URL o di doppione)", !blocchiCopia.some((a) => a.percorso === "url" || /identico/.test(a.messaggio)), blocchiCopia);
  atteso("regole del CMS più severe del registro: segnalate come «da correggere prima della pubblicazione», non nascoste", cp.daCorreggere.length === blocchiCopia.length && cens.find((c) => c.url === cp.scheda.url)!.daCorreggere.length === blocchiCopia.length);
  atteso("la stessa copia come GUIDA ordinaria: bloccata (URL del registro)", bloccanti(controlli("x", "guida", cp.scheda.url, cp.dati, confrontiDalRegistro())).some((a) => a.percorso === "url"));
  atteso("pagina_registro su uno strumento: bloccata", bloccanti(controlli("x", "pagina_registro", "/strumenti/calcolo-iva", cp.dati, [])).some((a) => /non trasferibile/.test(a.messaggio)));

  // tipologie: percorsi e regole
  atteso("console: dieci tipologie (Magazine compreso) con gli stessi prefissi del sito", Object.keys(TIPI_CMS).length === 10 && Object.entries(TIPI_CMS).every(([t, d]) => (TIPOLOGIE_CMS as Record<string, { prefisso: string }>)[t]?.prefisso === d.prefisso));
  atteso("URL per tipologia: proprio prefisso sì, prefisso altrui no, segmenti riservati no", urlValido("articolo", "/articoli/prova") && !urlValido("articolo", "/guide/prova") && !urlValido("faq", "/domande-frequenti/pagina") && !urlValido("landing", "/soluzioni/a/b"));
  const base = (t: keyof typeof TIPI_CMS) => ({ ...datiVuoti(t, "Titolo di prova della pagina"), title: "Titolo di prova della pagina per i controlli", description: "Descrizione di prova abbastanza lunga per superare il controllo della lunghezza minima.", keywordPrincipale: "titolo di prova" });
  const bl = (t: keyof typeof TIPI_CMS, d: DatiVersione) => bloccanti(controlli("x", t, `${TIPI_CMS[t].prefisso}prova-${t.replace("_", "-")}`, d, [])).map((a) => a.percorso);
  atteso("approfondimento normativo senza fonti: bloccato", bl("approfondimento", base("approfondimento")).includes("fonti"));
  atteso("caso studio senza autorizzazione del cliente: bloccato; con il riferimento: ammesso", bl("caso_studio", base("caso_studio")).includes("autorizzazione") && !bl("caso_studio", { ...base("caso_studio"), autorizzazione: "Autorizzazione scritta del 01/12/2026, prot. 12" }).includes("autorizzazione"));
  atteso("pagina FAQ senza blocco «faq»: bloccata", bl("faq", base("faq")).includes("blocchi"));
  atteso("articolo ordinario: nessun bloccante di tipologia", bl("articolo", base("articolo")).length === 0, bl("articolo", base("articolo")));

  // blocchi indice e flusso + filtro anti-codice
  const id = new Set(REGISTRO.map((x) => x.id));
  const conIndice = (ancora: string) => controllaContenuto({ occhiello: "", sottotitolo: "", blocchi: [{ tipo: "indice", titolo: "Indice", voci: [{ testo: "Vai", ancora }] }, { tipo: "prosa", titolo: "Sezione", ancora: "sezione", paragrafi: ["Testo."] }, { tipo: "cta", titolo: "Scopri", testo: "x", azioni: ["demo"] }] }, id);
  atteso("blocco «indice»: ammesso verso un'ancora esistente, rifiutato verso un'ancora inesistente", conIndice("sezione").length === 0 && conIndice("altrove").length > 0);
  const flusso = (n: number) => controllaContenuto({ occhiello: "", sottotitolo: "", blocchi: [{ tipo: "flusso", titolo: "Fasi", fasi: Array.from({ length: n }, (_, i) => ({ titolo: `Fase ${i + 1}` })) }] }, id);
  atteso("blocco «flusso»: da 2 a 12 fasi", flusso(3).length === 0 && flusso(1).length > 0 && flusso(13).length > 0);
  atteso("filtro anti-codice: «buono = 0,8» e «onere = 5%» sono testo; gli attributi di evento restano bloccati", controllaTesto("buono = 0,8", "x").problemi.length === 0 && controllaTesto("onere = 5%", "x").problemi.length === 0 && controllaTesto("x onclick=alert(1)", "x").problemi.length > 0 && controllaTesto("<img src=x onerror=alert(1)>", "x").problemi.length > 0);

  // 6 design system editoriale
  atteso("design system: ogni blocco dell'editor ha la sua scheda nel catalogo (unica fonte)", BLOCCHI_EDITOR.every((b) => !!COMPONENTI_BLOCCO[b]) && catalogo().filter((x) => x.origine === "blocco").length === BLOCCHI_EDITOR.length);
  atteso("design system: hero, briciole, fonti, correlati generati dal sito; immagini predisposte ma NON attive", ["hero", "briciole", "fonti", "correlati"].every((i) => catalogo().find((x) => x.id === i)?.origine === "pagina") && catalogo().find((x) => x.id === "immagini")?.origine === "predisposto");
  atteso("design system: nessun componente accetta HTML, CSS o codice (blocchi = dati, il markup è rifiutato)", controllaContenuto({ occhiello: "", sottotitolo: "", blocchi: [{ tipo: "prosa", paragrafi: ["<div style=\"color:red\">x</div>"] }, { tipo: "cta", titolo: "x", testo: "x", azioni: ["demo"] }] }, id).some((p) => /markup/.test(p.messaggio)));

  // 5.2 pagine in revisione
  const rev = pagineInRevisione();
  atteso("pagine in revisione: le tre del lotto A2, con motivo documentato e informazioni da fornire", ["revisione-offerta-tecnica", "piano-di-lavoro-pulizie", "chi-siamo"].every((id) => { const p = rev.find((x) => x.id === id); return !!p && p.lotto === "A2" && !p.approvazioneRegistrata && p.informazioni.length > 0 && !/non documentato/.test(p.motivo); }), rev.map((p) => p.id));
  atteso("pagine in revisione: nessuna risulta pubblica, la pubblicazione resta legata all'approvazione del lotto", rev.every((p) => REGISTRO.find((s) => s.id === p.id)!.stato !== "pubblicata" && /lotti\.ts|lotto/.test(p.percorso)));
  atteso("pagine in revisione: la vista della console è di sola lettura (nessuna azione)", !/azioni\/|FormAzione|"use server"/.test(fs.readFileSync(path.join(radice, "src/app/site-console/(app)/seo-geo/contenuti/revisione/page.tsx"), "utf8")));
  atteso("trasferimento: la visibilità resta quella del registro (una pagina in revisione trasferita e pubblicata nel CMS NON diventa pubblica)", (() => { const s = REGISTRO.find((x) => x.id === "piano-di-lavoro-pulizie")!; const p = { id: "44444444-4444-4444-4444-444444444444", tipo: "pagina_registro" as const, url: s.url, versione: 1, pubblicatoIl: "2026-12-02T10:00:00Z", aggiornatoIl: "2026-12-02T10:00:00Z", dati: dati("Piano") }; return ambitoConCms([p], [], [{ url: s.url, contenutoId: p.id, pubblicataIl: null, aggiornataIl: null, genitore: null }]).registro.find((x) => x.id === s.id)!.stato === "in_revisione"; })());

  // azioni del trasferimento: amministratore per primo, frasi di conferma, nessuna pubblicazione
  const az = fs.readFileSync(path.join(radice, "src/app/site-console/azioni/seo-trasferimento.ts"), "utf8");
  atteso("azioni del trasferimento: controllo dell'amministratore come prima istruzione, frasi TRASFERISCI/ATTIVA/ANNULLA", (az.match(/export async function \w+\([^)]*\): Promise<EsitoAzione> \{\n  const admin = await richiediAdminAzione\(\);/g) ?? []).length === 3 && ["TRASFERISCI", "ATTIVA", "ANNULLA"].every((f) => az.includes(`!== "${f}"`)));
  atteso("azioni del trasferimento: nessuna pubblicazione e nessuna service role", !/seo_cms_pubblica|SERVICE_ROLE|service_role/.test(az));
}
