import type { ContenutoPagina } from "../registro-tipi";

// /settori/portierato-vigilanza — pagina di settore. FASE 07 (Q1): nessuna interpretazione sul confine tra vigilanza e portierato; solo
// la descrizione delle fonti (art. 134 R.D. 773/1931, D.M. 269/2010) e il rinvio alle attività richieste dagli atti di gara. La pagina
// non afferma mai che il portierato, o una mansione, non richieda autorizzazioni, e non attribuisce a OMNIA AI la capacità di stabilirlo.
export const contenuto: ContenutoPagina = {
  occhiello: "Portierato e vigilanza",
  sottotitolo:
    "Presidi fissi, ronde, controllo degli accessi, centrale operativa: nelle gare di sicurezza e accoglienza la commissione valuta soprattutto come garantisci la continuità del presidio e come dimostri che il servizio è stato svolto.",
  blocchi: [
    {
      tipo: "prosa",
      natura: "normativa",
      titolo: "Vigilanza e portierato: che cosa dicono le fonti",
      paragrafi: [
        "L'articolo 134 del R.D. 773/1931 (Testo unico delle leggi di pubblica sicurezza) disciplina l'obbligo di licenza prefettizia per le attività di vigilanza e custodia di beni mobili e immobili. Il D.M. 269/2010 disciplina i requisiti e gli standard applicabili agli istituti di vigilanza privata.",
        "I servizi di portierato possono comprendere attività di accoglienza, informazione, gestione della corrispondenza e supporto organizzativo. La qualificazione delle prestazioni deve tenere conto delle attività concretamente richieste dagli atti di gara, della normativa applicabile e delle autorizzazioni eventualmente necessarie.",
        "Per chi prepara l'offerta questo significa descrivere le attività esattamente come le chiedono gli atti di gara e attribuire al personale solo i compiti per cui l'impresa dispone delle autorizzazioni necessarie.",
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
        "L'articolo 57 prevede l'inserimento delle clausole sociali negli affidamenti rientranti nel suo ambito di applicazione, anche al fine di promuovere la stabilità occupazionale del personale impiegato; per l'articolo 41, i costi della manodopera e della sicurezza individuati negli atti di gara sono scorporati dall'importo assoggettato al ribasso, ferma restando la possibilità per l'operatore di dimostrare che il ribasso complessivo deriva da una più efficiente organizzazione aziendale (articolo 41, comma 14). Nella relazione conviene spiegare come l'impresa applica la clausola sociale prevista dagli atti di gara e come forma il personale sulle procedure del nuovo contratto.",
      ],
    },
    {
      tipo: "elenco",
      natura: "normativa",
      titolo: "Errori frequenti nelle relazioni di portierato e vigilanza",
      voci: [
        "Attribuire al personale compiti per i quali l'impresa non dispone delle autorizzazioni necessarie, per esempio attività di vigilanza o custodia soggette a licenza prefettizia.",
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
        "Dai documenti OMNIA AI ricava sedi, orari, prestazioni e punteggi, e propone una relazione con un quadro dei presidi per ingresso e fascia oraria, la procedura di sostituzione del personale assente, la gestione delle consegne e delle chiavi e lo schema di coordinamento con il piano di emergenza dell'edificio. Quali attività richiedano autorizzazioni, e se l'impresa le possiede, lo verifica l'impresa sugli atti di gara e sulla normativa applicabile: OMNIA AI non lo stabilisce. Puoi verificare gli stessi passaggi nella pagina [Analisi dei documenti di gara](/analisi-documenti-gara).",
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
      titolo: "Domande frequenti sulle gare di portierato e vigilanza",
      voci: [
        {
          domanda: "Il portierato richiede la licenza prefettizia?",
          risposta:
            "L'articolo 134 del R.D. 773/1931 richiede la licenza prefettizia per le attività di vigilanza e custodia di beni mobili e immobili. Se un servizio messo a gara richieda autorizzazioni dipende dalle attività concretamente indicate negli atti di gara e dalla normativa applicabile: nei casi dubbi si può chiedere un chiarimento alla stazione appaltante e il parere di un professionista. OMNIA AI non stabilisce se una licenza sia necessaria.",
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
