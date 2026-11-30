import type { ContenutoPagina } from "../registro-tipi";

// /software-gare-appalto — landing per chi cerca uno strumento di lavoro per l'ufficio gare. Intento distinto dalla home ("AI per gare
// d'appalto"): qui il punto di vista è l'organizzazione del lavoro, la squadra e il controllo delle scadenze.
export const contenuto: ContenutoPagina = {
  occhiello: "Software per gare d'appalto",
  sottotitolo:
    "Uno spazio di lavoro per l'ufficio gare che segue la gara dall'arrivo dei documenti alla relazione tecnica in Word: dati estratti, scadenze, bozze per criterio e lavoro condiviso con i tuoi collaboratori.",
  blocchi: [
    {
      tipo: "prosa",
      titolo: "Perché un software dedicato alle gare",
      paragrafi: [
        "Chi partecipa con regolarità alle gare di servizi conosce il ritmo: più procedure aperte insieme, documenti da centinaia di pagine, chiarimenti che cambiano le carte in tavola, scadenze che non si spostano. Fogli di calcolo, cartelle condivise ed email reggono finché le gare sono poche; poi diventano il punto in cui le informazioni si perdono.",
        "OMNIA AI nasce dal lavoro quotidiano di chi scrive offerte tecniche per il facility management. Non è un archivio di modelli né un assistente generico: è uno strumento che parte dai documenti della singola gara e produce ciò che la commissione valuterà, la relazione tecnica.",
      ],
    },
    {
      tipo: "celle",
      titolo: "Cosa trovi dentro la piattaforma",
      celle: [
        { titolo: "Tutte le gare sotto controllo", testo: "Una dashboard con le gare attive e completate, le gare del piano ancora disponibili, la prossima scadenza e lo stato di ogni relazione." },
        { titolo: "I dati della gara, già estratti", testo: "Scadenza, importo, formattazione richiesta, limite di pagine, criteri con i punteggi e requisiti chiave, ricavati dai documenti e pronti da verificare. Dettagli in [Analisi dei documenti di gara](/analisi-documenti-gara)." },
        { titolo: "L'offerta tecnica, criterio per criterio", testo: "Bozze in chat per ogni criterio, rielaborazioni comprese, composizione finale in un Word impaginato con il tuo logo. Dettagli in [Offerta tecnica](/offerta-tecnica)." },
        { titolo: "Un assistente sui documenti", testo: "Domande su bando, disciplinare e capitolato con le risposte accompagnate dal riferimento al documento da cui provengono, per verificarle in un attimo." },
        { titolo: "Il tuo Ufficio Gare", testo: "Il titolare può invitare fino a tre collaboratori, ciascuno con il proprio accesso, per lavorare sulle stesse gare senza condividere credenziali." },
        { titolo: "Documenti aziendali una volta sola", testo: "Profilo aziendale, organizzazione e logo si caricano una volta e vengono usati in ogni gara, senza ricopiarli ogni volta." },
      ],
    },
    {
      tipo: "tabella",
      titolo: "Prima e dopo, nel lavoro di tutti i giorni",
      intro: "Un confronto qualitativo tra il modo di lavorare più diffuso e il lavoro con OMNIA AI. Nessun tempo o risparmio promesso: dipendono dalla gara e dall'organizzazione.",
      intestazioni: ["Attività", "Senza uno strumento dedicato", "Con OMNIA AI"],
      righe: [
        ["Lettura dei documenti", "Lettura integrale, appunti a mano, rischio di perdere un vincolo formale", "Dati chiave estratti con il riferimento al documento, da verificare sull'originale"],
        ["Griglia di valutazione", "Ricostruita a mano dal disciplinare", "Criteri, sotto-criteri e punteggi in una tabella"],
        ["Prima stesura", "Partenza da offerte vecchie da adattare", "Bozza per criterio costruita sui documenti della gara"],
        ["Impaginazione", "Formattazione manuale a fine lavoro", "Word composto con stili, indice e logo"],
        ["Lavoro in squadra", "File che girano per email", "Accessi personali per i collaboratori dell'Ufficio Gare"],
      ],
    },
    {
      tipo: "passi",
      titolo: "Come si lavora, in breve",
      passi: [
        { titolo: "Crei la gara e carichi i documenti", testo: "Bando, disciplinare, capitolato e allegati, in PDF o Word, come li scarichi dalla piattaforma della stazione appaltante." },
        { titolo: "Verifichi i dati estratti", testo: "Scadenze, criteri e vincoli in una schermata: correggi ciò che serve prima di scrivere." },
        { titolo: "Generi e rielabori l'offerta", testo: "Un criterio alla volta, con le modifiche che vuoi sulla stessa gara." },
        { titolo: "Scarichi il Word e lo completi", testo: "Inserisci i dati che solo l'azienda conosce e fai la verifica finale. Se serve, chiedi la [revisione di un consulente](/revisione-offerta-tecnica)." },
      ],
    },
    {
      tipo: "riquadro",
      titolo: "Per chi è, e per chi no",
      variante: "nota",
      paragrafi: [
        "OMNIA AI è pensato per imprese e consulenti che partecipano a gare di soft e hard facility management: pulizie e sanificazione, facchinaggio, ausiliariato, portierato, vigilanza, manutenzioni. Le pagine dei [settori](/settori) spiegano cosa chiedono le gare di ciascuno.",
        "Non sostituisce le piattaforme telematiche delle stazioni appaltanti, dove l'offerta si presenta, né il controllo di chi firma: aiuta a prepararla.",
      ],
    },
    {
      tipo: "faq",
      titolo: "Domande frequenti",
      voci: [
        { domanda: "Serve installare qualcosa?", risposta: "No. OMNIA AI è un servizio web: si usa dal browser, con il proprio account." },
        { domanda: "Quante gare posso preparare?", risposta: "Dipende dal piano: ogni abbonamento comprende un numero di gare al mese e puoi acquistare crediti per le gare in più. Una gara si consuma quando avvii l'analisi dei documenti. I dettagli sono nella pagina dei piani." },
        { domanda: "Posso lavorare con i miei collaboratori?", risposta: "Sì: il titolare dell'abbonamento può invitare fino a tre persone dell'Ufficio Gare, ciascuna con il proprio accesso." },
        { domanda: "I documenti di gara che carico restano riservati?", risposta: "Sì. Ogni gara vive nello spazio riservato della tua azienda e i documenti non vengono usati per addestrare modelli. Le regole complete sono nella pagina Riservatezza." },
        { domanda: "Posso provarlo prima di abbonarmi?", risposta: "Puoi richiedere una demo: la facciamo su un bando che ti interessa davvero, così vedi il risultato su una gara reale." },
      ],
    },
    {
      tipo: "cta",
      titolo: "Vedi OMNIA AI su una tua gara",
      testo: "In demo partiamo da un bando che stai valutando. Oppure confronta subito piani e prezzi.",
      azioni: ["demo", "piani"],
    },
  ],
};
