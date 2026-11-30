import type { ContenutoPagina } from "../registro-tipi";

// /guide/capitolato-speciale-appalto — il capitolato speciale dei SERVIZI letto da chi deve rispondere (non modelli di capitolato di
// lavori, intento escluso dalla content map). Contenuto in prevalenza professionale; unica fonte normativa: Bando tipo ANAC par. 2.1
// (elenco dei documenti di gara). Nessuna definizione di legge inventata.
export const contenuto: ContenutoPagina = {
  occhiello: "Guida · Documenti di gara",
  sottotitolo:
    "Come si legge il capitolato speciale di un appalto di servizi per trasformarlo in un'offerta tecnica: prestazioni, frequenze, livelli di servizio, penali, personale e vincoli da rispettare.",
  blocchi: [
    {
      tipo: "risposta",
      titolo: "In breve",
      testo:
        "Il capitolato speciale descrive che cosa l'impresa dovrà fare e come sarà controllata durante il contratto: prestazioni, frequenze, orari, livelli di servizio, obblighi del personale, penali. Il disciplinare dice come si vince la gara; il capitolato dice che cosa si promette di eseguire. Un'offerta tecnica convincente parte sempre dal capitolato.",
      natura: "professionale",
    },
    {
      tipo: "indice",
      titolo: "In questa guida",
      voci: [
        { testo: "Capitolato, disciplinare e contratto", ancora: "ruolo" },
        { testo: "Cosa estrarre dal capitolato", ancora: "estrarre" },
        { testo: "Dal capitolato alla relazione", ancora: "metodo" },
        { testo: "Esempio illustrativo", ancora: "esempio" },
        { testo: "Errori frequenti", ancora: "errori" },
      ],
    },
    {
      tipo: "prosa",
      titolo: "Capitolato, disciplinare e contratto",
      ancora: "ruolo",
      natura: "professionale",
      paragrafi: [
        "Nel modello del Bando tipo ANAC il capitolato speciale compare tra i documenti di gara insieme a bando, disciplinare, schema di contratto e progetto del servizio (par. 2.1). Nella pratica delle gare di servizi il capitolato fissa le prestazioni minime: ciò che è scritto lì è dovuto comunque, e l'offerta tecnica può solo descrivere come lo si realizza e che cosa si aggiunge.",
        "Il nome e l'articolazione cambiano da ente a ente (capitolato speciale, capitolato tecnico, capitolato prestazionale, capitolato d'oneri): conta il contenuto. Per i lavori pubblici esistono modelli e regole diversi, che questa guida non tratta.",
      ],
    },
    {
      tipo: "tabella",
      titolo: "Cosa estrarre dal capitolato",
      ancora: "estrarre",
      natura: "professionale",
      intestazioni: ["Elemento", "Dove si trova di solito", "Perché serve all'offerta tecnica"],
      righe: [
        ["Sedi, superfici, utenze", "Allegati tecnici, schede delle sedi", "Dimensionare il servizio e scrivere riferimenti specifici"],
        ["Prestazioni e frequenze", "Articoli sulle attività, tabelle per area", "Costruire il piano di lavoro e il monte ore"],
        ["Orari e fasce", "Articoli sull'organizzazione del servizio", "Turni, presidi, interferenze con l'utenza"],
        ["Livelli di servizio e controlli", "Articoli su qualità, verifiche, indicatori", "Proporre controlli e indicatori misurabili"],
        ["Penali", "Articoli finali o allegati", "Capire cosa la stazione appaltante teme di più"],
        ["Personale e clausola sociale", "Articoli sul personale, elenco allegato", "Progetto di assorbimento, formazione, sostituzioni"],
        ["Prodotti, attrezzature, CAM", "Articoli su materiali e criteri ambientali", "Schede, certificazioni, conformità da dimostrare"],
      ],
    },
    {
      tipo: "flusso",
      titolo: "Dal capitolato alla relazione",
      ancora: "metodo",
      natura: "professionale",
      fasi: [
        { titolo: "Estrai i requisiti", testo: "Matrice: articolo → obbligo → evidenza da fornire" },
        { titolo: "Collega ai criteri", testo: "Ogni obbligo rilevante al sub-criterio che lo valuta" },
        { titolo: "Progetta", testo: "Come lo esegui, chi è responsabile, come lo controlli" },
        { titolo: "Distingui", testo: "Cosa è già dovuto e cosa offri in più (migliorie)" },
        { titolo: "Cita gli articoli", testo: "Riferimenti precisi rendono la relazione verificabile" },
      ],
    },
    {
      tipo: "tabella",
      titolo: "Esempio illustrativo: da un articolo del capitolato al paragrafo della relazione",
      ancora: "esempio",
      natura: "professionale",
      intro: "Testo di fantasia. Nessun riferimento a gare reali.",
      intestazioni: ["Capitolato (fittizio)", "Lettura", "Nella relazione"],
      righe: [
        ["«Art. 7 – Le aree sanitarie ad alto rischio sono pulite tre volte al giorno, con verifica del responsabile a fine turno»", "Frequenza minima e controllo già dovuti", "Tabella delle aree ad alto rischio con orari dei tre passaggi, responsabile del controllo, modulo di verifica e indicatore di conformità"],
        ["«Art. 12 – Penale di 200 euro per ogni mancata sostituzione entro 2 ore»", "La stazione appaltante teme le assenze scoperte", "Squadra di riserva formata sul sito, tempi di sostituzione inferiori al massimo se sostenibili, catena di reperibilità"],
      ],
    },
    {
      tipo: "elenco",
      titolo: "Errori frequenti",
      ancora: "errori",
      natura: "professionale",
      voci: [
        "Copiare il capitolato nella relazione: la commissione lo conosce, vuole sapere come lo eseguirai.",
        "Presentare come miglioria ciò che il capitolato già impone.",
        "Promettere frequenze o tempi incompatibili con il monte ore offerto.",
        "Ignorare le penali, che indicano le criticità a cui rispondere per prime.",
        "Usare un capitolato di lavori come riferimento per un appalto di servizi.",
      ],
    },
    {
      tipo: "faq",
      natura: "professionale",
      titolo: "Domande frequenti",
      voci: [
        { domanda: "Capitolato speciale e capitolato tecnico sono la stessa cosa?", risposta: "Dipende dall'ente: alcune gare hanno un solo capitolato, altre separano parte amministrativa e parte tecnica. Per l'offerta conta leggere tutte le parti che descrivono le prestazioni." },
        { domanda: "Posso proporre frequenze inferiori a quelle del capitolato?", risposta: "Di regola le prestazioni del capitolato sono minime e l'offerta tecnica deve rispettarle; le eventuali varianti ammesse le indica il disciplinare." },
      ],
    },
    {
      tipo: "collegamenti",
      titolo: "Approfondimenti",
      voci: [
        { rif: "guida-disciplinare", testo: "Il disciplinare di gara" },
        { rif: "guida-esempio-offerta-tecnica", testo: "Esempio commentato di offerta tecnica" },
        { rif: "settore-pulizie-sanificazione", testo: "Gare di pulizia e sanificazione" },
      ],
    },
    {
      tipo: "cta",
      natura: "commerciale",
      titolo: "Dal capitolato alla relazione, più in fretta",
      testo: "OMNIA AI legge capitolato e disciplinare insieme e scrive la bozza della relazione con i riferimenti agli articoli. La verifica resta a te.",
      azioni: ["demo"],
    },
  ],
};
