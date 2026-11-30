import type { ContenutoPagina } from "../registro-tipi";

// /ai-specialistica-vs-ai-generica — confronto per categorie, senza nominare prodotti o concorrenti (nessun parere legale sui confronti
// nominativi). La parte normativa sull'AI cita solo fonti verificate (Bando tipo ANAC 1/2023 agg. 2026, L. 132/2025, Reg. UE 2024/1689).
export const contenuto: ContenutoPagina = {
  occhiello: "AI e offerte tecniche",
  sottotitolo:
    "Un assistente generico scrive testi plausibili su qualunque argomento. Un'offerta tecnica, però, è valutata su una griglia precisa, con limiti formali e responsabilità di chi firma. Ecco cosa cambia davvero.",
  blocchi: [
    {
      tipo: "prosa",
      titolo: "La domanda giusta non è «quale AI», ma «per quale lavoro»",
      paragrafi: [
        "Gli assistenti di intelligenza artificiale generici sono strumenti potenti per riassumere, riformulare, impostare un ragionamento. Molti uffici gare li usano già per qualche passaggio. Il limite emerge quando si chiede loro di produrre un'offerta tecnica completa. Anche caricando i PDF di bando e capitolato, un assistente generico non ricostruisce in modo controllato griglia, pesi e limiti di pagine, non indica sistematicamente da quale articolo viene ogni dato, non impagina un documento di gara e non sa quali dati dell'azienda sono veri: tutto questo resta da fare, e da verificare, a mano.",
        "Un'AI specialistica parte dal problema opposto: dai documenti della singola gara e dal modo in cui una commissione legge e confronta le offerte. Il modello linguistico è lo stesso tipo di tecnologia; cambiano il metodo, i dati di partenza e i controlli.",
      ],
    },
    {
      tipo: "tabella",
      titolo: "Il confronto, voce per voce",
      intro: "Confronto per categorie di strumenti, non tra prodotti specifici.",
      intestazioni: ["Aspetto", "Assistente AI generico", "AI specialistica per le gare (OMNIA AI)"],
      righe: [
        ["Punto di partenza", "La richiesta che scrivi e i file che alleghi di volta in volta", "Bando, disciplinare, capitolato e allegati caricati nella gara, letti tutti insieme"],
        ["Griglia di valutazione", "Da chiedere e controllare a mano, criterio per criterio", "Ricavata dai documenti, con criteri, sotto-criteri e punteggi da verificare in una schermata"],
        ["Limite di pagine e formato", "Da tenere sotto controllo a mano", "Ricavato dal disciplinare e considerato nella struttura e nell'impaginazione"],
        ["Riferimenti alle fonti", "Dipendono da come formuli la richiesta", "Ogni dato estratto e ogni risposta indicano il documento di provenienza"],
        ["Documento finale", "Testo da copiare, ricomporre e formattare", "Word con indice, stili, numerazione, tabelle e logo"],
        ["Riservatezza", "Dipende dalle condizioni del servizio e del piano usato", "Spazio riservato per gara, documenti non usati per addestrare modelli"],
      ],
    },
    {
      tipo: "celle",
      titolo: "Dove un'AI generica resta utile",
      intro: "Non tutto richiede uno strumento specialistico: riconoscerlo è parte di un uso consapevole.",
      celle: [
        { titolo: "Riformulare un paragrafo", testo: "Rendere più chiaro un testo già scritto, ridurne la lunghezza, uniformare il tono." },
        { titolo: "Fare ordine nelle idee", testo: "Impostare una scaletta, elencare rischi o domande da porre all'interno dell'azienda." },
        { titolo: "Studiare un tema", testo: "Avere una prima spiegazione di un concetto, da verificare poi su fonti ufficiali." },
        { titolo: "Correggere la forma", testo: "Refusi, ripetizioni, punteggiatura: controlli rapidi a fine lavoro." },
      ],
    },
    {
      tipo: "prosa",
      titolo: "Dichiarare l'uso dell'intelligenza artificiale",
      ancora: "dichiarazione-ai",
      paragrafi: [
        "Il quadro sta cambiando. Con l'aggiornamento del Bando tipo n. 1/2023 dell'ANAC (delibera n. 148/2026), il modello di disciplinare per le procedure aperte di servizi e forniture sopra soglia con offerta economicamente più vantaggiosa chiede al concorrente di dichiarare, nella domanda di partecipazione, se ha usato sistemi di intelligenza artificiale per elaborare l'offerta tecnica e se intende usarli nell'esecuzione, nel rispetto del Regolamento (UE) 2024/1689 e della legge 23 settembre 2025, n. 132.",
        "È una dichiarazione, non un divieto né un criterio di punteggio. I bandi tipo sono modelli che le stazioni appaltanti seguono salvo deroghe motivate: se e come la dichiarazione sia richiesta lo stabilisce il disciplinare della singola gara, che va letto ogni volta. Il tema è approfondito nella [guida all'offerta tecnica](/guide/offerta-tecnica-gara-appalto).",
      ],
    },
    {
      tipo: "riquadro",
      titolo: "Qualunque strumento usi",
      variante: "nota",
      paragrafi: [
        "Nessuna intelligenza artificiale, generica o specialistica, sostituisce la responsabilità di chi firma l'offerta. I contenuti vanno verificati sui documenti di gara, gli impegni devono corrispondere a ciò che l'azienda è in grado di eseguire, i dati riservati vanno caricati solo su servizi di cui si conoscono le regole di trattamento.",
      ],
    },
    {
      tipo: "faq",
      titolo: "Domande frequenti",
      voci: [
        { domanda: "Posso usare un assistente generico per scrivere l'offerta tecnica?", risposta: "Puoi usarlo per singoli passaggi, ma dovrai ricostruire a mano griglia, limiti e struttura, verificare ogni contenuto sui documenti e impaginare tutto. Il rischio principale è un testo plausibile ma fuori griglia o generico." },
        { domanda: "OMNIA AI usa un modello diverso?", risposta: "Usa modelli linguistici di fornitori terzi tramite interfaccia applicativa, alle condizioni descritte nella pagina Riservatezza: i contenuti trasmessi non vengono usati per addestrarli. La differenza è il metodo: i documenti della gara come base, la griglia di valutazione come struttura, il Word come risultato, le fonti indicate per ogni dato." },
        { domanda: "Devo dichiarare in gara di aver usato l'AI?", risposta: "Nelle gare il cui disciplinare segue il Bando tipo ANAC n. 1/2023 aggiornato nel 2026, la domanda di partecipazione chiede di dichiarare se hai usato sistemi di intelligenza artificiale per l'offerta tecnica e se li userai nell'esecuzione. Verifica sempre cosa prevede il disciplinare della gara a cui partecipi." },
        { domanda: "I documenti di gara caricati restano riservati?", risposta: "Con OMNIA AI sì: ogni gara è nello spazio riservato della tua azienda e i documenti non vengono usati per addestrare modelli. Con altri servizi dipende dalle loro condizioni." },
      ],
    },
    {
      tipo: "cta",
      titolo: "Confronta tu stesso",
      testo: "Portaci un bando: in demo ti mostriamo cosa produce OMNIA AI a partire dai documenti, e puoi confrontarlo con il tuo metodo attuale.",
      azioni: ["demo", "piani"],
    },
  ],
};
