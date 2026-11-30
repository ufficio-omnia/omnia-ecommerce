import type { ContenutoPagina } from "../registro-tipi";

// /settori/portierato-vigilanza — pagina di settore. Il confine tra vigilanza e portierato/servizi fiduciari NON ha una norma primaria
// univoca verificata: è trattato con prudenza, senza riferimenti inventati.
export const contenuto: ContenutoPagina = {
  occhiello: "Portierato e vigilanza",
  sottotitolo:
    "Presidi fissi, ronde, controllo degli accessi, centrale operativa: nelle gare di sicurezza e accoglienza la commissione valuta soprattutto come garantisci la continuità del presidio e come dimostri che il servizio è stato svolto.",
  blocchi: [
    {
      tipo: "prosa",
      titolo: "Due servizi vicini, con regole diverse",
      paragrafi: [
        "Negli appalti pubblici le gare di vigilanza e quelle di portierato o di servizi fiduciari vengono spesso confuse, ma non sono la stessa cosa. La vigilanza e la custodia di beni mobili e immobili per conto di terzi richiedono la licenza del Prefetto prevista dall'articolo 134 del Testo unico delle leggi di pubblica sicurezza (R.D. 773/1931), anche quando il servizio è svolto senza armi; gli istituti autorizzati devono rispettare i requisiti minimi e gli standard di qualità fissati dal D.M. Interno 1 dicembre 2010, n. 269.",
        "Il portierato, l'accoglienza e i servizi fiduciari riguardano invece compiti che non sono di vigilanza: ricevimento del pubblico, informazioni, gestione della corrispondenza, apertura e chiusura dei locali secondo le indicazioni dell'ente. Il confine non è definito da una singola norma: nei casi dubbi contano il contenuto concreto delle prestazioni descritte nel capitolato, le indicazioni della prefettura competente e la giurisprudenza. Per chi prepara l'offerta la regola pratica è semplice: descrivere esattamente le attività richieste, senza estendere i compiti del personale di portierato a funzioni che richiedono la licenza.",
      ],
    },
    {
      tipo: "celle",
      titolo: "Cosa valutano le commissioni in queste gare",
      celle: [
        { titolo: "Continuità del presidio", testo: "Copertura di tutti i turni anche in caso di assenze, sostituzioni rapide, personale di riserva già formato sul sito." },
        { titolo: "Procedure scritte", testo: "Consegne di servizio, gestione degli accessi e delle chiavi, procedure di emergenza ed evacuazione coordinate con quelle dell'ente." },
        { titolo: "Controllo e tracciabilità", testo: "Come si dimostra che le ronde sono state fatte e i presidi coperti: registri, sistemi di rilevazione dei passaggi, rapporti giornalieri." },
        { titolo: "Persone e formazione", testo: "Selezione, addestramento sul sito, aggiornamento periodico, gestione della rotazione per evitare cali di attenzione e perdita di conoscenza del luogo." },
      ],
    },
    {
      tipo: "passi",
      titolo: "Organizzare il servizio nella relazione tecnica",
      intro: "Gli elementi che una relazione completa descrive, nell'ordine in cui l'ente li vive.",
      passi: [
        { titolo: "Analisi del sito e dei rischi", testo: "Sedi, ingressi, orari di apertura, aree sensibili, flussi di pubblico e di fornitori: da qui discendono il numero dei presidi e la frequenza delle ronde." },
        { titolo: "Piano dei presidi e dei turni", testo: "Presidi fissi e itineranti per fascia oraria, con il quadro dei turni e le regole di sostituzione. Una tabella è più chiara di qualunque descrizione." },
        { titolo: "Consegne e comunicazione", testo: "Mattinale o rapporto di servizio, passaggio delle consegne tra un turno e l'altro, canali di comunicazione con il referente dell'ente." },
        { titolo: "Accessi, chiavi e allarmi", testo: "Registrazione di visitatori e fornitori, custodia e movimentazione delle chiavi, gestione degli allarmi secondo le procedure concordate." },
        { titolo: "Centrale operativa e interventi", testo: "Per la vigilanza: collegamento con la centrale operativa, tempi di intervento su allarme, coordinamento con le forze dell'ordine secondo le prescrizioni applicabili." },
        { titolo: "Controllo della qualità", testo: "Verifiche a sorpresa dei capi servizio, indicatori di copertura e puntualità, gestione delle non conformità e azioni correttive." },
      ],
    },
    {
      tipo: "tabella",
      titolo: "Criteri ricorrenti: cosa si aspetta la commissione",
      intro: "Esempi illustrativi. Il disciplinare di ogni gara fissa criteri, sotto-criteri e pesi propri.",
      intestazioni: ["Criterio tipico", "Cosa si aspetta la commissione", "Come impostarlo nella relazione"],
      righe: [
        ["Organizzazione del servizio", "Presidi coerenti con orari e rischi del sito", "Quadro dei presidi per sede e fascia oraria, motivato dall'analisi del sito"],
        ["Gestione delle assenze", "Nessun presidio scoperto", "Personale di riserva formato, tempi di sostituzione, catena di reperibilità"],
        ["Formazione", "Addestramento specifico, non solo corsi obbligatori", "Piano formativo con contenuti, durata, periodicità e affiancamento iniziale sul sito"],
        ["Tecnologie a supporto", "Strumenti che rendono verificabile il servizio", "Sistemi di registrazione delle ronde e degli eventi, con la reportistica fornita all'ente"],
        ["Procedure di emergenza", "Coordinamento con il piano di emergenza dell'ente", "Procedure per scenario (incendio, malore, intrusione), ruoli e comunicazioni"],
        ["Monitoraggio e qualità", "Indicatori misurabili e azioni correttive", "KPI con formula e soglia: copertura dei turni, puntualità delle ronde, tempi di risposta"],
      ],
    },
    {
      tipo: "prosa",
      titolo: "Personale e regole del Codice",
      paragrafi: [
        "Sono servizi ad alta intensità di manodopera: per l'articolo 108 del D.Lgs. 36/2023 si aggiudicano esclusivamente con l'offerta economicamente più vantaggiosa e il punteggio economico ha un tetto entro il 30%, quindi l'offerta tecnica pesa molto. L'articolo 11 chiede alla stazione appaltante di indicare il contratto collettivo applicabile, che per vigilanza e servizi fiduciari va scelto in base alle attività effettivamente richieste; l'operatore che ne applica uno diverso deve dimostrare tutele equivalenti.",
        "Le clausole sociali per la stabilità del personale sono obbligatorie secondo l'articolo 57, e i costi della manodopera indicati negli atti di gara non sono soggetti a ribasso salvo la dimostrazione di un'organizzazione più efficiente (articolo 41). Nella relazione conviene spiegare come il personale del gestore uscente viene preso in carico e formato sulle procedure del nuovo contratto.",
      ],
    },
    {
      tipo: "elenco",
      titolo: "Errori frequenti nelle relazioni di portierato e vigilanza",
      voci: [
        "Attribuire al personale di portierato compiti di vigilanza o custodia che richiedono la licenza prefettizia.",
        "Descrivere i turni a parole, senza un quadro che permetta alla commissione di verificare la copertura di ogni fascia oraria.",
        "Non spiegare come si sostituisce un addetto assente in tempi compatibili con il servizio.",
        "Procedure di emergenza generiche, non collegate al piano di emergenza e alla struttura delle sedi descritte nel capitolato.",
        "Citare tecnologie di controllo senza dire quali dati producono e come l'ente li riceve.",
        "Trascurare la formazione specifica sul sito, che per la commissione è la vera garanzia di qualità del presidio.",
      ],
    },
    {
      tipo: "prosa",
      titolo: "Come lavora OMNIA AI su queste gare",
      paragrafi: [
        "OMNIA AI ricava dai documenti di gara criteri, punteggi, sedi, orari e vincoli formali, e imposta la relazione sulla griglia di valutazione: lo vedi nella pagina [Analisi dei documenti di gara](/analisi-documenti-gara). Per ogni criterio propone una bozza riferita alle sedi e alle prestazioni del capitolato, con tabelle dei presidi e dei turni, schemi delle procedure e quadri di indicatori, in un Word modificabile.",
        "La distinzione tra vigilanza e servizi fiduciari la imposti tu, sulla base delle autorizzazioni dell'azienda e delle prestazioni richieste: OMNIA AI lavora sui documenti che carichi e sulle indicazioni che gli dai. Le modifiche sulla stessa gara sono comprese; per un controllo esperto prima della consegna c'è la [revisione dei consulenti](/revisione-offerta-tecnica), a pagamento.",
      ],
    },
    {
      tipo: "riquadro",
      titolo: "Limiti e condizioni",
      variante: "limiti",
      paragrafi: [
        "Le indicazioni normative di questa pagina sono informative e riferite alle fonti citate in fondo: non sostituiscono la verifica dei requisiti di partecipazione, delle autorizzazioni prefettizie e delle prescrizioni della singola gara.",
        "OMNIA AI produce una bozza avanzata da completare con l'organizzazione reale dell'azienda e da verificare prima della firma. Nessuno strumento può garantire un punteggio o l'aggiudicazione.",
      ],
    },
    {
      tipo: "faq",
      titolo: "Domande frequenti sulle gare di portierato e vigilanza",
      voci: [
        {
          domanda: "Il portierato richiede la licenza prefettizia?",
          risposta:
            "Il portierato in senso stretto, cioè accoglienza e servizi senza custodia di beni per conto di terzi, di regola no. La licenza dell'articolo 134 TULPS serve per la vigilanza e la custodia di beni altrui. Quando i compiti descritti nel capitolato non sono chiari, conviene chiedere un chiarimento alla stazione appaltante e verificare con la prefettura.",
        },
        {
          domanda: "Quale contratto collettivo si applica?",
          risposta:
            "Quello indicato dalla stazione appaltante negli atti di gara secondo l'articolo 11 del Codice, coerente con le attività richieste. Un contratto diverso è ammesso solo con tutele equivalenti, da dimostrare.",
        },
        {
          domanda: "Come si dimostra alla commissione che le ronde vengono svolte?",
          risposta:
            "Con sistemi di registrazione dei passaggi e degli eventi, rapporti di servizio e verifiche dei capi servizio, descrivendo quali dati riceve l'ente e con quale frequenza. Cosa adottare lo decide l'azienda; la relazione deve renderlo verificabile.",
        },
        {
          domanda: "Quanto contano le tecnologie rispetto alle persone?",
          risposta:
            "Dipende dai criteri del disciplinare. Di solito le tecnologie sono premiate quando rendono il servizio misurabile, ma non sostituiscono formazione, conoscenza del sito e capacità di gestire le sostituzioni.",
        },
        {
          domanda: "OMNIA AI conosce le gare di sicurezza?",
          risposta:
            "Portierato e sorveglianza, armata e non armata, rientrano nei settori in cui lavora la specializzazione di OMNIA AI, nata dall'esperienza di consulenti che preparano offerte tecniche di facility management.",
        },
      ],
    },
    {
      tipo: "cta",
      titolo: "Prepari una gara di portierato o vigilanza?",
      testo: "In demo carichiamo il tuo capitolato e ti mostriamo come OMNIA AI imposta presidi, turni, procedure e indicatori. Per i prezzi c'è la pagina dei piani.",
      azioni: ["demo", "piani"],
    },
  ],
};
