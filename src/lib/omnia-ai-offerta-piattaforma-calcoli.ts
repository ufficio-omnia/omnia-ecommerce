import type { PianoSlug } from "@/lib/omnia-ai-plans";

// Offerta dedicata «piattaforma + pacchetti di gare» (migrazione 0148): regole pure, senza database né Stripe,
// usate dalla console, dall'area riservata, dal checkout e dal webhook. Vedi la migrazione per il disegno completo.

// Il valore tecnico scritto in subscriptions.plan per l'abbonamento della sola piattaforma: nel codice il piano decide SOLO quante gare
// sono incluse ogni mese (copertina, piano di lavoro e il resto dipendono da altro), e qui le gare incluse sono comunque zero. Serve
// soltanto perché il resto del sistema (webhook, console, consumi) riconosca l'abbonamento come valido.
export const PIANO_TECNICO_PIATTAFORMA: PianoSlug = "starter";

export type OffertaPiattaforma = {
  id: string;
  userId: string;
  prezzoCentesimi: number;
  nota: string | null;
  stato: "attiva" | "acquistata" | "revocata";
  creataIl: string;
  creataDa: string;
  chiusaIl: string | null;
  chiusaDa: string | null;
  acquistataIl: string | null;
  stripeSubscriptionId: string | null;
};

export type PacchettoGare = {
  id: string;
  userId: string;
  gare: number;
  prezzoCentesimi: number;
  // servizi compresi: una copertina / un piano di lavoro per ogni gara del pacchetto
  includeCopertina: boolean;
  includePianoLavoro: boolean;
  ripetibile: boolean;
  // ultimo giorno utile, «AAAA-MM-GG» (incluso); null = senza scadenza
  scadeIl: string | null;
  nota: string | null;
  stato: "attivo" | "acquistato" | "revocato";
  creatoIl: string;
  creatoDa: string;
  chiusoIl: string | null;
  chiusoDa: string | null;
  acquisti: number;
  ultimoAcquistoIl: string | null;
};

export const LIMITI_PACCHETTO_GARE = { gareMin: 1, gareMax: 500, prezzoMinCentesimi: 100, prezzoMaxCentesimi: 10_000_000 } as const;
export const LIMITI_PIATTAFORMA = { prezzoMinCentesimi: 100, prezzoMaxCentesimi: 10_000_000 } as const;
export const LIMITE_NOTA_OFFERTA = 500;

// Il valore che l'acquisto scrive nel registro delle ricariche (vincolo della migrazione 0148).
export const PACCHETTO_REGISTRO_DEDICATO = "dedicato";

// Valore di «piano attuale» passato ai riquadri della gara quando l'abbonamento è quello della sola piattaforma: niente
// confronto «credito singolo o piano superiore», ma l'invito a comprare un pacchetto.
export const PIANO_VISTA_DEDICATO = "piattaforma_dedicata";

export const MESSAGGIO_PACCHETTO_OBBLIGATORIO = "Per attivare l'abbonamento scegli il pacchetto di gare da acquistare insieme.";
export const MESSAGGIO_CAMBIO_PIANO_OFFERTA = "Il tuo abbonamento ha un prezzo dedicato per la sola piattaforma: non si cambia piano. Per avere altre gare acquista un pacchetto dalla pagina Abbonamento.";

// «399», «399,50», «1.490», «1490.5» → centesimi; null se non è un importo valido.
export function euroInCentesimi(testo: string): number | null {
  const t = testo.trim().replace(/\s|€/g, "");
  if (!t) return null;
  let normalizzato = t;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) normalizzato = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d+,\d{1,2}$/.test(t)) normalizzato = t.replace(",", ".");
  else if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const valore = Math.round(Number(normalizzato) * 100);
  return Number.isFinite(valore) ? valore : null;
}

function notaPulita(nota: string): string | null {
  const t = nota.trim();
  return t ? t.slice(0, LIMITE_NOTA_OFFERTA) : null;
}

export type EsitoValidazione<T> = { ok: true; valori: T } | { ok: false; errore: string };

export function validaOffertaPiattaforma(input: { prezzo: string; nota: string }): EsitoValidazione<{ prezzoCentesimi: number; nota: string | null }> {
  const prezzo = euroInCentesimi(input.prezzo);
  if (prezzo === null) return { ok: false, errore: "Prezzo della piattaforma non valido (es. 199 oppure 199,50)." };
  if (prezzo < LIMITI_PIATTAFORMA.prezzoMinCentesimi || prezzo > LIMITI_PIATTAFORMA.prezzoMaxCentesimi) return { ok: false, errore: "Il prezzo mensile deve essere fra 1 € e 100.000 €." };
  return { ok: true, valori: { prezzoCentesimi: prezzo, nota: notaPulita(input.nota) } };
}

export function validaPacchettoGare(
  input: { gare: string; prezzo: string; includeCopertina: boolean; includePianoLavoro: boolean; ripetibile: boolean; scadeIl: string; nota: string },
  oggi: string,
): EsitoValidazione<{ gare: number; prezzoCentesimi: number; includeCopertina: boolean; includePianoLavoro: boolean; ripetibile: boolean; scadeIl: string | null; nota: string | null }> {
  const gare = Number(input.gare);
  if (!Number.isInteger(gare) || gare < LIMITI_PACCHETTO_GARE.gareMin || gare > LIMITI_PACCHETTO_GARE.gareMax) return { ok: false, errore: `Il numero di gare deve essere un intero fra ${LIMITI_PACCHETTO_GARE.gareMin} e ${LIMITI_PACCHETTO_GARE.gareMax}.` };
  const prezzo = euroInCentesimi(input.prezzo);
  if (prezzo === null) return { ok: false, errore: "Prezzo del pacchetto non valido (es. 1200 oppure 1.200,50)." };
  if (prezzo < LIMITI_PACCHETTO_GARE.prezzoMinCentesimi || prezzo > LIMITI_PACCHETTO_GARE.prezzoMaxCentesimi) return { ok: false, errore: "Il prezzo del pacchetto deve essere fra 1 € e 100.000 €." };
  const scade = input.scadeIl.trim();
  if (scade) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(scade) || Number.isNaN(Date.parse(`${scade}T00:00:00Z`))) return { ok: false, errore: "Data di scadenza non valida." };
    if (scade < oggi) return { ok: false, errore: "La scadenza non può essere già passata." };
  }
  return { ok: true, valori: { gare, prezzoCentesimi: prezzo, includeCopertina: input.includeCopertina, includePianoLavoro: input.includePianoLavoro, ripetibile: input.ripetibile, scadeIl: scade || null, nota: notaPulita(input.nota) } };
}

// Il giorno di oggi a Roma, «AAAA-MM-GG»: la scadenza di un pacchetto vale fino a fine giornata italiana.
export function oggiRoma(adesso: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(adesso);
}

// Un pacchetto si può comprare se è attivo e non è scaduto (l'ultimo giorno incluso).
export function pacchettoAcquistabile(p: Pick<PacchettoGare, "stato" | "scadeIl">, oggi: string): boolean {
  return p.stato === "attivo" && (!p.scadeIl || p.scadeIl >= oggi);
}

// Dopo un acquisto: un pacchetto «una sola volta» si chiude, uno ripetibile resta attivo.
export function statoDopoAcquisto(p: Pick<PacchettoGare, "ripetibile" | "stato">): PacchettoGare["stato"] {
  return p.ripetibile ? p.stato : "acquistato";
}

// L'abbonamento è quello nato dall'offerta? Due identificativi vuoti NON sono uguali.
export function abbonamentoDellOfferta(offerta: Pick<OffertaPiattaforma, "stato" | "stripeSubscriptionId"> | null, stripeSubscriptionId: string | null | undefined): boolean {
  return Boolean(offerta && offerta.stato === "acquistata" && offerta.stripeSubscriptionId && stripeSubscriptionId && offerta.stripeSubscriptionId === stripeSubscriptionId);
}

// Le gare incluse ogni mese: zero per l'abbonamento della sola piattaforma, altrimenti quelle decise altrove.
export function gareInclusePiattaforma(gareAltrimenti: number, abbonamentoDedicato: boolean): number {
  return abbonamentoDedicato ? 0 : gareAltrimenti;
}

export function formattaEuroOfferta(centesimi: number): string {
  return `${(centesimi / 100).toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: true })} €`;
}

export function testoGare(n: number): string {
  return `${n} ${n === 1 ? "gara" : "gare"}`;
}

// «10 gare a 1.200,00 € (120,00 € a gara)»
export function testoPacchetto(p: Pick<PacchettoGare, "gare" | "prezzoCentesimi">): string {
  const aGara = Math.round(p.prezzoCentesimi / p.gare);
  return `${testoGare(p.gare)} a ${formattaEuroOfferta(p.prezzoCentesimi)}${p.gare > 1 ? ` (${formattaEuroOfferta(aGara)} a gara)` : ""}`;
}

// Ciò che di un pacchetto arriva al browser del cliente (niente note interne, niente autore).
export type PacchettoVista = { id: string; gare: number; prezzoCentesimi: number; includeCopertina: boolean; includePianoLavoro: boolean; scadeIl: string | null };
export function pacchettoVista(p: PacchettoGare): PacchettoVista {
  return { id: p.id, gare: p.gare, prezzoCentesimi: p.prezzoCentesimi, includeCopertina: p.includeCopertina, includePianoLavoro: p.includePianoLavoro, scadeIl: p.scadeIl };
}

// Cosa comprende il pacchetto oltre alle gare, voce per voce (le specifiche mostrate al cliente e in console).
export function vociInclusePacchetto(p: Pick<PacchettoGare, "gare" | "includeCopertina" | "includePianoLavoro">): { voce: string; incluso: boolean }[] {
  const n = p.gare;
  return [
    { voce: n === 1 ? "Copertina della relazione tecnica per la gara" : `Copertina della relazione tecnica per ognuna delle ${n} gare`, incluso: p.includeCopertina },
    { voce: n === 1 ? "Piano di lavoro della gara in Excel" : `Piano di lavoro in Excel per ognuna delle ${n} gare`, incluso: p.includePianoLavoro },
  ];
}

// «con copertina e piano di lavoro» / «con copertina» / «con piano di lavoro» / «solo gare»
export function testoInclusiBreve(p: Pick<PacchettoGare, "includeCopertina" | "includePianoLavoro">): string {
  if (p.includeCopertina && p.includePianoLavoro) return "con copertina e piano di lavoro";
  if (p.includeCopertina) return "con copertina";
  if (p.includePianoLavoro) return "con piano di lavoro";
  return "solo gare";
}

export function giornoItaliano(giorno: string): string {
  const [a, m, g] = giorno.slice(0, 10).split("-");
  return `${g}/${m}/${a}`;
}

// Il riepilogo del primo pagamento: canone del primo mese + pacchetto.
export function totalePrimoPagamento(prezzoPiattaformaCentesimi: number, prezzoPacchettoCentesimi: number): number {
  return prezzoPiattaformaCentesimi + prezzoPacchettoCentesimi;
}
