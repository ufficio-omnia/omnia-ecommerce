import type { ContenutoPagina } from "../registro-tipi";

// /guide/offerta-tecnica-gara-appalto — guida pilastro del Knowledge Center (FASE 03, 30/11/2026).
// Regola della guida: distinguere sempre ciò che dispone il Codice dei contratti, ciò che decide il disciplinare della singola gara e ciò
// che è prassi professionale. Norme citate solo se verificate su fonte primaria (vedi FONTI in registro.ts). Nessuna promessa di
// punteggio o di aggiudicazione; esempi numerici dichiaratamente di fantasia.
export const contenuto: ContenutoPagina = {
  occhiello: "Guida",
  sottotitolo:
    "Un metodo completo per preparare la relazione tecnica di una gara di servizi: dalla lettura dei documenti ai controlli prima della consegna, distinguendo ciò che prescrive la legge, ciò che chiede il singolo disciplinare e ciò che suggerisce l'esperienza.",
  blocchi: [
    {
      tipo: "risposta",
      titolo: "In breve",
      testo:
        "Un'offerta tecnica si scrive partendo dalla griglia di valutazione del disciplinare: ogni criterio diventa un capitolo, con uno spazio proporzionato ai punti e contenuti verificabili ricavati dal capitolato e dall'organizzazione reale dell'impresa. Prima della consegna si controllano limiti formali, coerenza con l'offerta economica e riferimenti agli atti di gara.",
      natura: "professionale",
    },
    {
      tipo: "prosa",
      natura: "normativa",
      titolo: "A chi serve questa guida e come leggerla",
      ancora: "introduzione",
      paragrafi: [
        "L'offerta tecnica è il documento con cui un'impresa spiega alla commissione come eseguirà il servizio e perché la sua proposta vale più punti di quella dei concorrenti. Nelle gare aggiudicate con l'offerta economicamente più vantaggiosa è spesso la parte che pesa di più: chi la prepara deve tenere insieme lettura giuridica dei documenti, progettazione del servizio, scrittura e impaginazione, quasi sempre con poco tempo a disposizione.",
        "Questa guida segue l'ordine in cui il lavoro si svolge davvero. Per ogni passaggio separa tre piani che è facile confondere: le prescrizioni del Codice dei contratti pubblici (D.Lgs. 31 marzo 2023, n. 36), che valgono per tutte le gare; le regole del disciplinare della singola procedura, che cambiano da gara a gara e prevalgono su qualunque abitudine; i suggerimenti professionali, che nascono dall'esperienza di chi scrive offerte tecniche e vanno adattati al caso concreto.",
        "Il riferimento è alle gare di servizi, in particolare a quelle ad alta intensità di manodopera come pulizie, facility management, portierato, facchinaggio e ausiliariato, ma il metodo vale in generale. I testi hanno finalità informativa e non sostituiscono la lettura dei documenti di gara né una consulenza legale.",
      ],
    },
    {
      tipo: "indice",
      titolo: "Le sezioni della guida",
      voci: [
        { testo: "Tre piani da non confondere: Codice, disciplinare, prassi", ancora: "natura-delle-regole" },
        { testo: "1. Analisi della documentazione di gara", ancora: "analisi-documentazione" },
        { testo: "2. Comprensione dei criteri di valutazione", ancora: "criteri-di-valutazione" },
        { testo: "3. Organizzazione dell'indice", ancora: "indice-della-relazione" },
        { testo: "4. Progettazione del servizio", ancora: "progettazione-servizio" },
        { testo: "5. Redazione tecnica", ancora: "redazione-tecnica" },
        { testo: "6. Elementi migliorativi", ancora: "elementi-migliorativi" },
        { testo: "7. Indicatori di prestazione (KPI)", ancora: "kpi" },
        { testo: "8. Impaginazione e prescrizioni formali", ancora: "prescrizioni-formali" },
        { testo: "9. Controlli finali prima della consegna", ancora: "controlli-finali" },
        { testo: "10. Errori frequenti", ancora: "errori-frequenti" },
        { testo: "11. Uso consapevole dell'intelligenza artificiale", ancora: "intelligenza-artificiale" },
      ],
    },
    {
      tipo: "tabella",
      natura: "normativa",
      titolo: "Tre piani da non confondere",
      ancora: "natura-delle-regole",
      intro: "In tutta la guida ogni indicazione appartiene a uno di questi tre piani. Quando si contraddicono, per la singola gara fa fede il disciplinare, che a sua volta deve rispettare il Codice.",
      intestazioni: ["Natura", "Cosa comprende", "Esempio"],
      righe: [
        ["Codice dei contratti", "Regole generali valide per tutte le procedure", "Nei servizi ad alta intensità di manodopera l'aggiudicazione avviene con l'offerta economicamente più vantaggiosa (art. 108, comma 2)"],
        ["Disciplinare della gara", "Criteri, punteggi, limiti di pagine, formati, cause di esclusione e modalità di presentazione decisi dalla stazione appaltante", "«La relazione non deve superare 20 facciate formato A4»"],
        ["Prassi professionale", "Metodi e accorgimenti che aiutano a scrivere un'offerta chiara e valutabile", "Rispecchiare nell'indice la numerazione dei criteri"],
      ],
    },
    {
      tipo: "prosa",
      natura: "professionale",
      titolo: "1. Analisi della documentazione di gara",
      ancora: "analisi-documentazione",
      paragrafi: [
        "Prima di scrivere una riga bisogna sapere esattamente che cosa viene chiesto. I documenti da leggere sono tutti, non solo il disciplinare: il bando, il disciplinare con i suoi allegati, il capitolato speciale (o capitolato tecnico prestazionale), lo schema di contratto, i modelli predisposti dalla stazione appaltante, gli eventuali elaborati come planimetrie, elenchi delle sedi e delle superfici, elenco del personale da riassorbire.",
        "A questi si aggiungono i documenti che arrivano durante la procedura: i chiarimenti pubblicati dalla stazione appaltante, che spesso precisano criteri ambigui o correggono errori materiali, gli eventuali avvisi di rettifica e di proroga dei termini, i verbali o le attestazioni di sopralluogo quando previsto. Un chiarimento ignorato è una delle cause più frequenti di offerte impostate male.",
        "Il prodotto di questa fase è una matrice dei requisiti: una tabella che per ogni criterio e sotto-criterio riporta il punteggio massimo, il riferimento esatto nel disciplinare, i passaggi del capitolato collegati, i vincoli formali applicabili e le note operative. La matrice diventa la mappa di tutto il lavoro successivo e la base dei controlli finali.",
      ],
    },
    {
      tipo: "tabella",
      natura: "professionale",
      titolo: "Esempio di matrice dei requisiti",
      ancora: "matrice-requisiti",
      intro: "Struttura illustrativa con dati di fantasia: le colonne sono quelle che servono davvero, i valori cambiano a ogni gara.",
      intestazioni: ["Criterio", "Punti max", "Riferimento", "Collegamenti nel capitolato", "Vincoli e note"],
      righe: [
        ["A.1 Organizzazione del servizio", "15", "Disciplinare, griglia di valutazione", "Art. 4 (sedi e orari), allegato superfici", "Max 4 facciate; indicare turni e monte ore per sede"],
        ["A.2 Controllo della qualità", "12", "Disciplinare, griglia di valutazione", "Art. 9 (controlli e penali)", "Richiamare frequenze di controllo e gestione delle non conformità"],
        ["B.1 Certificazioni possedute", "6", "Disciplinare, criteri tabellari", "—", "Punteggio on/off: allegare copia secondo le modalità del disciplinare"],
        ["C.1 Proposte migliorative", "8", "Disciplinare, griglia di valutazione", "Art. 12 (servizi accessori)", "Senza oneri aggiuntivi per l'ente; verificare la coerenza con l'offerta economica"],
      ],
    },
    {
      tipo: "prosa",
      natura: "normativa",
      titolo: "2. Comprensione dei criteri di valutazione",
      ancora: "criteri-di-valutazione",
      paragrafi: [
        "Il Codice stabilisce quando si usa l'offerta economicamente più vantaggiosa e quali regole minime devono rispettare i criteri. L'art. 108, comma 2, lettera a), la impone in via esclusiva per i servizi sociali, per la ristorazione ospedaliera, assistenziale e scolastica e per i servizi ad alta intensità di manodopera; per questi ultimi il comma 3 esclude il criterio del minor prezzo e il comma 4 prevede che la stazione appaltante fissi un tetto al punteggio economico entro il limite del 30 per cento. La ripartizione effettiva dei punti la stabilisce il disciplinare della singola gara: per esempio, con 100 punti e il tetto economico fissato a 30, alla parte tecnica vanno almeno 70 punti.",
        "Il comma 7 dello stesso articolo chiede che il bando indichi i criteri di valutazione e la ponderazione di ciascuno, anche come forbice tra un minimo e un massimo, e ammette sub-criteri e sub-punteggi; se per ragioni oggettive la ponderazione non è possibile, il comma 8 chiede di indicare i criteri in ordine decrescente di importanza. Tutto il resto, cioè quali criteri, con quali pesi e con quali regole di calcolo, lo decide il disciplinare.",
        "Nella griglia convivono di solito due famiglie di criteri. I criteri discrezionali (o qualitativi) sono valutati dalla commissione con un giudizio, tradotto in un coefficiente secondo la scala prevista dal disciplinare: qui conta la qualità dell'argomentazione. I criteri tabellari o quantitativi assegnano il punteggio in modo automatico, per la presenza di un requisito (ad esempio una certificazione) o in proporzione a un valore offerto: qui conta dichiarare il dato esattamente nella forma richiesta e allegare le prove eventualmente previste.",
        "Due meccanismi frequenti non sono imposti dal Codice ma sono scelte del disciplinare: la soglia di sbarramento, cioè il punteggio tecnico minimo sotto il quale l'offerta non viene ammessa alla fase economica, e la riparametrazione, cioè il ricalcolo dei punteggi in modo che la migliore offerta ottenga il massimo previsto. Se il disciplinare li prevede, vanno letti con attenzione perché cambiano la strategia: una soglia di sbarramento rende pericoloso trascurare anche un solo criterio importante.",
      ],
    },
    {
      tipo: "tabella",
      natura: "normativa",
      titolo: "Criteri e meccanismi: chi li stabilisce",
      ancora: "criteri-chi-decide",
      intestazioni: ["Elemento", "Natura", "Cosa fare"],
      righe: [
        ["Uso dell'offerta economicamente più vantaggiosa nei servizi ad alta intensità di manodopera", "Codice dei contratti (art. 108, commi 2 e 3)", "Considerare l'offerta tecnica la parte decisiva della gara"],
        ["Tetto massimo al punteggio economico, fissato dalla stazione appaltante entro il limite del 30%, negli appalti ad alta intensità di manodopera", "Codice dei contratti (art. 108, comma 4)", "Verificare nel disciplinare la ripartizione esatta tra punti tecnici ed economici"],
        ["Criteri, pesi, sub-criteri", "Codice (art. 108, commi 7 e 8) e disciplinare", "Riportarli tutti nella matrice dei requisiti"],
        ["Scala dei giudizi e coefficienti dei criteri discrezionali", "Disciplinare della gara", "Capire che cosa distingue un giudizio «ottimo» da uno «buono» secondo la descrizione data"],
        ["Soglia di sbarramento", "Disciplinare della gara", "Non lasciare criteri trattati in modo sommario"],
        ["Riparametrazione", "Disciplinare della gara", "Leggere quando e a quale livello (criteri, totale tecnico) viene applicata"],
      ],
    },
    {
      tipo: "prosa",
      natura: "professionale",
      titolo: "3. Organizzazione dell'indice",
      ancora: "indice-della-relazione",
      paragrafi: [
        "L'indice è il primo strumento di valutazione che la commissione usa, anche se nessuno lo dice. Un commissario deve poter trovare in pochi secondi dove la relazione risponde a ciascun criterio: per questo, salvo indicazioni diverse del disciplinare, conviene che i capitoli rispecchino la griglia, con la stessa numerazione e, se possibile, la stessa denominazione dei criteri e dei sotto-criteri.",
        "Lo spazio di ogni sezione va proporzionato al peso del criterio e al limite di pagine complessivo: un criterio che vale quindici punti merita più argomentazione di uno che ne vale due. È utile fissare un budget di pagine per criterio prima di scrivere, invece di scoprire alla fine che il documento è troppo lungo e va tagliato in fretta.",
        "Quando un tema riguarda più criteri, ad esempio la formazione del personale che incide sia sull'organizzazione sia sulla qualità, è meglio trattarlo in profondità una sola volta e richiamarlo con un rinvio preciso negli altri punti, piuttosto che ripeterlo consumando pagine. Il rinvio deve indicare il paragrafo esatto, non un generico «come descritto sopra».",
      ],
    },
    {
      tipo: "prosa",
      natura: "normativa",
      titolo: "4. Progettazione del servizio",
      ancora: "progettazione-servizio",
      paragrafi: [
        "Un'offerta tecnica convincente descrive un servizio progettato, non un'azienda che si presenta. Il punto di partenza sono i dati del capitolato: sedi, superfici, orari di apertura, frequenze minime, prestazioni richieste, livelli di servizio. Su questi si costruiscono l'organizzazione, il dimensionamento del personale e la pianificazione delle attività.",
        "Le parti da sviluppare sono quasi sempre le stesse, con un peso che dipende dalla griglia: la struttura organizzativa con ruoli e responsabilità (referente del contratto, coordinatori, squadre operative); il personale, con monte ore, turni, qualifiche e modalità di sostituzione per assenze; le attrezzature, i prodotti e i mezzi; il cronoprogramma delle attività ordinarie e periodiche; i sistemi di comunicazione con l'ente e di gestione delle richieste.",
        "L'avvio del servizio e il subentro al gestore uscente meritano una sezione propria: tempi, sopralluoghi, passaggio delle consegne, gestione delle chiavi e degli accessi, continuità nei primi giorni. Nei servizi non intellettuali l'art. 57 del Codice rende obbligatorie le clausole sociali, che tra l'altro mirano alla stabilità occupazionale del personale impiegato: l'offerta deve descrivere come l'impresa applicherà la clausola sociale nei termini previsti dai documenti di gara e dal contratto collettivo applicabile, che il disciplinare indica ai sensi dell'art. 11.",
        "Lo stesso art. 57 impone che i documenti di gara contengano almeno le specifiche tecniche e le clausole contrattuali dei criteri ambientali minimi (CAM) del settore, quando esistono. Le specifiche obbligatorie vanno rispettate; i criteri premianti, se il disciplinare li valorizza, sono un'occasione di punteggio da dimostrare con dati e documenti, non con dichiarazioni generiche.",
      ],
    },
    {
      tipo: "prosa",
      natura: "normativa",
      titolo: "5. Redazione tecnica",
      ancora: "redazione-tecnica",
      paragrafi: [
        "La regola più utile è anche la più semplice: scrivere di questo appalto, non del settore. Frasi come «offriamo la massima qualità» o «il nostro personale è altamente qualificato» non danno alla commissione nulla da valutare. Al loro posto servono impegni verificabili: quante persone, in quali orari, con quale formazione, con quali strumenti di controllo, con quale tempo di intervento.",
        "Ogni affermazione dovrebbe rispondere alla domanda che il commissario si pone leggendo la descrizione del criterio. Se il criterio chiede le modalità di controllo della qualità, la risposta è un sistema di controllo descritto nei suoi elementi (chi controlla, quando, con quale campione, come registra, come corregge), non una dichiarazione di attenzione alla qualità.",
        "L'autoreferenzialità è un rischio concreto: pagine dedicate alla storia dell'azienda, ai clienti serviti o alle certificazioni possedute raramente rispondono a un criterio discrezionale, a meno che il disciplinare non lo chieda. Se le certificazioni danno punti tabellari, vanno dichiarate dove e come richiesto; nel resto della relazione contano solo se spiegano come cambiano l'esecuzione del servizio.",
        "Infine, la coerenza. Il monte ore e l'organico descritti nella relazione devono essere compatibili con l'offerta economica e con i costi della manodopera che l'impresa indica a pena di esclusione nell'offerta economica (art. 108, comma 9). Il Codice prevede che la stazione appaltante indichi i costi della manodopera e che questi, con quelli della sicurezza, siano scorporati dall'importo assoggettato al ribasso, ferma restando la possibilità per l'operatore di dimostrare che il ribasso complessivo deriva da una più efficiente organizzazione aziendale (art. 41, comma 14). Un'organizzazione molto ricca descritta nella parte tecnica e un'offerta economica che non la sostiene espongono alla verifica di anomalia dell'art. 110: in quella sede non sono ammesse giustificazioni sui trattamenti salariali minimi inderogabili (comma 4) e l'offerta è esclusa, tra l'altro, se il costo del personale risulta inferiore ai minimi salariali indicati nelle tabelle dell'art. 41, comma 13 (comma 5). Le tabelle, per il resto, sono il parametro con cui la stazione appaltante valuta la congruità del costo del lavoro.",
      ],
    },
    {
      tipo: "prosa",
      natura: "professionale",
      titolo: "6. Elementi migliorativi",
      ancora: "elementi-migliorativi",
      paragrafi: [
        "Le proposte migliorative sono ciò che l'impresa offre in più rispetto a quanto il capitolato richiede. Funzionano quando sono pertinenti all'oggetto dell'appalto, misurabili e realmente eseguibili: ore aggiuntive di presidio in periodi indicati, interventi periodici in più rispetto alle frequenze minime, strumenti di monitoraggio messi a disposizione dell'ente, formazione specifica su temi richiesti dal capitolato.",
        "Tre cautele valgono quasi sempre. La prima: le migliorie devono essere coerenti con il capitolato e non modificare l'oggetto del contratto; il disciplinare spesso precisa che cosa è ammesso. La seconda: devono essere sostenute dall'offerta economica, perché un impegno senza copertura dei costi è un problema in fase di verifica e, soprattutto, in fase di esecuzione. La terza: ciò che si offre in gara diventa obbligo contrattuale e viene controllato; promettere ciò che poi non si riesce a eseguire espone a contestazioni e penali.",
      ],
    },
    {
      tipo: "prosa",
      natura: "professionale",
      titolo: "7. Indicatori di prestazione (KPI)",
      ancora: "kpi",
      paragrafi: [
        "Molti capitolati chiedono, o premiano, un sistema di indicatori con cui misurare la qualità del servizio. Un indicatore utile ha sei elementi: che cosa misura, come si calcola, con quale frequenza, quale valore obiettivo o soglia minima, chi è responsabile della rilevazione e quale azione correttiva scatta se la soglia non è raggiunta. Un elenco di indicatori senza formula né soglia non dice alla commissione come verrà governato il servizio.",
        "Pochi indicatori ben costruiti valgono più di una lunga lista. Conviene sceglierli tra quelli collegati alle prestazioni del capitolato e alle penali previste, e verificare che l'impresa sia davvero in grado di rilevarli con gli strumenti che descrive.",
      ],
    },
    {
      tipo: "tabella",
      natura: "normativa",
      titolo: "Esempio di quadro KPI",
      ancora: "esempio-kpi",
      intro: "Esempio illustrativo per un servizio di pulizia, con valori di fantasia: soglie e frequenze vanno fissate sul capitolato della gara.",
      intestazioni: ["Indicatore", "Formula", "Frequenza", "Soglia", "Responsabile", "Azione correttiva"],
      righe: [
        ["Esito dei controlli di qualità", "Controlli conformi / controlli eseguiti × 100", "Mensile", "≥ 95%", "Responsabile qualità", "Ripasso entro 24 ore e verifica di efficacia"],
        ["Tempestività degli interventi richiesti", "Interventi chiusi nei tempi / interventi richiesti × 100", "Mensile", "≥ 90%", "Coordinatore del servizio", "Analisi delle cause e riorganizzazione dei turni"],
        ["Copertura delle assenze", "Ore di assenza sostituite / ore di assenza × 100", "Mensile", "100%", "Coordinatore del servizio", "Attivazione del personale di riserva"],
        ["Segnalazioni dell'ente", "Numero di segnalazioni scritte nel periodo", "Trimestrale", "In calo rispetto al periodo precedente", "Referente del contratto", "Incontro con l'ente e piano di miglioramento"],
      ],
      nota: "Per i servizi di pulizia la norma UNI EN 13549 descrive i requisiti dei sistemi di misurazione della qualità: se il capitolato la richiama, il sistema di controllo va impostato in coerenza con essa.",
    },
    {
      tipo: "prosa",
      natura: "professionale",
      titolo: "8. Impaginazione e prescrizioni formali",
      ancora: "prescrizioni-formali",
      paragrafi: [
        "Le regole formali dell'offerta tecnica le stabilisce il disciplinare, e vanno lette come regole di ammissibilità o di valutazione, non come suggerimenti di stile. Le più frequenti riguardano il numero massimo di pagine o di facciate, il formato della pagina, il tipo e la dimensione del carattere, l'interlinea, i margini, il numero di caratteri per pagina, gli elementi che rientrano o non rientrano nel conteggio (copertina, indice, allegati, tabelle), il formato del file e le modalità di firma digitale.",
        "Che cosa succede se si supera il limite lo decide il disciplinare: in alcune gare le pagine eccedenti non vengono lette, in altre l'offerta subisce conseguenze più gravi. Per lo stesso motivo copertina, indice e allegati sono esclusi dal conteggio solo se il disciplinare lo dice espressamente; in mancanza di un'indicazione chiara conviene fare una richiesta di chiarimento nei termini previsti, invece di interpretare a proprio favore.",
        "Anche l'impaginazione incide sulla valutazione, in modo indiretto: titoli che riprendono i criteri, paragrafi brevi, tabelle leggibili, schemi e organigrammi che riassumono ciò che il testo spiega aiutano il commissario a trovare gli elementi da premiare. Il nome del file, l'ordine dei documenti nella busta tecnica e il rispetto delle modalità di caricamento sulla piattaforma telematica vanno verificati con lo stesso rigore.",
      ],
    },
    {
      tipo: "elenco",
      natura: "professionale",
      titolo: "9. Controlli finali prima della consegna",
      ancora: "controlli-finali",
      intro: "Una lista da ripassare con calma, possibilmente da una persona diversa da chi ha scritto la relazione.",
      voci: [
        "Ogni criterio e sotto-criterio della matrice ha una risposta, nel punto dell'indice in cui la commissione la cerca.",
        "I chiarimenti pubblicati dalla stazione appaltante sono stati recepiti, comprese le eventuali rettifiche ai criteri.",
        "Numero di pagine, formato, carattere, interlinea e margini rispettano il disciplinare; il conteggio è stato fatto sul file definitivo.",
        "Nella relazione tecnica non compaiono elementi dell'offerta economica, se il disciplinare lo vieta.",
        "Monte ore, organico e migliorie sono coerenti con l'offerta economica e con i costi della manodopera dichiarati.",
        "I dati aziendali (sedi operative, certificazioni, numeri del personale, mezzi) sono corretti e documentabili.",
        "Nomi di sedi, servizi e riferimenti al capitolato corrispondono a quelli di questa gara, senza residui di offerte precedenti.",
        "Tabelle, schemi e organigrammi sono leggibili anche stampati o visualizzati in formato ridotto.",
        "Il file è nel formato richiesto, firmato digitalmente se previsto, con il nome e nella sezione della piattaforma indicati.",
        "Le eventuali dichiarazioni richieste dal disciplinare (ad esempio sull'uso di sistemi di intelligenza artificiale) sono state rese.",
      ],
    },
    {
      tipo: "celle",
      natura: "professionale",
      titolo: "10. Errori frequenti",
      ancora: "errori-frequenti",
      intro: "Gli errori che più spesso costano punti, osservati nella pratica di chi scrive e revisiona offerte tecniche.",
      celle: [
        { titolo: "Scrivere fuori griglia", testo: "Sezioni lunghe su temi che valgono pochi punti e criteri pesanti trattati in poche righe: lo spazio va distribuito secondo i pesi." },
        { titolo: "Testi riutilizzati", testo: "Paragrafi presi da offerte precedenti con nomi di sedi, enti o servizi sbagliati: il segnale più evidente di un'offerta non pensata per quella gara." },
        { titolo: "Dichiarazioni generiche", testo: "Qualità, professionalità e attenzione dichiarate ma non descritte: la commissione premia ciò che può verificare." },
        { titolo: "Ignorare i chiarimenti", testo: "Risposte che seguono il testo originario del disciplinare quando un chiarimento lo ha precisato o corretto." },
        { titolo: "Superare i limiti formali", testo: "Pagine oltre il limite, carattere più piccolo del consentito, allegati usati per aggirare il conteggio senza che il disciplinare lo permetta." },
        { titolo: "Promesse senza copertura", testo: "Migliorie e organici non sostenuti dall'offerta economica: un rischio in sede di verifica dell'anomalia e soprattutto durante l'esecuzione." },
      ],
    },
    {
      tipo: "prosa",
      natura: "normativa",
      titolo: "11. Uso consapevole dell'intelligenza artificiale",
      ancora: "intelligenza-artificiale",
      paragrafi: [
        "Gli strumenti di intelligenza artificiale possono ridurre molto il tempo di lettura dei documenti e di prima stesura. Il loro uso in gara però richiede alcune attenzioni, sia per la qualità del risultato sia per gli aspetti formali.",
        "Sul piano formale, il Bando tipo n. 1/2023 dell'ANAC (procedure aperte di servizi e forniture sopra soglia con offerta economicamente più vantaggiosa), aggiornato con la delibera n. 148/2026, prevede che nella domanda di partecipazione il concorrente dichiari se si è avvalso di sistemi di intelligenza artificiale per elaborare l'offerta tecnica e se intende usarli nell'esecuzione, nel rispetto del Regolamento (UE) 2024/1689 e della legge 23 settembre 2025, n. 132. È una dichiarazione, non un divieto né un criterio di punteggio.",
        "I bandi tipo sono modelli a cui le stazioni appaltanti si conformano, potendo derogare solo con una motivazione nella delibera a contrarre (art. 83, comma 3, del Codice). Per il concorrente fa fede il disciplinare della singola gara: è lì che va verificato se la dichiarazione è richiesta e in quale forma.",
        "Sul piano della qualità, un'intelligenza artificiale generica non conosce la griglia di valutazione, il limite di pagine né il capitolato della gara se non glieli si fornisce, e può produrre testi plausibili ma generici o riferimenti inesatti. Per questo ogni contenuto generato va verificato sui documenti originali, completato con i dati reali dell'azienda e riletto da chi conosce il servizio. La responsabilità dell'offerta resta interamente di chi la firma.",
        "Infine la riservatezza: i documenti di gara e le informazioni aziendali caricati in uno strumento di intelligenza artificiale devono restare protetti. Prima di usarne uno conviene sapere dove vengono conservati i dati, chi può accedervi e se vengono usati per addestrare modelli. Il confronto tra strumenti generici e specialistici è approfondito nella pagina [AI specialistica o AI generica](/ai-specialistica-vs-ai-generica).",
      ],
    },
    {
      tipo: "riquadro",
      natura: "funzionalita",
      titolo: "Dove si inserisce OMNIA AI",
      variante: "nota",
      paragrafi: [
        "OMNIA AI è il software di Omnia Consulting che applica questo metodo alle gare di facility management: legge i documenti e ricostruisce la griglia di valutazione con i riferimenti all'originale ([analisi dei documenti di gara](/analisi-documenti-gara)), imposta l'indice sui criteri e accompagna la stesura criterio per criterio fino a un Word impaginato ([offerta tecnica](/offerta-tecnica)). Le verifiche descritte in questa guida restano necessarie: lo strumento abbrevia il lavoro, non sostituisce il controllo di chi firma.",
      ],
    },
    {
      tipo: "faq",
      natura: "normativa",
      titolo: "Domande frequenti sull'offerta tecnica",
      voci: [
        {
          domanda: "Quanto deve essere lunga un'offerta tecnica?",
          risposta:
            "Quanto consente il disciplinare: il limite di pagine o di caratteri, quando c'è, è vincolante. Dentro quel limite lo spazio va distribuito secondo il peso dei criteri. Se il disciplinare non fissa limiti, conviene comunque restare sintetici: la commissione valuta la qualità delle risposte, non la quantità.",
        },
        {
          domanda: "Copertina, indice e allegati rientrano nel limite di pagine?",
          risposta:
            "Dipende dal disciplinare. Sono esclusi dal conteggio solo se il disciplinare lo prevede espressamente; in caso di dubbio è opportuno chiedere un chiarimento alla stazione appaltante entro i termini indicati, invece di interpretare il silenzio a proprio favore.",
        },
        {
          domanda: "Che differenza c'è tra criteri discrezionali e tabellari?",
          risposta:
            "Nei criteri discrezionali la commissione esprime un giudizio sulla qualità della proposta, tradotto in un coefficiente secondo la scala del disciplinare. Nei criteri tabellari il punteggio è attribuito in modo automatico, per la presenza di un requisito o in base a un valore offerto: lì conta dichiarare il dato nella forma richiesta e con le prove previste.",
        },
        {
          domanda: "La soglia di sbarramento e la riparametrazione sono obbligatorie?",
          risposta:
            "No, non sono imposte dal Codice dei contratti: sono meccanismi che la stazione appaltante può prevedere nel disciplinare. Se ci sono, vanno lette con attenzione, perché una soglia di sbarramento può escludere dalla fase economica un'offerta che trascura anche un solo criterio rilevante.",
        },
        {
          domanda: "Posso inserire prezzi o costi nella relazione tecnica?",
          risposta:
            "Di regola i disciplinari vietano di inserire nell'offerta tecnica elementi che permettano di ricostruire l'offerta economica, pena conseguenze anche gravi. Bisogna verificare la regola della singola gara e, nel dubbio, descrivere l'organizzazione senza indicazioni economiche.",
        },
        {
          domanda: "Le proposte migliorative diventano obblighi contrattuali?",
          risposta:
            "Sì: ciò che si offre in gara entra nel contratto e viene controllato in esecuzione. Per questo le migliorie devono essere pertinenti, misurabili, sostenute dall'offerta economica e realmente eseguibili.",
        },
        {
          domanda: "Devo dichiarare di aver usato l'intelligenza artificiale per scrivere l'offerta?",
          risposta:
            "Nelle gare il cui disciplinare segue il Bando tipo ANAC n. 1/2023 aggiornato nel 2026, nella domanda di partecipazione il concorrente dichiara se ha usato sistemi di intelligenza artificiale per l'offerta tecnica e se li userà nell'esecuzione (disciplinare tipo, par. 15.1). Lo schema non associa alla dichiarazione un punteggio; per il resto vale il disciplinare della tua gara.",
        },
        {
          domanda: "Chi dovrebbe rileggere l'offerta prima della consegna?",
          risposta:
            "Possibilmente una persona diversa da chi l'ha scritta, che controlli la corrispondenza con la griglia, i limiti formali, la coerenza con l'offerta economica e l'assenza di riferimenti sbagliati. Per le gare più importanti si può ricorrere a una [revisione professionale](/revisione-offerta-tecnica).",
        },
      ],
    },
    {
      tipo: "collegamenti",
      titolo: "Le guide di approfondimento",
      voci: [
        { rif: "guida-esempio-offerta-tecnica", testo: "Esempio commentato di offerta tecnica" },
        { rif: "guida-criteri-valutazione", testo: "Criteri di valutazione e punteggi" },
        { rif: "guida-oepv", testo: "Offerta economicamente più vantaggiosa" },
        { rif: "guida-riparametrazione", testo: "Riparametrazione dei punteggi" },
        { rif: "guida-disciplinare", testo: "Il disciplinare di gara" },
        { rif: "guida-capitolato", testo: "Il capitolato speciale d'appalto" },
        { rif: "guida-clausola-sociale", testo: "Clausola sociale e cambio d'appalto" },
        { rif: "guida-cam-pulizie", testo: "CAM nelle gare di pulizie" },
        { rif: "guida-ufficio-gare", testo: "L'ufficio gare" },
      ],
    },
    {
      tipo: "cta",
      natura: "commerciale",
      titolo: "Vuoi vedere il metodo applicato a una tua gara?",
      testo: "Nella demo partiamo da un bando che ti interessa e ti mostriamo come OMNIA AI legge i documenti, ricostruisce i criteri e imposta la relazione.",
      azioni: ["demo"],
    },
  ],
};
