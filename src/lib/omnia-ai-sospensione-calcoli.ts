// Sospensione di un account OMNIA AI dalla console (migrazione 0150): parti pure, senza database.
// La sospensione si mette sul TITOLARE e vale anche per tutti i suoi Uffici Gare. Durante la sospensione
// l'area riservata mostra solo il motivo; al titolare resta aperta la sola pagina «Abbonamento».

export const LIMITE_MOTIVO_SOSPENSIONE = 1000;

export type SospensioneAccount = { motivo: string; dal: string };

export const TITOLO_ACCOUNT_SOSPESO = "Account sospeso";

// Riga sotto il motivo, nella pagina della sospensione.
export const NOTA_SOSPENSIONE_TITOLARE =
  "Finché l'account è sospeso puoi accedere solo alla pagina Abbonamento. Per chiarimenti scrivici a ufficio@omniaitalia.com.";
export const NOTA_SOSPENSIONE_UFFICIO_GARE =
  "L'account della tua azienda è sospeso: finché non viene riattivato non è possibile lavorare sulle gare. Per informazioni rivolgiti all'amministratore della tua azienda.";

// Il testo di rifiuto di un'azione durante la sospensione (chi la chiama da una pagina rimasta aperta o da fuori).
export function messaggioAzioneSospesa(sospensione: SospensioneAccount): string {
  return `Account sospeso: ${sospensione.motivo}`;
}

export type EsitoMotivo = { ok: true; motivo: string } | { ok: false; errore: string };

// Il motivo scritto in console: obbligatorio, non vuoto, al massimo LIMITE_MOTIVO_SOSPENSIONE caratteri.
export function validaMotivoSospensione(grezzo: unknown): EsitoMotivo {
  const motivo = typeof grezzo === "string" ? grezzo.trim() : "";
  if (!motivo) return { ok: false, errore: "Scrivi il motivo della sospensione: è quello che il cliente vedrà entrando." };
  if (motivo.length > LIMITE_MOTIVO_SOSPENSIONE) return { ok: false, errore: `Il motivo è troppo lungo (al massimo ${LIMITE_MOTIVO_SOSPENSIONE} caratteri).` };
  return { ok: true, motivo };
}
