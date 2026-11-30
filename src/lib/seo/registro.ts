// Master Registry SEO di omnia-ai.it (FASE 03, 30/11/2026). Modulo puro: lo leggono le pagine, la sitemap, il piè di pagina e
// scripts/verifica-registro-seo.ts.
//
// Pubblicate: solo le quattro pagine del lotto A ridotto (FASE 04). Tutte le altre schede sono «in_revisione»: in produzione rispondono
// 404, non sono in sitemap né nei menu. Una scheda diventa pubblica solo cambiando lo stato in «pubblicata» dopo l'approvazione
// dell'azienda, e i controlli lo impediscono se mancano i requisiti del suo tipo di responsabilità (approvazione aziendale per le pagine
// commerciali; autore e revisore reali per guide e contenuti normativi) o se una funzionalità descritta non è verificata.
import type { Fonte, SchedaPagina, SezioneNavigazione, VocePianificata } from "./registro-tipi";

const OGGI = "2026-11-30";

// Lotto A ridotto (FASE 04): quattro pagine commerciali pubblicate sotto la responsabilità dell'organizzazione, su autorizzazione
// espressa del titolare. Nessuna persona fisica firma queste pagine; nessun nome inventato.
const LOTTO_A_PUBBLICATO_IL = "2026-11-30";
const APPROVAZIONE_LOTTO_A = {
  da: "Titolare di OMNIA AI",
  il: "2026-11-30",
  riferimento: "Autorizzazione FASE 04, lotto A ridotto (SEO_GEO_GROWTH_ENGINE/08-rilascio-lotto-a.md)",
};

// Fonti primarie verificate il 30/11/2026 (Normattiva, MASE, UNI, ANAC, Gazzetta Ufficiale).
export const FONTI = {
  codiceArt108: { titolo: "D.Lgs. 31 marzo 2023, n. 36, art. 108 (criteri di aggiudicazione)", url: "https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2023-03-31;36~art108", verificataIl: OGGI },
  codiceArt57: { titolo: "D.Lgs. 31 marzo 2023, n. 36, art. 57 (clausole sociali e criteri ambientali minimi)", url: "https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2023-03-31;36~art57", verificataIl: OGGI },
  codiceArt41: { titolo: "D.Lgs. 31 marzo 2023, n. 36, art. 41 (costo della manodopera)", url: "https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2023-03-31;36~art41", verificataIl: OGGI },
  codiceArt110: { titolo: "D.Lgs. 31 marzo 2023, n. 36, art. 110 (offerte anormalmente basse)", url: "https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2023-03-31;36~art110", verificataIl: OGGI },
  codiceArt11: { titolo: "D.Lgs. 31 marzo 2023, n. 36, art. 11 (contratto collettivo applicabile)", url: "https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2023-03-31;36~art11", verificataIl: OGGI },
  codiceArt83: { titolo: "D.Lgs. 31 marzo 2023, n. 36, art. 83, comma 3 (conformità ai bandi tipo e deroghe motivate)", url: "https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2023-03-31;36~art83", verificataIl: OGGI },
  camPulizie: { titolo: "DM 29 gennaio 2021, n. 51 — CAM per il servizio di pulizia e sanificazione (GU n. 42 del 19/02/2021) e successive modifiche", url: "https://www.mase.gov.it/portale/cam-vigenti", verificataIl: OGGI },
  uni13549: { titolo: "UNI EN 13549:2003 — Servizi di pulizia: sistemi di misurazione della qualità", url: "https://store.uni.com/uni-en-13549-2003", verificataIl: OGGI },
  dm269: { titolo: "D.M. Interno 1 dicembre 2010, n. 269 (requisiti degli istituti di vigilanza)", url: "https://www.normattiva.it/uri-res/N2Ls?urn:nir:ministero.interno:decreto:2010-12-01;269", verificataIl: OGGI },
  tulps134: { titolo: "R.D. 18 giugno 1931, n. 773 (TULPS), art. 134", url: "https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:regio.decreto:1931-06-18;773", verificataIl: OGGI },
  dm221: { titolo: "D.M. 30 giugno 2003, n. 221 (imprese di facchinaggio)", url: "https://www.normattiva.it/uri-res/N2Ls?urn:nir:ministero.attivita.produttive:decreto:2003-06-30;221", verificataIl: OGGI },
  iso41001: { titolo: "UNI EN ISO 41001:2018+A1:2024 — Facility management, sistemi di gestione", url: "https://store.uni.com/uni-en-iso-41001-2018-a1-2024", verificataIl: OGGI },
  bandoTipo1: { titolo: "ANAC, Bando tipo n. 1/2023 (delibera n. 309/2023 e aggiornamenti, ultimo con delibera n. 148/2026)", url: "https://www.anticorruzione.it/-/bando.tipo.n.1.2023-agg.2026", verificataIl: OGGI },
  legge132: { titolo: "Legge 23 settembre 2025, n. 132 (disposizioni in materia di intelligenza artificiale)", url: "https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:2025-09-23;132", verificataIl: OGGI },
  aiAct: { titolo: "Regolamento (UE) 2024/1689 sull'intelligenza artificiale", url: "https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=OJ:L_202401689", verificataIl: OGGI },
} satisfies Record<string, Fonte>;

const base = {
  stato: "in_revisione" as SchedaPagina["stato"],
  indicizzabile: true,
  autore: null,
  revisore: null,
  revisionataIl: null,
  pubblicataIl: null as string | null,
  aggiornataIl: OGGI,
  versione: 1,
};

export const REGISTRO: SchedaPagina[] = [
  // ───── Soluzioni e funzionalità ─────
  {
    ...base,
    id: "software-gare-appalto",
    responsabilita: "aziendale",
    stato: "pubblicata",
    pubblicataIl: LOTTO_A_PUBBLICATO_IL,
    approvazioneAziendale: APPROVAZIONE_LOTTO_A,
    url: "/software-gare-appalto",
    tipo: "soluzione",
    cluster: "prodotto",
    keywordPrincipale: "software gare d'appalto",
    keywordSecondarie: ["software ufficio gare", "programma per preparare le gare d'appalto", "software relazione tecnica gare"],
    intento: "commerciale",
    title: "Software per l'ufficio gare e l'offerta tecnica — OMNIA AI",
    description: "Il software per l'ufficio gare dei servizi di facility management: analisi dei documenti, offerta tecnica in Word, lavoro in squadra, dati riservati.",
    h1: "Il software per l'ufficio gare: dalla lettura del bando alla relazione in Word",
    canonical: "/software-gare-appalto",
    fonti: [],
    collegamenti: ["offerta-tecnica", "analisi-documenti-gara", "revisione-offerta-tecnica", "settori", "/piani", "/come-funziona"],
    cta: ["demo", "piani"],
    funzionalita: ["offerta-tecnica-word", "analisi-documenti", "rielaborazioni", "tabelle-schemi", "ufficio-gare", "revisione-umana"],
    priorita: "P1",
    sezione: "soluzioni",
    etichetta: "Software per gare d'appalto",
  },
  {
    ...base,
    id: "offerta-tecnica",
    responsabilita: "aziendale",
    stato: "pubblicata",
    pubblicataIl: LOTTO_A_PUBBLICATO_IL,
    approvazioneAziendale: APPROVAZIONE_LOTTO_A,
    url: "/offerta-tecnica",
    tipo: "funzionalita",
    cluster: "offerta-tecnica",
    keywordPrincipale: "software offerta tecnica",
    keywordSecondarie: ["redazione offerta tecnica", "relazione tecnica gara d'appalto", "generazione offerta tecnica con AI"],
    intento: "commerciale",
    title: "Offerta tecnica con l'AI: la relazione tecnica in Word — OMNIA AI",
    description: "OMNIA AI imposta la relazione tecnica sulla griglia di valutazione, criterio per criterio, con tabelle e schemi: un Word modificabile da rivedere.",
    h1: "La relazione tecnica in Word, costruita sulla griglia di valutazione",
    canonical: "/offerta-tecnica",
    fonti: [],
    collegamenti: ["analisi-documenti-gara", "revisione-offerta-tecnica", "guida-offerta-tecnica", "ai-specialistica-vs-ai-generica", "/piani"],
    cta: ["demo", "piani"],
    funzionalita: ["offerta-tecnica-word", "analisi-documenti", "rielaborazioni", "tabelle-schemi"],
    priorita: "P1",
    sezione: "soluzioni",
    etichetta: "Offerta tecnica",
  },
  {
    ...base,
    id: "analisi-documenti-gara",
    responsabilita: "aziendale",
    stato: "pubblicata",
    pubblicataIl: LOTTO_A_PUBBLICATO_IL,
    approvazioneAziendale: APPROVAZIONE_LOTTO_A,
    url: "/analisi-documenti-gara",
    tipo: "funzionalita",
    cluster: "offerta-tecnica",
    keywordPrincipale: "analisi documenti di gara",
    keywordSecondarie: ["analisi disciplinare di gara", "analisi capitolato", "estrazione criteri di valutazione"],
    intento: "commerciale",
    title: "Analisi di bando, disciplinare e capitolato con l'AI — OMNIA AI",
    description: "Criteri, sotto-criteri e punteggi, scadenze, limite di pagine e formattazione ricavati dai documenti di gara e raccolti in una schermata da verificare.",
    h1: "Bando, disciplinare e capitolato: criteri, punteggi e vincoli in una schermata",
    canonical: "/analisi-documenti-gara",
    fonti: [],
    collegamenti: ["offerta-tecnica", "guida-offerta-tecnica", "/come-funziona", "/piani"],
    cta: ["demo", "piani"],
    funzionalita: ["analisi-documenti"],
    priorita: "P1",
    sezione: "soluzioni",
    etichetta: "Analisi dei documenti di gara",
  },
  {
    ...base,
    id: "revisione-offerta-tecnica",
    responsabilita: "aziendale",
    url: "/revisione-offerta-tecnica",
    tipo: "funzionalita",
    cluster: "offerta-tecnica",
    keywordPrincipale: "revisione offerta tecnica",
    keywordSecondarie: ["revisione relazione tecnica", "consulenza offerta tecnica gara d'appalto"],
    intento: "transazionale",
    title: "Revisione dell'offerta tecnica da parte di un consulente — OMNIA AI",
    description: "La relazione scritta con OMNIA AI rivista da un consulente esperto di gare: contatto entro 5 ore lavorative e consegna entro 48 ore. Servizio a pagamento.",
    h1: "Un consulente esperto rivede la tua relazione tecnica",
    canonical: "/revisione-offerta-tecnica",
    fonti: [],
    collegamenti: ["offerta-tecnica", "chi-siamo", "/piani"],
    cta: ["piani", "demo"],
    funzionalita: ["revisione-umana", "offerta-tecnica-word"],
    priorita: "P2",
    sezione: "soluzioni",
    etichetta: "Revisione dell'offerta tecnica",
  },
  {
    ...base,
    id: "piano-di-lavoro-pulizie",
    responsabilita: "aziendale",
    url: "/piano-di-lavoro-pulizie",
    tipo: "funzionalita",
    cluster: "pulizie",
    keywordPrincipale: "piano di lavoro gara pulizie",
    keywordSecondarie: ["monte ore appalto pulizie", "piano di lavoro Excel pulizie", "dimensionamento servizio di pulizia"],
    intento: "commerciale",
    title: "Piano di lavoro per le gare di pulizia, in Excel — OMNIA AI",
    description: "Dai documenti di gara un Excel con aree, frequenze, monte ore, organico e attrezzature, con formule attive: una base di dimensionamento da verificare e adattare.",
    h1: "Il piano di lavoro per le gare di pulizia, in Excel con formule attive",
    canonical: "/piano-di-lavoro-pulizie",
    fonti: [FONTI.camPulizie],
    collegamenti: ["settore-pulizie-sanificazione", "offerta-tecnica", "/piani"],
    cta: ["piani", "demo"],
    funzionalita: ["piano-lavoro-excel", "analisi-documenti"],
    priorita: "P2",
    sezione: "soluzioni",
    etichetta: "Piano di lavoro pulizie",
  },
  {
    ...base,
    id: "ai-specialistica-vs-ai-generica",
    responsabilita: "aziendale",
    stato: "pubblicata",
    pubblicataIl: LOTTO_A_PUBBLICATO_IL,
    approvazioneAziendale: APPROVAZIONE_LOTTO_A,
    url: "/ai-specialistica-vs-ai-generica",
    tipo: "soluzione",
    cluster: "ai-gare",
    keywordPrincipale: "AI specialistica o generica per l'offerta tecnica",
    keywordSecondarie: ["intelligenza artificiale per l'offerta tecnica", "AI generica gare d'appalto", "dichiarazione uso intelligenza artificiale gara"],
    intento: "comparativo",
    title: "AI specialistica o AI generica per l'offerta tecnica? — OMNIA AI",
    description: "Cosa fa un assistente generico e cosa serve per una relazione tecnica di gara: griglia di valutazione, limiti di pagine, riservatezza, verifica e Word finale.",
    h1: "AI specialistica o AI generica per l'offerta tecnica?",
    canonical: "/ai-specialistica-vs-ai-generica",
    fonti: [FONTI.bandoTipo1, FONTI.legge132, FONTI.aiAct],
    collegamenti: ["offerta-tecnica", "analisi-documenti-gara", "guida-offerta-tecnica", "/riservatezza"],
    cta: ["demo", "piani"],
    funzionalita: ["offerta-tecnica-word", "analisi-documenti"],
    priorita: "P2",
    sezione: "risorse",
    etichetta: "AI specialistica o generica",
  },
  // ───── Industry Hub ─────
  {
    ...base,
    id: "settori",
    responsabilita: "editoriale",
    url: "/settori",
    tipo: "hub",
    cluster: "settori",
    keywordPrincipale: "offerta tecnica per settore di servizio",
    keywordSecondarie: ["gare di servizi facility management", "offerta tecnica servizi"],
    intento: "navigazionale",
    title: "Offerte tecniche per i servizi di facility management — OMNIA AI",
    description: "Pulizie, facility management, portierato e vigilanza, facchinaggio, ausiliariato: cosa chiedono le gare di ciascun settore e come lavora OMNIA AI.",
    h1: "Le gare dei servizi che conosciamo da vicino",
    canonical: "/settori",
    fonti: [FONTI.camPulizie, FONTI.uni13549, FONTI.codiceArt57, FONTI.codiceArt11, FONTI.iso41001, FONTI.tulps134, FONTI.dm269, FONTI.dm221],
    collegamenti: ["settore-pulizie-sanificazione", "settore-facility-management", "settore-portierato-vigilanza", "settore-facchinaggio", "settore-ausiliariato"],
    cta: ["demo"],
    funzionalita: ["offerta-tecnica-word"],
    priorita: "P1",
    sezione: "settori",
    etichetta: "Settori",
  },
  {
    ...base,
    id: "settore-pulizie-sanificazione",
    responsabilita: "verifica_qualificata",
    url: "/settori/pulizie-sanificazione",
    tipo: "settore",
    cluster: "pulizie",
    keywordPrincipale: "offerta tecnica gara pulizie",
    keywordSecondarie: ["relazione tecnica appalto pulizie", "gara servizi di pulizia e sanificazione", "CAM pulizie offerta tecnica"],
    intento: "commerciale",
    title: "Offerta tecnica per gare di pulizia e sanificazione — OMNIA AI",
    description: "Cosa valutano le commissioni nelle gare di pulizia: organizzazione, monte ore, CAM, controllo qualità secondo UNI EN 13549, personale. E come lavora OMNIA AI.",
    h1: "Gare di pulizia e sanificazione: cosa chiede l'offerta tecnica",
    canonical: "/settori/pulizie-sanificazione",
    fonti: [FONTI.camPulizie, FONTI.uni13549, FONTI.codiceArt57, FONTI.codiceArt108, FONTI.codiceArt41, FONTI.codiceArt110, FONTI.codiceArt11],
    collegamenti: ["piano-di-lavoro-pulizie", "settore-ausiliariato", "offerta-tecnica", "guida-offerta-tecnica"],
    cta: ["demo", "piani"],
    funzionalita: ["offerta-tecnica-word", "analisi-documenti", "tabelle-schemi"],
    priorita: "P1",
    genitore: "settori",
    sezione: "settori",
    etichetta: "Pulizie e sanificazione",
    riassunto: "Aree omogenee, frequenze, monte ore, CAM e controllo qualità: cosa leggono per primo le commissioni nelle gare di pulizia.",
  },
  {
    ...base,
    id: "settore-facility-management",
    responsabilita: "verifica_qualificata",
    url: "/settori/facility-management",
    tipo: "settore",
    cluster: "facility-management",
    keywordPrincipale: "offerta tecnica facility management",
    keywordSecondarie: ["gara multiservizi offerta tecnica", "gestione integrata servizi gara", "global service relazione tecnica"],
    intento: "commerciale",
    title: "Offerta tecnica per gare di facility management — OMNIA AI",
    description: "Gestione integrata, multiservizi, manutenzioni: come si struttura l'offerta tecnica quando i servizi sono molti e la commissione valuta il coordinamento.",
    h1: "Gare di facility management: coordinare molti servizi in una sola offerta",
    canonical: "/settori/facility-management",
    fonti: [FONTI.iso41001, FONTI.codiceArt108, FONTI.codiceArt11, FONTI.codiceArt41, FONTI.codiceArt57],
    collegamenti: ["settore-pulizie-sanificazione", "settore-portierato-vigilanza", "offerta-tecnica", "guida-offerta-tecnica"],
    cta: ["demo", "piani"],
    funzionalita: ["offerta-tecnica-word", "analisi-documenti", "tabelle-schemi"],
    priorita: "P1",
    genitore: "settori",
    sezione: "settori",
    etichetta: "Facility management",
    riassunto: "Più servizi in un solo contratto: governo del contratto, livelli di servizio, sistema informativo e subentro.",
  },
  {
    ...base,
    id: "settore-portierato-vigilanza",
    responsabilita: "verifica_qualificata",
    url: "/settori/portierato-vigilanza",
    tipo: "settore",
    cluster: "vigilanza",
    keywordPrincipale: "offerta tecnica vigilanza e portierato",
    keywordSecondarie: ["gara servizi di vigilanza", "gara portierato e servizi fiduciari", "relazione tecnica vigilanza armata"],
    intento: "commerciale",
    title: "Offerta tecnica per gare di vigilanza e portierato — OMNIA AI",
    description: "Vigilanza armata, portierato e servizi fiduciari: requisiti, presidi, consegne, centrale operativa e formazione nell'offerta tecnica. Come lavora OMNIA AI.",
    h1: "Gare di portierato e vigilanza: presidi, consegne e controllo del servizio",
    canonical: "/settori/portierato-vigilanza",
    fonti: [FONTI.tulps134, FONTI.dm269, FONTI.codiceArt108, FONTI.codiceArt11, FONTI.codiceArt41, FONTI.codiceArt57],
    collegamenti: ["settore-facility-management", "offerta-tecnica", "guida-offerta-tecnica"],
    cta: ["demo", "piani"],
    funzionalita: ["offerta-tecnica-word", "analisi-documenti", "tabelle-schemi"],
    priorita: "P2",
    genitore: "settori",
    sezione: "settori",
    etichetta: "Portierato e vigilanza",
    riassunto: "Presidi, turni, consegne ed emergenze, e il confine tra portierato e vigilanza che la relazione non deve oltrepassare.",
  },
  {
    ...base,
    id: "settore-facchinaggio",
    responsabilita: "verifica_qualificata",
    url: "/settori/facchinaggio",
    tipo: "settore",
    cluster: "facchinaggio",
    keywordPrincipale: "offerta tecnica gara facchinaggio",
    keywordSecondarie: ["gara servizi di facchinaggio", "gara traslochi enti pubblici", "movimentazione arredi e archivi gara"],
    intento: "commerciale",
    title: "Offerta tecnica per gare di facchinaggio e traslochi — OMNIA AI",
    description: "Facchinaggio interno ed esterno, traslochi, archivi: pianificazione, squadre, mezzi, sicurezza nella movimentazione dei carichi. Come imposta l'offerta OMNIA AI.",
    h1: "Gare di facchinaggio: pianificare squadre, mezzi e sicurezza",
    canonical: "/settori/facchinaggio",
    fonti: [FONTI.dm221, FONTI.codiceArt108, FONTI.codiceArt11, FONTI.codiceArt41],
    collegamenti: ["settore-facility-management", "offerta-tecnica", "guida-offerta-tecnica"],
    cta: ["demo", "piani"],
    funzionalita: ["offerta-tecnica-word", "analisi-documenti", "tabelle-schemi"],
    priorita: "P2",
    genitore: "settori",
    sezione: "settori",
    etichetta: "Facchinaggio",
    riassunto: "Traslochi per lotti, archivi e magazzini, tempi di risposta, squadre e mezzi: come si descrive un servizio che si misura sulla pianificazione.",
  },
  {
    ...base,
    id: "settore-ausiliariato",
    responsabilita: "verifica_qualificata",
    url: "/settori/ausiliariato",
    tipo: "settore",
    cluster: "ausiliariato",
    keywordPrincipale: "gara servizi di ausiliariato",
    keywordSecondarie: ["offerta tecnica ausiliariato", "servizi ausiliari sanità gara", "ausiliariato ospedaliero appalto"],
    intento: "commerciale",
    title: "Offerta tecnica per gare di servizi di ausiliariato — OMNIA AI",
    description: "Servizi ausiliari nelle strutture sanitarie, nelle scuole e negli uffici: mansioni, turni, integrazione con il personale dell'ente e formazione nell'offerta tecnica.",
    h1: "Gare di ausiliariato: mansioni, turni e integrazione con l'ente",
    canonical: "/settori/ausiliariato",
    fonti: [FONTI.codiceArt108, FONTI.codiceArt57, FONTI.codiceArt11],
    collegamenti: ["settore-pulizie-sanificazione", "settore-facility-management", "offerta-tecnica"],
    cta: ["demo", "piani"],
    funzionalita: ["offerta-tecnica-word", "analisi-documenti", "tabelle-schemi"],
    priorita: "P2",
    genitore: "settori",
    sezione: "settori",
    etichetta: "Ausiliariato",
    riassunto: "Supporto alberghiero e logistico in sanità, scuole e uffici: mansioni, fasce orarie e integrazione con il personale dell'ente.",
  },
  // ───── Istituzionale ─────
  {
    ...base,
    id: "chi-siamo",
    responsabilita: "editoriale",
    url: "/chi-siamo",
    tipo: "istituzionale",
    cluster: "azienda",
    keywordPrincipale: "OMNIA AI chi siamo",
    keywordSecondarie: ["Omnia Consulting gare d'appalto", "chi c'è dietro OMNIA AI"],
    intento: "navigazionale",
    title: "Chi siamo: Omnia Consulting e il metodo di OMNIA AI",
    description: "OMNIA AI è sviluppata da Omnia Consulting SRLS, consulenza per le gare d'appalto: il metodo, il rapporto tra tecnologia e persone, la riservatezza dei documenti.",
    h1: "Il metodo e la società dietro il prodotto",
    canonical: "/chi-siamo",
    fonti: [],
    collegamenti: ["revisione-offerta-tecnica", "/riservatezza", "/contatti"],
    cta: ["contatti", "demo"],
    funzionalita: ["revisione-umana"],
    priorita: "P1",
    sezione: "azienda",
    etichetta: "Chi siamo",
  },
  {
    ...base,
    id: "politica-editoriale",
    responsabilita: "editoriale",
    url: "/politica-editoriale",
    tipo: "istituzionale",
    cluster: "azienda",
    keywordPrincipale: "politica editoriale OMNIA AI",
    keywordSecondarie: ["metodologia di revisione dei contenuti", "come verifichiamo le fonti"],
    intento: "navigazionale",
    title: "Politica editoriale e revisione dei contenuti — OMNIA AI",
    description: "Come scriviamo, verifichiamo e aggiorniamo i contenuti di omnia-ai.it: fonti primarie, uso dichiarato dell'AI nelle bozze, revisione di un professionista.",
    h1: "Come scriviamo, verifichiamo e aggiorniamo i contenuti",
    canonical: "/politica-editoriale",
    fonti: [],
    collegamenti: ["chi-siamo", "/contatti"],
    cta: ["contatti"],
    funzionalita: [],
    priorita: "P1",
    sezione: "azienda",
    etichetta: "Politica editoriale",
  },
  // ───── Knowledge Center ─────
  {
    ...base,
    id: "guide",
    responsabilita: "editoriale",
    url: "/guide",
    tipo: "hub",
    cluster: "guide",
    keywordPrincipale: "guide gare d'appalto",
    keywordSecondarie: ["come partecipare alle gare d'appalto", "guida offerta tecnica"],
    intento: "navigazionale",
    title: "Guide professionali per gli uffici gare — OMNIA AI",
    description: "Guide pratiche per chi prepara le gare d'appalto di servizi: offerta tecnica, criteri di valutazione, prescrizioni formali e uso consapevole dell'AI.",
    h1: "Guide per chi prepara le gare d'appalto",
    canonical: "/guide",
    fonti: [],
    collegamenti: ["guida-offerta-tecnica"],
    cta: ["demo"],
    funzionalita: [],
    priorita: "P1",
    sezione: "risorse",
    etichetta: "Guide",
  },
  {
    ...base,
    id: "guida-offerta-tecnica",
    responsabilita: "verifica_qualificata",
    url: "/guide/offerta-tecnica-gara-appalto",
    tipo: "guida",
    cluster: "offerta-tecnica",
    keywordPrincipale: "come scrivere un'offerta tecnica",
    keywordSecondarie: ["offerta tecnica gara d'appalto", "relazione tecnica OEPV", "criteri di valutazione offerta tecnica", "errori offerta tecnica"],
    intento: "informativo",
    title: "Come scrivere l'offerta tecnica in una gara d'appalto: guida",
    description: "Dalla lettura del disciplinare ai controlli finali: criteri, indice, progetto del servizio, migliorie, KPI, impaginazione, errori frequenti e uso consapevole dell'AI.",
    h1: "Come si scrive un'offerta tecnica per una gara d'appalto",
    canonical: "/guide/offerta-tecnica-gara-appalto",
    fonti: [FONTI.codiceArt108, FONTI.codiceArt57, FONTI.codiceArt41, FONTI.codiceArt110, FONTI.codiceArt11, FONTI.codiceArt83, FONTI.camPulizie, FONTI.uni13549, FONTI.bandoTipo1, FONTI.legge132, FONTI.aiAct],
    collegamenti: ["offerta-tecnica", "analisi-documenti-gara", "ai-specialistica-vs-ai-generica", "settori"],
    cta: ["demo"],
    funzionalita: [],
    priorita: "P1",
    genitore: "guide",
    sezione: "risorse",
    etichetta: "Guida all'offerta tecnica",
    riassunto: "Dalla lettura del disciplinare ai controlli finali, con la distinzione tra Codice, disciplinare e prassi professionale.",
  },
];

// Previsti nell'architettura, SENZA pagina: si aprono solo dopo la verifica del supporto o della linea editoriale.
export const PIANIFICATE: VocePianificata[] = [
  { id: "settore-ristorazione-collettiva", urlPrevisto: "/settori/ristorazione-collettiva", tipo: "settore", motivo: "Specializzazione della relazione non dichiarata; OMNIA FOOD MENU «sta arrivando».", funzionalitaDaVerificare: ["omnia-food-menu"] },
  { id: "settore-concessioni-bar", urlPrevisto: "/settori/concessioni-bar-ristoro", tipo: "settore", motivo: "Oggi solo sottocategoria della ricerca gare.", funzionalitaDaVerificare: ["ricerca-gare"] },
  { id: "settore-trasporto-pubblico-locale", urlPrevisto: "/settori/trasporto-pubblico-locale", tipo: "settore", motivo: "Settore non supportato né dalla relazione specialistica né dalla ricerca gare.", funzionalitaDaVerificare: [] },
  { id: "magazine", urlPrevisto: "/magazine", tipo: "hub", motivo: "FASE 05: serve il flusso editoriale (autori, revisori, approvazione).", funzionalitaDaVerificare: [] },
  { id: "glossario", urlPrevisto: "/glossario", tipo: "hub", motivo: "FASE 07.", funzionalitaDaVerificare: [] },
  { id: "strumenti", urlPrevisto: "/strumenti", tipo: "hub", motivo: "FASE 06: strumenti gratuiti, ognuno con la sua protezione dagli abusi.", funzionalitaDaVerificare: [] },
  { id: "casi-studio", urlPrevisto: "/casi", tipo: "hub", motivo: "Servono il consenso scritto dei clienti e dati verificabili.", funzionalitaDaVerificare: [] },
  { id: "archivio-tender-weekly", urlPrevisto: "/newsletter/archivio", tipo: "hub", motivo: "Da verificare diritti sui contenuti riassunti e privacy.", funzionalitaDaVerificare: [] },
];

// Percorsi pubblici esistenti FUORI dal registro, ammessi come collegamenti.
export const PERCORSI_ESISTENTI = ["/", "/come-funziona", "/ricerca-gare", "/piani", "/demo", "/contatti", "/newsletter", "/riservatezza", "/privacy", "/cookie-policy", "/condizioni-abbonamento"];

// ───── Visibilità ─────
type Ambiente = Record<string, string | undefined>;

/**
 * Anteprima delle schede non pubblicate: SOLO in locale (mai su Vercel, anteprime comprese) e solo con OMNIA_SEO_ANTEPRIMA_BOZZE=1.
 * Serve alla revisione visiva prima dell'approvazione.
 */
export function anteprimaBozzeAttiva(env: Ambiente): boolean {
  return env.OMNIA_SEO_ANTEPRIMA_BOZZE === "1" && env.VERCEL !== "1" && !env.VERCEL_ENV;
}

export function visibile(s: SchedaPagina, env: Ambiente): boolean {
  return s.stato === "pubblicata" || anteprimaBozzeAttiva(env);
}

/** Nell'indice solo ciò che è pubblicato e indicizzabile: un'anteprima locale resta sempre noindex. */
export function daIndicizzare(s: SchedaPagina): boolean {
  return s.stato === "pubblicata" && s.indicizzabile;
}

export function scheda(id: string): SchedaPagina {
  const s = REGISTRO.find((x) => x.id === id);
  if (!s) throw new Error(`scheda SEO inesistente: ${id}`);
  return s;
}

export function schedaPerUrl(url: string): SchedaPagina | undefined {
  return REGISTRO.find((x) => x.url === url);
}

/** Briciole: dalla home alla pagina, seguendo i genitori. */
export function briciole(s: SchedaPagina): { nome: string; percorso: string }[] {
  const catena: SchedaPagina[] = [];
  let corrente: SchedaPagina | undefined = s;
  while (corrente) {
    catena.unshift(corrente);
    corrente = corrente.genitore ? scheda(corrente.genitore) : undefined;
  }
  return catena.map((c) => ({ nome: c.etichetta, percorso: c.url }));
}

/** Risolve un collegamento (id del registro o percorso esistente) in URL; null se è una scheda non visibile. */
export function risolviCollegamento(rif: string, env: Ambiente): { url: string; etichetta: string; descrizione?: string } | null {
  if (rif.startsWith("/")) return { url: rif, etichetta: rif };
  const s = scheda(rif);
  return visibile(s, env) ? { url: s.url, etichetta: s.etichetta, descrizione: s.riassunto ?? s.description } : null;
}

export function figlie(id: string, env: Ambiente): SchedaPagina[] {
  return REGISTRO.filter((s) => s.genitore === id && visibile(s, env));
}

export function vociSitemapRegistro(): { url: string; lastModified: string }[] {
  return REGISTRO.filter(daIndicizzare).map((s) => ({ url: s.url, lastModified: s.aggiornataIl }));
}

const ORDINE_SEZIONI: { id: SezioneNavigazione; titolo: string }[] = [
  { id: "soluzioni", titolo: "Soluzioni" },
  { id: "settori", titolo: "Settori" },
  { id: "risorse", titolo: "Risorse" },
  { id: "azienda", titolo: "Azienda" },
];

/** Navigazione per sezioni: compaiono solo le sezioni con almeno una pagina visibile (niente collegamenti a pagine vuote). */
export function navigazioneRegistro(env: Ambiente): { titolo: string; voci: { url: string; etichetta: string }[] }[] {
  return ORDINE_SEZIONI.map((sez) => ({
    titolo: sez.titolo,
    voci: REGISTRO.filter((s) => s.sezione === sez.id && visibile(s, env) && !s.genitore).map((s) => ({ url: s.url, etichetta: s.etichetta })),
  })).filter((sez) => sez.voci.length > 0);
}
