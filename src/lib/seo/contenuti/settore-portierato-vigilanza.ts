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
      natura: "normativa",
      interpretazione: true,
      titolo: "Due servizi vicini, con regole diverse",
      paragrafi: [
        "Negli appalti pubblici le gare di vigilanza e quelle di portierato o di servizi fiduciari vengono spesso confuse, ma non sono la stessa cosa. Per l'articolo 134 del Testo unico delle leggi di pubblica sicurezza (R.D. 773/1931), senza licenza del Prefetto è vietato a enti o privati prestare opera di vigilanza o custodia di proprietà mobiliari o immobiliari; gli istituti autorizzati devono rispettare i requisiti minimi e gli standard di qualità fissati dal D.M. Interno 1 dicembre 2010, n. 269.",
        "Il portierato, l'accoglienza e i servizi fiduciari riguardano invece compiti che non sono di vigilanza: ricevimento del pubblico, informazioni, gestione della corrispondenza, apertura e chiusura dei locali secondo le indicazioni dell'ente. Il confine non è definito da un elenco di legge: il portierato si individua «per differenza» rispetto ai servizi riservati agli istituti di vigilanza, e secondo i giudici amministrativi conta la funzione concreta, tanto che un'attività come il controllo degli accessi può ricadere nell'uno o nell'altro ambito a seconda di come è descritta. Nei casi dubbi contano il capitolato, le indicazioni della prefettura competente e un parere qualificato. Per chi prepara l'offerta la regola pratica è semplice: descrivere esattamente le attività richieste, senza estendere i compiti del personale di portierato a funzioni che richiedono la licenza.",
      ],
    },
    {
      tipo: "celle",
      natura: "professionale",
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
      natura: "professionale",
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
      natura: "professionale",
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
      natura: "normativa",
      titolo: "Personale e regole del Codice",
      paragrafi: [
        "Quando sono servizi ad alta intensità di manodopera (contratti in cui il costo della manodopera è pari o superiore al 50% dei corrispettivi, secondo l'allegato I.1 del Codice), per l'articolo 108 del D.Lgs. 36/2023 si aggiudicano esclusivamente con l'offerta economicamente più vantaggiosa e il punteggio economico ha un tetto entro il 30%, quindi l'offerta tecnica pesa molto. L'articolo 11 chiede alla stazione appaltante di indicare il contratto collettivo applicabile, il cui ambito deve essere strettamente connesso con l'attività oggetto dell'appalto; l'operatore che ne applica uno diverso deve garantire le stesse tutele, con una dichiarazione di equivalenza che la stazione appaltante verifica.",
        "Le clausole sociali per la stabilità del personale sono obbligatorie secondo l'articolo 57, e i costi della manodopera indicati negli atti di gara non sono soggetti a ribasso salvo la dimostrazione di un'organizzazione più efficiente (articolo 41). Nella relazione conviene spiegare come il personale del gestore uscente viene preso in carico e formato sulle procedure del nuovo contratto.",
      ],
    },
    {
      tipo: "elenco",
      natura: "normativa",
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
      natura: "normativa",
      titolo: "Un esempio: dal capitolato al quadro dei presidi",
      paragrafi: [
        "Esempio illustrativo, con dati di fantasia. Il capitolato chiede un presidio di portierato in un polo amministrativo con due ingressi, aperto dalle 7 alle 20 nei giorni feriali, con gestione delle chiavi e dei visitatori, e un servizio di ronda notturna affidato a un istituto di vigilanza. Il disciplinare assegna più punti alla gestione delle assenze e alle procedure di emergenza.",
        "Dai documenti OMNIA AI ricava sedi, orari, prestazioni e punteggi, e propone una relazione con un quadro dei presidi per ingresso e fascia oraria, la procedura di sostituzione del personale assente, la gestione delle consegne e delle chiavi e lo schema di coordinamento con il piano di emergenza dell'edificio. Il confine tra ciò che resta portierato e ciò che richiede la licenza di vigilanza lo stabilisci tu, in base alle autorizzazioni dell'azienda: OMNIA AI non lo decide al posto tuo. Puoi verificare gli stessi passaggi nella pagina [Analisi dei documenti di gara](/analisi-documenti-gara).",
      ],
    },
    {
      tipo: "riquadro",
      natura: "normativa",
      titolo: "Autorizzazioni e responsabilità",
      variante: "limiti",
      paragrafi: [
        "Le indicazioni normative di questa pagina sono informative e riferite alle fonti citate in fondo: non sostituiscono la verifica dei requisiti di partecipazione, delle autorizzazioni prefettizie e delle prescrizioni della singola gara.",
        "La relazione non può attribuire all'impresa servizi per cui non è autorizzata: licenze, qualifiche del personale, dotazioni e collegamenti con la centrale operativa vanno descritti per come sono davvero, e la verifica finale resta a chi firma l'offerta.",
      ],
    },
    {
      tipo: "faq",
      natura: "normativa",
      interpretazione: true,
      titolo: "Domande frequenti sulle gare di portierato e vigilanza",
      voci: [
        {
          domanda: "Il portierato richiede la licenza prefettizia?",
          risposta:
            "Il portierato in senso stretto (accoglienza, informazioni, gestione della posta, apertura e chiusura dei locali) non richiede la licenza dell'articolo 134 TULPS, che serve per prestare opera di vigilanza o custodia di beni mobili o immobili. Alcune attività, come il controllo degli accessi, possono però ricadere nella vigilanza a seconda di come sono descritte: nei casi dubbi conviene chiedere un chiarimento alla stazione appaltante e un parere qualificato.",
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
      natura: "commerciale",
      titolo: "Prepari una gara di portierato o vigilanza?",
      testo: "Sedi, orari e presidi del tuo capitolato: in demo li trasformiamo nel quadro dei turni e nelle procedure che la commissione si aspetta di leggere.",
      azioni: ["demo", "piani"],
    },
  ],
};
