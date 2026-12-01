// Traspare (Fase 2): lettura «SOLO ELENCO» delle istanze. Solo rete: nessun database. Regole di lettura in sessione-fonte.ts (le stesse
// delle altre fonti: tetto, pausa, sospensione su 401/403/429 e su formato inatteso); formato e campi in traspare-calcoli.ts.
//
// Un giro, per ogni istanza attiva A TURNO (rotazione, come TuttoGare): la pagina 1 dell'elenco «in corso», poi le pagine successive
// COLLEGATE dalla pagina letta, in ordine, entro il tetto dell'istanza e quello del giro. Nessun dettaglio, nessun documento. Prima di OGNI
// richiesta: indirizzo ammesso (solo l'elenco). Un'istanza letta fino all'ultima pagina è «completa» (servita); una con pagine rimaste
// resta davanti al giro dopo.
import { ErroreFonte, type SessioneFonte } from "./sessione-fonte";
import { leggiElencoTraspare, percorsoAmmessoTraspare, sembraElencoTraspare, urlElencoTraspare, type IstanzaTraspare, type SchedaTraspare } from "./traspare-calcoli";

export type IstanzaTrasparaLetta = { istanza: IstanzaTraspare; schede: SchedaTraspare[]; pagine: number; completa: boolean; paginaRipetuta: boolean };
export type LetturaTraspare = { istanze: IstanzaTrasparaLetta[]; errori: { host: string; messaggio: string }[]; inAttesa: string[]; incomplete: number };

export class LettoreTraspare {
  constructor(readonly sessione: SessioneFonte) {}

  private restanti(): number {
    return this.sessione.limiti.richiesteMassime - this.sessione.richieste;
  }

  private async pagina(istanza: IstanzaTraspare, url: string): Promise<string> {
    if (!percorsoAmmessoTraspare(url, istanza)) throw new ErroreFonte(`${this.sessione.nome}: indirizzo non ammesso per ${istanza.host}: nessuna lettura`, null, false);
    const r = await this.sessione.leggi(url, { accetta: "text/html", formatoAtteso: sembraElencoTraspare, descrizioneFormato: "l'elenco delle gare in corso di Traspare" });
    let host = "";
    try {
      host = new URL(r.urlFinale).hostname.toLowerCase();
    } catch {
      host = "";
    }
    // un reindirizzamento verso un altro host non si segue in silenzio: l'istanza non si legge (nessuna sospensione dell'intera fonte)
    if (host !== istanza.host) throw new ErroreFonte(`${this.sessione.nome}: ${istanza.host} ha reindirizzato a un altro indirizzo: istanza non letta`, r.stato, false);
    return r.testo;
  }

  /** Le istanze arrivano già nell'ordine dei turni; quelle che non entrano nel tetto aspettano il giro dopo (non sono errori). */
  async leggiIstanze(istanze: readonly IstanzaTraspare[]): Promise<LetturaTraspare> {
    const lette: IstanzaTrasparaLetta[] = [];
    const errori: { host: string; messaggio: string }[] = [];
    const inAttesa: string[] = [];
    let incomplete = 0;
    for (const istanza of istanze) {
      if (this.restanti() < 1) {
        inAttesa.push(istanza.host);
        continue;
      }
      try {
        const letta: IstanzaTrasparaLetta = { istanza, schede: [], pagine: 0, completa: false, paginaRipetuta: false };
        const visti = new Set<string>();
        const impronte = new Set<string>();
        let prossima: number | null = 1;
        while (prossima !== null) {
          const url = urlElencoTraspare(istanza, prossima);
          if (!url || letta.pagine >= istanza.pagineMassime || this.restanti() < 1) break;
          const { schede, pagine } = leggiElencoTraspare(await this.pagina(istanza, url));
          letta.pagine++;
          // una pagina uguale alla precedente (paginazione non riconosciuta): ci si ferma, l'istanza non è completa
          const firma = schede.map((x) => x.id).join(",");
          if (schede.length > 0 && impronte.has(firma)) {
            letta.paginaRipetuta = true;
            break;
          }
          impronte.add(firma);
          for (const s of schede) if (!visti.has(s.id)) {
            visti.add(s.id);
            letta.schede.push(s);
          }
          const dopo: number | null = pagine.find((n) => n > (prossima as number)) ?? null;
          prossima = dopo;
          if (prossima === null) letta.completa = true;
        }
        if (!letta.completa) incomplete++;
        lette.push(letta);
      } catch (e) {
        // sospensione (401/403/429, formato inatteso) o interruzione: si ferma TUTTO il giro; altri errori: solo questa istanza
        if (e instanceof ErroreFonte && (e.sospendi || e.tetto || e.message === "Interrotta")) throw e;
        errori.push({ host: istanza.host, messaggio: e instanceof Error ? e.message.slice(0, 300) : String(e).slice(0, 300) });
      }
    }
    return { istanze: lette, errori, inAttesa, incomplete };
  }
}
