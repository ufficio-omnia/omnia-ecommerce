import type { ContenutoPagina } from "../registro-tipi";

// /offerta-tecnica — landing commerciale della funzione principale. Solo funzioni disponibili ai clienti (vedi funzionalita.ts).
// Nessuna promessa di punteggio o aggiudicazione; il controllo finale resta a chi firma.
export const contenuto: ContenutoPagina = {
  occhiello: "Offerta tecnica",
  sottotitolo:
    "OMNIA AI legge bando, disciplinare e capitolato, ricostruisce la griglia di valutazione e ti accompagna criterio per criterio fino a un Word impaginato, modificabile e pronto per la tua revisione finale.",
  blocchi: [
    {
      tipo: "prosa",
      titolo: "Il problema che conosce ogni ufficio gare",
      paragrafi: [
        "La relazione tecnica si scrive quasi sempre sotto scadenza, mentre si raccolgono i documenti amministrativi e si chiude l'offerta economica. Il disciplinare fissa criteri, sotto-criteri, punteggi e spesso un limite di pagine o di caratteri; il capitolato descrive il servizio con un livello di dettaglio che la commissione si aspetta di ritrovare nella proposta.",
        "Il rischio non è scrivere poco: è scrivere fuori griglia. Una sezione brillante su un tema che vale due punti, mentre il criterio da quindici è trattato in mezza pagina, costa più di un errore di forma. Allo stesso modo un testo generico, valido per qualunque appalto, rende difficile alla commissione distinguere la tua proposta da quella dei concorrenti.",
      ],
    },
    {
      tipo: "passi",
      titolo: "Come OMNIA AI costruisce la relazione",
      intro: "Lo stesso ordine di lavoro che seguiamo nelle consulenze: griglia, indice, criterio per criterio, impaginazione. Ogni passaggio lo controlli tu.",
      passi: [
        {
          titolo: "Ricostruisce la griglia di valutazione",
          testo: "Dai documenti di gara ricava criteri, sotto-criteri e punteggi, il limite di pagine e le regole di formattazione richieste, indicando dove li ha trovati. Li verifichi in una schermata prima di cominciare: il dettaglio è nella pagina [Analisi dei documenti di gara](/analisi-documenti-gara).",
        },
        {
          titolo: "Imposta l'indice sulla griglia",
          testo: "La struttura della relazione segue l'ordine e la numerazione dei criteri, così la commissione ritrova ogni elemento dove se lo aspetta. Lo spazio di ogni sezione è proporzionato al peso del criterio e al limite di pagine.",
        },
        {
          titolo: "Sviluppa un criterio alla volta",
          testo: "Per ogni criterio chiedi la bozza in chat: OMNIA AI propone il testo partendo dai passaggi pertinenti di capitolato e disciplinare e dai dati della tua azienda (profilo, documenti aziendali, logo). Puoi chiedere modifiche quante volte vuoi: le rielaborazioni sulla stessa gara sono comprese nell'abbonamento.",
        },
        {
          titolo: "Inserisce tabelle, schemi e indicatori",
          testo: "Dove servono, la bozza contiene tabelle formattate, cronoprogrammi, organigrammi, schemi di processo e quadri di indicatori di prestazione (KPI): gli elementi che rendono una proposta leggibile e confrontabile.",
        },
        {
          titolo: "Compone il Word finale",
          testo: "Quando i criteri sono pronti, OMNIA AI li riunisce in un unico documento Word con indice, stili, numerazione, intestazioni e piè di pagina con il tuo logo. Lo apri, lo completi con i dati che solo la tua azienda conosce e lo verifichi prima della consegna.",
        },
      ],
    },
    {
      tipo: "celle",
      titolo: "Cosa ottieni, concretamente",
      celle: [
        { titolo: "Un documento Word modificabile", testo: "Un file .docx con stili, indice e impaginazione già impostati: niente da ricopiare, niente formattazione da rifare." },
        { titolo: "Una struttura aderente al disciplinare", testo: "Sezioni e sottosezioni nell'ordine dei criteri, con lo spazio distribuito secondo i punteggi e il limite di pagine." },
        { titolo: "Contenuti specifici della gara", testo: "Riferimenti alle sedi, ai servizi e ai requisiti del capitolato che hai caricato, non frasi buone per qualunque appalto." },
        { titolo: "La firma dell'azienda, non dello strumento", testo: "La bozza lascia in evidenza ciò che solo l'impresa può dire: nomi, numeri, impegni. Il tuo lavoro si concentra lì, invece che sulla prima stesura e sull'impaginazione." },
      ],
    },
    {
      tipo: "anteprima-relazione",
      titolo: "Com'è fatta una pagina della relazione",
      testo: "Anteprima illustrativa della struttura che OMNIA AI produce: intestazione con il tuo logo, titoli numerati sul criterio, testo, tabelle con intestazione colorata, piè di pagina. I contenuti dell'anteprima sono di esempio.",
    },
    {
      tipo: "tabella",
      titolo: "Cosa fa OMNIA AI e cosa resta a te",
      intro: "Una divisione dei compiti chiara è la condizione per usare bene l'intelligenza artificiale in gara.",
      intestazioni: ["Attività", "OMNIA AI", "Il tuo ufficio gare"],
      righe: [
        ["Lettura dei documenti", "Estrae criteri, punteggi, scadenze e vincoli formali, con il riferimento al documento", "Controlla l'estrazione sull'originale"],
        ["Struttura", "Propone l'indice sulla griglia di valutazione", "Approva o modifica l'indice"],
        ["Stesura", "Scrive la bozza di ogni criterio dai documenti di gara e dai dati aziendali", "Inserisce dati, numeri e impegni reali dell'azienda"],
        ["Elementi grafici", "Genera tabelle, cronoprogrammi, organigrammi, schemi e KPI", "Verifica che corrispondano all'organizzazione effettiva"],
        ["Impaginazione", "Compone il Word con stili, indice, intestazioni e logo", "Controlla il rispetto dei limiti di pagine e formato"],
        ["Responsabilità", "Nessuna: lo strumento non firma e non presenta l'offerta", "Firma e consegna l'offerta, che resta sotto la sua responsabilità"],
      ],
    },
    {
      tipo: "invito",
      testo: "Hai un disciplinare aperto? In demo ricostruiamo insieme la sua griglia e impostiamo l'indice della relazione.",
      azione: "demo",
      etichetta: "Porta il tuo disciplinare",
    },
    {
      tipo: "riquadro",
      titolo: "Limiti e condizioni",
      variante: "limiti",
      paragrafi: [
        "OMNIA AI produce una bozza avanzata, non un documento da consegnare senza controllo: i riferimenti al bando, gli impegni organizzativi e i dati dell'azienda vanno sempre verificati da chi firma. Nessuno strumento può garantire un punteggio o l'aggiudicazione.",
        "La specializzazione è verticale: le gare di soft e hard facility management (pulizie e sanificazione, facchinaggio, ausiliariato, portierato, vigilanza, manutenzioni). Su altri settori la relazione si genera comunque, ma senza lo stesso livello di dettaglio. I documenti caricati restano nello spazio riservato della tua azienda e non vengono usati per addestrare modelli: i dettagli sono nella pagina [Riservatezza](/riservatezza).",
      ],
    },
    {
      tipo: "faq",
      titolo: "Domande frequenti sull'offerta tecnica con OMNIA AI",
      voci: [
        {
          domanda: "OMNIA AI scrive l'offerta tecnica al posto mio?",
          risposta:
            "Scrive la prima stesura, criterio per criterio, e la impagina in Word. Le scelte organizzative, i dati dell'azienda e la verifica finale restano tuoi: è una bozza avanzata da completare e controllare, non un documento da consegnare così com'è.",
        },
        {
          domanda: "Rispetta il limite di pagine e la formattazione richiesta dal disciplinare?",
          risposta:
            "Ricava dai documenti il limite di pagine e le regole di formattazione e ne tiene conto nella struttura e nell'impaginazione. Il controllo finale sul documento consegnato resta comunque a te, perché anche le tue integrazioni incidono sulla lunghezza.",
        },
        {
          domanda: "Posso chiedere modifiche dopo la prima bozza?",
          risposta:
            "Sì. Le rielaborazioni sulla stessa gara sono comprese nell'abbonamento: puoi chiedere di approfondire un criterio, cambiare il tono, accorciare una sezione o aggiungere una tabella. La gara si consuma una sola volta, quando avvii l'analisi dei documenti.",
        },
        {
          domanda: "Che differenza c'è con un assistente AI generico?",
          risposta:
            "Un assistente generico non conosce la griglia di valutazione della tua gara né il limite di pagine, e non impagina un documento di gara. OMNIA AI parte dai documenti che carichi e lavora sulla struttura che la commissione valuterà. Il confronto completo è nella pagina dedicata all'AI specialistica e generica.",
        },
        {
          domanda: "Se voglio un controllo umano prima della consegna?",
          risposta:
            "Puoi richiedere dalla piattaforma la revisione dei consulenti di Omnia Consulting: è un servizio a pagamento, separato dall'abbonamento, con contatto entro 5 ore lavorative e consegna entro 48 ore dalla richiesta.",
        },
      ],
    },
    {
      tipo: "cta",
      titolo: "Portaci una gara vera",
      testo: "Nella demo partiamo da un bando che ti interessa e ti mostriamo il percorso dai documenti al Word finale. Se preferisci, puoi abbonarti subito dalla pagina dei piani.",
      azioni: ["demo", "piani"],
    },
  ],
};
