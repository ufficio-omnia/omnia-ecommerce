// Verifica di AUT-5 QUATER (abbinamento delle proposte alle pagine, raggruppamento semantico, pagine obiettivo esplicite, fusione con le
// opportunità registrate, dossier con Search Console, GA4 e volumi del Master).
// Nessuna chiamata a pagamento, nessun database, nessuna rete. I casi reali del collaudo del 15/12 sono scritti qui (titoli e keyword);
// la fotografia completa delle 68 proposte, se passata come argomento, aggiunge i controlli sui numeri della simulazione.
// Uso: npx tsx scripts/verifica-seo-aut5quater.ts [fotografia-15-12.json] → 0 se non ci sono errori.
import fs from "node:fs";
import { execSync } from "node:child_process";
import {
  conservaProvenienza,
  costruisciCatalogo,
  destinazioneEsplicita,
  evidenzaAbbinamento,
  fondiConEsistenti,
  raggruppa,
  relazione,
  URL_INDICE,
  unisciEvidenze,
  valutaProposta,
  valutaRegistrata,
  type ElementoGruppo,
  type PaginaCatalogo,
  type Registrata,
} from "../src/lib/seo-console/abbinamento";
import { catalogoDaConfronto, catalogoOmnia, vociStatiche } from "../src/lib/seo-console/catalogo-pagine";
import { costruisciDossier, promptStrategia, QUOTE_DOSSIER, validaStrategia, VERSIONE_STRATEGIA, type DossierStrategico } from "../src/lib/seo-console/strategia";
import { validaAnalisiConcorrente, VERSIONE_ANALISI_CONCORRENTE, type DossierConcorrente } from "../src/lib/seo-console/concorrenti/analisi-ai";
import { testoVolume, type Opportunita, type TipoOpportunita } from "../src/lib/seo-console/crescita";
import { stimaRichiesta, uscitaNelTetto } from "../src/lib/seo-console/motore/fornitori";
import { dellaGestioneDemo } from "./perimetro-gestione-demo";
import { dellaFactory } from "./perimetro-factory"; // EDITORIAL FACTORY (20/12): perimetro ammesso per nome

let ok = 0;
const errori: string[] = [];
const prova = (nome: string, cond: unknown, dettaglio?: unknown) => (cond ? ok++ : errori.push(dettaglio === undefined ? nome : `${nome} → ${JSON.stringify(dettaglio).slice(0, 700)}`));
const sezione = (t: string) => console.log(`--- ${t}`);
const leggi = (f: string) => fs.readFileSync(f, "utf8");

const CATALOGO: PaginaCatalogo[] = costruisciCatalogo(vociStatiche());
const pagina = (url: string) => CATALOGO.find((p) => p.url === url);
const valuta = (titolo: string, keyword: string | null, tipo: TipoOpportunita = "nuovo_contenuto", urlProposto: string | null = null, nuovoTema?: boolean) => valutaProposta({ titolo, keyword, tipo, urlProposto }, CATALOGO, nuovoTema);

function catalogo() {
  sezione("1. Catalogo: pagine pubblicate e pianificate distinte, indici riconosciuti");
  prova("home presente, pubblicata, forma «home»", pagina("/")?.stato === "pubblicata" && pagina("/")?.forma === "home", pagina("/"));
  prova("/casi-studio è un indice (mai destinazione generica)", pagina("/casi-studio")?.forma === "indice", pagina("/casi-studio"));
  for (const u of ["/glossario", "/settori", "/guide", "/strumenti"]) prova(`${u} è un indice`, !pagina(u) || pagina(u)?.forma === "indice", pagina(u));
  prova("/ricerca-gare pubblicata (fuori dal registro ma pubblicata nel piano)", pagina("/ricerca-gare")?.stato === "pubblicata", pagina("/ricerca-gare"));
  prova("/guide/dichiarazione-intelligenza-artificiale-gare soltanto pianificata", pagina("/guide/dichiarazione-intelligenza-artificiale-gare")?.stato === "pianificata", pagina("/guide/dichiarazione-intelligenza-artificiale-gare"));
  prova("/settori/facchinaggio è una pagina di settore del facchinaggio", pagina("/settori/facchinaggio")?.forma === "settore" && pagina("/settori/facchinaggio")!.settori.includes("facchinaggio-ausiliariato"), pagina("/settori/facchinaggio"));
  const conDb = catalogoOmnia({ pagine: [{ url: "/magazine/articolo-di-prova", titolo: "Articolo di prova", magazine: true }], vociPiano: [{ url: "/ricerca-gare", keyword: "ricerca gare" }, { url: "/guide/nuova-voce", keyword: "nuova voce" }] });
  prova("CMS: articolo pubblicato del Magazine nel catalogo", conDb.find((p) => p.url === "/magazine/articolo-di-prova")?.stato === "pubblicata");
  prova("piano in console: una voce già pubblicata resta pubblicata", conDb.find((p) => p.url === "/ricerca-gare")?.stato === "pubblicata");
  prova("piano in console: voce nuova = pianificata", conDb.find((p) => p.url === "/guide/nuova-voce")?.stato === "pianificata");
  const daConfronto = catalogoDaConfronto([
    { url: "/guide/a", titolo: "Guida A", fonte: "registro" },
    { url: "/guide/b", titolo: "keyword b", keyword: "keyword b", fonte: "piano" },
  ]);
  prova("compatibilità: registro = pubblicata, piano = pianificata", daConfronto.find((p) => p.url === "/guide/a")?.stato === "pubblicata" && daConfronto.find((p) => p.url === "/guide/b")?.stato === "pianificata", daConfronto);
}

function casiReali() {
  sezione("2. Abbinamento: i casi sbagliati del collaudo del 15/12 (tema, settore, intento, tipologia)");
  const it = valuta("Offerta tecnica per servizi IT e digitali alla pubblica amministrazione", "offerta tecnica gara servizi it");
  prova("servizi IT ≠ /settori/facchinaggio", it.url !== "/settori/facchinaggio" && it.esito !== "pubblicata", it);
  prova("servizi IT: settore non presidiato dichiarato", it.motivi.some((m) => /settore non presidiato/.test(m)), it.motivi);
  const san = valuta("Offerta tecnica per forniture e servizi in sanità", "offerta tecnica gara sanità");
  prova("sanità ≠ /settori/facchinaggio", san.url !== "/settori/facchinaggio" && san.esito !== "pubblicata", san);
  const ccnl = valuta("Contratti collettivi negli appalti di servizi ad alta intensità di manodopera", "ccnl appalti pubblici");
  prova("contratti collettivi ≠ /glossario (indice)", ccnl.url !== "/glossario", ccnl);
  const modello = valuta("Modello scaricabile di indice e struttura della relazione tecnica", "fac simile offerta tecnica");
  prova("modello di indice ≠ /ai-specialistica-vs-ai-generica", modello.url !== "/ai-specialistica-vs-ai-generica", modello);
  for (const [t, k] of [
    ["Agenti AI per l'ufficio gare e software specialistico con controllo umano", "agente ai gare d'appalto"],
    ["Riservatezza dei documenti aziendali quando si usa l'AI per le gare", "sicurezza dati software gare appalto ai"],
    ["Software per le gare o consulente esterno: come decidere", "software gare d'appalto o consulente"],
    ["Gestionale per le gare d'appalto centrato sull'offerta tecnica", "gestionale gare d'appalto"],
    ["Come scegliere un software per le gare d'appalto", "come scegliere software gare d'appalto"],
  ] as const) {
    const v = valuta(t, k);
    prova(`«${t.slice(0, 40)}…» non finisce su un indice`, !v.url || !URL_INDICE.has(v.url), v);
  }
  const conv = valutaRegistrata({ titolo: "Rafforzare /casi-studio: Riservatezza dei documenti aziendali quando si usa l'AI per le gare", keyword: "sicurezza dati software gare appalto ai", tipo: "aggiornamento", urlProposto: "/casi-studio" }, CATALOGO);
  prova("opportunità già convertita sull'indice: rivalutata per tema, non sull'URL sbagliato", conv.url !== "/casi-studio", conv);
  const generica = valuta("Intelligenza artificiale nelle gare d'appalto: cosa può fare, cosa no, cosa va verificato", "intelligenza artificiale gare d'appalto");
  prova("tema senza parole specifiche → da verificare, senza URL", generica.esito === "da_verificare" && generica.url === null, generica);
  const crit = valuta("Primo approfondimento normativo: i criteri di aggiudicazione nel codice dei contratti", "criteri di aggiudicazione", "nuovo_contenuto", "/approfondimenti/criteri-di-aggiudicazione-codice-contratti");
  prova("stessa keyword di una guida pubblicata → aggiornamento di quella guida (niente cannibalizzazione)", crit.esito === "pubblicata" && crit.url === "/guide/criteri-valutazione-offerta-tecnica" && crit.tipo === "aggiornamento", crit);
  const nuova = valuta("Soccorso istruttorio e offerta tecnica: cosa si può sanare e cosa no", "soccorso istruttorio offerta tecnica", "nuovo_contenuto", "/guide/soccorso-istruttorio-offerta-tecnica");
  prova("tema davvero nuovo → nuovo contenuto con il suo URL", nuova.esito === "nuova" && nuova.url === "/guide/soccorso-istruttorio-offerta-tecnica", nuova);
  const cam = valuta("Nuova voce di glossario: criteri ambientali minimi (CAM)", "criteri ambientali minimi", "nuovo_contenuto", "/glossario/criteri-ambientali-minimi");
  prova("voce di glossario vicina a una guida (forma complementare) → nuova, con collegamento consigliato", cam.esito === "nuova" && cam.motivi.some((m) => /da collegare a \/guide\/cam-gare-pulizie/.test(m)), cam);
  const mag = valuta("Magazine, categoria «Guide pratiche»: come leggere il capitolato di una gara di pulizie", "capitolato pulizie", "magazine", "/magazine/come-leggere-capitolato-pulizie");
  prova("articolo del Magazine non assorbito da una pagina stabile", mag.esito === "nuova" && mag.tipo === "magazine", mag);
}

function pianificateEDubbi() {
  sezione("3. Pubblicate e pianificate distinte; abbinamento dubbio = da verificare, mai un URL arbitrario");
  const cat = costruisciCatalogo([
    { url: "/guide/firma-digitale", titolo: "Firma digitale delle offerte", tipo: "guida", stato: "pubblicata", keyword: "firma digitale offerta" },
    { url: "/guide/avvalimento", titolo: null, tipo: "guida", stato: "pianificata", keyword: "avvalimento appalti" },
    { url: "/guide/subappalto", titolo: null, tipo: "guida", stato: "bloccata", keyword: "subappalto servizi" },
    { url: "/guide/garanzia-definitiva", titolo: "Garanzia definitiva e cauzione", tipo: "guida", stato: "pubblicata", keyword: "garanzia definitiva" },
    { url: "/guide/garanzia-provvisoria-importi", titolo: "Garanzia provvisoria: importi e riduzioni", tipo: "guida", stato: "pubblicata", keyword: "garanzia provvisoria" },
  ]);
  const v = (t: string, k: string | null) => valutaProposta({ titolo: t, keyword: k, tipo: "nuovo_contenuto", urlProposto: null }, cat);
  const pub = v("Firma digitale delle offerte", "firma digitale offerta");
  prova("pagina pubblicata → aggiornamento", pub.esito === "pubblicata" && pub.tipo === "aggiornamento" && pub.url === "/guide/firma-digitale", pub);
  const pian = v("Avvalimento negli appalti di servizi", "avvalimento appalti");
  prova("pagina soltanto pianificata → contributo alla sua scheda, NON aggiornamento", pian.esito === "pianificata" && pian.tipo === "nuovo_contenuto" && pian.url === "/guide/avvalimento", pian);
  const blo = v("Subappalto nei servizi", "subappalto servizi");
  prova("pagina bloccata → da verificare, senza URL", blo.esito === "da_verificare" && blo.url === null, blo);
  const due = v("Garanzia provvisoria e garanzia definitiva", null);
  prova("due pagine quasi pari o pertinenza parziale → da verificare con le candidate", due.esito === "da_verificare" && due.url === null && due.candidati.length >= 1, due);
  const ev = evidenzaAbbinamento(due);
  prova("evidenza dell'abbinamento dubbio con le pagine candidate", ev.fonte === "Abbinamento alle pagine" && /DA VERIFICARE/.test(ev.testo) && /candidate/.test(ev.testo), ev);
  prova("evidenza della pagina pianificata dichiara «non ancora pubblicata»", /non ancora pubblicata/.test(evidenzaAbbinamento(pian).testo), evidenzaAbbinamento(pian));
}

function destinazioni() {
  sezione("4. Pagina obiettivo esplicita (ottimizzazioni, aggiornamenti) e sorgente/destinazione dei collegamenti");
  const d = (titolo: string, tipo: TipoOpportunita, urlProposto: string | null = null, motivazione: string | null = null) => destinazioneEsplicita({ titolo, keyword: null, tipo, urlProposto, motivazione }, CATALOGO);
  const sw = d("Ottimizzare la pagina esistente /software-gare-appalto sulla famiglia «software per gare»", "ottimizzazione");
  prova("ottimizzazione: pagina obiettivo dal titolo", sw.esito === "pubblicata" && sw.url === "/software-gare-appalto", sw);
  const home = d("Rendere esplicito nella home il posizionamento «intelligenza artificiale per gare d'appalto»", "ottimizzazione");
  prova("ottimizzazione della home: obiettivo «/» dichiarato", home.url === "/" && home.esito === "pubblicata", home);
  const nessuna = d("Migliorare i titoli delle pagine principali", "ottimizzazione");
  prova("ottimizzazione senza pagina obiettivo → da verificare", nessuna.esito === "da_verificare" && nessuna.url === null, nessuna);
  const daUrl = d("Ampliare con domande frequenti", "aggiornamento", "/guide/clausola-sociale");
  prova("aggiornamento: pagina obiettivo dall'URL proposto", daUrl.url === "/guide/clausola-sociale", daUrl);
  const coll = d("Collegamenti interni dalle guide e da /software-gare-appalto verso /offerta-tecnica", "collegamenti");
  prova("collegamenti: destinazione /offerta-tecnica", coll.collegamento?.destinazione === "/offerta-tecnica" && coll.url === "/offerta-tecnica", coll);
  prova("collegamenti: sorgenti esplicite (/software-gare-appalto e le guide)", !!coll.collegamento && coll.collegamento.sorgenti.includes("/software-gare-appalto") && coll.collegamento.famiglie.includes("/guide/*"), coll.collegamento);
  prova("collegamenti: la destinazione non è anche sorgente", !coll.collegamento?.sorgenti.includes("/offerta-tecnica"), coll.collegamento);
  const senzaSorgente = d("Collegamenti interni verso /offerta-tecnica", "collegamenti");
  prova("collegamenti senza sorgente → da verificare", senzaSorgente.esito === "da_verificare", senzaSorgente);
  const senzaDest = d("Collegamenti interni tra le guide", "collegamenti");
  prova("collegamenti senza destinazione → da verificare", senzaDest.esito === "da_verificare", senzaDest);
  const versoPianificata = d("Collegamenti da /offerta-tecnica verso /guide/dichiarazione-intelligenza-artificiale-gare", "collegamenti");
  prova("collegamenti verso una pagina non pubblicata → da verificare", versoPianificata.esito === "da_verificare", versoPianificata);
  const ev = evidenzaAbbinamento(valutaProposta({ titolo: "Collegamenti interni dalle guide e da /software-gare-appalto verso /offerta-tecnica", keyword: null, tipo: "collegamenti", urlProposto: null }, CATALOGO));
  prova("evidenza dei collegamenti con sorgenti e destinazione", /da \/software-gare-appalto, \/guide\/\* verso \/offerta-tecnica/.test(ev.testo), ev);
}

function gruppi() {
  sezione("5. Raggruppamento semantico: equivalenti uniti, affini distinti, nessuna catena transitiva");
  const el = (chiave: string, titolo: string, keyword: string | null, url: string | null, priorita: "P1" | "P2" | "P3" = "P2", tipo: TipoOpportunita = "nuovo_contenuto"): ElementoGruppo => ({ chiave, valutazione: valuta(titolo, keyword, tipo, url), priorita, livello: "ai", strategica: !chiave.startsWith("ai:conc:"), evidenze: 3 });
  const dgue1 = el("ai:conc:fareappalti:guide-dgue-compilazione", "DGUE: guida alla compilazione per le imprese di servizi", "dgue compilazione", "/guide/dgue-compilazione", "P1");
  const dgue2 = el("ai:conc:edicta:guide-dgue-compilazione", "Guida alla compilazione del DGUE per le imprese di servizi", "dgue compilazione", "/guide/dgue-compilazione", "P1");
  const sep1 = el("ai:conc:fareappalti:guide-separazione", "Principio di separazione tra offerta tecnica e offerta economica", "separazione offerta tecnica offerta economica", "/guide/separazione-offerta-tecnica-economica", "P1");
  const sep2 = el("ai:conc:easygara:guide-separazione", "Separazione tra offerta tecnica e offerta economica: cosa non deve comparire nella busta tecnica", "elementi economici nell'offerta tecnica", "/guide/separazione-offerta-tecnica-offerta-economica");
  const part1 = el("ai:conc:easygara:valutare", "Partecipare o no: valutare una gara prima di investire", "valutare se partecipare a una gara d'appalto", "/guide/valutare-partecipazione-gara-appalto");
  const part2 = el("ai:conc:cato:decisione", "Partecipare o no: valutare una gara prima di investire nella relazione tecnica", "valutazione partecipazione gara d'appalto", "/guide/decisione-partecipazione-gara");
  const ccnl1 = el("ai:conc:fareappalti:ccnl", "CCNL applicabile e tutele del personale nelle gare di servizi", "ccnl gare d'appalto servizi", "/guide/ccnl-gare-appalto-servizi");
  const ccnl2 = el("ai:conc:cato:glossario", "Contratti collettivi negli appalti di servizi ad alta intensità di manodopera", "ccnl appalti pubblici", null, "P1");
  const matrice = el("ai:conc:fareappalti:matrice", "Matrice dei requisiti di gara: dal disciplinare alla relazione tecnica", "matrice requisiti gara d'appalto", "/guide/matrice-requisiti-gara", "P3");
  const discipl = el("ai:guide-disciplinare-di-gara", "Aggiornare la guida al disciplinare di gara con sezioni ed esempi di lettura", "disciplinare di gara", "/guide/disciplinare-di-gara", "P3", "aggiornamento");
  const accordo = el("ai:conc:cato:accordo-quadro", "Accordo quadro: come cambia l'offerta tecnica quando le prestazioni non sono ancora definite", "accordo quadro", "/guide/accordo-quadro", "P1");
  const accordoSda = el("ai:conc:cato:confronto-sda", "Accordo quadro e sistema dinamico di acquisizione a confronto, dal lato dell'operatore economico", "accordo quadro sistema dinamico di acquisizione differenze", "/confronti/accordo-quadro-sistema-dinamico-acquisizione");
  const r = (a: ElementoGruppo, b: ElementoGruppo) => relazione(a.valutazione, b.valutazione);
  prova("DGUE (FareAppalti) ≡ DGUE (Edicta)", r(dgue1, dgue2) === "equivalenti");
  prova("separazione offerta tecnica/economica: due concorrenti ≡", r(sep1, sep2) === "equivalenti", [sep1.valutazione.profilo.radici, sep2.valutazione.profilo.radici]);
  prova("decidere se partecipare: Easy Gara ≡ CATO", r(part1, part2) === "equivalenti");
  prova("CCNL: stessa ricerca ≡ anche con titoli diversi", r(ccnl1, ccnl2) === "equivalenti");
  prova("matrice dei requisiti (nuova) ≠ aggiornamento del disciplinare", r(matrice, discipl) !== "equivalenti");
  prova("accordo quadro (guida) e confronto con lo SDA: distinti", r(accordo, accordoSda) !== "equivalenti");
  prova("DGUE e separazione: nessuna relazione", r(dgue1, sep1) === null);
  const { gruppi, affini } = raggruppa([dgue1, dgue2, sep1, sep2, part1, part2, ccnl1, ccnl2, matrice, discipl, accordo, accordoSda]);
  prova("12 proposte → 8 interventi distinti", gruppi.length === 8, gruppi.map((g) => g.map((e) => e.chiave)));
  prova("rappresentante = priorità più alta (CCNL: la P1 di CATO)", gruppi.find((g) => g.some((e) => e.chiave === "ai:conc:fareappalti:ccnl"))?.[0].chiave === "ai:conc:cato:glossario");
  prova("affini segnalati ma non uniti (accordo quadro)", affini.some(([a, b]) => [a, b].includes("ai:conc:cato:accordo-quadro") && [a, b].includes("ai:conc:cato:confronto-sda")), affini);
  // niente catene: A≈B e B≈C non portano C nel gruppo di A se C non è equivalente al rappresentante
  const a = el("x:a", "Busta amministrativa: contenuti e lista di controllo", "busta amministrativa gara appalto", "/guide/busta-amministrativa-checklist");
  const b = el("x:b", "Busta amministrativa e DGUE: guida operativa", "busta amministrativa DGUE", "/guide/busta-amministrativa-dgue");
  const c = el("x:c", "DGUE e documentazione amministrativa: cosa preparare", "dgue", "/guide/dgue-documento-gara-unico-europeo", "P1");
  const g2 = raggruppa([a, b, c]).gruppi;
  prova("raggruppamento a rappresentante: niente catene transitive", g2.every((g) => g.every((e) => g[0] === e || relazione(g[0].valutazione, e.valutazione) === "equivalenti")), g2.map((g) => g.map((e) => e.chiave)));
}

const ev = (fonte: string, testo: string) => ({ fonte, testo });
function fusione() {
  sezione("6. Fusione con le opportunità registrate: evidenze unite, decisioni e storico intatti");
  const reg = (chiave: string, titolo: string, keyword: string | null, stato: string, livello: "ai" | "deterministico" = "ai", url: string | null = null, tipo: TipoOpportunita = "nuovo_contenuto"): Registrata => ({ chiave, origine: livello === "ai" ? "strategia_ai" : "keyword_master", tipo, titolo, urlProposto: url, keyword, evidenze: [ev("Concorrenti · Edicta", `${chiave}: evidenza originale`)], priorita: "P2", livello, motivazione: "motivazione originale", impronta: `${tipo}|P2|ai:Concorrenti`, stato });
  const nuova = (chiave: string, titolo: string, keyword: string | null, url: string | null, priorita: "P1" | "P2" | "P3" = "P1"): Opportunita => ({ chiave, origine: "strategia_ai", tipo: "nuovo_contenuto", titolo, urlProposto: url, keyword, evidenze: [ev("Concorrenti · CATO", `${chiave}: evidenza nuova`)], priorita, livello: "ai", motivazione: "nuova motivazione" });
  const registrate = [
    reg("ai:conc:edicta:guide-dgue-compilazione", "Guida alla compilazione del DGUE per le imprese di servizi", "dgue compilazione", "nuova", "ai", "/guide/dgue-compilazione"),
    reg("ai:conc:fareappalti:guide-separazione", "Principio di separazione tra offerta tecnica e offerta economica", "separazione offerta tecnica offerta economica", "scartata", "ai", "/guide/separazione-offerta-tecnica-economica"),
    reg("kw:potenzia:guide-ufficio-gare", "Potenziare /guide/ufficio-gare: 21 keyword del Master puntano qui", null, "nuova", "deterministico", "/guide/ufficio-gare", "ottimizzazione"),
    reg("ai:conc:cato:guide-accordo-quadro", "Accordo quadro: come cambia l'offerta tecnica", "accordo quadro", "pianificata", "ai", "/guide/accordo-quadro"),
  ];
  const f = fondiConEsistenti(
    [
      nuova("ai:conc:easygara:guide-dgue", "DGUE: guida alla compilazione per le imprese di servizi", "dgue compilazione", "/guide/dgue-compilazione"),
      nuova("ai:conc:easygara:guide-separazione", "Separazione tra offerta tecnica e offerta economica nella busta tecnica", "separazione offerta tecnica offerta economica", "/guide/separazione-offerta-tecnica-offerta-economica"),
      { ...nuova("ai:guide-ufficio-gare", "Aggiornare la guida all'ufficio gare su ruoli e organizzazione", "ufficio gare", "/guide/ufficio-gare", "P2"), tipo: "aggiornamento" },
      nuova("ai:conc:cato:guide-accordo-quadro", "Accordo quadro: come cambia l'offerta tecnica", "accordo quadro", "/guide/accordo-quadro"),
      nuova("ai:conc:easygara:guide-commissione", "Commissione giudicatrice: come valuta l'offerta tecnica", "commissione giudicatrice offerta tecnica", "/guide/commissione-giudicatrice"),
    ],
    registrate,
    CATALOGO,
  );
  const dgue = f.righe.find((r) => r.chiave === "ai:conc:edicta:guide-dgue-compilazione");
  prova("equivalente ancora da decidere → stessa chiave (nessun doppione)", !!dgue && !f.righe.some((r) => r.chiave === "ai:conc:easygara:guide-dgue"), f.righe.map((r) => r.chiave));
  prova("evidenze unite: le originali per prime, poi le nuove e la nota di raggruppamento", !!dgue && dgue.evidenze[0].testo.includes("evidenza originale") && dgue.evidenze.some((e) => e.testo.includes("evidenza nuova")) && dgue.evidenze.some((e) => e.fonte === "Raggruppamento"), dgue?.evidenze);
  prova("titolo e motivazione dell'opportunità esistente conservati; priorità più alta", dgue?.titolo === registrate[0].titolo && dgue?.motivazione === "motivazione originale" && dgue?.priorita === "P1", dgue);
  prova("equivalente SCARTATA → non registrata, decisione intatta", !f.righe.some((r) => r.chiave.includes("separazione")) && f.coperte.some((c) => c.da === "ai:conc:fareappalti:guide-separazione" && c.stato === "scartata"), f.coperte);
  prova("equivalente DETERMINISTICA → non registrata (il livello 1 la riscriverebbe)", !f.righe.some((r) => r.chiave === "ai:guide-ufficio-gare") && f.coperte.some((c) => c.da === "kw:potenzia:guide-ufficio-gare" && c.livello === "deterministico"), f.coperte);
  prova("stessa chiave già PIANIFICATA → passa alla funzione SQL (aggiorna solo le evidenze, come prima)", f.righe.some((r) => r.chiave === "ai:conc:cato:guide-accordo-quadro"));
  prova("nessuna equivalente → registrata così com'è", f.righe.some((r) => r.chiave === "ai:conc:easygara:guide-commissione"));
  const righe = conservaProvenienza(f.righe.map((r) => ({ ...r, concorrente: "easygara", rilevazione: "analisi:job" })), f);
  prova("unite: concorrente e rilevazione originali conservati (campi vuoti → coalesce nella funzione SQL)", righe.find((r) => r.chiave === "ai:conc:edicta:guide-dgue-compilazione")?.concorrente === null && righe.find((r) => r.chiave === "ai:conc:edicta:guide-dgue-compilazione")?.rilevazione === "");
  prova("nuove: provenienza della rilevazione corrente", righe.find((r) => r.chiave === "ai:conc:easygara:guide-commissione")?.rilevazione === "analisi:job");
  const molte = Array.from({ length: 40 }, (_, i) => ev("Concorrenti · X", `evidenza ${i} ${"x".repeat(300)}`));
  const u = unisciEvidenze(molte.slice(0, 10), molte);
  prova("unione senza doppioni e nel limite (24 evidenze, meno di 30 KB)", u.evidenze.length <= 24 && new TextEncoder().encode(JSON.stringify(u.evidenze)).length < 30_000 && u.escluse > 0, { n: u.evidenze.length, escluse: u.escluse });
}

function validazione() {
  sezione("7. Validazione: abbinamento integrato, unione al posto dello scarto, dati degli scarti conservati");
  const d: DossierStrategico = { oggi: "2026-12-15", fonti: [], evidenze: [{ id: "E1", fonte: "Search Console", testo: "query «dgue»: 12 impressioni" }], pagine: [], piano: [], funzionalita: [], keywordMaster: [] };
  const p = (titolo: string, extra: Record<string, unknown> = {}) => ({ titolo, tipo: "nuovo_contenuto", urlProposto: null, keyword: null, priorita: "P2", intento: "informativo", cluster: "documenti-gara", motivazione: "Motivazione con evidenza del dossier.", evidenze: ["E1"], ...extra });
  const v = validaStrategia(
    {
      opportunita: [
        p("DGUE: guida alla compilazione per le imprese di servizi", { keyword: "dgue compilazione", urlProposto: "/guide/dgue-compilazione", priorita: "P2" }),
        p("Guida alla compilazione del DGUE", { keyword: "dgue compilazione", urlProposto: "/guide/compilare-dgue", priorita: "P1" }),
        p("Rendere esplicito nella home il posizionamento «intelligenza artificiale per gare d'appalto»", { tipo: "ottimizzazione", keyword: "intelligenza artificiale per gare d'appalto" }),
        p("Collegamenti interni dalle guide e da /software-gare-appalto verso /offerta-tecnica", { tipo: "collegamenti" }),
        p("Offerta tecnica per forniture e servizi in sanità", { keyword: "offerta tecnica gara sanità" }),
        p("Archivio pubblico delle gare di pulizia", { urlProposto: "/guide/archivio-gare-pulizia" }),
      ],
      keywordNuove: [],
      limiti: [],
    },
    d,
    ["/guide/offerta-tecnica"],
    new Set(),
    undefined,
    CATALOGO,
  );
  const dgue = v.opportunita.filter((o) => /DGUE/.test(o.titolo));
  prova("due proposte DGUE equivalenti → una sola opportunità con priorità P1", dgue.length === 1 && dgue[0].priorita === "P1", v.opportunita.map((o) => [o.titolo, o.priorita]));
  prova("unione dichiarata nelle modifiche", v.modifiche.some((m) => /unite in un'unica opportunità/.test(m)), v.modifiche);
  const home = v.opportunita.find((o) => /home/.test(o.titolo));
  prova("ottimizzazione della home: URL non registrabile, pagina obiettivo nell'evidenza", !!home && home.urlProposto === null && home.evidenze.some((e) => e.fonte === "Abbinamento alle pagine" && /pagina pubblicata \/:/.test(e.testo)), home);
  const coll = v.opportunita.find((o) => o.tipo === "collegamenti");
  prova("collegamenti: URL = destinazione, sorgenti nell'evidenza", coll?.urlProposto === "/offerta-tecnica" && coll.evidenze.some((e) => /verso \/offerta-tecnica/.test(e.testo)), coll);
  const san = v.opportunita.find((o) => /sanità/.test(o.titolo));
  prova("sanità: nessuna conversione su una pagina di settore estranea", !!san && san.urlProposto !== "/settori/facchinaggio" && san.tipo !== "aggiornamento", san);
  prova("ogni opportunità ha l'evidenza dell'abbinamento", v.opportunita.every((o) => o.evidenze.some((e) => e.fonte === "Abbinamento alle pagine")), v.opportunita.map((o) => o.evidenze.map((e) => e.fonte)));
  const vincolo = v.scarti.find((s) => /vincolo strategico permanente/.test(s.motivo));
  prova("vincolo V1 ancora applicato; lo scarto conserva i dati originali della proposta", !!vincolo && vincolo.proposta?.urlProposto === "/guide/archivio-gare-pulizia" && vincolo.proposta.evidenze.includes("E1"), vincolo);

  const dc: DossierConcorrente = { concorrente: { id: "cato", nome: "CATO", domini: ["cato.it"] }, oggi: "2026-12-15", evidenze: [{ id: "K1", tipo: "pagina", testo: "title «Offerta tecnica per la sanità»", url: "https://cato.it/sanita" }], avvertenze: [], pagineOmnia: [] };
  const conc = validaAnalisiConcorrente(
    {
      sintesi: "Sintesi.",
      posizionamento: [],
      temi: [
        { tema: "Offerta tecnica per forniture e servizi in sanità", tipo: "editoriale", keyword: "offerta tecnica gara sanità", urlProposto: "", angolo: "Angolo originale di OMNIA AI.", priorita: "P3", evidenze: ["K1"] },
        { tema: "Offerta tecnica per servizi sanitari e socio-assistenziali", tipo: "editoriale", keyword: "offerta tecnica servizi socio assistenziali", urlProposto: "", angolo: "Angolo originale di OMNIA AI.", priorita: "P2", evidenze: ["K1"] },
        { tema: "Firma digitale delle offerte", tipo: "editoriale", keyword: "firma digitale offerta", urlProposto: "/guide/clausola-sociale", angolo: "Angolo originale di OMNIA AI.", priorita: "P2", evidenze: ["K1"] },
      ],
      limiti: [],
    },
    dc,
    [],
    CATALOGO,
  );
  prova("concorrenti: due temi sanità equivalenti → una sola opportunità (prima: «tema doppio» scartato)", conc.opportunita.filter((o) => /sanit/.test(o.titolo)).length === 1 && !conc.scarti.some((s) => /tema doppio/.test(s.motivo)), conc);
  prova("concorrenti: nessun tema sanità su /settori/facchinaggio", !conc.opportunita.some((o) => o.urlProposto === "/settori/facchinaggio"), conc.opportunita.map((o) => o.urlProposto));
  prova("concorrenti: URL esistente ammesso (non solo i prefissi) e trattato come quella pagina", conc.opportunita.some((o) => o.urlProposto === "/guide/clausola-sociale" && o.tipo === "aggiornamento"), conc.opportunita.map((o) => [o.titolo, o.tipo, o.urlProposto]));
}

function dossier() {
  sezione("8. Dossier: Search Console e GA4 diretti con quote garantite, volumi del Master");
  const base = { oggi: "2026-12-15", fonti: [], opportunita: [], scoperte: [], temiConcorrenti: [], pagine: [], piano: [], funzionalita: [] };
  const gsc = Array.from({ length: 80 }, (_, i) => ({ query: `query di prova ${i}`, pagina: `https://omnia-ai.it/guide/p${i % 7}`, clic: i % 3, impressioni: 200 - i, ctr: 0, posizione: 10 + i / 10 }));
  gsc.push({ query: "omnia ai", pagina: "https://omnia-ai.it/", clic: 47, impressioni: 319, ctr: 0.15, posizione: 2.2 });
  const ga4 = Array.from({ length: 15 }, (_, i) => ({ percorso: `/pagina-${i}`, sessioni: 30 - i, sessioniPrecedenti: 20 - i }));
  const temi = Array.from({ length: 200 }, (_, i) => ({ concorrente: "Edicta", area: "Patrimonio editoriale", testo: `tema ${i}`, fonte: null, data: "2026-12-10" }));
  const master = [{ keyword: "offerta tecnica", priorita: "P1", cluster: "offerta-tecnica", volume: "880" }, { keyword: "relazione tecnica", priorita: "P2", cluster: "offerta-tecnica", volume: null }];
  const d = costruisciDossier({ ...base, temiConcorrenti: temi, keywordMaster: master, ricerca: { gsc, periodoGsc: "2026-09-14/2026-12-12", ga4, periodoGa4: "2026-11-15/2026-12-12" } });
  const n = (f: string) => d.evidenze.filter((e) => e.fonte === f).length;
  prova(`Search Console: almeno ${QUOTE_DOSSIER.searchConsoleMinimo} evidenze anche con i concorrenti che riempirebbero tutto`, n("Search Console") >= QUOTE_DOSSIER.searchConsoleMinimo, d.distribuzione);
  prova(`GA4: almeno ${QUOTE_DOSSIER.ga4Minimo} evidenze`, n("Google Analytics 4") >= QUOTE_DOSSIER.ga4Minimo, d.distribuzione);
  prova("tetto di 220 evidenze rispettato", d.evidenze.length <= 220, d.evidenze.length);
  prova("query di marchio escluse da Search Console", !d.evidenze.some((e) => /«omnia ai»/.test(e.testo)));
  const q = d.evidenze.find((e) => e.fonte === "Search Console");
  prova("evidenza Search Console con impressioni, clic, posizione, pagina e periodo", !!q && /impressioni, \d+ clic, posizione media [\d.]+, pagina principale \/guide\/p\d \(2026-09-14 – 2026-12-12\)/.test(q.testo) && q.data === "2026-12-12", q);
  const g = d.evidenze.find((e) => e.fonte === "Google Analytics 4");
  prova("evidenza GA4 con sessioni dei due periodi", !!g && /pagina di arrivo organica \/pagina-0: 30 sessioni \(2026-11-15 – 2026-12-12\), 20 nel periodo precedente/.test(g.testo), g);
  prova("esclusioni dichiarate nelle compressioni", (d.compressioni ?? []).some((c) => /^Search Console: \d+ query/.test(c)), d.compressioni);
  prova("Master con volume del Keyword Planner («n.d.» se manca)", d.keywordMaster[0] === "offerta tecnica (P1, offerta-tecnica, volume 880)" && d.keywordMaster[1] === "relazione tecnica (P2, offerta-tecnica, volume n.d.)", d.keywordMaster);
  const vecchio = costruisciDossier({ ...base, keywordMaster: [{ keyword: "offerta tecnica", priorita: "P1", cluster: "offerta-tecnica" }] });
  prova("compatibilità: senza volume e senza ricerca il dossier è quello di prima", vecchio.keywordMaster[0] === "offerta tecnica (P1, offerta-tecnica)" && !vecchio.distribuzione, vecchio);
  prova("testo del volume: esatto e intervallo, mai sommato", testoVolume({ tipo: "esatto", valore: 880 }) === "880" && testoVolume({ tipo: "intervallo", min: 500, max: 5000 }) === "500–5000" && testoVolume(null) === null);
  const { sistema } = promptStrategia(d);
  prova("prompt: volumi solo per le priorità, mai scritti; Search Console e GA4 citabili", /12\. Le evidenze «Search Console» e «Google Analytics 4»/.test(sistema) && /non è un'evidenza citabile/.test(sistema));
  prova("prompt: pagina obiettivo esplicita, sorgente e destinazione dei collegamenti, indici esclusi", /indica SEMPRE in «urlProposto» la pagina obiettivo/.test(sistema) && /«da \/sorgente verso \/destinazione»/.test(sistema) && /pagine indice/.test(sistema));
  // costo: il dossier del 15/12 (67.702 caratteri) più i dati aggiunti (simulazione: +12.122) resta entro il tetto di 1,50 USD
  const u = uscitaNelTetto("claude-fable-5-2", 67_702 + 12_122, 1.5, 28_000, 16_000);
  prova("prenotazione entro 1,50 USD con il dossier più grande, uscita piena", u === 28_000 && stimaRichiesta("claude-fable-5-2", 67_702 + 12_122, u) <= 1.5, u);
}

function sicurezza() {
  sezione("9. Perimetro: nessuna migrazione, nessuna scrittura diretta, nessuna rete nei moduli nuovi, versioni aggiornate");
  const nuovi = ["src/lib/seo-console/abbinamento.ts", "src/lib/seo-console/catalogo-pagine.ts", "src/lib/seo-console/abbinamento-server.ts", "scripts/simula-seo-aut5quater.ts"];
  for (const f of nuovi) prova(`${f}: nessuna chiamata di rete, nessun modello`, !/fetch\(|anthropic|richiestaJson|https?:\/\//i.test(leggi(f).replace(/\/\/.*$/gm, "")));
  prova("abbinamento-server: solo lettura (select), nessuna scrittura", /\.select\(/.test(leggi("src/lib/seo-console/abbinamento-server.ts")) && !/\.(insert|update|upsert|delete|rpc)\(/.test(leggi("src/lib/seo-console/abbinamento-server.ts")));
  for (const f of ["src/app/site-console/azioni/seo-strategia.ts", "src/app/site-console/azioni/seo-esplorazione.ts"]) {
    const t = leggi(f);
    prova(`${f}: le opportunità si scrivono solo con seo_opportunita_registra`, !/from\("seo_opportunita"\)\.(insert|update|upsert|delete)/.test(t) && !/seo_opportunita_approva|seo_opportunita_decidi/.test(t));
  }
  prova("versioni: aut5quater-1", VERSIONE_STRATEGIA === "aut5quater-1" && VERSIONE_ANALISI_CONCORRENTE === "aut5quater-1");
  try {
    // 17/12: la 0155 della Gestione Demo è ammessa per nome (scripts/perimetro-gestione-demo.ts)
    const diff = execSync("git diff --name-only 1e24f8d -- supabase", { encoding: "utf8" }).trim().split("\n").filter((f) => f && !dellaGestioneDemo(f) && !dellaFactory(f)).join("\n");
    prova("nessuna migrazione rispetto al rilascio 1e24f8d", diff === "", diff);
  } catch {
    console.log("    (riferimento 1e24f8d non disponibile: controllo delle migrazioni saltato)");
  }
}

function fotografia(file: string) {
  sezione("10. Fotografia del 15/12: le 68 proposte reali");
  // import dinamico: la simulazione legge solo il file passato
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { simula } = require("./simula-seo-aut5quater") as typeof import("./simula-seo-aut5quater");
  const s = simula(JSON.parse(leggi(file)));
  prova("68 proposte AI lette", s.ai.length === 68, s.ai.length);
  prova("nessuna proposta su un indice o su una pagina di settore estranea", s.ai.every((r) => !r.v.url || !(URL_INDICE.has(r.v.url) && r.v.url !== "/") ) && !s.ai.some((r) => r.v.url === "/settori/facchinaggio"), s.ai.filter((r) => r.v.url && URL_INDICE.has(r.v.url)).map((r) => r.o.chiave));
  prova("ogni ottimizzazione o collegamento ha una pagina obiettivo esplicita o è da verificare", s.ai.filter((r) => ["ottimizzazione", "collegamenti"].includes(r.o.tipo)).every((r) => r.v.url || r.v.esito === "da_verificare"));
  prova("68 proposte → 57 interventi distinti", s.soloAi.gruppi.length === 57, s.soloAi.gruppi.length);
}

catalogo();
casiReali();
pianificateEDubbi();
destinazioni();
gruppi();
fusione();
validazione();
dossier();
sicurezza();
if (process.argv[2] && fs.existsSync(process.argv[2])) fotografia(process.argv[2]);
else console.log("--- 10. Fotografia del 15/12: non passata (controlli sui dati reali saltati)");

console.log(`\nverifica-seo-aut5quater: ${ok} superate, ${errori.length} fallite`);
for (const e of errori) console.log(`  ✗ ${e}`);
process.exit(errori.length ? 1 : 0);
