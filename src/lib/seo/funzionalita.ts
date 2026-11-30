// Catalogo delle funzionalità e dei settori che le pagine pubbliche possono descrivere, con lo stato di verifica (FASE 03, 30/11/2026).
// Modulo puro. La presenza nel codice NON basta: «verificata» significa che la funzione è già descritta come disponibile e acquistabile
// nelle pagine pubbliche in produzione (/piani, home) ed è attiva nel codice, controllato il 30/11/2026. Ciò che dipende da interruttori
// o abilitazioni nel database (che qui non si leggono) resta «da_verificare» finché l'azienda non lo conferma.
//
// Regola applicata dai controlli: una pagina può essere «pubblicata» solo se TUTTE le sue funzionalità sono «verificata».

export type StatoVerifica = "verificata" | "da_verificare" | "non_disponibile";

export type Funzionalita = {
  id: string;
  nome: string;
  /** Disponibilità tecnica: c'è nel codice ed è raggiungibile. */
  tecnica: "presente" | "in_sviluppo" | "assente";
  /** Disponibilità commerciale effettiva per i clienti. */
  commerciale: StatoVerifica;
  evidenza: string;
};

export const FUNZIONALITA: Funzionalita[] = [
  {
    id: "offerta-tecnica-word",
    nome: "Offerta tecnica (relazione tecnica) in Word",
    tecnica: "presente",
    commerciale: "verificata",
    evidenza: "Cuore del prodotto; in tutti e tre i piani su /piani («Relazione tecnica in Word: Sì»).",
  },
  {
    id: "analisi-documenti",
    nome: "Analisi dei documenti di gara (criteri, punteggi, scadenze, vincoli di formattazione, assistente con i riferimenti)",
    tecnica: "presente",
    commerciale: "verificata",
    evidenza: "/piani («Estrazione automatica dei criteri: Sì») e /come-funziona.",
  },
  {
    id: "rielaborazioni",
    nome: "Rielaborazioni sulla stessa gara",
    tecnica: "presente",
    commerciale: "verificata",
    evidenza: "/piani («Rielaborazioni sulla stessa gara: Comprese»).",
  },
  {
    id: "tabelle-schemi",
    nome: "Tabelle, cronoprogrammi, organigrammi, schemi e KPI nel documento",
    tecnica: "presente",
    commerciale: "verificata",
    evidenza: "Home, sezione «Compreso nell'abbonamento».",
  },
  {
    id: "revisione-umana",
    nome: "Revisione umana dei consulenti",
    tecnica: "presente",
    commerciale: "verificata",
    evidenza: "/piani: servizio a pagamento, contatto entro 5 ore lavorative, consegna entro 48 ore, gare che scadono tra almeno 48 ore.",
  },
  {
    id: "ufficio-gare",
    nome: "Ufficio Gare (fino a 3 utenti secondari per titolare)",
    tecnica: "presente",
    commerciale: "verificata",
    evidenza: "In produzione dal 26/11/2026; oggi citato pubblicamente solo in /ricerca-gare.",
  },
  {
    id: "piano-lavoro-excel",
    nome: "Piano di lavoro Excel per le gare di pulizia",
    tecnica: "presente",
    commerciale: "da_verificare",
    evidenza:
      "/piani lo mostra (75 € per gara con Starter, compreso con Professional ed Enterprise nelle gare del piano), ma la vendita dipende da un interruttore nel database non letto qui: da confermare.",
  },
  {
    id: "copertina",
    nome: "Copertina grafica della relazione",
    tecnica: "presente",
    commerciale: "da_verificare",
    evidenza: "/piani la mostra; vendita legata a un interruttore nel database e mai provata con un pagamento reale: da confermare.",
  },
  {
    id: "ricerca-gare",
    nome: "Ricerca gare (bandi e avvisi, «Per te», avvisi email)",
    tecnica: "presente",
    commerciale: "da_verificare",
    evidenza:
      "/piani dice «Compresa» in tutti i piani, ma il codice la mostra solo ai clienti abilitati uno per uno dalla console (interruttore generale + abilitazione del cliente): stato reale da confermare in console.",
  },
  {
    id: "omnia-food-menu",
    nome: "OMNIA FOOD MENU (servizi specialistici per la ristorazione collettiva)",
    tecnica: "in_sviluppo",
    commerciale: "non_disponibile",
    evidenza: "Indicato come «sta arrivando» su /piani; nessun acquisto possibile.",
  },
  {
    id: "motore-premium",
    nome: "Motore Premium/Titanium",
    tecnica: "in_sviluppo",
    commerciale: "non_disponibile",
    evidenza: "Solo commit locali; non rilasciato. Non va citato nelle pagine pubbliche.",
  },
  {
    id: "accesso-api",
    nome: "Accesso API (Enterprise)",
    tecnica: "assente",
    commerciale: "non_disponibile",
    evidenza: "/piani: «In programma, non ancora disponibile».",
  },
];

export type Settore = {
  id: string;
  nome: string;
  relazioneTecnica: StatoVerifica;
  serviziAggiuntivi: StatoVerifica;
  ricercaGare: StatoVerifica;
  evidenza: string;
};

// Settori: la relazione tecnica si genera per qualunque gara (lo dice /piani), ma la SPECIALIZZAZIONE dichiarata pubblicamente è quella
// della FAQ della home e della pagina «Chi c'è dietro». Un settore non dichiarato non è escluso per sempre: resta pianificato.
export const SETTORI: Settore[] = [
  { id: "pulizie-sanificazione", nome: "Pulizie e sanificazione", relazioneTecnica: "verificata", serviziAggiuntivi: "da_verificare", ricercaGare: "da_verificare", evidenza: "FAQ home; piano di lavoro Excel dedicato (vendita da confermare)." },
  { id: "facility-management", nome: "Facility management e multiservizi", relazioneTecnica: "verificata", serviziAggiuntivi: "non_disponibile", ricercaGare: "da_verificare", evidenza: "FAQ home («soft e hard facility management», manutenzioni)." },
  { id: "portierato-vigilanza", nome: "Portierato e vigilanza", relazioneTecnica: "verificata", serviziAggiuntivi: "non_disponibile", ricercaGare: "da_verificare", evidenza: "FAQ home («portierato», «sorveglianza armata e non armata»); su /piani servizi aggiuntivi «stiamo lavorando»." },
  { id: "facchinaggio", nome: "Facchinaggio e movimentazione", relazioneTecnica: "verificata", serviziAggiuntivi: "non_disponibile", ricercaGare: "da_verificare", evidenza: "FAQ home («facchinaggio»)." },
  { id: "ausiliariato", nome: "Ausiliariato", relazioneTecnica: "verificata", serviziAggiuntivi: "non_disponibile", ricercaGare: "da_verificare", evidenza: "FAQ home («ausiliariato»)." },
  { id: "ristorazione-collettiva", nome: "Ristorazione collettiva", relazioneTecnica: "da_verificare", serviziAggiuntivi: "non_disponibile", ricercaGare: "da_verificare", evidenza: "Nella hero ma non nella FAQ della specializzazione; OMNIA FOOD MENU «sta arrivando»." },
  { id: "concessioni-bar", nome: "Concessioni bar e punti ristoro", relazioneTecnica: "da_verificare", serviziAggiuntivi: "non_disponibile", ricercaGare: "da_verificare", evidenza: "Solo sottocategoria della ricerca gare." },
  { id: "trasporto-pubblico-locale", nome: "Trasporto pubblico locale", relazioneTecnica: "non_disponibile", serviziAggiuntivi: "non_disponibile", ricercaGare: "non_disponibile", evidenza: "Non tra i settori della ricerca gare né della FAQ; su /piani «Trasporti e logistica — stiamo lavorando»." },
];

export function funzionalita(id: string): Funzionalita | undefined {
  return FUNZIONALITA.find((f) => f.id === id);
}
