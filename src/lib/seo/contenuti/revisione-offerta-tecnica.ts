import type { ContenutoPagina } from "../registro-tipi";

// /revisione-offerta-tecnica — servizio a pagamento già in vendita (/piani: contatto entro 5 ore lavorative, consegna entro 48 ore,
// gare che scadono tra almeno 48 ore, condizioni dedicate con Enterprise). Nessun nome di consulente: l'azienda non li ha ancora indicati.
export const contenuto: ContenutoPagina = {
  occhiello: "Revisione umana",
  sottotitolo:
    "L'AI scrive, un consulente esperto rifinisce. Dalla piattaforma chiedi con un clic la revisione della relazione preparata con OMNIA AI: i consulenti di Omnia Consulting ti contattano e ti restituiscono il documento rivisto.",
  blocchi: [
    {
      tipo: "prosa",
      titolo: "Quando conviene un secondo sguardo",
      paragrafi: [
        "Ci sono gare in cui la posta in gioco è alta: un appalto pluriennale, un cliente strategico, un servizio nuovo per l'azienda. In questi casi una lettura esterna, da parte di chi prepara offerte tecniche per mestiere, aiuta a vedere ciò che a fine lavoro sfugge: un criterio trattato in modo generico, un impegno non coerente con l'organizzazione dichiarata, una sezione che supera lo spazio che il suo peso giustifica.",
        "La revisione umana è pensata per questo. Non è una rielaborazione automatica: è il lavoro di un consulente sulla tua relazione.",
      ],
    },
    {
      tipo: "celle",
      titolo: "Come funziona il servizio",
      celle: [
        { titolo: "Contatto personale entro 5 ore lavorative", testo: "Dopo la richiesta dalla piattaforma, un consulente ti contatta per capire la gara e le tue priorità." },
        { titolo: "Consegna entro 48 ore", testo: "La relazione rivista ti arriva entro 48 ore dalla richiesta." },
        { titolo: "Rifinita nella forma", testo: "Il documento rivisto torna con intestazione, piè di pagina e copertina grafica personalizzata, come indicato nella pagina dei piani; la verifica finale prima della firma resta tua." },
        { titolo: "Con il margine giusto", testo: "Il servizio è disponibile per tutti gli abbonati sulle gare che scadono tra almeno 48 ore: conviene chiederlo appena la bozza è completa, non a ridosso della scadenza." },
      ],
    },
    {
      tipo: "tabella",
      titolo: "Rielaborazioni e revisione umana: la differenza",
      intestazioni: ["", "Rielaborazioni con OMNIA AI", "Revisione umana"],
      righe: [
        ["Chi interviene", "OMNIA AI, su tua richiesta in chat", "Un consulente di Omnia Consulting"],
        ["Costo", "Comprese nell'abbonamento, sulla stessa gara", "Servizio a pagamento, separato dall'abbonamento"],
        ["Tempi", "Immediati", "Contatto entro 5 ore lavorative, consegna entro 48 ore"],
        ["Quando usarle", "Durante la stesura, per ogni modifica", "Prima della consegna, sulle gare più importanti"],
      ],
      nota: "Con il piano Enterprise la revisione umana ha condizioni dedicate. Prezzi e condizioni sono nella pagina dei piani.",
    },
    {
      tipo: "riquadro",
      titolo: "Cosa la revisione non fa",
      variante: "limiti",
      paragrafi: [
        "La revisione migliora la qualità del documento ma non garantisce un punteggio né l'aggiudicazione, che dipendono dalla valutazione della commissione e dalle offerte concorrenti. La responsabilità dei contenuti e della presentazione dell'offerta resta all'operatore economico che la firma. L'accesso dei consulenti ai documenti della gara avviene solo perché lo richiedi tu, nei limiti indicati nella pagina [Riservatezza](/riservatezza).",
      ],
    },
    {
      tipo: "faq",
      titolo: "Domande frequenti sulla revisione",
      voci: [
        { domanda: "Posso affidarvi tutta la redazione dell'offerta?", risposta: "Sì: oltre alla revisione puoi affidare a Omnia Consulting la redazione completa dell'offerta. Contattaci per valutarla insieme." },
        { domanda: "La revisione è compresa nell'abbonamento?", risposta: "No, è un servizio a pagamento separato. Con il piano Enterprise ha condizioni dedicate." },
        { domanda: "Posso chiederla su qualunque gara?", risposta: "Sulle gare che scadono tra almeno 48 ore, perché il consulente abbia il tempo di lavorarci." },
        { domanda: "I consulenti vedono i miei documenti?", risposta: "Solo quelli della gara per cui chiedi la revisione, perché servono al lavoro. Ogni accesso è registrato, come spiegato nella pagina Riservatezza." },
      ],
    },
    {
      tipo: "cta",
      titolo: "Prepara la relazione, poi falla rivedere",
      testo: "La revisione si richiede dalla piattaforma, sulle gare del tuo abbonamento. Scopri piani e condizioni, o chiedi una demo per vedere il flusso completo.",
      azioni: ["piani", "demo"],
    },
  ],
};
