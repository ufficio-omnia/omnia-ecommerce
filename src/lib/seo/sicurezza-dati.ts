// «Sicurezza e dati» in breve per le pagine commerciali (FASE 03 BIS). SOLO fatti già pubblicati nella pagina Riservatezza
// (src/lib/omnia-ai-riservatezza.ts, in vigore su /riservatezza): la verifica del registro controlla che ogni punto vi corrisponda.
// Nessuna certificazione, nessun fornitore nominato, nessuna promessa in più.
export const SICUREZZA_DATI: { titolo: string; testo: string }[] = [
  { titolo: "Dove stanno i documenti", testo: "Su infrastruttura con collocazione nell'Unione Europea, in uno spazio logicamente separato per ogni cliente." },
  { titolo: "Chi li vede", testo: "Nessun indirizzo pubblico: il download passa da collegamenti temporanei. Il personale accede solo in quattro casi previsti, e ogni accesso è registrato." },
  { titolo: "Nessun addestramento", testo: "I documenti e i contenuti generati non vengono usati per addestrare modelli, né nostri né di terzi: per i fornitori dei modelli è una condizione contrattuale." },
  { titolo: "Quanto restano", testo: "Per la durata dell'abbonamento e trenta giorni dopo la cessazione, poi vengono cancellati. Puoi cancellare una gara in qualsiasi momento." },
];

/** Frasi della pagina Riservatezza da cui derivano i punti sopra: la verifica del registro le cerca nel testo di riferimento. */
export const RISCONTRI_RISERVATEZZA = [
  "collocazione nell'Unione Europea",
  "spazio logicamente separato",
  "collegamenti temporanei",
  "quattro casi",
  "non vengono utilizzati per addestrare modelli",
  "trenta giorni dalla cessazione",
  "Puoi cancellare una gara",
];
