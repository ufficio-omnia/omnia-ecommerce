import type { ContenutoPagina } from "../registro-tipi";

// /offerta-tecnica — landing commerciale della funzione principale. Solo funzioni disponibili ai clienti (vedi funzionalita.ts).
// Nessuna promessa di punteggio o aggiudicazione; il controllo finale resta a chi firma.
export const contenuto: ContenutoPagina = {
  "blocchi": [
    {
      "tipo": "risposta",
      "testo": "OMNIA AI è un software per l'offerta tecnica: legge bando, disciplinare e capitolato, ricostruisce la griglia di valutazione e scrive la bozza criterio per criterio. Il risultato è un Word modificabile, con indice, stili e logo, da completare con i dati dell'azienda. È una bozza avanzata: la verifica finale e la firma restano all'impresa e nessun punteggio è garantito.",
      "titolo": "Come si prepara la relazione tecnica con un software per l'offerta tecnica"
    },
    {
      "tipo": "prosa",
      "titolo": "Il problema che conosce ogni ufficio gare",
      "paragrafi": [
        "La relazione tecnica si scrive quasi sempre sotto scadenza, mentre si raccolgono i documenti amministrativi e si chiude l'offerta economica. Il disciplinare fissa criteri, sotto-criteri, punteggi e spesso un limite di pagine o di caratteri; il capitolato descrive il servizio con un livello di dettaglio che la commissione si aspetta di ritrovare nella proposta.",
        "Il rischio non è scrivere poco: è scrivere fuori griglia. Una sezione brillante su un tema che vale due punti, mentre il criterio da quindici è trattato in mezza pagina, costa più di un errore di forma. Allo stesso modo un testo generico, valido per qualunque appalto, rende difficile alla commissione distinguere la tua proposta da quella dei concorrenti.",
        "Questa è la pagina di OMNIA AI dedicata al software per l'offerta tecnica: lo strumento che parte dalla griglia di valutazione della tua gara e ti porta fino a una relazione tecnica in Word, da completare e verificare prima della consegna."
      ]
    },
    {
      "tipo": "passi",
      "intro": "Nella redazione dell'offerta tecnica OMNIA AI segue lo stesso ordine di lavoro delle nostre consulenze: prima la griglia di valutazione, poi l'indice, poi un criterio alla volta, infine l'impaginazione. La relazione tecnica di gara nasce quindi dai criteri del disciplinare, non da un modello generico. Ogni passaggio lo controlli tu.",
      "passi": [
        {
          "testo": "Dai documenti di gara ricava criteri, sotto-criteri e punteggi, il limite di pagine e le regole di formattazione richieste. Li verifichi in una schermata prima di cominciare: il dettaglio è nella pagina [Analisi dei documenti di gara](/analisi-documenti-gara).",
          "titolo": "Ricostruisce la griglia di valutazione"
        },
        {
          "testo": "La struttura della relazione segue l'ordine e la numerazione dei criteri del disciplinare, così la commissione ritrova ogni elemento dove se lo aspetta. Lo spazio di ogni sezione è proporzionato al peso del criterio e al limite di pagine: i criteri che valgono di più ricevono lo sviluppo che meritano.",
          "titolo": "Imposta l'indice sulla griglia"
        },
        {
          "testo": "Per ogni criterio chiedi la bozza in chat: OMNIA AI propone il testo partendo dai passaggi pertinenti di capitolato e disciplinare e dai dati della tua azienda (profilo, documenti aziendali, logo). Puoi chiedere modifiche quante volte vuoi: le rielaborazioni sulla stessa gara sono comprese nell'abbonamento.",
          "titolo": "Sviluppa un criterio alla volta"
        },
        {
          "testo": "Dove servono, la bozza contiene tabelle formattate, cronoprogrammi, organigrammi, schemi di processo e quadri di indicatori di prestazione (KPI): gli elementi che rendono una proposta leggibile e confrontabile con la griglia.",
          "titolo": "Inserisce tabelle, schemi e indicatori"
        },
        {
          "testo": "Quando i criteri sono pronti, OMNIA AI li riunisce in un unico documento Word con indice, stili, numerazione, intestazioni e piè di pagina con il tuo logo. Lo apri, lo completi con i dati che solo la tua azienda conosce e lo verifichi prima della consegna.",
          "titolo": "Compone il Word finale"
        }
      ],
      "titolo": "Come OMNIA AI costruisce la relazione tecnica di gara"
    },
    {
      "tipo": "celle",
      "celle": [
        {
          "testo": "Un file .docx con stili, indice e impaginazione già impostati: lo apri nel tuo editor, lo modifichi liberamente e non devi ricopiare testi né rifare la formattazione.",
          "titolo": "Una relazione tecnica in Word modificabile"
        },
        {
          "testo": "Sezioni e sottosezioni nell'ordine dei criteri, con lo spazio distribuito secondo i punteggi e il limite di pagine.",
          "titolo": "Una struttura aderente al disciplinare"
        },
        {
          "testo": "La generazione con intelligenza artificiale parte dal capitolato che hai caricato: riferimenti alle sedi, ai servizi e ai requisiti della gara, non frasi buone per qualunque appalto.",
          "titolo": "Contenuti generati con l'AI, ma specifici della gara"
        },
        {
          "testo": "La bozza lascia in evidenza ciò che solo l'impresa può dire: nomi, numeri, impegni. Il tuo lavoro si concentra lì, invece che sulla prima stesura e sull'impaginazione.",
          "titolo": "La firma dell'azienda, non dello strumento"
        }
      ],
      "titolo": "Cosa ottieni, concretamente: la relazione tecnica in Word"
    },
    {
      "tipo": "anteprima-relazione",
      "testo": "Anteprima illustrativa della struttura che OMNIA AI produce: intestazione con il tuo logo, titoli numerati sul criterio, testo, tabelle con intestazione colorata, piè di pagina. I contenuti dell'anteprima sono di esempio.",
      "titolo": "Com'è fatta una pagina della relazione"
    },
    {
      "tipo": "tabella",
      "intro": "Una divisione dei compiti chiara è la condizione per usare bene l'intelligenza artificiale in gara.",
      "righe": [
        [
          "Lettura dei documenti",
          "Estrae criteri, punteggi, scadenze e vincoli formali",
          "Controlla l'estrazione sull'originale"
        ],
        [
          "Struttura",
          "Propone l'indice sulla griglia di valutazione",
          "Approva o modifica l'indice"
        ],
        [
          "Stesura",
          "Scrive la bozza di ogni criterio dai documenti di gara e dai dati aziendali",
          "Inserisce dati, numeri e impegni reali dell'azienda"
        ],
        [
          "Elementi grafici",
          "Genera tabelle, cronoprogrammi, organigrammi, schemi e KPI",
          "Verifica che corrispondano all'organizzazione effettiva"
        ],
        [
          "Impaginazione",
          "Compone il Word con stili, indice, intestazioni e logo",
          "Controlla il rispetto dei limiti di pagine e formato"
        ],
        [
          "Responsabilità",
          "Nessuna: lo strumento non firma e non presenta l'offerta",
          "Firma e consegna l'offerta, che resta sotto la sua responsabilità"
        ]
      ],
      "titolo": "Cosa fa OMNIA AI e cosa resta a te",
      "intestazioni": [
        "Attività",
        "OMNIA AI",
        "Il tuo ufficio gare"
      ]
    },
    {
      "tipo": "invito",
      "testo": "Hai un disciplinare aperto? In demo ricostruiamo insieme la sua griglia e impostiamo l'indice della relazione.",
      "azione": "demo",
      "etichetta": "Porta il tuo disciplinare"
    },
    {
      "tipo": "riquadro",
      "titolo": "Limiti e condizioni",
      "variante": "limiti",
      "paragrafi": [
        "OMNIA AI produce una bozza avanzata, non un documento da consegnare senza controllo: i riferimenti al bando, gli impegni organizzativi e i dati dell'azienda vanno sempre verificati da chi firma. Nessuno strumento può garantire un punteggio o l'aggiudicazione.",
        "La specializzazione è verticale: le gare di soft e hard facility management (pulizie e sanificazione, facchinaggio, ausiliariato, portierato, vigilanza, manutenzioni). Su altri settori la relazione si genera comunque, ma senza lo stesso livello di dettaglio. I documenti caricati restano nello spazio riservato della tua azienda e non vengono usati per addestrare modelli: i dettagli sono nella pagina [Riservatezza](/riservatezza)."
      ]
    },
    {
      "tipo": "prosa",
      "titolo": "Guide e strumenti collegati all'offerta tecnica",
      "paragrafi": [
        "Se stai ancora impostando il lavoro e vuoi capire come si struttura un'offerta tecnica in una gara d'appalto, parti dalla [guida all'offerta tecnica nelle gare d'appalto](/guide/offerta-tecnica-gara-appalto): spiega i passaggi che questa pagina trasforma in un flusso di lavoro.",
        "L'offerta tecnica è una parte della preparazione della gara. La panoramica di tutte le funzioni è nella pagina del [software per le gare d'appalto](/software-gare-appalto); questa pagina è invece dedicata al software per l'offerta tecnica e alla relazione tecnica in Word."
      ]
    },
    {
      "tipo": "faq",
      "voci": [
        {
          "domanda": "OMNIA AI scrive l'offerta tecnica al posto mio?",
          "risposta": "Scrive la prima stesura, criterio per criterio, e la impagina in Word. Le scelte organizzative, i dati dell'azienda e la verifica finale restano tuoi: è una bozza avanzata da completare e controllare, non un documento da consegnare così com'è."
        },
        {
          "domanda": "Rispetta il limite di pagine e la formattazione richiesta dal disciplinare?",
          "risposta": "Ricava dai documenti il limite di pagine e le regole di formattazione e ne tiene conto nella struttura e nell'impaginazione. Il controllo finale sul documento consegnato resta comunque a te, perché anche le tue integrazioni incidono sulla lunghezza."
        },
        {
          "domanda": "Con un limite di pagine stretto, come viene distribuito lo spazio tra i criteri?",
          "risposta": "L'indice segue la griglia di valutazione e lo spazio di ogni sezione è proporzionato al peso del criterio e al limite di pagine indicato nei documenti di gara. In questo modo si evita di dedicare troppe pagine a temi che valgono pochi punti. Se il disciplinare conta caratteri o righe invece delle pagine, o prevede esclusioni dal conteggio, verifica sempre la regola sul testo originale."
        },
        {
          "domanda": "Usare l'intelligenza artificiale per l'offerta tecnica è lecito?",
          "risposta": "È un punto da verificare sulla singola gara: controlla nel bando e nel disciplinare se la stazione appaltante prevede indicazioni sull'uso di strumenti di intelligenza artificiale. In ogni caso OMNIA AI non firma e non presenta l'offerta: produce una bozza che l'impresa rivede, completa e consegna sotto la propria responsabilità."
        },
        {
          "domanda": "Posso chiedere modifiche dopo la prima bozza?",
          "risposta": "Sì. Le rielaborazioni sulla stessa gara sono comprese nell'abbonamento: puoi chiedere di approfondire un criterio, cambiare il tono, accorciare una sezione o aggiungere una tabella. La gara si consuma una sola volta, quando avvii l'analisi dei documenti."
        },
        {
          "domanda": "Che differenza c'è con un assistente AI generico?",
          "risposta": "Un assistente generico non conosce la griglia di valutazione della tua gara né il limite di pagine, e non impagina un documento di gara. OMNIA AI parte dai documenti che carichi e lavora sulla struttura che la commissione valuterà. Il confronto completo è nella pagina dedicata all'AI specialistica e generica."
        },
        {
          "domanda": "Se voglio un controllo umano prima della consegna?",
          "risposta": "Puoi richiedere dalla piattaforma la revisione dei consulenti di Omnia Consulting: è un servizio a pagamento, separato dall'abbonamento, con contatto entro 5 ore lavorative e consegna entro 48 ore dalla richiesta."
        },
        {
          "domanda": "Come viene organizzato l'indice della relazione tecnica?",
          "risposta": "L'indice segue l'ordine e la numerazione dei criteri del disciplinare. Lo spazio di ogni sezione è proporzionato al peso del criterio e al limite di pagine. Puoi approvarlo o modificarlo prima della stesura."
        }
      ],
      "titolo": "Domande frequenti sull'offerta tecnica con OMNIA AI"
    },
    {
      "tipo": "cta",
      "testo": "Nella demo partiamo da un bando che ti interessa e ti mostriamo il percorso dai documenti al Word finale. Se preferisci, puoi abbonarti subito dalla pagina dei piani.",
      "azioni": [
        "demo",
        "piani"
      ],
      "titolo": "Portaci una gara vera"
    }
  ],
  "occhiello": "Offerta tecnica",
  "sottotitolo": "OMNIA AI legge bando, disciplinare e capitolato, ricostruisce la griglia di valutazione e ti accompagna criterio per criterio fino a un Word modificabile, pronto per la tua revisione finale."
};
