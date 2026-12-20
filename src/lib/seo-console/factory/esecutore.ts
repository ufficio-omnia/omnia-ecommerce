// EDITORIAL FACTORY (report 85, L3): cuore PURO dell'esecutore autonomo dei lotti. Nessun accesso diretto a rete o database: tutto
// passa dalla «porta» (Supabase in produzione, memoria nella batteria). Lo chiama la rotta cron ogni minuto; il browser non c'entra.
//
// Un GIRO, per ogni lotto «in corso»:
//  1. turno ESCLUSIVO con scadenza (due chiamate del cron non lavorano insieme sullo stesso lotto);
//  2. costo INCERTO nel lotto → il lotto si FERMA (riprende solo una persona, dopo la riconciliazione);
//  3. classificazione delle pagine: completata → conclusa; fallita/annullata → bloccata col motivo; in attesa di una persona → parcheggiata;
//  4. passi delle pagine pronte, al massimo «concorrenza» pagine insieme, UN passo per volta per pagina, con la STESSA funzione del
//     pulsante «Prosegui» (avanzaUnPasso / revisione A1). Ogni passo ha una chiave di idempotenza (pagina + passo + revisione): lo stesso
//     passo non parte due volte, nemmeno dopo un riavvio. Una chiave senza esito più vecchia di 16 minuti = passo interrotto: la pagina
//     si sospende (esito incerto: nessun nuovo tentativo automatico).
//  5. esito: anomalia ECONOMICA o SISTEMICA → si ferma il lotto; errore del FORNITORE → conta (lo azzera solo un passo riuscito che
//     chiama un fornitore), dal terzo si ferma il lotto;
//     errore della PAGINA → si sospende solo quella pagina, le altre proseguono;
//  6. rilascio del turno (sempre, anche dopo un'eccezione), con lo stato finale.
// Nuovi passi partono solo nei primi «finestraAvvioMs»: un passo dura al massimo 720 s, la funzione 800 s.
import { classificaErrore, MAX_ERRORI_FORNITORE } from "./regole";

export type StatoLavoro = {
  tipo: "elaborazione" | "revisione";
  stato: "pronta" | "in_corso" | "attesa_persona" | "completata" | "fallita" | "annullata";
  /** Revisione del lavoro (elaborazione 0149 o numero di job della revisione): entra nella chiave di idempotenza. */
  revisione: number;
  /** Prossimo passo da eseguire. */
  passo: string | null;
  /** Un passo sta girando adesso (gettone valido o job in coda/in esecuzione). */
  vivo: boolean;
  motivo?: string | null;
};
export type VoceEsecutore = { id: number; ordine: number; url: string; stato: string; revisione: number; lavoro: StatoLavoro | null };
export type EsitoPassoEsecutore = { ok: boolean; messaggio: string; continua: boolean; conflitto?: boolean };
export type LottoInCorso = { id: string; titolo: string; concorrenza: number; errori: number };

export interface PortaEsecutore {
  adesso(): number;
  lottiInCorso(): Promise<LottoInCorso[]>;
  turno(lotto: string, secondi: number): Promise<string | null>;
  /** Messaggio se nel lotto c'è un costo incerto (job a pagamento senza esito o costo chiuso), altrimenti null. */
  incerti(lotto: string): Promise<string | null>;
  voci(lotto: string): Promise<VoceEsecutore[]>;
  lavoro(voce: VoceEsecutore): Promise<StatoLavoro | null>;
  passoRegistrato(voce: number, passo: string, revisione: number): Promise<{ esito: string | null; ilMs: number } | null>;
  registraPasso(lotto: string, token: string, voce: number, passo: string, revisione: number): Promise<boolean>;
  esitoPasso(voce: number, passo: string, revisione: number, esito: string): Promise<void>;
  avanza(voce: VoceEsecutore): Promise<EsitoPassoEsecutore>;
  blocca(voce: number, token: string, motivo: string): Promise<void>;
  conclusa(voce: number, token: string): Promise<void>;
  rilascia(lotto: string, token: string, errori: number, ferma: string | null, concluso: boolean): Promise<string>;
}

/** Passi che non chiamano un fornitore AI (deterministici o di sola lettura): il loro successo non azzera gli errori del fornitore. */
export const PASSI_SENZA_FORNITORE = new Set(["contesto", "verifica_fonti", "bozza_cms", "impaginazione", "anteprima"]);

export type OpzioniGiro = { finestraAvvioMs: number; maxPassi: number; turnoSecondi: number; passoInterrottoMs: number };
export const OPZIONI_PREDEFINITE: OpzioniGiro = { finestraAvvioMs: 60_000, maxPassi: 40, turnoSecondi: 870, passoInterrottoMs: 16 * 60_000 };

export type RapportoLotto = { lotto: string; titolo: string; turno: boolean; passi: number; concluse: number; bloccate: number; parcheggiate: number; stato: string; fermato: string | null; errori: number };

const breve = (s: string, n = 400) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export async function giro(porta: PortaEsecutore, o: OpzioniGiro = OPZIONI_PREDEFINITE): Promise<RapportoLotto[]> {
  const inizio = porta.adesso();
  const out: RapportoLotto[] = [];
  let passiTotali = 0;
  for (const l of await porta.lottiInCorso()) {
    const r: RapportoLotto = { lotto: l.id, titolo: l.titolo, turno: false, passi: 0, concluse: 0, bloccate: 0, parcheggiate: 0, stato: "in_corso", fermato: null, errori: l.errori };
    out.push(r);
    const token = await porta.turno(l.id, o.turnoSecondi);
    if (!token) continue; // turno occupato da un'altra chiamata, o lotto non più in corso
    r.turno = true;
    let errori = l.errori;
    let ferma: string | null = null;
    let concluso = false;
    try {
      const incerto = await porta.incerti(l.id);
      if (incerto) {
        ferma = breve(`Costo INCERTO nel lotto: ${incerto}`);
      } else {
        const voci = await porta.voci(l.id);
        const pronte: VoceEsecutore[] = [];
        for (const v of voci) {
          if (v.stato !== "avviata" || !v.lavoro) continue;
          const s = v.lavoro.stato;
          if (s === "completata") {
            await porta.conclusa(v.id, token);
            v.stato = "conclusa";
            r.concluse++;
          } else if (s === "fallita" || s === "annullata") {
            await porta.blocca(v.id, token, breve(`${s === "annullata" ? "Elaborazione annullata" : "Passo non riuscito"}: ${v.lavoro.motivo ?? "motivo non registrato"}`));
            v.stato = "bloccata";
            r.bloccate++;
          } else if (s === "attesa_persona") {
            r.parcheggiate++;
          } else if (s === "in_corso" && !v.lavoro.vivo) {
            pronte.push(v);
          }
        }
        pronte.sort((a, b) => a.ordine - b.ordine);
        const coda = [...pronte];
        const lavora = async () => {
          for (;;) {
            if (ferma || porta.adesso() - inizio >= o.finestraAvvioMs || passiTotali >= o.maxPassi) return;
            const v = coda.shift();
            if (!v) return;
            // passi consecutivi della STESSA pagina finché resta in corso e c'è tempo
            for (;;) {
              if (ferma || porta.adesso() - inizio >= o.finestraAvvioMs || passiTotali >= o.maxPassi) return;
              const lav = v.lavoro;
              if (!lav || lav.stato !== "in_corso" || lav.vivo || !lav.passo) break;
              const gia = await porta.passoRegistrato(v.id, lav.passo, lav.revisione);
              if (gia) {
                if (gia.esito === null && porta.adesso() - gia.ilMs > o.passoInterrottoMs) {
                  await porta.blocca(v.id, token, `Passo «${lav.passo}» interrotto senza esito registrato: esito INCERTO, nessun nuovo tentativo automatico. Controlla i costi dell'elaborazione e riammetti la pagina.`);
                  v.stato = "bloccata";
                  r.bloccate++;
                }
                break; // passo già partito (altra chiamata o riavvio): non si ripete
              }
              if (!(await porta.registraPasso(l.id, token, v.id, lav.passo, lav.revisione))) break; // turno perso o pagina non più avviata
              passiTotali++;
              r.passi++;
              let e: EsitoPassoEsecutore;
              try {
                e = await porta.avanza(v);
              } catch (x) {
                e = { ok: false, messaggio: x instanceof Error ? x.message : String(x), continua: false };
              }
              await porta.esitoPasso(v.id, lav.passo, lav.revisione, breve(e.ok ? "ok" : `errore: ${e.messaggio}`, 300));
              if (e.conflitto) break;
              if (!e.ok) {
                const c = classificaErrore(e.messaggio);
                if (c === "economica" || c === "sistemica") {
                  ferma = breve(`${c === "economica" ? "Anomalia economica" : "Anomalia di sistema"} sulla pagina ${v.url}: ${e.messaggio}`);
                } else if (c === "fornitore") {
                  errori++;
                  if (errori >= MAX_ERRORI_FORNITORE) ferma = breve(`${errori} errori consecutivi del fornitore (ultimo su ${v.url}): ${e.messaggio}`);
                }
                // la pagina resta «fallita» nel motore: al giro successivo si sospende col motivo; le altre proseguono
                break;
              }
              // solo un passo che chiama un fornitore AI dimostra che il fornitore risponde: i passi deterministici non azzerano il conteggio
              if (!PASSI_SENZA_FORNITORE.has(lav.passo)) errori = 0;
              v.lavoro = await porta.lavoro(v);
              if (!e.continua) break;
            }
          }
        };
        await Promise.all(Array.from({ length: Math.max(1, Math.min(3, l.concorrenza)) }, () => lavora()));
        concluso = !ferma && voci.length > 0 && voci.every((v) => v.stato === "conclusa" || v.stato === "esclusa");
      }
    } catch (x) {
      ferma = breve(`Anomalia di sistema dell'esecutore: ${x instanceof Error ? x.message : String(x)}`);
    } finally {
      r.stato = await porta.rilascia(l.id, token, errori, ferma, concluso);
      r.fermato = ferma;
      r.errori = errori;
    }
  }
  return out;
}
