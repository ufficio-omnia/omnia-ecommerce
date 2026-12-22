// Verifica di EDITORIAL FACTORY (report 85): esecutore autonomo dei lotti con fornitori SIMULATI (porta in memoria, orologio virtuale),
// regole pure, collegamenti interni, proposta dei primi lotti, controlli statici su migrazione, rotta cron, vercel.json e azioni.
// Nessuna chiamata a pagamento, nessun database, nessuna rete.
// Uso: npx tsx scripts/verifica-seo-factory.ts → 0 se non ci sono errori.
import fs from "node:fs";
import sharp from "sharp";
import { giro, GRAZIA_RICERCA_MS, OPZIONI_PREDEFINITE, PASSI_SENZA_FORNITORE, PASSO_RICERCA, type EsitoPassoEsecutore, type LottoInCorso, type PortaEsecutore, type StatoLavoro, type VoceEsecutore } from "../src/lib/seo-console/factory/esecutore";
import {
  autorizzatoPagina, avanzamento, classificaErrore, COSTO_IMMAGINE_APERTURA_USD, controllaComposizione, fattiApprovabili, figureDecidibili, fraseConferma, genereDa, istanteDaOraRoma, perche, PREVENTIVO_GENERE, prioritaNumero, scenari, titoloPulito, V1,
} from "../src/lib/seo-console/factory/regole";
import { LOTTI_PROPOSTI, totaliProposta, FUORI_A1, SOSPESE_SOVRAPPOSIZIONE } from "../src/lib/seo-console/factory/primo-lotto";
import { lavoroDaElaborazione, lavoroDaRevisione } from "../src/lib/seo-console/factory/porta-supabase";
import { collegamentiNonOnline, percorsiEsistenti, percorsiInesistenti, percorsiInterni, ROTTE_FISSE } from "../src/lib/seo-console/cms/collegamenti";
import { ID_PASSI as PASSI } from "../src/lib/seo-console/elaborazione/contesto";
import { PIPELINE_BOZZA } from "../src/lib/seo-console/motore/agenti";
import { REGISTRO } from "../src/lib/seo/registro";
import { bloccanti, categoriaMagazineDaTesto, controlli } from "../src/lib/seo-console/cms/workflow";
import { frasiDiServizio, senzaSigle, senzaSigleIn, sigleResidue } from "../src/lib/seo/sigle";
import { MARGINE_PAGINA_PREDEFINITO, realisticoDi, riservaVoce } from "../src/lib/seo-console/factory/regole";
import { COLORE_MARCHIO_OMNIA_AI, CONFIG_VISUAL_PREDEFINITA, generaSimulata, LARGHEZZE, marchioOmniaAiSvg, ottimizza, PREZZI_IMMAGINI, stimaImmagine, TOKEN_USCITA } from "../src/lib/seo-console/visual/immagini";
import { TRACCIATO } from "../src/components/omnia-ai/brand-mark";
import { descrizioneAmmessa, descrizioneHero, descrizioniTroppoSimili } from "../src/lib/seo-console/visual/piano";

let ok = 0;
const errori: string[] = [];
const prova = (nome: string, cond: unknown, dettaglio?: unknown) => (cond ? ok++ : errori.push(dettaglio === undefined ? nome : `${nome} → ${JSON.stringify(dettaglio).slice(0, 600)}`));
const sezione = (t: string) => console.log(`--- ${t}`);
const leggi = (f: string) => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const tempi: string[] = [];

// ───────────────────────── Porta in memoria (fornitori simulati) ─────────────────────────
type Esito = "ok" | "fornitore" | "pagina" | "economica" | "attesa" | "eccezione" | "conflitto";
type Sim = { url: string; passi: string[]; i: number; stato: StatoLavoro["stato"]; revisione: number; vivoFino: number; motivo: string | null; piano: Record<string, Esito[]> };
type LottoSim = { id: string; titolo: string; concorrenza: number; errori: number; stato: string; motivo: string | null; token: string | null; tokenFino: number };
type VoceSim = { id: number; lotto: string; ordine: number; url: string; stato: string; revisione: number; sim: Sim };

const PASSO_MS = 20_000; // durata simulata di un passo (i passi veri durano da 20 s a 12 min)

function porta(opts: { passi?: string[] } = {}) {
  let t = Date.UTC(2026, 11, 20, 9, 0);
  let seq = 0;
  const lotti = new Map<string, LottoSim>();
  const voci: VoceSim[] = [];
  const chiavi = new Map<string, { esito: string | null; il: number }>();
  const chiamate = new Map<string, number>(); // passo eseguito davvero (avanza) per chiave
  const incerti = new Map<string, string>();
  let inVolo = 0;
  let maxInVolo = 0;
  // regola AUT-2 riprodotta fedelmente (ricerca/server.ts): una ricerca che parte con un'altra richiesta a pagamento aperta fallisce a costo zero
  let pagatiInVolo = 0;
  let collisioni = 0;
  let sovrapposizioniConRicerca = 0;
  let ricercaInVolo = 0;
  const esterni = { aperti: false };
  const guasti = { voci: false };
  const passi = opts.passi ?? [...PASSI];
  const crea = (n: number, concorrenza: number, piano: Record<number, Record<string, Esito[]>> = {}) => {
    const id = `lotto-${++seq}`;
    lotti.set(id, { id, titolo: `Lotto ${seq}`, concorrenza, errori: 0, stato: "in_corso", motivo: null, token: null, tokenFino: 0 });
    for (let k = 1; k <= n; k++) {
      const url = `/guide/pagina-${seq}-${k}`;
      voci.push({ id: voci.length + 1, lotto: id, ordine: k, url, stato: "avviata", revisione: 1, sim: { url, passi, i: 0, stato: "in_corso", revisione: 1, vivoFino: 0, motivo: null, piano: piano[k] ?? {} } });
    }
    return id;
  };
  const stato = (s: Sim): StatoLavoro => ({ tipo: "elaborazione", stato: s.stato, revisione: s.revisione, passo: s.i < s.passi.length ? s.passi[s.i] : null, vivo: s.vivoFino > t, motivo: s.motivo });
  const p: PortaEsecutore = {
    adesso: () => t,
    async lottiInCorso() {
      return [...lotti.values()].filter((l) => l.stato === "in_corso").map((l): LottoInCorso => ({ id: l.id, titolo: l.titolo, concorrenza: l.concorrenza, errori: l.errori }));
    },
    async turno(id, secondi) {
      const l = lotti.get(id)!;
      if (l.stato !== "in_corso") return null;
      if (l.token && l.tokenFino > t) return null;
      l.token = `tok-${++seq}`;
      l.tokenFino = t + Math.max(30, Math.min(900, secondi)) * 1000;
      return l.token;
    },
    async incerti(id) {
      return incerti.get(id) ?? null;
    },
    async voci(id) {
      if (guasti.voci) throw new Error("lettura delle voci: connessione chiusa");
      return voci.filter((v) => v.lotto === id).map((v): VoceEsecutore => ({ id: v.id, ordine: v.ordine, url: v.url, stato: v.stato, revisione: v.revisione, lavoro: stato(v.sim) }));
    },
    async lavoro(v) {
      return stato(voci.find((x) => x.id === v.id)!.sim);
    },
    async passoRegistrato(voce, passo, revisione) {
      const c = chiavi.get(`${voce}:${passo}:${revisione}`);
      return c ? { esito: c.esito, ilMs: c.il } : null;
    },
    async registraPasso(lotto, token, voce, passo, revisione) {
      const l = lotti.get(lotto)!;
      const v = voci.find((x) => x.id === voce)!;
      if (l.token !== token || l.tokenFino <= t || l.stato !== "in_corso" || v.stato !== "avviata") return false;
      const k = `${voce}:${passo}:${revisione}`;
      if (chiavi.has(k)) return false; // vincolo di unicità (chiave di idempotenza)
      chiavi.set(k, { esito: null, il: t });
      return true;
    },
    async esitoPasso(voce, passo, revisione, esito) {
      const c = chiavi.get(`${voce}:${passo}:${revisione}`);
      if (c && c.esito === null) c.esito = esito;
    },
    async avanza(v): Promise<EsitoPassoEsecutore> {
      const s = voci.find((x) => x.id === v.id)!.sim;
      const passo = s.passi[s.i];
      const k = `${v.id}:${passo}:${s.revisione}`;
      chiamate.set(k, (chiamate.get(k) ?? 0) + 1);
      const pagato = !PASSI_SENZA_FORNITORE.has(passo);
      if (passo === PASSO_RICERCA && (pagatiInVolo > 0 || esterni.aperti)) {
        collisioni++;
        s.stato = "fallita";
        s.motivo = "Ricerca non avviata: un'altra richiesta editoriale a pagamento è in corso. Nessuna richiesta partita, nessun costo.";
        return { ok: false, messaggio: s.motivo, continua: false };
      }
      if (pagato && passo !== PASSO_RICERCA && ricercaInVolo > 0) sovrapposizioniConRicerca++;
      inVolo++;
      if (pagato) pagatiInVolo++;
      if (passo === PASSO_RICERCA) ricercaInVolo++;
      maxInVolo = Math.max(maxInVolo, inVolo);
      await new Promise((r) => setImmediate(r)); // lascia lavorare le altre pagine (concorrenza reale)
      t += PASSO_MS;
      inVolo--;
      if (pagato) pagatiInVolo--;
      if (passo === PASSO_RICERCA) ricercaInVolo--;
      const e = (s.piano[passo] ?? []).shift() ?? "ok";
      if (e === "eccezione") throw new Error("risposta del modello non leggibile");
      if (e === "conflitto") return { ok: false, messaggio: "passo già in esecuzione", continua: false, conflitto: true };
      if (e === "fornitore") {
        s.stato = "fallita";
        s.motivo = "Anthropic 529 overloaded";
        return { ok: false, messaggio: "Anthropic 529 overloaded", continua: false };
      }
      if (e === "pagina") {
        s.stato = "fallita";
        s.motivo = "controlli non superati: H1 mancante";
        return { ok: false, messaggio: "controlli non superati: H1 mancante", continua: false };
      }
      if (e === "economica") {
        s.stato = "fallita";
        s.motivo = "seo: tetto del lotto «Lotto» raggiunto";
        return { ok: false, messaggio: "seo: tetto del lotto «Lotto» raggiunto", continua: false };
      }
      s.i++;
      s.revisione++;
      if (e === "attesa") {
        s.stato = "attesa_persona";
        return { ok: true, messaggio: "in attesa di una persona", continua: false };
      }
      if (s.i >= s.passi.length) s.stato = "completata";
      return { ok: true, messaggio: "ok", continua: s.stato === "in_corso" };
    },
    async pagamentiAperti() {
      return esterni.aperti;
    },
    async attendi(ms) {
      t += ms;
      await new Promise((r) => setImmediate(r));
    },
    async blocca(voce, token, motivo) {
      const v = voci.find((x) => x.id === voce)!;
      if (v.stato === "avviata") Object.assign(v, { stato: "bloccata", motivo, revisione: v.revisione + 1 });
    },
    async conclusa(voce) {
      const v = voci.find((x) => x.id === voce)!;
      if (v.stato === "avviata") Object.assign(v, { stato: "conclusa", revisione: v.revisione + 1 });
    },
    async rilascia(id, token, errori, ferma, concluso) {
      const l = lotti.get(id)!;
      if (l.token !== token) return l.stato;
      l.token = null;
      l.tokenFino = 0;
      l.errori = errori;
      if (ferma && l.stato === "in_corso") Object.assign(l, { stato: "fermato", motivo: ferma });
      else if (concluso && l.stato === "in_corso") l.stato = "concluso";
      return l.stato;
    },
  };
  return {
    p, lotti, voci, chiavi, chiamate, incerti, guasti, crea,
    avanti: (ms: number) => (t += ms),
    maxInVolo: () => maxInVolo,
    collisioni: () => collisioni,
    sovrapposizioni: () => sovrapposizioniConRicerca,
    esterni,
    duplicati: () => [...chiamate.entries()].filter(([, n]) => n > 1),
    delLotto: (id: string) => voci.filter((v) => v.lotto === id),
  };
}

/** Giri successivi (un minuto di orologio virtuale tra l'uno e l'altro) finché il lotto non esce da «in corso» o si raggiunge il limite. */
async function finoAllaFine(m: ReturnType<typeof porta>, id: string, maxGiri = 2000) {
  let giri = 0;
  while (m.lotti.get(id)!.stato === "in_corso" && giri < maxGiri) {
    await giro(m.p);
    giri++;
    m.avanti(60_000);
    if (m.delLotto(id).every((v) => v.stato !== "avviata")) {
      await giro(m.p);
      giri++;
      break;
    }
  }
  return giri;
}

async function main() {
  // ───────────────────────── Lotti da 5, 20 e 50 pagine ─────────────────────────
  sezione("Lotti simulati da 5, 20 e 50 pagine (fornitori simulati, orologio virtuale)");
  for (const [n, conc] of [
    [5, 1],
    [20, 2],
    [50, 3],
  ] as const) {
    const m = porta();
    const id = m.crea(n, conc);
    const t0 = performance.now();
    const giri = await finoAllaFine(m, id);
    const ms = performance.now() - t0;
    const v = m.delLotto(id);
    prova(`lotto ${n}: tutte le pagine concluse`, v.every((x) => x.stato === "conclusa"), v.map((x) => x.stato));
    prova(`lotto ${n}: lotto «concluso»`, m.lotti.get(id)!.stato === "concluso", m.lotti.get(id));
    prova(`lotto ${n}: ogni passo eseguito UNA volta (${n * PASSI.length})`, m.chiamate.size === n * PASSI.length && m.duplicati().length === 0, { chiamate: m.chiamate.size, dup: m.duplicati() });
    prova(`lotto ${n}: concorrenza rispettata (≤ ${conc})`, m.maxInVolo() <= conc && (conc === 1 || m.maxInVolo() > 1), m.maxInVolo());
    prova(`lotto ${n}: tutti i passi con esito registrato`, [...m.chiavi.values()].every((c) => c.esito === "ok"));
    prova(`lotto ${n}: nessuna ricerca partita con un'altra richiesta a pagamento aperta (regola AUT-2)`, m.collisioni() === 0, m.collisioni());
    if (conc > 1) prova(`lotto ${n}: gli altri passi a pagamento lavorano MENTRE una ricerca è in corso (la concorrenza serve)`, m.sovrapposizioni() > 0, m.sovrapposizioni());
    tempi.push(`lotto da ${n} (concorrenza ${conc}): ${giri} giri del cron simulati (≈ ${giri} minuti di orologio virtuale con passi da ${PASSO_MS / 1000} s), ${ms.toFixed(0)} ms di calcolo`);
  }

  // ───────────────────────── Ricerca esclusiva all'avvio (difetto del primo lotto reale, 21/12) ─────────────────────────
  sezione("Ricerca esclusiva all'avvio (primo lotto reale: 3 ricerche su 4 fallite a costo zero con concorrenza 2)");
  {
    const m = porta();
    const id = m.crea(5, 2);
    m.esterni.aperti = true; // un job editoriale a pagamento aperto fuori dal lotto (altro lotto o elaborazione manuale)
    const r = (await giro(m.p))[0];
    const chiaviRicerca = [...m.chiavi.keys()].filter((k) => k.includes(`:${PASSO_RICERCA}:`));
    prova("job esterno aperto: nessuna ricerca registrata né chiamata", chiaviRicerca.length === 0 && m.collisioni() === 0, { chiaviRicerca, coll: m.collisioni() });
    prova("job esterno aperto: ricerche RINVIATE, nessuna pagina sospesa", r.rinviate > 0 && m.delLotto(id).every((v) => v.stato === "avviata"), { r, stati: m.delLotto(id).map((v) => v.stato) });
    m.esterni.aperti = false;
    m.avanti(60_000);
    await finoAllaFine(m, id);
    prova("job esterno chiuso: il lotto riparte da solo e si conclude", m.delLotto(id).every((v) => v.stato === "conclusa") && m.collisioni() === 0, m.delLotto(id).map((v) => v.stato));
    prova("ogni passo UNA volta anche dopo i rinvii", m.duplicati().length === 0, m.duplicati());
  }
  for (const conc of [2, 3]) {
    const m = porta();
    const id = m.crea(10, conc);
    await finoAllaFine(m, id);
    prova(`lotto 10 con concorrenza ${conc}: nessuna collisione, tutte concluse`, m.collisioni() === 0 && m.delLotto(id).every((v) => v.stato === "conclusa"), { coll: m.collisioni(), stati: m.delLotto(id).map((v) => v.stato) });
  }
  {
    const es = leggi("src/lib/seo-console/factory/esecutore.ts");
    const ps = leggi("src/lib/seo-console/factory/porta-supabase.ts");
    const rs = leggi("src/lib/seo-console/ricerca/server.ts");
    prova("esecutore: la chiave del passo si registra DOPO il permesso (una ricerca rinviata non lascia chiavi orfane)", es.indexOf("const posto = await accedi(") < es.indexOf("porta.registraPasso(l.id, token") && es.indexOf("const posto = await accedi(") > 0);
    prova("esecutore: posto rilasciato sempre (finally)", /finally \{\s*rilasciaPosto\(posto\);/.test(es));
    prova("esecutore: pagine in attesa di ricerca per prime", /pronte\.sort\(\(a, b\) => inRicerca\(a\) - inRicerca\(b\)/.test(es));
    prova(`esecutore: grazia di ${GRAZIA_RICERCA_MS / 1000} s dopo l'avvio di una ricerca`, GRAZIA_RICERCA_MS >= 5_000 && /graziaFino = porta\.adesso\(\) \+ GRAZIA_RICERCA_MS/.test(es));
    prova("porta: stesso controllo della regola AUT-2 (agenti editoriali, in coda/in esecuzione, fornitori veri)", /pagamentiAperti\(\)/.test(ps) && /in\("agente", \[\.\.\.AGENTI_EDITORIALI\]\)/.test(ps) && /in\("agente", \[\.\.\.AGENTI_EDITORIALI\]\)/.test(rs) && /not\("fornitore", "in", "\(simulato,deterministico\)"\)\.limit\(1\)/.test(ps));
  }

  // ───────────────────────── Chiusura del browser / indipendenza dalla console ─────────────────────────
  sezione("Esecuzione indipendente dal browser");
  const rotta = leggi("src/app/api/cron/seo-lotti/route.ts");
  prova("rotta: protetta da CRON_SECRET", /cronAutorizzato\(/.test(rotta) && /CRON_SECRET/.test(rotta));
  prova("rotta: spenta di base (SEO_LOTTI_CRON !== \"1\" → risposta immediata)", /if \(process\.env\.SEO_LOTTI_CRON !== "1"\) \{/.test(rotta));
  prova("rotta: client del servizio, nessuna sessione/cookie", /createAdminClient\(\)/.test(rotta) && !/cookies\(|@\/lib\/supabase\/server/.test(rotta));
  prova("rotta: giro + programmate dentro conServizio", /conServizio\(/.test(rotta) && /giro\(/.test(rotta) && /eseguiProgrammate\(/.test(rotta));
  prova("rotta: maxDuration compatibile (≤ 800 s)", /maxDuration = (\d+)/.test(rotta) && Number(/maxDuration = (\d+)/.exec(rotta)![1]) <= 800);
  prova("rotta: nessun updateTag (vale solo nelle Server Action)", !/updateTag/.test(rotta) && /"rotta"/.test(leggi("src/lib/seo-console/factory/server.ts")));
  const vercel = JSON.parse(leggi("vercel.json")) as { crons?: { path: string; schedule: string }[] };
  prova("vercel.json: cron /api/cron/seo-lotti ogni minuto", vercel.crons?.some((c) => c.path === "/api/cron/seo-lotti" && c.schedule === "* * * * *"));
  prova("vercel.json: cron della Gestione Demo intatto", vercel.crons?.some((c) => c.path === "/api/cron/gestione-demo"));
  const clientFiles = fs.readdirSync("src/app/site-console/(app)/seo-geo/factory", { recursive: true }).map(String);
  prova("nessun componente client avvia l'esecutore", clientFiles.every((f) => !/use client/.test(fs.statSync(`src/app/site-console/(app)/seo-geo/factory/${f}`).isFile() ? leggi(`src/app/site-console/(app)/seo-geo/factory/${f}`) : "")));
  prova("l'esecutore è chiamato solo dalla rotta cron", grepSrc(/\bgiro\(portaSupabase/).every((f) => f.endsWith("api/cron/seo-lotti/route.ts")), grepSrc(/\bgiro\(portaSupabase/));

  // ───────────────────────── Riavvio del processo e passo interrotto ─────────────────────────
  sezione("Riavvio del processo, passo interrotto, checkpoint");
  {
    const m = porta();
    const id = m.crea(3, 1);
    await giro(m.p, { ...OPZIONI_PREDEFINITE, maxPassi: 4 }); // il processo «muore» dopo 4 passi
    const fatti = m.chiamate.size;
    // passo interrotto: chiave registrata senza esito (la funzione è stata uccisa a metà)
    const v1 = m.voci.find((v) => v.lotto === id && v.ordine === 1)!;
    const k = `${v1.id}:${v1.sim.passi[v1.sim.i]}:${v1.sim.revisione}`;
    m.chiavi.set(k, { esito: null, il: m.p.adesso() });
    m.avanti(5 * 60_000);
    await giro(m.p);
    prova("riavvio: il passo interrotto non riparte prima di 16 minuti", !m.chiamate.has(k) && v1.stato === "avviata");
    prova("riavvio: le altre pagine proseguono", m.chiamate.size > fatti);
    m.avanti(12 * 60_000);
    await giro(m.p);
    prova("riavvio: dopo 16 minuti la pagina si SOSPENDE (esito incerto, nessun nuovo tentativo)", v1.stato === "bloccata" && /INCERTO/.test((v1 as unknown as { motivo: string }).motivo) && !m.chiamate.has(k));
    await finoAllaFine(m, id);
    prova("riavvio: nessun passo ripetuto in tutto il lotto", m.duplicati().length === 0, m.duplicati());
    prova("riavvio: le altre due pagine concluse, il lotto NON si dichiara concluso", m.delLotto(id).filter((v) => v.stato === "conclusa").length === 2 && m.lotti.get(id)!.stato === "in_corso");
  }

  // ───────────────────────── Concorrenza: due chiamate del cron insieme ─────────────────────────
  sezione("Concorrenza tra chiamate e scadenza del turno");
  {
    const m = porta();
    const id = m.crea(6, 3);
    const [a, b] = await Promise.all([giro(m.p), giro(m.p)]);
    prova("due giri insieme: uno solo ottiene il turno", [a[0].turno, b[0].turno].filter(Boolean).length === 1, [a, b]);
    prova("due giri insieme: nessun passo doppio", m.duplicati().length === 0);
    // turno tenuto da una chiamata «morta»: nessuno lavora finché non scade, poi si riparte
    const l = m.lotti.get(id)!;
    l.token = "morto";
    l.tokenFino = m.p.adesso() + 870_000;
    const prima = m.chiamate.size;
    const r = await giro(m.p);
    prova("turno occupato: il giro non lavora", !r[0].turno && m.chiamate.size === prima);
    m.avanti(871_000);
    const r2 = await giro(m.p);
    prova("turno scaduto: il giro successivo riprende", r2[0].turno && m.chiamate.size > prima);
    prova("turno sempre rilasciato a fine giro", l.token === null);
  }

  // ───────────────────────── Errori: pagina, fornitore, economici, eccezioni ─────────────────────────
  sezione("Errore su una sola pagina, fornitore, budget, costi incerti, eccezioni");
  {
    const m = porta();
    const id = m.crea(5, 2, { 3: { redazione: ["pagina"] } });
    await finoAllaFine(m, id);
    const v = m.delLotto(id);
    prova("errore di pagina: solo quella pagina sospesa", v.filter((x) => x.stato === "bloccata").length === 1 && v.find((x) => x.ordine === 3)!.stato === "bloccata", v.map((x) => x.stato));
    prova("errore di pagina: le altre 4 concluse", v.filter((x) => x.stato === "conclusa").length === 4);
    prova("errore di pagina: motivo spiegato", /H1 mancante/.test((v.find((x) => x.ordine === 3) as unknown as { motivo: string }).motivo));
    prova("errore di pagina: il lotto resta in corso (non concluso, non fermato)", m.lotti.get(id)!.stato === "in_corso");
  }
  {
    const m = porta();
    const id = m.crea(4, 1, { 1: { ricerca: ["fornitore"] }, 2: { ricerca: ["fornitore"] }, 3: { ricerca: ["fornitore"] } });
    await finoAllaFine(m, id, 50);
    prova("3 errori consecutivi del fornitore: lotto FERMATO", m.lotti.get(id)!.stato === "fermato" && /3 errori consecutivi del fornitore/.test(m.lotti.get(id)!.motivo ?? ""), m.lotti.get(id));
    prova("fermato: la quarta pagina non è partita oltre il primo passo", m.delLotto(id).find((x) => x.ordine === 4)!.sim.i <= 1);
  }
  {
    const m = porta();
    const id = m.crea(4, 1, { 1: { ricerca: ["fornitore"] }, 2: { ricerca: ["fornitore"] } });
    await finoAllaFine(m, id);
    prova("2 errori del fornitore poi un successo: il contatore si azzera", m.lotti.get(id)!.errori === 0 && m.lotti.get(id)!.stato === "in_corso");
  }
  {
    const m = porta();
    const id = m.crea(4, 2, { 2: { pianificazione: ["economica"] } });
    await finoAllaFine(m, id, 50);
    const l = m.lotti.get(id)!;
    prova("budget insufficiente (tetto del lotto): lotto FERMATO con anomalia economica", l.stato === "fermato" && /Anomalia economica/.test(l.motivo ?? ""), l);
    const dopo = m.chiamate.size;
    await giro(m.p);
    prova("lotto fermato: nessun passo nuovo", m.chiamate.size === dopo);
  }
  {
    const m = porta();
    const id = m.crea(3, 2);
    m.incerti.set(id, "job «redazione» senza costo effettivo");
    await giro(m.p);
    prova("costo INCERTO: il lotto si ferma senza alcun passo", m.lotti.get(id)!.stato === "fermato" && /INCERTO/.test(m.lotti.get(id)!.motivo ?? "") && m.chiamate.size === 0);
    m.lotti.get(id)!.stato = "in_corso"; // una persona riprende SENZA chiudere il costo incerto
    await giro(m.p);
    prova("costo ancora incerto: il lotto si riferma (mai «zero» automatico)", m.lotti.get(id)!.stato === "fermato" && m.chiamate.size === 0);
  }
  {
    const m = porta();
    const id = m.crea(2, 1, { 1: { contesto: ["eccezione"] } });
    await giro(m.p);
    const c = [...m.chiavi.entries()].find(([k]) => k.startsWith("1:contesto"));
    prova("eccezione nel passo: esito registrato, turno rilasciato", c?.[1].esito?.startsWith("errore:") && m.lotti.get(id)!.token === null);
    m.guasti.voci = true;
    const r = await giro(m.p);
    prova("eccezione di sistema (lettura voci): lotto fermato, turno rilasciato", r[0].stato === "fermato" && /Anomalia di sistema/.test(r[0].fermato ?? "") && m.lotti.get(id)!.token === null);
  }
  {
    const m = porta();
    const id = m.crea(2, 1, { 1: { contesto: ["conflitto"] } });
    await giro(m.p);
    prova("conflitto (passo già in esecuzione altrove): nessun errore contato, lotto in corso", m.lotti.get(id)!.errori === 0 && m.lotti.get(id)!.stato === "in_corso");
  }

  // ───────────────────────── Sospensione per i fatti, approvazione, ripresa ─────────────────────────
  sezione("Sospensione per verifica delle fonti e ripresa dopo l'approvazione");
  {
    const m = porta();
    const id = m.crea(4, 2, { 2: { verifica_fonti: ["attesa"] } });
    await finoAllaFine(m, id, 400);
    const v2 = m.delLotto(id).find((x) => x.ordine === 2)!;
    prova("fatti da approvare: la pagina è PARCHEGGIATA (avviata, in attesa di una persona)", v2.stato === "avviata" && v2.sim.stato === "attesa_persona");
    prova("fatti da approvare: le altre pagine concluse", m.delLotto(id).filter((x) => x.stato === "conclusa").length === 3);
    const r = await giro(m.p);
    prova("giro con pagina parcheggiata: conteggiata, nessun passo", r[0]?.parcheggiate === 1 && r[0]?.passi === 0, { r, lotto: m.lotti.get(id) });
    v2.sim.stato = "in_corso"; // la persona approva i fatti → seo_elaborazione_riprendi
    await finoAllaFine(m, id);
    prova("dopo l'approvazione: la pagina riparte dal checkpoint e si conclude", v2.stato === "conclusa" && m.lotti.get(id)!.stato === "concluso");
    prova("dopo l'approvazione: nessun passo ripetuto", m.duplicati().length === 0);
  }

  // ───────────────────────── Arresto volontario e finestre ─────────────────────────
  sezione("Arresto volontario, finestra di avvio, limite di passi");
  {
    const m = porta();
    const id = m.crea(5, 2);
    await giro(m.p);
    const fatti = m.chiamate.size;
    m.lotti.get(id)!.stato = "fermato"; // seo_lotto_ferma
    m.avanti(60_000);
    await giro(m.p);
    prova("arresto volontario: nessun passo nuovo", m.chiamate.size === fatti);
    m.lotti.get(id)!.stato = "in_corso"; // seo_lotto_riprendi
    await finoAllaFine(m, id);
    prova("ripresa: il lotto si conclude senza ripetere passi", m.lotti.get(id)!.stato === "concluso" && m.duplicati().length === 0);
  }
  {
    const m = porta();
    m.crea(10, 3);
    const r = await giro(m.p);
    // finestra di 60 s con passi da 20 s: ogni «lavoratore» avvia al massimo 3 passi (0, 20, 40 s) → ≤ 9 passi con 3 lavoratori in parallelo
    prova("finestra di avvio: nessun passo nuovo dopo 60 s dall'inizio del giro", r[0].passi <= 9 && r[0].passi > 0, r[0].passi);
    const m2 = porta();
    m2.crea(50, 3);
    const r2 = await giro(m2.p, { ...OPZIONI_PREDEFINITE, finestraAvvioMs: 10 ** 9 });
    prova("limite di 40 passi per giro", r2[0].passi === 40, r2[0].passi);
  }

  // ───────────────────────── Traduzione dello stato del motore ─────────────────────────
  sezione("Stato del lavoro dal motore (elaborazione 0149 e revisione A1)");
  {
    const adesso = Date.UTC(2026, 11, 20, 10);
    const e = lavoroDaElaborazione({ stato: "in_corso", passi: { contesto: { esito: "completato" } }, in_esecuzione_fino: new Date(adesso + 60_000).toISOString(), revisione: 7, errore: null, passo: null } as never, 3, adesso);
    prova("elaborazione: passo successivo e «vivo» col gettone valido", e.passo === "ricerca" && e.vivo && e.revisione === 7003, e);
    const e2 = lavoroDaElaborazione({ stato: "in_attesa_verifica_fonti", passi: {}, in_esecuzione_fino: null, revisione: 2, errore: null, passo: null } as never, 1, adesso);
    prova("elaborazione: in attesa delle fonti = attesa di una persona", e2.stato === "attesa_persona" && !e2.vivo);
    const job = (agente: string, stato: string, min = 30) => ({ agente, stato, errore: stato === "fallito" ? "timeout del fornitore" : null, creato_il: new Date(adesso - min * 60_000).toISOString(), fornitore: "anthropic", costo_effettivo_usd: 0.01 });
    const r1 = lavoroDaRevisione([job("ricerca-tecnica", "completato"), job("pianificazione", "completato")], 1, adesso);
    prova("revisione: prossimo agente della pipeline", r1.stato === "in_corso" && r1.passo === PIPELINE_BOZZA[2] && !r1.vivo, r1);
    prova("revisione: job in esecuzione recente = vivo", lavoroDaRevisione([job("ricerca-tecnica", "in_esecuzione", 2)], 1, adesso).vivo);
    prova("revisione: job in esecuzione vecchio = non vivo (lo gestisce il controllo degli incerti)", !lavoroDaRevisione([job("ricerca-tecnica", "in_esecuzione", 30)], 1, adesso).vivo);
    prova("revisione: qa in attesa di revisione = completata (proposta pronta)", lavoroDaRevisione([job("qa", "in_attesa_di_revisione")], 1, adesso).stato === "completata");
    prova("revisione: ultimo job fallito = fallita col motivo", lavoroDaRevisione([job("ricerca-tecnica", "fallito")], 1, adesso).motivo === "timeout del fornitore");
  }

  // ───────────────────────── Regole pure ─────────────────────────
  sezione("Regole: titoli, generi, priorità, composizione, V1");
  prova("titolo pulito: Magazine con categoria", titoloPulito("Magazine, categoria «Normativa»: Novità sugli appalti") === "Novità sugli appalti", titoloPulito("Magazine, categoria «Normativa»: Novità sugli appalti"));
  prova("titolo pulito: glossario", titoloPulito("Nuova voce di glossario: Garanzia provvisoria") === "Garanzia provvisoria");
  prova("genere da URL", genereDa("/guide/x") === "guida" && genereDa("/glossario/x") === "glossario" && genereDa("/magazine/x") === "magazine" && genereDa("/confronti/x") === "nuova_pagina" && genereDa("/x", null, true) === "revisione_registro" && genereDa("/x", "aggiornamento") === "aggiornamento_cms");
  prova("priorità", prioritaNumero("P1") === 1 && prioritaNumero("P3") === 3 && prioritaNumero(9) === 5);
  const voce = (url: string, genere = "guida" as const) => ({ url, genere, titolo: "t", keyword: "k", priorita: 1, stima: 0.8 });
  prova("V1: pagine di singole gare vietate", V1.test("/gare/123") && V1.test("/bandi") && V1.test("/appalti/x") && !V1.test("/guide/gare-pulizia"));
  prova("composizione: V1, doppioni, lotto aperto, già online", (() => {
    const e = controllaComposizione([voce("/gare/roma"), voce("/guide/a"), voce("/guide/a"), voce("/guide/b"), voce("/guide/offerta-tecnica-gara-appalto")], new Set(["/guide/b"]), new Set(["/guide/offerta-tecnica-gara-appalto"]));
    return e.some((x) => /V1/.test(x)) && e.some((x) => /ripetuta/.test(x)) && e.some((x) => /altro lotto aperto/.test(x)) && e.some((x) => /esiste già/.test(x));
  })());
  prova("composizione: oltre 50 pagine rifiutato", controllaComposizione(Array.from({ length: 51 }, (_, i) => voce(`/guide/p${i}`)), new Set(), new Set()).some((x) => /da 1 a 50/.test(x)));
  prova("composizione: lotto valido", controllaComposizione([voce("/guide/a"), voce("/guide/b")], new Set(), new Set()).length === 0);

  sezione("Regole: errori, spesa per pagina, scenari");
  prova("classe economica", ["seo: tetto del lotto «x» raggiunto", "budget della categoria contenuti raggiunto (il margine comune non è autorizzato)", "Produzione editoriale ferma: 1 job con esito o costo NON chiuso", "tetto mensile del motore"].every((m) => classificaErrore(m) === "economica"));
  prova("classe fornitore", ["Anthropic 529 overloaded", "429 rate limit", "fetch failed", "ECONNRESET"].every((m) => classificaErrore(m) === "fornitore"));
  prova("classe sistemica", ["interruttore del motore spento", "serve un amministratore"].every((m) => classificaErrore(m) === "sistemica" || classificaErrore(m) === "economica"));
  prova("classe pagina (spesa autorizzata della pagina insufficiente = solo quella pagina)", classificaErrore("spesa autorizzata insufficiente per il passo") === "pagina" && classificaErrore("controlli non superati") === "pagina");
  prova("spesa per pagina: stima × (1 + margine)", (() => {
    const a = autorizzatoPagina(0.8, 0.25, 0.7);
    return a.ok && a.usd === 1;
  })());
  prova("spesa per pagina: stima del motore oltre il margine → la pagina aspetta", !autorizzatoPagina(0.26, 0.25, 0.5).ok);
  const sc = scenari([0.8, 0.8, 0.26, 0.63, 0.66]);
  prova("scenari del pilota (realistico 3,15)", sc.realistico === 3.15 && sc.prudenziale === 5.04 && sc.massimo > sc.prudenziale, sc);
  prova("scenari: il costo eccezionale del primo DGUE non è la media", scenari(Array(50).fill(0.66)).realistico < 50 * 3.53 / 2);

  sezione("Regole: centro di revisione");
  const fatti = [
    { id: 1, verifica: "verificato", revisione: "da_rivedere", testo: "a" },
    { id: 2, verifica: "non_trovato", revisione: "da_rivedere", testo: "b" },
    { id: 3, verifica: "verificato", revisione: "approvato", testo: "c" },
  ];
  const fa = fattiApprovabili(fatti, [1, 2, 3, 99, 1]);
  prova("fatti: solo VERIFICATI e da rivedere; esclusi con motivo", fa.approvabili.map((f) => f.id).join() === "1" && fa.esclusi.length === 3 && fa.esclusi.some((e) => e.id === 2 && /non verificato/.test(e.motivo)), fa);
  prova("frase di conferma con il numero esatto", fraseConferma("APPROVO", 3, "FATTI") === "APPROVO 3 FATTI" && fraseConferma("PUBBLICA", 12, "PAGINE") === "PUBBLICA 12 PAGINE");
  const fg = figureDecidibili([{ id: "a", stato: "bozza" }, { id: "b", stato: "approvato" }], ["a", "b", "c"]);
  prova("figure: solo quelle in bozza", fg.ok.join() === "a" && fg.esclusi.length === 2);
  prova("perché non è pronta: spiegazioni", /fatti verificati da approvare/.test(perche({ statoVoce: "avviata", statoElaborazione: "in_attesa_verifica_fonti", fattiDaRivedere: 2 })) && /Sospesa: x/.test(perche({ statoVoce: "bloccata", motivoVoce: "x" })) && /Controlli non superati/.test(perche({ statoVoce: "avviata", bloccantiCms: ["H1 mancante"] })) && /approvazione editoriale/.test(perche({ statoVoce: "conclusa" })));
  const av = avanzamento([{ stato: "conclusa" }, { stato: "esclusa" }, { stato: "avviata" }, { stato: "bloccata" }]);
  prova("avanzamento: escluse fuori dal denominatore", av.percentuale === 33 && av.bloccate === 1, av);
  prova("ora di Roma: inverno UTC+1", istanteDaOraRoma("2026-12-20T10:00")?.toISOString() === "2026-12-20T09:00:00.000Z");
  prova("ora di Roma: estate UTC+2", istanteDaOraRoma("2026-07-01T10:00")?.toISOString() === "2026-07-01T08:00:00.000Z");
  prova("ora di Roma: ora inesistente (cambio d'ora) rifiutata", istanteDaOraRoma("2026-03-29T02:30") === null && istanteDaOraRoma("10:00") === null);

  // ───────────────────────── Collegamenti interni ─────────────────────────
  sezione("Collegamenti interni: nessun link a pagine inesistenti o non online");
  const sitemap = leggi("src/app/sitemap.ts");
  const rotteSitemap = /OMNIA_AI_ROUTES[^=]*=\s*\[([\s\S]*?)\]/.exec(sitemap)?.[1].match(/"\/[^"]*"/g)?.map((x) => x.slice(1, -1)) ?? [];
  prova("ROTTE_FISSE = OMNIA_AI_ROUTES della sitemap", rotteSitemap.length > 0 && [...ROTTE_FISSE].sort().join() === [...new Set(rotteSitemap)].sort().join(), { rotteSitemap, ROTTE_FISSE });
  const d = { contenuto: { blocchi: [{ tipo: "paragrafo", testo: "Vedi [guida](/guide/dgue-compilazione#a) e [x](/guide/inesistente) e [p](/piani?x=1)" }, { tipo: "collegamenti", voci: [{ rif: "/glossario/rup" }, { rif: "/settori/inesistente" }] }] }, collegamenti: ["/magazine/categoria/normativa"] } as never;
  prova("percorsi interni estratti (testo, blocchi, scelti)", percorsiInterni(d).sort().join() === ["/glossario/rup", "/guide/dgue-compilazione", "/guide/inesistente", "/magazine/categoria/normativa", "/piani", "/settori/inesistente"].join(), percorsiInterni(d));
  prova("inesistenti segnalati (sotto-archivi di categoria ammessi)", percorsiInesistenti(d, percorsiEsistenti(["/guide/dgue-compilazione"])).sort().join() === "/guide/inesistente,/settori/inesistente");
  const inRevisione = REGISTRO.find((r) => r.stato !== "pubblicata");
  if (inRevisione) {
    const d2 = { contenuto: { blocchi: [{ tipo: "paragrafo", testo: `[r](${inRevisione.url})` }] } } as never;
    prova("pubblicazione: una pagina del registro in revisione NON è online", collegamentiNonOnline(d2, []).includes(inRevisione.url) && percorsiInesistenti(d2, percorsiEsistenti([])).length === 0);
  }
  prova("pubblicazione: bozza del CMS non online finché non è nel gruppo", collegamentiNonOnline({ contenuto: { blocchi: [{ tipo: "paragrafo", testo: "[b](/guide/nuova)" }] } } as never, []).length === 1 && collegamentiNonOnline({ contenuto: { blocchi: [{ tipo: "paragrafo", testo: "[b](/guide/nuova)" }] } } as never, ["/guide/nuova"]).length === 0);
  const wf = leggi("src/lib/seo-console/cms/workflow.ts");
  prova("workflow: link inesistente = controllo BLOCCANTE", /const b = \([^)]*\) => out\.push\(\{[^}]*livello: "bloccante"/.test(wf) && /for \(const p of percorsiInesistenti\([^\n]*\) b\("collegamenti", `collegamento interno/.test(wf));

  // ───────────────────────── Proposta dei primi lotti ─────────────────────────
  sezione("Proposta dei primi lotti (allegato A ricontrollato)");
  const tot = totaliProposta();
  // 86-bis: 2 guide sospese per sovrapposizione con pagine online (SOSPESE_SOVRAPPOSIZIONE): 32 nuove nei lotti
  prova("32 pagine nuove nei lotti + 2 sospese per sovrapposizione + 12 miglioramenti", tot.nuove === 32 && SOSPESE_SOVRAPPOSIZIONE.length === 2 && tot.miglioramenti === 12 && tot.interventi === 44, tot);
  const [pil, l2, l3, com] = LOTTI_PROPOSTI;
  prova("sequenza: pilota 5, lotto 2 da 10, lotto 3 da 17, commerciale 11 + home fuori A1", pil.voci.length === 5 && l2.voci.length === 10 && l3.voci.length === 17 && com.voci.length === 11 && FUORI_A1.length === 1);
  prova("pilota rappresentativo: guida, confronto, Magazine, glossario", new Set(pil.voci.map((v) => v.genere)).size >= 4);
  const tutte = LOTTI_PROPOSTI.flatMap((l) => l.voci);
  prova("nessun URL ripetuto tra i lotti", new Set(tutte.map((v) => v.url)).size === tutte.length);
  prova("vincolo V1 rispettato in tutta la proposta", tutte.every((v) => !V1.test(v.url)));
  const registro = new Set(REGISTRO.map((r) => r.url));
  prova("pagine nuove: nessuna esiste già nel registro", LOTTI_PROPOSTI.filter((l) => l.chiave !== "commerciale").flatMap((l) => l.voci).every((v) => !registro.has(v.url)), LOTTI_PROPOSTI.flatMap((l) => l.voci).filter((v) => v.genere !== "revisione_registro" && registro.has(v.url)).map((v) => v.url));
  prova("miglioramenti: tutti pagine del registro (percorso A1)", com.voci.every((v) => registro.has(v.url) && v.genere === "revisione_registro"), com.voci.filter((v) => !registro.has(v.url)).map((v) => v.url));
  prova("composizione di ogni lotto proposto valida", LOTTI_PROPOSTI.every((l) => controllaComposizione(l.voci.map((v) => ({ ...v, stima: PREVENTIVO_GENERE[v.genere] })), new Set(), registro).length === 0));
  prova("/guide/dgue-compilazione (già online nel CMS) non riproposta", !tutte.some((v) => v.url === "/guide/dgue-compilazione"));

  // ───────────────────────── Migrazione 0156, azioni, console ─────────────────────────
  sezione("Migrazione 0156, ripristino, azioni e console");
  const mig = leggi("supabase/migrations/0156_seo_lotti.sql");
  prova("0156: margine comune SOLO se autorizzato (margineAutorizzato)", /margineAutorizzato/.test(mig) && /il margine comune non è autorizzato/.test(mig));
  prova("0156: tetto del lotto nello stesso blocco atomico di seo_job_crea", /tetto del lotto/.test(mig) && /pg_advisory_xact_lock/.test(mig));
  prova("0156: costo incerto del lotto blocca nuovi job", /seo_lotto_incerti/.test(mig));
  prova("0156: chiave di idempotenza dei passi unica", /chiave text[^,]*unique/.test(mig));
  prova("0156: V1 nel database", /\(gare\|bandi\|bando\|gara\|appalti\|avvisi\)/.test(mig));
  prova("0156: RLS forzata, GRANT select ad authenticated, nessuna scrittura diretta", /alter table public\.%I force row level security/.test(mig) && /grant select on public\.%I to authenticated/.test(mig) && !/grant (all|insert|update|delete)[^;]*to (authenticated|anon)/i.test(mig));
  prova("0156: avvio, approvazioni e programmazione solo da persona (seo_richiedi_umano)", ["seo_lotto_crea", "seo_lotto_avvia", "seo_lotto_riprendi", "seo_pubblicazione_programma"].every((f) => new RegExp(`function public\\.${f}\\([\\s\\S]*?seo_richiedi_umano`).test(mig)));
  prova("ripristino e verifiche presenti", fs.existsSync("supabase/proposte/seo_lotti_0156_rollback.sql") && /-- DOPO/.test(leggi("supabase/proposte/seo_lotti_0156_verifiche.sql")));
  const azioni = leggi("src/app/site-console/azioni/seo-factory.ts");
  const esportate = [...azioni.matchAll(/export async function (\w+)\(/g)].map((x) => x[1]);
  const corpi = azioni.split(/export async function /).slice(1);
  prova("azioni: ognuna richiede un amministratore", corpi.length === esportate.length && corpi.every((c) => /richiediAdminAzione\(\)/.test(c.slice(0, 400))), esportate);
  prova("azioni: spesa con «AUTORIZZO», approvazioni con frase numerata, pubblicazione con «PUBBLICA n PAGINE»", /"AUTORIZZO"/.test(azioni) && /fraseConferma\("PUBBLICA"/.test(azioni) && /fattiApprovabili\(/.test(azioni) && /figureDecidibili\(/.test(azioni));
  prova("azioni: nessuna chiamata a pagamento diretta (niente avanzaUnPasso o fornitori)", !/avanzaUnPasso|anthropic|openai|dataforseo/i.test(azioni));
  prova("azioni: revisioni del registro = solo proposta (nessuna scrittura nel repository)", !/writeFile|fs\./.test(azioni) && !/registro\.ts/.test(azioni));
  const corpoAvvia = azioni.split("export async function avviaLotto")[1].split("export async function")[0];
  const iConferma = corpoAvvia.indexOf('if (conferma(form) !== "AUTORIZZO")');
  prova("avvio del lotto: «AUTORIZZO» controllato PRIMA di seo_lotto_avvia e dell'avvio delle pagine", iConferma > 0 && iConferma < corpoAvvia.indexOf("seo_lotto_avvia") && iConferma < corpoAvvia.indexOf("avviaVoci("));
  const corpoPubblica = azioni.split("export async function pubblicaPagine")[1].split("export async function")[0];
  prova("pubblicazione multipla: frase «PUBBLICA n PAGINE» controllata PRIMA di pubblicare", corpoPubblica.indexOf("conferma(form) !== attesa") > 0 && corpoPubblica.indexOf("conferma(form) !== attesa") < corpoPubblica.indexOf("pubblicaGruppo("));
  const imp = leggi("src/app/site-console/azioni/seo-impostazioni.ts");
  prova("budget: margine autorizzato solo con «MARGINE»", /"MARGINE"/.test(imp) && /margineAutorizzato: margine/.test(imp));
  prova("navigazione: voce Editorial Factory", /id: "factory", href: "\/seo-geo\/factory"/.test(leggi("src/app/site-console/_componenti/seo-geo/comuni.tsx")));
  prova("approvazione editoriale ≠ pubblicazione (approvaPagine non pubblica)", /Nulla è stato pubblicato/.test(azioni) && !/approvaPagine[\s\S]{0,2500}pubblicaGruppo/.test(azioni.split("export async function pubblicaPagine")[0]));

  // ───────────────────────── Correzioni dal collaudo reale delle immagini (report 84 §6) ─────────────────────────
  sezione("Correzioni del report 84: stima delle immagini, soggetti di apertura, versioni delle figure, variante da 1536 px");
  const cfgV = CONFIG_VISUAL_PREDEFINITA;
  prova("1. token in uscita calibrati: high 1400, medium 600, low 300", TOKEN_USCITA.high.larga === 1400 && TOKEN_USCITA.high.quadrata === 1400 && TOKEN_USCITA.medium.larga === 600 && TOKEN_USCITA.low.larga === 300);
  const stimaHigh = stimaImmagine(cfgV, "16:9", 600);
  prova("1. stima high ≈ 0,05 USD e copre i 1372 token misurati con il margine ×1,2", stimaHigh >= (1372 * 30 * 1.2) / 1e6 && stimaHigh <= 0.06, stimaHigh);
  prova("1. prezzi 2.6 verificati il 20/12/2026 (uscita 30, ingresso 8 USD/M)", ["gpt-image-2.6-sunburst", "gpt-image-2.6-flare"].every((m) => PREZZI_IMMAGINI[m].verificato && PREZZI_IMMAGINI[m].verificatoIl === "2026-12-20" && PREZZI_IMMAGINI[m].uscitaPerMilione === 30 && PREZZI_IMMAGINI[m].ingressoPerMilione === 8));
  prova("1. preventivi dei lotti con l'immagine a 0,05 USD", COSTO_IMMAGINE_APERTURA_USD === 0.05 && PREVENTIVO_GENERE.guida === 0.59 && PREVENTIVO_GENERE.magazine === 0.59 && PREVENTIVO_GENERE.nuova_pagina === 0.59);
  const dPulizie = descrizioneHero("Come leggere il capitolato di una gara di pulizie", { keyword: "capitolato pulizie", url: "/magazine/come-leggere-capitolato-pulizie" });
  const dSoccorso = descrizioneHero("Soccorso istruttorio e offerta tecnica", { keyword: "soccorso istruttorio offerta tecnica", url: "/guide/soccorso-istruttorio-offerta-tecnica" });
  prova("2. soggetto dal tema: pulizie → carrello, secchio, spruzzino (il settore vince sul documento)", /carrello delle pulizie/.test(dPulizie) && /spruzzino/.test(dPulizie), dPulizie);
  prova("2. soggetto dal tema: soccorso istruttorio → salvagente (ordine nel titolo)", /Soggetto principale: un salvagente/.test(dSoccorso), dSoccorso);
  prova("2. divieti mantenuti e descrizione ammessa (niente numeri, scritte, loghi)", [dPulizie, dSoccorso].every((d) => descrizioneAmmessa(d) === null && /Nessuna persona, nessun robot, nessun cervello digitale, nessun circuito/.test(d)));
  prova("2. le descrizioni non usano chiamate: funzione pura e deterministica", descrizioneHero("Le buste di gara", { url: "/guide/buste-di-gara" }) === descrizioneHero("Le buste di gara", { url: "/guide/buste-di-gara" }));
  const heroLotti = LOTTI_PROPOSTI.map((l) => descrizioniTroppoSimili(l.voci.filter((v) => v.genere !== "glossario" && v.genere !== "revisione_registro").map((v) => ({ url: v.url, descrizione: descrizioneHero(v.titolo, { keyword: v.keyword, url: v.url }) }))));
  prova("2. nessuna coppia troppo simile nei lotti proposti", heroLotti.every((x) => x.length === 0), heroLotti);
  const generiche = descrizioniTroppoSimili([{ url: "/a", descrizione: descrizioneHero("Guida A") }, { url: "/b", descrizione: descrizioneHero("Guida B") }, { url: "/c", descrizione: dPulizie }]);
  prova("2. controllo: pagine senza tema distinto segnalate, le altre no", generiche.length === 1 && generiche[0].a === "/a" && generiche[0].b === "/b", generiche);
  prova("2. il motore passa keyword e URL al piano visivo", /pianoDeterministico\([^)]*\{ keyword: x\.lavoro\.keywordPrincipale, url: x\.contenuto\.url \}\)/.test(leggi("src/lib/seo-console/visual/server.ts")));
  prova("2. avviso delle immagini simili nella pagina del lotto e nella proposta", /descrizioniTroppoSimili\(/.test(leggi("src/app/site-console/(app)/seo-geo/factory/[id]/page.tsx")) && /descrizioniTroppoSimili\(/.test(leggi("src/app/site-console/(app)/seo-geo/factory/page.tsx")));
  const pv = leggi("src/app/site-console/(app)/seo-geo/contenuti/[id]/visual/page.tsx");
  prova("3. figure: «Versioni precedenti» con miniatura, stato, costo, Approva e Ritira", /Versioni precedenti \(\{versioni\.length - 1\}\)/.test(pv) && /versioni\.slice\(1\)\.map\(\(p\) =>/.test(pv) && /seo-geo\/visual\/\$\{p\.id\}\?w=480/.test(pv) && /value=\{p\.id\}[\s\S]{0,200}value="approvato"/.test(pv) && /value=\{p\.id\}[\s\S]{0,200}value="ritirato"/.test(pv) && /p\.costo_usd/.test(pv));
  prova("4. varianti 480, 960 e 1536 px", LARGHEZZE.join() === "480,960,1536");
  const sim = await generaSimulata("16:9");
  const ott = await ottimizza(sim.png, "16:9", true);
  prova("4. un'immagine 1536×1024 produce 480/960/1536 in WebP", ott.varianti.map((v) => v.larghezza).join() === "480,960,1536" && ott.varianti.every((v) => v.mime === "image/webp"), ott.varianti.map((v) => v.larghezza));
  const pr = leggi("src/components/omnia-ai/seo/pagina-registro.tsx");
  prova("4. srcset delle pagine dalle varianti SALVATE di ogni figura (le pagine già pubblicate non cambiano)", /srcSet=\{varianti\.length \? varianti\.map\(\(w\) => `\$\{src\}\?w=\$\{w\} \$\{w\}w`\)/.test(pr) && /sizes=\{varianti\.length \? "\(max-width: 900px\) 100vw, 880px"/.test(pr));

  for (const r of tempi) console.log(`  · ${r}`);
  // ───────────────────────── Correzioni del collaudo sullo staging (85-bis) ─────────────────────────
  sezione("Correzioni del collaudo sullo staging: categoria Magazine, programmazione, arresto");
  prova("D3: categoria dichiarata nell'opportunità", categoriaMagazineDaTesto("Magazine, categoria «Guide pratiche»: come leggere il capitolato") === "guide");
  prova("D3: categoria inesistente → nessuna", categoriaMagazineDaTesto("Magazine, categoria «Curiosità»: x") === null);
  prova("D3: nessuna categoria nominata → nessuna (decide una persona)", categoriaMagazineDaTesto("Come leggere il capitolato di una gara di pulizie") === null);
  prova("D3: due categorie nominate → nessuna", categoriaMagazineDaTesto("tra «Normativa» e «Sentenze»") === null);
  const srvElab = fs.readFileSync("src/lib/seo-console/elaborazione/server.ts", "utf8");
  prova("D3: la bozza del Magazine riceve la categoria dal contesto", /el\.tipo === "magazine" && !categoriaMagazineValida\(bozza\.categoria\)/.test(srvElab) && /categoriaMagazineDaTesto\(`\$\{el\.contesto\.titolo\}/.test(srvElab));
  const azFactory = fs.readFileSync("src/app/site-console/azioni/seo-factory.ts", "utf8");
  const corpoProgramma = azFactory.slice(azFactory.indexOf("export async function programmaPagine"), azFactory.indexOf("export async function programmaPagine") + 600);
  prova("D2: programmare con il CMS pubblico spento è rifiutato", corpoProgramma.includes("if (!pubblicazioneSulSitoAttiva()) return { ok: false, messaggio: MESSAGGIO_PUBBLICAZIONE_SPENTA }"));
  const srvFactory = fs.readFileSync("src/lib/seo-console/factory/server.ts", "utf8");
  const corpoEsegui = srvFactory.slice(srvFactory.indexOf("export async function eseguiProgrammate"), srvFactory.indexOf("export async function eseguiProgrammate") + 500);
  prova("D2: il cron non esegue le programmazioni con il CMS pubblico spento", corpoEsegui.includes("if (!pubblicazioneSulSitoAttiva()) return { eseguite: 0, scartate: 0, verificate: 0 }"));
  // Riserva per pagina e stima del motore (85-bis): le stime REALI del motore sulle 5 pagine del pilota (21/12, produzione, sola lettura)
  const stimeMotorePilota: Record<string, number> = { "/guide/soccorso-istruttorio-offerta-tecnica": 1.2615, "/guide/buste-di-gara": 1.2688, "/confronti/software-gare-o-consulente": 1.2626, "/magazine/come-leggere-capitolato-pulizie": 1.2625, "/glossario/fvoe": 0.5146 };
  const pilotaR = LOTTI_PROPOSTI.find((l) => l.chiave === "pilota")!;
  const autorizzazioni = pilotaR.voci.map((v) => ({ url: v.url, a: autorizzatoPagina(riservaVoce(v.genere, MARGINE_PAGINA_PREDEFINITO), MARGINE_PAGINA_PREDEFINITO, stimeMotorePilota[v.url]) }));
  prova("riserva: ogni pagina del pilota si collega con la stima vera del motore (riserva × 1,25 ≥ stima)", autorizzazioni.every((x) => x.a.ok), autorizzazioni.filter((x) => !x.a.ok));
  prova("riserva: con il vecchio preventivo per pagina il pilota si bloccava (regressione documentata)", pilotaR.voci.every((v) => !autorizzatoPagina(v.genere === "guida" ? 0.59 : v.genere === "glossario" ? 0.26 : v.genere === "magazine" ? 0.42 : 0.45, 0.25, stimeMotorePilota[v.url]).ok));
  const riservaPilota = Math.round(pilotaR.voci.reduce((s, v) => s + riservaVoce(v.genere, MARGINE_PAGINA_PREDEFINITO), 0) * 100) / 100;
  prova("riserva del pilota 4,60 USD: un tetto di 5 USD è ammesso (tetto ≥ riserva)", riservaPilota === 4.6, riservaPilota);
  prova("preventivo realistico del pilota 2,62 USD", realisticoDi(pilotaR.voci.map((v) => v.genere)) === 2.62, realisticoDi(pilotaR.voci.map((v) => v.genere)));
  const azF = fs.readFileSync("src/app/site-console/azioni/seo-factory.ts", "utf8");
  prova("le voci dei lotti salvano la riserva, non il preventivo realistico", (azF.match(/stima: riservaVoce\(/g) ?? []).length === 2 && !/stima: PREVENTIVO_GENERE/.test(azF));

  const m0156 = fs.readFileSync("supabase/migrations/0156_seo_lotti.sql", "utf8");
  const corpoPasso = m0156.slice(m0156.indexOf("function public.seo_lotto_passo_registra"), m0156.indexOf("function public.seo_lotto_passo_esito"));
  prova("D4: la registrazione del passo blocca il lotto (for share) e rilegge lo stato dopo un «Ferma»", /from public\.seo_lotti where id = p_lotto for share;/.test(corpoPasso));

  // ───────────────────────── Revisione del primo lotto reale (21/12): sigle tonde, frasi di servizio, ripresa dopo le figure ─────────────────────────
  sezione("Revisione del primo lotto reale: sigle tra parentesi tonde, frasi di servizio, ripresa dopo le figure");
  {
    prova("«(R37)» e «(R37, R38)» spariscono con lo spazio prima", senzaSigle("dai documenti di gara (R35). Poi") === "dai documenti di gara. Poi" && senzaSigle("costi (R37, R38; C2).") === "costi.", senzaSigle("costi (R37, R38; C2)."));
    prova("«(art. 93, comma 1, R41)» → «(art. 93, comma 1)»", senzaSigle("commissione (art. 93, comma 1, R41).") === "commissione (art. 93, comma 1).", senzaSigle("commissione (art. 93, comma 1, R41)."));
    prova("«(R41, art. 93)» → «(art. 93)»", senzaSigle("seggio (R42; art. 93, comma 7)") === "seggio (art. 93, comma 7)", senzaSigle("seggio (R42; art. 93, comma 7)"));
    const comuni = "modello (F24), polveri (PM10), emissioni (CO2), categoria (OG1), allegato (P3), lotto (L2), punto (A1)";
    prova("sigle di uso comune tra tonde intatte (F24, PM10, CO2, OG1, P3, L2, A1)", senzaSigle(comuni) === comuni, senzaSigle(comuni));
    prova("quadre: regola del 17/12 invariata", senzaSigle("oggetto [R27].") === "oggetto." && senzaSigle("regola [K19, R3; R4] e") === "regola e");
    prova("indirizzi e identificativi mai toccati anche con le tonde", JSON.stringify(senzaSigleIn({ url: "/guide/x(R1)", id: "b (R2)", testo: "t (R3)." })) === JSON.stringify({ url: "/guide/x(R1)", id: "b (R2)", testo: "t." }));
    prova("residui: nessuno dopo la pulizia delle forme note", sigleResidue("uno (R1). due (art. 3, R4). tre [K2].").length === 0);
    prova("residui: forme ignote segnalate (sigla aperta, quadra con testo)", sigleResidue("vedi (R12 e R13) e [R4 bis]").length === 2, sigleResidue("vedi (R12 e R13) e [R4 bis]"));
    prova("frasi di servizio riconosciute (buste, glossario FVOE)", frasiDiServizio("comma 1 e 5, secondo i fatti disponibili: art. 91").length >= 1 && frasiDiServizio("Nel contesto non ci sono fatti verificati: ogni dato").length >= 1);
    prova("testo normale non è frase di servizio", frasiDiServizio("Il contesto normativo è cambiato. I fatti contestati all'operatore e i dati disponibili sul portale.").length === 0, frasiDiServizio("Il contesto normativo è cambiato. I fatti contestati all'operatore e i dati disponibili sul portale."));
    const base = { title: "Buste di gara: amministrativa, tecnica ed economica", description: "Cosa contiene ciascuna busta di gara e come tenere coerenti offerta tecnica ed economica, con le regole del codice.", h1: "Le buste di gara", etichetta: "Buste di gara", keywordPrincipale: "buste di gara", keywordSecondarie: [], riassunto: "Guida.", cta: ["demo"], indicizzabile: true, collegamenti: [], fonti: [{ url: "https://www.normattiva.it/x", titolo: "Art. 93", verificataIl: "2026-12-21" }] };
    const conTesto = (t: string) => ({ ...base, contenuto: { blocchi: [{ tipo: "prosa", titolo: "A", paragrafi: [t] }, { tipo: "cta", testo: "Prova", azione: "demo" }] } }) as never;
    const blocchiDi = (t: string) => bloccanti(controlli("x", "guida", "/guide/buste-prova", conTesto(t), [])).map((a) => a.messaggio);
    prova("CMS: sigle tonde note non bloccano (il sito le toglie)", !blocchiDi("La commissione (art. 93, comma 1, R41) valuta (R42).").some((m) => /sigle/.test(m)), blocchiDi("La commissione (art. 93, comma 1, R41) valuta (R42)."));
    prova("CMS: sigla in forma ignota blocca l'approvazione", blocchiDi("La commissione (R41 e R42) valuta.").some((m) => /sigle interne/.test(m)), blocchiDi("La commissione (R41 e R42) valuta."));
    prova("CMS: frase di servizio blocca l'approvazione", blocchiDi("Art. 91, comma 5, secondo i fatti disponibili.").some((m) => /frase di servizio/.test(m)), blocchiDi("Art. 91, comma 5, secondo i fatti disponibili."));
    const vis = fs.readFileSync("src/app/site-console/azioni/seo-visual.ts", "utf8");
    const fac = fs.readFileSync("src/app/site-console/azioni/seo-factory.ts", "utf8");
    const srv = fs.readFileSync("src/lib/seo-console/visual/server.ts", "utf8");
    const corpo = srv.slice(srv.indexOf("export async function riprendiDopoFigure"));
    prova("scheda della figura: decisa l'ultima in bozza, l'elaborazione riparte", /stato !== "bozza" && \(await riprendiDopoFigure\(db, \{ contenuto \}\)\) > 0/.test(vis));
    prova("centro di revisione: stessa regola (riprendiDopoFigure)", /riprendiDopoFigure\(db, \{ elaborazioni: ids \}\)/.test(fac));
    prova("ripresa solo se nessuna figura resta in bozza e conteggio riuscito", /\.eq\("stato", "bozza"\)/.test(corpo) && /if \(error \|\| \(count \?\? 0\) > 0\) continue;/.test(corpo));
    prova("ripresa con la funzione della PERSONA (nessuna ripresa dall'esecutore)", /seo_elaborazione_riprendi/.test(corpo) && !/seo_elaborazione_riprendi/.test(fs.readFileSync("src/lib/seo-console/factory/porta-supabase.ts", "utf8")) && !/seo_elaborazione_riprendi/.test(fs.readFileSync("src/lib/seo-console/factory/esecutore.ts", "utf8")));
  }

  // ───────────────────────── Logo delle immagini (21/12, disposizione del titolare): OMNIA AI, mai OMNIA Consulting ─────────────────────────
  sezione("Logo sulle immagini: marchio di OMNIA AI, mai il logo di OMNIA Consulting");
  {
    const svg = marchioOmniaAiSvg();
    prova("il marchio è il tracciato ufficiale di brand-mark.tsx, viola del sito", svg.includes(TRACCIATO) && svg.includes(`stroke="${COLORE_MARCHIO_OMNIA_AI}"`) && COLORE_MARCHIO_OMNIA_AI === "#5b4bd0");
    const sorgente = fs.readFileSync("src/lib/seo-console/visual/immagini.ts", "utf8").replace(/^\s*\/\/.*$/gm, "");
    prova("immagini.ts non usa più public/omnia-logo.png (logo di OMNIA Consulting)", !/omnia-logo\.png/.test(sorgente) && !/readFile/.test(sorgente));
    // Fondo lilla uniforme → l'angolo in basso a destra deve contenere il viola del marchio e il bianco del disco, e nessun verde acqua (#4FD1A5 / #2a9d78 del logo Consulting)
    const fondo = await sharp({ create: { width: 1536, height: 658, channels: 3, background: "#e9e4f7" } }).png().toBuffer();
    const o = await ottimizza(fondo, "21:9", true);
    const grande = Buffer.from(o.varianti.at(-1)!.base64, "base64");
    const { data, info } = await sharp(grande).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    let viola = 0, bianco = 0, verde = 0;
    for (let y = Math.round(info.height * 0.75); y < info.height; y++)
      for (let x = Math.round(info.width * 0.85); x < info.width; x++) {
        const i = (y * info.width + x) * 3, r = data[i], g = data[i + 1], b = data[i + 2];
        if (b > 150 && r < 130 && g < 110) viola++;
        if (r > 245 && g > 245 && b > 245) bianco++;
        if (g > 130 && g > r + 40 && g > b - 10) verde++;
      }
    prova("immagine con logo: viola e bianco del marchio OMNIA AI, nessun verde del logo Consulting", viola > 50 && bianco > 200 && verde === 0, { viola, bianco, verde });
  }

  console.log("--- 86-bis: rappresentazioni grafiche, controllo qualità e regola della ricerca ---");
  {
    const R = await import("../src/lib/seo-console/visual/rappresentazioni");
    const A = await import("../src/lib/seo-console/motore/agenti");
    const C = await import("../src/lib/seo-console/elaborazione/contesto");
    const P = await import("../src/lib/seo-console/visual/piano");
    const S = await import("../src/lib/seo-console/visual/svg");
    const { rappresentazioniDellaProposta } = await import("../src/lib/seo-console/factory/primo-lotto");
    const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    prova("piano → rappresentazioni: «processo + tabella», «albero decisionale», «checklist + matrice», «timeline», «nessuna»",
      eq(R.rappresentazioniDa("processo + tabella"), ["tabella", "passi"]) && eq(R.rappresentazioniDa("albero decisionale"), ["decisione"]) && eq(R.rappresentazioniDa("checklist + matrice"), ["tabella", "checklist"]) && eq(R.rappresentazioniDa("timeline delle scadenze"), ["timeline"]) && eq(R.rappresentazioniDa("nessuna figura"), []) && eq(R.rappresentazioniDa("organigramma dei ruoli"), ["tabella"]));
    prova("confronto: la tabella è sempre prevista, anche se il piano non la dice", eq(R.rappresentazioniPreviste("comparativa", []), ["tabella"]) && eq(R.rappresentazioniPreviste("guida", []), []));
    const nuove = LOTTI_PROPOSTI.filter((l) => l.chiave !== "commerciale").flatMap((l) => l.voci);
    const senza = nuove.filter((v) => !/nessun|invariato|da decidere/i.test(v.visual) && rappresentazioniDellaProposta(v.url).length === 0).map((v) => `${v.url}: ${v.visual}`);
    prova(`proposte: ogni indicazione grafica del piano diventa almeno una rappresentazione (${nuove.length} pagine)`, senza.length === 0, senza);
    const el = (n: number, conQuando = false) => Array.from({ length: n }, (_, i) => ({ titolo: `Voce ${i + 1}`, testo: `Testo ${i + 1}`, quando: conQuando ? `Giorno ${i + 1}` : "" }));
    const vuota = { titolo: "", intestazioni: [], righe: [], domanda: "", elementi: [] };
    const sc = A.validaScrittura({ sezioni: [
      { titolo: "Confronto", paragrafi: ["p"], voci: [], struttura: { ...vuota, tipo: "tabella", intestazioni: ["Voce", "Software", "Consulente"], righe: [["Costo", "a", "b"], ["Tempi", "c", "d"]] } },
      { titolo: "Quando chiedere", paragrafi: ["p"], voci: [], struttura: { ...vuota, tipo: "decisione", domanda: "Manca un documento?", elementi: [{ titolo: "Sì, integrabile", testo: "Soccorso istruttorio", quando: "" }, { titolo: "No", testo: "Si procede", quando: "" }] } },
      { titolo: "Passi", paragrafi: ["p"], voci: [], struttura: { ...vuota, tipo: "passi", elementi: el(3) } },
      { titolo: "Controlli", paragrafi: ["p"], voci: ["non usata"], struttura: { ...vuota, tipo: "checklist", elementi: el(4) } },
      { titolo: "Scadenze", paragrafi: ["p"], voci: [], struttura: { ...vuota, tipo: "timeline", elementi: el(3, true) } },
      { titolo: "Tabella rotta", paragrafi: ["p"], voci: [], struttura: { ...vuota, tipo: "tabella", intestazioni: ["Solo una"], righe: [["x"]] } },
    ] });
    const tipi = sc.blocchi.map((b) => b.tipo);
    prova("scrittura: le strutture diventano componenti del sito (tabella, passi, checklist) e schemi (albero, timeline)", tipi.includes("tabella") && tipi.includes("passi") && tipi.includes("checklist") && sc.schemi?.length === 2, { tipi, schemi: sc.schemi?.map((s) => s.forma) });
    prova("scrittura: una struttura fuori dai limiti si scarta (mai prosa in silenzio: la segnala il controllo qualità)", tipi.filter((x) => x === "tabella").length === 1);
    prova("scrittura: checklist senza doppione dell'elenco", !sc.blocchi.some((b, i) => b.tipo === "elenco" && sc.blocchi[i - 1]?.tipo === "prosa" && (sc.blocchi[i - 1] as { titolo?: string }).titolo === "Controlli"));
    const daSchemi = R.elementiDaSchemi(sc.schemi ?? [], sc.blocchi);
    const piano = P.validaPianoVisivo({ elementi: daSchemi, nota: "" }, sc.blocchi.length, new Set(["1", "2", "3"]));
    prova("albero decisionale e timeline → figure SVG «schema» dopo la loro sezione, accettate dal piano visivo", piano.elementi.length === 2 && piano.elementi.every((e) => e.tipo === "schema" && e.generatore === "deterministico" && /^dopo:\d+$/.test(e.posizione)), { el: piano.elementi.map((e) => [e.tipo, e.posizione]), scartati: (piano as { scartati?: unknown }).scartati });
    const svg = piano.elementi.map((e) => S.svgDueFormati(e.tipo, e.specifica, e.testoAlternativo));
    prova("le due figure si disegnano in SVG (desktop e mobile), a costo zero", svg.every((x) => !!x && x.desktop.startsWith("<svg") && x.mobile.startsWith("<svg")));
    const mancanti = (tipo: string, prev: string[], blocchi: unknown[], imm: unknown[] = []) => R.rappresentazioniMancanti(R.rappresentazioniPreviste(tipo, prev as never), blocchi as never, imm as never);
    prova("verifica: tabella prevista e presente → nulla manca; decisione senza figura → manca", eq(mancanti("guida", ["tabella"], sc.blocchi), []) && eq(mancanti("guida", ["decisione"], sc.blocchi.filter((b) => b.tipo === "prosa")), ["decisione"]) && eq(mancanti("guida", ["decisione"], sc.blocchi.filter((b) => b.tipo === "prosa"), [{ tipo: "schema" }]), []));
    const base = { title: "Software per le gare o consulente esterno: il confronto", description: "Confronto tra software per le gare e consulente esterno: costi, tempi, controllo e quando conviene l'uno o l'altro, con esempi.", h1: "Software o consulente", etichetta: "Confronto", keywordPrincipale: "software gare", keywordSecondarie: [], riassunto: "Confronto.", cta: ["demo"], indicizzabile: true, collegamenti: [], fonti: [] };
    const conBlocchi = (b: unknown[], extra: Record<string, unknown> = {}) => ({ ...base, contenuto: { blocchi: [...b, { tipo: "cta", testo: "Prova", azione: "demo" }] }, ...extra }) as never;
    const prosa = [{ tipo: "prosa", titolo: "A", paragrafi: ["Testo del confronto."] }];
    const msg = (tipo: string, d: never) => bloccanti(controlli("x", tipo as never, tipo === "comparativa" ? "/confronti/prova" : "/guide/prova", d, [])).map((a) => a.messaggio);
    prova("controllo qualità: confronto SENZA tabella è BLOCCANTE", msg("comparativa", conBlocchi(prosa)).some((m) => /confronto senza tabella/.test(m)), msg("comparativa", conBlocchi(prosa)));
    prova("controllo qualità: confronto con tabella passa", !msg("comparativa", conBlocchi([...prosa, { tipo: "tabella", titolo: "T", intestazioni: ["a", "b"], righe: [["1", "2"], ["3", "4"]] }])).some((m) => /tabella|rappresentazione/.test(m)));
    prova("controllo qualità: guida con albero decisionale previsto ma non prodotto è BLOCCANTE", msg("guida", conBlocchi(prosa, { rappresentazioni: ["decisione"] })).some((m) => /manca la rappresentazione prevista: albero decisionale/.test(m)));
    prova("controllo qualità: guida senza rappresentazioni previste non chiede figure (niente decorazioni)", !msg("guida", conBlocchi(prosa)).some((m) => /rappresentazione/.test(m)));
    prova("brief: lo scrittore riceve le rappresentazioni come OBBLIGATORIE", /OBBLIGATORI/.test(A.istruzioniStrutture(["decisione"], "guida")) && /albero decisionale/.test(A.istruzioniStrutture(["decisione"], "guida")));
    prova("simulazione: il fornitore simulato compila le strutture previste", (A.strutturaSimulata("tabella", "X") as { intestazioni: string[] }).intestazioni.length >= 2 && (A.strutturaSimulata("decisione", "X") as { elementi: unknown[] }).elementi.length >= 2);
    prova("ricerca: glossario FVOE (normativo, attuale) → ricerca necessaria", C.ricercaNecessariaPer("glossario", { titolo: "FVOE e PassOE", keywordPrincipale: "fvoe", argomento: "fascicolo virtuale dell'operatore economico, PassOE, obbligo dal 2024" }), C.motiviRicerca("glossario", { titolo: "FVOE e PassOE", keywordPrincipale: "fvoe" }));
    prova("ricerca: glossario di una definizione semplice → nessuna ricerca a pagamento obbligatoria", !C.ricercaNecessariaPer("glossario", { titolo: "Sopralluogo", keywordPrincipale: "sopralluogo", argomento: "visita dei luoghi" }), C.motiviRicerca("glossario", { titolo: "Sopralluogo", keywordPrincipale: "sopralluogo", argomento: "visita dei luoghi" }));
    prova("ricerca: guide e confronti sempre con ricerca (tipologie normative)", C.ricercaNecessariaPer("guida", {}) && C.ricercaNecessariaPer("comparativa", {}));
    prova("ricerca: landing con soglie e obblighi nel brief → necessaria", C.ricercaNecessariaPer("landing", { titolo: "Soglie comunitarie e obblighi di pubblicazione" }));
    const fsrv = fs.readFileSync("src/lib/seo-console/factory/server.ts", "utf8");
    const cms = fs.readFileSync("src/app/site-console/azioni/seo-cms.ts", "utf8");
    prova("Factory: le rappresentazioni del piano entrano nel contesto di ogni pagina del lotto", /rappresentazioni: rappresentazioniDellaProposta\(v\.url\)/.test(fsrv));
    const MG = await import("../src/lib/seo-console/visual/miglioramenti-grafici");
    const { sigleResidue: sr } = await import("../src/lib/seo/sigle");
    prova("miglioramento grafico: le 4 pagine pubblicate del primo lotto, ciascuna con una versione di partenza", MG.MIGLIORAMENTI_GRAFICI.length === 4 && MG.MIGLIORAMENTI_GRAFICI.every((m) => m.versioneBase >= 1 && m.rappresentazioni.length >= 1));
    prova("miglioramento grafico: tabelle complete (righe lunghe quanto le intestazioni), nessuna sigla interna", MG.MIGLIORAMENTI_GRAFICI.every((m) => m.operazioni.every((o) => o.op === "elenco_in_checklist" || (o.blocco.tipo !== "tabella" || o.blocco.righe.every((r) => r.length === (o.blocco as { intestazioni: string[] }).intestazioni.length)))) && sr(JSON.stringify(MG.MIGLIORAMENTI_GRAFICI)).length === 0);
    const fx = [{ tipo: "risposta", titolo: "R", testo: "t" }, { tipo: "prosa", titolo: "A", paragrafi: ["p"] }, { tipo: "elenco", voci: ["uno", "due", "tre"] }, { tipo: "prosa", titolo: "B", paragrafi: ["p"] }, { tipo: "faq", titolo: "F", voci: [] }] as never[];
    const ap = MG.applicaOperazioni(fx, [{ op: "elenco_in_checklist", sezione: "A" }, { op: "inserisci", sezione: "B", blocco: { tipo: "tabella", titolo: "T", intestazioni: ["a", "b"], righe: [["1", "2"], ["3", "4"]] } }]);
    prova("miglioramento grafico: elenco → checklist con le STESSE voci, tabella dopo la sezione, indici delle figure riportati", ap.ok && ap.blocchi[2].tipo === "checklist" && JSON.stringify((ap.blocchi[2] as { voci: string[] }).voci) === JSON.stringify(["uno", "due", "tre"]) && ap.blocchi[4].tipo === "tabella" && ap.nuovoIndice(4) === 5 && ap.nuovoIndice(2) === 2, ap.ok ? ap.blocchi.map((b) => b.tipo) : ap);
    prova("miglioramento grafico: sezione assente o elenco mancante → nessuna modifica", !MG.applicaOperazioni(fx, [{ op: "elenco_in_checklist", sezione: "Z" }]).ok && !MG.applicaOperazioni(fx, [{ op: "elenco_in_checklist", sezione: "B" }]).ok);
    const srvV = fs.readFileSync("src/lib/seo-console/visual/server.ts", "utf8");
    const azV = fs.readFileSync("src/app/site-console/azioni/seo-visual.ts", "utf8");
    prova("miglioramento grafico: solo sulla versione da cui è scritto, una volta sola, conferma «MIGLIORA», nessuna immagine AI", /versionePubblicata !== m\.versioneBase/.test(srvV) && /già applicato/.test(srvV) && /!== "MIGLIORA"/.test(azV) && /generaElemento\(db, id, e, dati\.h1, randomUUID\(\), cfg, false\)/.test(srvV) && !/generaOpenAI/.test(srvV.slice(srvV.indexOf("export async function applicaMiglioramentoGrafico"), srvV.indexOf("export async function inserisciApprovati"))));
    prova("editor: salvare a mano conserva rappresentazioni previste e schemi (il controllo qualità resta valido)", /rappresentazioni: attuale\.lavoro\.rappresentazioni/.test(cms) && /schemi: attuale\.lavoro\.schemi/.test(cms));

    // 86-bis (collaudo delle 4 pagine, 22/12): titoli ripetuti e didascalie uguali al titolo della sezione, corretti quando il contenuto diventa pagina
    const { senzaTitoliDoppi, senzaDidascalieDoppie } = await import("../src/lib/seo/sigle");
    const dop = senzaTitoliDoppi({ blocchi: [
      { tipo: "prosa", titolo: "Lista di controllo", paragrafi: ["p"] }, { tipo: "checklist", titolo: "Lista di controllo", voci: ["a", "b", "c"] },
      { tipo: "prosa", titolo: "Matrice", paragrafi: ["p"] }, { tipo: "tabella", titolo: " matrice ", intestazioni: ["a", "b"], righe: [["1", "2"], ["3", "4"]] },
      { tipo: "prosa", titolo: "Elenco", paragrafi: ["p"] }, { tipo: "elenco", titolo: "Elenco", voci: ["a"] },
      { tipo: "prosa", titolo: "Diversa", paragrafi: ["p"] }, { tipo: "tabella", titolo: "Titolo proprio", intestazioni: ["a", "b"], righe: [["1", "2"], ["3", "4"]] },
    ] } as unknown as { blocchi: { tipo: string; titolo?: string }[] });
    prova("titoli ripetuti: checklist → «Da controllare», tabella → «In sintesi», elenco senza titolo; i titoli diversi restano", dop.blocchi[1].titolo === "Da controllare" && dop.blocchi[3].titolo === "In sintesi" && dop.blocchi[5].titolo === undefined && dop.blocchi[7].titolo === "Titolo proprio" && dop.blocchi[0].titolo === "Lista di controllo", dop.blocchi.map((b) => b.titolo));
    const did = senzaDidascalieDoppie([{ id: "x", didascalia: "Errore materiale: la rettifica" }, { id: "y", didascalia: "Una didascalia vera" }], [{ titolo: "Errore materiale: la rettifica" }]);
    prova("didascalia uguale al titolo di una sezione: sul sito non si ripete; le altre restano", did?.[0].didascalia === undefined && did?.[1].didascalia === "Una didascalia vera");
    const amb = fs.readFileSync("src/lib/seo/ambito.ts", "utf8");
    prova("titoli e didascalie ripetuti: corretti in ambitoConCms (sito e anteprima), le versioni salvate non cambiano", (amb.match(/senzaTitoliDoppi\(senzaSigleIn\(p\.dati\.contenuto\)\)/g) ?? []).length === 2 && (amb.match(/senzaDidascalieDoppie\(p\.dati\.immagini, p\.dati\.contenuto\?\.blocchi\)/g) ?? []).length === 2);
  }

  console.log(`\n${ok} controlli superati, ${errori.length} falliti`);
  for (const e of errori) console.log(`  ✗ ${e}`);
  process.exit(errori.length ? 1 : 0);
}

function grepSrc(re: RegExp): string[] {
  const out: string[] = [];
  const visita = (d: string) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = `${d}/${f.name}`;
      if (f.isDirectory()) visita(p);
      else if (/\.(ts|tsx)$/.test(f.name) && re.test(fs.readFileSync(p, "utf8"))) out.push(p);
    }
  };
  visita("src");
  return out;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
