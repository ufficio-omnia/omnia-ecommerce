// Workflow editoriale e controlli del CMS (FASE 08 BIS). Modulo puro: le STESSE regole sono applicate dalle funzioni SQL a regime
// (seo_cms_passa, seo_cms_pubblica…) e dall'archivio file locale; qui servono per mostrare i passaggi possibili e per i controlli SEO.
//
//   PIANIFICATO → BOZZA → VERIFICA → IN APPROVAZIONE → APPROVATO → PUBBLICATO → DA AGGIORNARE → BOZZA … ; ARCHIVIATO (con esito)
//
// - un agente AI può: pianificato/da aggiornare → bozza, bozza → verifica, pubblicato → da aggiornare (e salvare bozze). Nient'altro;
// - mandare in approvazione, approvare (frase «APPROVO»), pubblicare («PUBBLICA»), archiviare («ARCHIVIA»), ripristinare e ripubblicare
//   richiedono un amministratore (persona);
// - verso VERIFICA e oltre servono i controlli superati.
import { ETICHETTA_RAPPRESENTAZIONE, rappresentazioniMancanti, rappresentazioniPreviste, rappresentazioniValide } from "../visual/rappresentazioni";
import { REGISTRO } from "@/lib/seo/registro";
import { controllaContenuto, controllaFonti, type Problema } from "./sanitizza";
import { promessaNonNegata } from "../promesse";
import { frasiDiServizio, senzaSigleIn, sigleResidue } from "@/lib/seo/sigle";
import { percorsiEsistenti, percorsiInesistenti } from "./collegamenti";
import { urlValido, type Attore, type ContenutoCms, type DatiVersione, type StatoCms, type TipoContenuto, TIPI_CMS } from "./tipi";
import { CATEGORIE_CON_FONTI, CATEGORIE_MAGAZINE, categoriaMagazineValida, type CategoriaMagazine } from "@/lib/seo/magazine";

type Regola = { da: StatoCms[]; a: StatoCms; agente: boolean; conferma?: string; controlli: boolean };

export const FRASE_APPROVA = "APPROVO";
export const FRASE_PUBBLICA = "PUBBLICA";
export const FRASE_ARCHIVIA = "ARCHIVIA";
export const FRASE_RIPUBBLICA = "RIPUBBLICA";

/** Passaggi del workflow (la pubblicazione e l'archiviazione hanno azioni proprie, con conferma). */
export const REGOLE: Regola[] = [
  { da: ["pianificato", "da_aggiornare"], a: "bozza", agente: true, controlli: false },
  { da: ["bozza"], a: "verifica", agente: true, controlli: true },
  { da: ["verifica", "in_approvazione", "approvato"], a: "bozza", agente: false, controlli: false },
  { da: ["verifica"], a: "in_approvazione", agente: false, controlli: true },
  { da: ["in_approvazione"], a: "approvato", agente: false, conferma: FRASE_APPROVA, controlli: true },
  { da: ["pubblicato"], a: "da_aggiornare", agente: true, controlli: false },
];

/** Stati in cui si salva (nuova versione, lavorazione → bozza). */
export const MODIFICABILI: StatoCms[] = ["pianificato", "bozza", "da_aggiornare"];

export function passaggiPossibili(da: StatoCms, attore: Attore): StatoCms[] {
  return REGOLE.filter((r) => r.da.includes(da) && (attore.tipo === "amministratore" || r.agente)).map((r) => r.a);
}

export function regola(da: StatoCms, a: StatoCms): Regola | undefined {
  return REGOLE.find((r) => r.da.includes(da) && r.a === a);
}

export type EsitoPassaggio = { ok: true } | { ok: false; motivo: string; problemi?: Problema[] };

/** Controllo applicativo prima di chiamare l'archivio (che ricontrolla per conto suo). */
export function puoPassare(c: ContenutoCms, dati: DatiVersione, a: StatoCms, attore: Attore, conferma: string | undefined, altri: Confronto[]): EsitoPassaggio {
  const r = regola(c.stato, a);
  if (!r) return { ok: false, motivo: `Passaggio non previsto: ${c.stato} → ${a}.` };
  if (attore.tipo === "agente" && !r.agente) return { ok: false, motivo: "Un agente AI non può compiere questo passaggio: serve un amministratore." };
  if (r.conferma && conferma?.trim() !== r.conferma) return { ok: false, motivo: `Conferma mancante: scrivi «${r.conferma}».` };
  if (r.controlli) {
    const problemi = bloccanti(controlli(c.id, c.tipo, c.url, dati, altri));
    if (problemi.length) return { ok: false, motivo: "Controlli non superati.", problemi };
  }
  return { ok: true };
}

/** Voce per i controlli di unicità: pagine del registro e altri contenuti del CMS non archiviati. */
export type Confronto = { id: string; url: string; title: string; h1: string; kw: string };

export function confrontiDalRegistro(): Confronto[] {
  return REGISTRO.map((s) => ({ id: s.id, url: s.url, title: s.title, h1: s.h1, kw: s.keywordPrincipale }));
}

/** Avviso SEO spiegabile: livello, campo, messaggio e PERCHÉ conta. Nessuna densità di keyword, nessuna promessa di posizionamento. */
export type Avviso = Problema & { livello: "bloccante" | "consiglio"; perche: string };

export const bloccanti = (a: Avviso[]) => a.filter((x) => x.livello === "bloccante");

/**
 * Controlli SEO e di contenuto (gli stessi principi del Master Registry). Bloccanti: impediscono verifica, approvazione e pubblicazione.
 * Consigli: si mostrano con la spiegazione, non bloccano.
 */
export function controlli(id: string, tipo: TipoContenuto, url: string, d: DatiVersione, altri: Confronto[]): Avviso[] {
  const out: Avviso[] = [];
  const b = (percorso: string, messaggio: string, perche: string) => out.push({ percorso, messaggio, perche, livello: "bloccante" });
  const k = (percorso: string, messaggio: string, perche: string) => out.push({ percorso, messaggio, perche, livello: "consiglio" });

  const trasferita = tipo === "pagina_registro";
  if (trasferita) {
    // pagina del registro trasferita (FASE 09): conserva il SUO URL, che deve essere una pagina del registro trasferibile
    const base = REGISTRO.find((s) => s.url === url);
    if (!base || base.tipo === "strumento" || base.tipo === "hub") b("url", "pagina del registro non trasferibile", "Si trasferiscono solo le pagine editoriali del Master Registry: strumenti e indici restano nel codice.");
  } else {
    if (!urlValido(tipo, url)) b("url", "URL non valido o fuori dai percorsi del CMS", `La tipologia «${TIPI_CMS[tipo].etichetta}» pubblica solo in ${TIPI_CMS[tipo].prefisso}<slug> (minuscole, cifre, trattini): niente collisioni con pagine commerciali, legali o della piattaforma.`);
    if (REGISTRO.some((s) => s.url === url)) b("url", "URL già gestito dal Master Registry", "Un URL ha una sola fonte di verità: due fonti produrrebbero contenuti duplicati e versioni incoerenti. Per portarla nel CMS si usa il trasferimento controllato.");
  }
  if (!d.title.trim()) b("title", "title mancante", "È il titolo mostrato nei risultati di ricerca e nella scheda del browser.");
  else if (d.title.length > 70) b("title", `title di ${d.title.length} caratteri (massimo 70)`, "Oltre circa 60–70 caratteri Google tronca il titolo nei risultati.");
  else if (d.title.length < 25) k("title", `title breve (${d.title.length} caratteri)`, "Un titolo descrittivo aiuta a capire l'argomento prima del clic.");
  if (!d.description.trim()) b("description", "meta description mancante", "Google la usa spesso come anteprima del risultato: senza, ne sceglie un estratto a caso.");
  else if (d.description.length > 170) b("description", `description di ${d.description.length} caratteri (massimo 170)`, "Oltre circa 155–170 caratteri l'anteprima viene troncata.");
  else if (d.description.length < 70) k("description", `description breve (${d.description.length} caratteri)`, "Una descrizione di una o due frasi spiega meglio il contenuto.");
  if (!d.h1.trim()) b("h1", "H1 mancante", "Il titolo principale della pagina: uno solo, chiaro.");
  if (/OMNIA AI/i.test(d.h1)) b("h1", "l'H1 contiene «OMNIA AI»", "Regola SEO del sito: il marchio resta nel title e nel testo, l'H1 descrive l'argomento.");
  if (!d.etichetta.trim()) b("etichetta", "testo del collegamento mancante", "Serve per gli HUB e i contenuti correlati.");
  if (!d.keywordPrincipale.trim()) b("keywordPrincipale", "keyword principale mancante", "Serve a evitare che due pagine competano per la stessa ricerca (cannibalizzazione).");
  else if (!`${d.title} ${d.h1}`.toLowerCase().includes(d.keywordPrincipale.toLowerCase().split(" ")[0])) k("keywordPrincipale", "la keyword principale non compare nel title né nell'H1", "Non serve ripeterla, ma il tema della ricerca dovrebbe essere riconoscibile nei titoli. Nessuna densità minima richiesta.");
  if (!d.riassunto.trim()) k("riassunto", "riassunto mancante", "Compare nelle schede degli HUB: senza, si usa la description.");
  for (const x of altri) {
    if (x.id === id) continue;
    if (trasferita && x.url === url) continue; // la scheda del registro di cui questa è la copia
    if (x.url === url) b("url", `URL già usato da «${x.id}»`, "Un URL ha una sola fonte di verità.");
    if (x.title.trim() && x.title === d.title) b("title", `title identico a «${x.id}»`, "Due pagine con lo stesso titolo competono tra loro e confondono i risultati.");
    if (x.h1.trim() && x.h1 === d.h1) b("h1", `H1 identico a «${x.id}»`, "Due pagine con lo stesso titolo principale sembrano duplicati.");
    if (x.kw && x.kw.toLowerCase() === d.keywordPrincipale.toLowerCase()) k("keywordPrincipale", `keyword principale già assegnata a «${x.id}»`, "Possibile cannibalizzazione da valutare: due pagine per la stessa ricerca si dividono il traffico.");
  }
  const idRegistro = new Set(REGISTRO.map((s) => s.id));
  for (const p of [...controllaContenuto(d.contenuto, idRegistro), ...controllaFonti(d.fonti)]) b(p.percorso, p.messaggio, "Contenuto non ammesso o non verificabile: il sito disegna solo blocchi strutturati e fonti ufficiali.");
  for (const r of d.collegamenti) if (!r.startsWith("/") && !idRegistro.has(r)) b("collegamenti", `collegamento a «${r}» inesistente`, "Un collegamento a una pagina che non esiste è un errore per i lettori e per i motori.");
  // EDITORIAL FACTORY (report 83 §3.8, report 85 L4): anche i percorsi «/…» (testo, blocchi «collegamenti», collegamenti scelti) devono
  // portare a una pagina che esiste: registro, rotte fisse, indici del CMS o un altro contenuto del CMS.
  for (const p of percorsiInesistenti(d, percorsiEsistenti([url, ...altri.map((x) => x.url)]))) b("collegamenti", `collegamento interno a «${p}» inesistente`, "Un collegamento a una pagina che non esiste è un errore per i lettori e per i motori.");
  // 86-bis: anche i testi degli schemi (alberi decisionali, timeline) finiscono davanti al lettore, nelle figure: stessi controlli del testo
  const testo = JSON.stringify(d.contenuto) + (d.schemi?.length ? JSON.stringify(d.schemi) : "");
  if (/\bart(?:icolo|\.)\s?\d|\bD\.Lgs\.|\bD\.M\.|Bando tipo|Regolamento \(/.test(testo) && d.fonti.length === 0) b("fonti", "il testo cita norme senza fonti", "Ogni riferimento normativo richiede la fonte ufficiale con la data di verifica.");
  if (d.contenuto.blocchi.at(-1)?.tipo !== "cta") b("blocchi", "manca la chiamata all'azione in chiusura", "Ogni pagina si chiude con un invito a proseguire (demo, piani, contatti).");
  if ([testo, d.title, d.description].some((t) => promessaNonNegata(t, /\b(garantiamo|garantito|vincerai|aggiudicazione (?:certa|sicura)|primo posto su google)\b/i))) b("contenuto", "promessa di risultato", "Non si promettono aggiudicazioni né posizionamenti.");
  // primo lotto reale (21/12): niente sigle dei fatti né frasi di servizio degli agenti nel testo per il lettore. Le sigle si controllano
  // DOPO la pulizia che il sito applica comunque: blocca solo ciò che il lettore vedrebbe davvero.
  const perLettore = [d.title, d.description, d.h1, d.riassunto, d.etichetta, testo].join("\n");
  const residue = sigleResidue(JSON.stringify(senzaSigleIn({ t: [d.title, d.description, d.h1, d.riassunto, d.etichetta], c: d.contenuto, s: d.schemi ?? [] })));
  if (residue.length) b("contenuto", `sigle interne dei fatti visibili al lettore: ${residue.join(" · ")}`, "Le sigle servono agli agenti per citare i fatti: il lettore vede le fonti, non i codici interni. Toglile nell'editor.");
  const servizio = frasiDiServizio(perLettore);
  if (servizio.length) b("contenuto", `frase di servizio degli agenti nel testo: «${servizio[0]}»${servizio.length > 1 ? ` (e altre ${servizio.length - 1})` : ""}`, "Frasi come «secondo i fatti disponibili» o «nel contesto non ci sono fatti» parlano del lavoro del motore, non dell'argomento: vanno riscritte o tolte nell'editor.");
  if (/\b(Sintel|SardegnaCAT|TuttoGare|SATER|EmPULIA|SIAPS|TED|PVL)\b/.test(testo + d.title + d.description)) b("contenuto", "nomina una fonte delle gare", "Il sito pubblico non nomina le fonti delle gare.");
  if (d.cta.length > 2) b("cta", "più di due chiamate all'azione nell'intestazione", "Due al massimo: una principale e una secondaria.");
  // regole delle tipologie (FASE 09)
  if (tipo === "approfondimento" && d.fonti.length === 0) b("fonti", "approfondimento normativo senza fonti", "Un approfondimento normativo cita sempre le fonti ufficiali (Normattiva, Gazzetta Ufficiale, ANAC, ministeri) con la data di verifica.");
  if (tipo === "caso_studio" && !d.autorizzazione?.trim()) b("autorizzazione", "caso studio senza autorizzazione del cliente", "Un caso studio si pubblica solo con l'autorizzazione scritta del cliente: indicare data e riferimento del documento. Nessun dato di clienti inventato o non autorizzato.");
  if (tipo === "faq" && !d.contenuto.blocchi.some((x) => x.tipo === "faq")) b("blocchi", "pagina di domande frequenti senza blocco «faq»", "La tipologia esiste per le domande e risposte (dati strutturati FAQPage).");
  if (tipo === "magazine") {
    if (!categoriaMagazineValida(d.categoria)) b("categoria", "articolo del Magazine senza categoria", `Ogni articolo appartiene a una categoria (${Object.values(CATEGORIE_MAGAZINE).join(", ")}): è il sotto-archivio in cui compare.`);
    else if (CATEGORIE_CON_FONTI.includes(d.categoria) && d.fonti.length === 0) b("fonti", `articolo «${CATEGORIE_MAGAZINE[d.categoria]}» senza fonti`, "Normativa e sentenze citano sempre la fonte ufficiale (norma, delibera, sentenza) con la data di verifica.");
  }
  // 86-bis: le rappresentazioni grafiche previste dal piano e quelle che la tipologia richiede devono esserci davvero. Un confronto senza
  // tabella non passa (prima era solo un consiglio: nel primo lotto la «matrice decisionale» di /confronti/software-gare-o-consulente era prosa).
  const previste = rappresentazioniPreviste(tipo, rappresentazioniValide(d.rappresentazioni));
  for (const r of rappresentazioniMancanti(previste, d.contenuto.blocchi, d.immagini ?? []))
    b("blocchi", r === "tabella" && tipo === "comparativa" ? "confronto senza tabella" : `manca la rappresentazione prevista: ${ETICHETTA_RAPPRESENTAZIONE[r]}`, r === "tabella" && tipo === "comparativa" ? "Un confronto si legge per criteri: senza la tabella i criteri restano nascosti nella prosa. Aggiungi un blocco «tabella» nell'editor." : `Il piano della pagina la prevede: ${r === "decisione" || r === "timeline" ? "la figura SVG si approva tra le figure; in alternativa aggiungi nell'editor una tabella o un flusso equivalente" : `aggiungi nell'editor un blocco «${r}»`}. Non sostituirla con prosa.`);
  if (!d.indicizzabile) k("indicizzabile", "pagina esclusa dall'indice (noindex)", "Non comparirà nei risultati né nella sitemap: scelta da confermare.");
  return out;
}

/**
 * Categoria dichiarata nel testo di un'opportunità o di una voce del piano: «categoria «Guide pratiche»» oppure il solo nome di una
 * categoria. Nessuna categoria se il testo non ne nomina una sola (mai una scelta presunta: in quel caso decide una persona).
 */
export function categoriaMagazineDaTesto(testo: string): CategoriaMagazine | null {
  const dichiarata = /categoria\s*«([^»]+)»/i.exec(testo)?.[1]?.trim().toLowerCase();
  const voci = Object.entries(CATEGORIE_MAGAZINE) as [CategoriaMagazine, string][];
  if (dichiarata) return voci.find(([, l]) => l.toLowerCase() === dichiarata)?.[0] ?? null;
  const t = testo.toLowerCase();
  const trovate = voci.filter(([, l]) => t.includes(`«${l.toLowerCase()}»`));
  return trovate.length === 1 ? trovate[0][0] : null;
}
