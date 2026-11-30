import type { ContenutoPagina } from "../registro-tipi";

// /software-gare-appalto — landing per chi cerca uno strumento di lavoro per l'ufficio gare. Intento distinto dalla home ("AI per gare
// d'appalto") e da /offerta-tecnica: qui il punto di vista è l'organizzazione del lavoro, la squadra, i dati e i confini dello strumento.
// FASE 03 BIS: schermata reale, piani dalla costante (gare incluse, nessun prezzo scritto), sicurezza dai fatti della pagina Riservatezza,
// «cosa non fa» dichiarato, FAQ con risposte concrete.
export const contenuto: ContenutoPagina = {
  occhiello: "Software per l'ufficio gare",
  sottotitolo:
    "Uno spazio di lavoro che segue la gara dall'arrivo dei documenti alla relazione tecnica in Word: dati estratti con il loro riferimento, bozze per criterio, lavoro condiviso con i collaboratori, documenti riservati.",
  blocchi: [
    {
      tipo: "prosa",
      titolo: "Quando fogli di calcolo e cartelle condivise non bastano più",
      paragrafi: [
        "Chi partecipa con regolarità alle gare di servizi conosce il ritmo: più procedure aperte insieme, documenti da centinaia di pagine, chiarimenti che cambiano le carte in tavola, scadenze che non si spostano. La matrice dei requisiti in Excel, aggiornata a mano a ogni chiarimento, e le cartelle condivise reggono finché le gare sono poche; poi diventano il punto in cui le informazioni si perdono.",
        "OMNIA AI nasce dal lavoro quotidiano di chi scrive offerte tecniche per il facility management. Non è un archivio di modelli né un assistente generico: parte dai documenti della singola gara e produce ciò che la commissione valuterà, la relazione tecnica.",
      ],
    },
    {
      tipo: "schermata",
      schermata: "dashboard",
      titolo: "Tutte le gare in una schermata",
      testo: "Gare attive e completate, gare del piano ancora disponibili, prossima scadenza e stato di ogni relazione. Interfaccia reale, dati sostituiti per riservatezza.",
      dettagli: ["gare"],
    },
    {
      tipo: "celle",
      titolo: "Cosa trovi dentro la piattaforma",
      celle: [
        { titolo: "I dati della gara, già estratti", testo: "Scadenza, importo, formattazione richiesta, limite di pagine, criteri con i punteggi e requisiti chiave, con l'indicazione di dove si trovano nei documenti. Dettagli in [Analisi dei documenti di gara](/analisi-documenti-gara)." },
        { titolo: "L'offerta tecnica, criterio per criterio", testo: "Bozze per ogni criterio, rielaborazioni sulla stessa gara, composizione finale in un Word impaginato con il tuo logo. Dettagli in [Offerta tecnica](/offerta-tecnica)." },
        { titolo: "Il tuo Ufficio Gare", testo: "Il titolare dell'abbonamento invita fino a tre collaboratori, ciascuno con il proprio accesso: nessuna credenziale condivisa." },
        { titolo: "Documenti aziendali una volta sola", testo: "Profilo aziendale, organizzazione e logo si caricano una volta e vengono usati in ogni gara." },
      ],
    },
    {
      tipo: "tabella",
      titolo: "Cosa fa e cosa non fa",
      intro: "Un confine chiaro evita aspettative sbagliate: OMNIA AI è lo strumento per la parte tecnica dell'offerta.",
      intestazioni: ["Attività di gara", "Con OMNIA AI", "Fuori da OMNIA AI"],
      righe: [
        ["Lettura di bando, disciplinare e capitolato", "Dati chiave estratti con il riferimento al documento, assistente per le domande", "—"],
        ["Offerta tecnica", "Bozza per criterio, tabelle e schemi, Word impaginato", "Verifica finale e firma"],
        ["Documentazione amministrativa e DGUE", "—", "Restano al tuo ufficio, come oggi"],
        ["Offerta economica", "—", "Resta al tuo ufficio; la relazione va tenuta coerente con essa"],
        ["Presentazione sulla piattaforma telematica", "—", "Caricamento e firma digitale restano al tuo ufficio"],
      ],
    },
    {
      tipo: "piani",
      titolo: "Quante gare comprende l'abbonamento",
      intro: "L'abbonamento è mensile e comprende un numero di gare al mese, diverso per piano. Una gara si consuma quando avvii l'analisi dei documenti; se non bastano, si acquistano crediti per le gare in più.",
    },
    {
      tipo: "sicurezza",
      titolo: "Documenti riservati, regole scritte",
    },
    {
      tipo: "faq",
      titolo: "Domande frequenti",
      voci: [
        { domanda: "Serve installare qualcosa?", risposta: "No. OMNIA AI è un servizio web: si usa dal browser, con il proprio account." },
        { domanda: "Come posso valutarlo prima di abbonarmi?", risposta: "Con una demo su un bando che ti interessa davvero: vedi il risultato su una gara reale, non su un esempio preparato. L'abbonamento è mensile e si acquista online dalla pagina dei piani." },
        { domanda: "Posso lavorare con i miei collaboratori?", risposta: "Sì: il titolare dell'abbonamento può invitare fino a tre persone dell'Ufficio Gare, ciascuna con il proprio accesso." },
        { domanda: "Gestisce anche la documentazione amministrativa?", risposta: "No: OMNIA AI è dedicato alla parte tecnica dell'offerta. Documentazione amministrativa, DGUE, offerta economica e caricamento sulla piattaforma restano al tuo ufficio." },
        { domanda: "Per quali gare è pensato?", risposta: "Per le gare di soft e hard facility management: pulizie e sanificazione, facchinaggio, ausiliariato, portierato, vigilanza, manutenzioni. Su altri settori la relazione si genera comunque, senza lo stesso livello di specializzazione." },
      ],
    },
    {
      tipo: "cta",
      titolo: "Vedi OMNIA AI su una tua gara",
      testo: "In demo partiamo da un bando che stai valutando. Se hai già deciso, puoi scegliere il piano e abbonarti online.",
      azioni: ["demo", "piani"],
    },
  ],
};
