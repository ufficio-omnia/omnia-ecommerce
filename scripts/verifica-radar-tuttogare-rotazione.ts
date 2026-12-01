// Verifica della ROTAZIONE delle istanze del lettore TuttoGare (Fase 2, sweep del 01/12: con molte istanze il tetto del giro non basta a
// leggerle tutte, si leggono a turno). Tutti i dati sono [SINTETICI] (istanze «*.rotazione-sintetica.invalid», pagine HTML inventate con la
// forma confermata il 26/11); nessuna rete (fetch vietato), database in memoria.
//   A. funzioni pure dei turni (lettura dal cursore, ordine, aggiornamento, ritardo);
//   B. 45 istanze, tetto 30, più giri: ognuna servita entro 3 giri, nessuna due volte prima che tutte lo siano, nessun errore per il turno;
//      dettagli rimandati (istanza davanti al giro dopo), errore di un'istanza (torna in fondo);
//   C. le istanze di oggi: stesso ordine dell'anagrafica (il giro di TuttoGare non cambia);
//   D. il giro vero (eseguiImportazioneRegionale) su ASMECOMM: turni nel cursore, avviso «istanza_in_ritardo» oltre 48 ore, console.
// Uso: npx tsx scripts/verifica-radar-tuttogare-rotazione.ts → codice 0 se passa.
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ETICHETTE_TUTTOGARE,
  ORE_RITARDO_TURNO_TUTTOGARE,
  aggiornaCursoreTuttoGare,
  aggiornaTurniTuttoGare,
  istanzeAttiveTuttoGare,
  istanzeInRitardo,
  ordinePerTurno,
  percorsoAmmessoTuttoGare,
  turniTuttoGare,
  type CursoreTuttoGare,
  type TurniTuttoGare,
} from "../src/lib/radar/fonti/tuttogare-calcoli";
import { ISTANZE_ASMECOMM, ISTANZE_TUTTOGARE, type IstanzaTuttoGare } from "../src/lib/radar/fonti/tuttogare-istanze";
import { LettoreTuttoGare } from "../src/lib/radar/fonti/tuttogare";
import { SessioneFonte } from "../src/lib/radar/fonti/sessione-fonte";
import { FONTI_ESECUZIONI } from "../src/lib/radar/esecuzioni-calcoli";
import { allarmiFonti, type RigaEsecuzioneLetta, type RigaStatoFonte } from "../src/lib/radar/stato-fonti-calcoli";
import { eseguiImportazioneRegionale } from "../src/lib/radar/importa-regionali";
import { DbFinto } from "./lib/db-finto-motore";

let ok = 0;
const falliti: string[] = [];
function controlla(nome: string, condizione: boolean, dettaglio?: unknown): void {
  if (condizione) ok++;
  else falliti.push(`${nome}${dettaglio === undefined ? "" : ` → ${JSON.stringify(dettaglio).slice(0, 600)}`}`);
}
let richiesteDiRete = 0;
globalThis.fetch = (async () => {
  richiesteDiRete++;
  throw new Error("rete vietata nella verifica");
}) as typeof fetch;

const ADESSO = new Date("2026-12-02T08:00:00Z");
const OGGI = "2026-12-02";
const ORA = 3_600_000;

// ───── istanze e pagine [SINTETICHE] ─────
const modello = ISTANZE_TUTTOGARE[0];
const sintetica = (n: number, extra: Partial<IstanzaTuttoGare> = {}): IstanzaTuttoGare => ({
  ...modello,
  host: `ist${String(n).padStart(2, "0")}.rotazione-sintetica.invalid`,
  alias: [],
  nome: `Istanza di prova ${n} [SINTETICA]`,
  regione: null,
  multiEnte: false,
  beneficiari: {},
  attiva: true,
  richiesteMassime: 8,
  ...extra,
});
// l'istanza 7 ha 3 gare nuove e un tetto di 2 richieste (home + 1 dettaglio a giro): dettagli rimandati per due giri
const ISTANZE = Array.from({ length: 45 }, (_, i) => sintetica(i + 1, i === 6 ? { richiesteMassime: 2 } : {}));
const pagina = (corpo: string) => `<!DOCTYPE html><html lang="it"><head><title>Gare (prova sintetica)</title><link rel="preload" href="/font/StudioAmica.woff2" as="font"></head><body><header>Gare</header>${corpo}<footer>Ente sintetico</footer></body></html>`;
const scheda = (codice: number, oggetto: string) =>
  `<div class="col-md-6"><div class="card h-100"><div class="card-body"><span class="badge badge-primary">Aperta</span> <span class="badge badge-info">Servizi</span>` +
  `<h5 class="card-title"><a href="/gare/dettaglio.php?codice=${codice}">${oggetto}</a></h5><p class="card-text">Scadenza: 15/12/2026 12:00</p>` +
  `<a class="btn btn-sm" href="/gare/dettaglio.php?codice=${codice}">Vedi dettagli</a></div></div></div>`;
const E = ETICHETTE_TUTTOGARE;
const dettaglio = (oggetto: string) =>
  pagina(`<table class="dettaglio"><tr><th>${E.oggetto}</th><td>${oggetto}</td></tr><tr><th>${E.procedura}</th><td>Procedura aperta</td></tr><tr><th>${E.scadenza}</th><td>15/12/2026 12:00</td></tr></table>`);
type Risposta = { stato?: number; testo: string };
// codici della home di ogni istanza: 1 gara (1000 + n); l'istanza 7 ne ha 3 e un tetto di 2 (dettagli rimandati)
const codiciDi = (i: IstanzaTuttoGare) => {
  const n = Number(i.host.slice(3, 5));
  return n === 7 ? [1007, 2007, 3007] : [1000 + n];
};
function risposteDi(istanze: readonly IstanzaTuttoGare[], rotte: ReadonlySet<string> = new Set()): Record<string, Risposta> {
  const out: Record<string, Risposta> = {};
  for (const i of istanze) {
    if (rotte.has(i.host)) {
      out[`https://${i.host}/`] = { stato: 500, testo: "errore del server (sintetico)" };
      continue;
    }
    out[`https://${i.host}/`] = { testo: pagina(`<div class="row">${codiciDi(i).map((c) => scheda(c, `Servizio di pulizia ${c} (prova sintetica)`)).join("")}</div>`) };
    for (const c of codiciDi(i)) out[`https://${i.host}/gare/dettaglio.php?codice=${c}`] = { testo: dettaglio(`Servizio di pulizia ${c} (prova sintetica)`) };
  }
  return out;
}
function reteFinta(risposte: Record<string, Risposta>, richieste: string[]): typeof fetch {
  return (async (url: string | URL | Request) => {
    const u = String(url);
    richieste.push(u);
    const r = risposte[u] ?? { stato: 404, testo: "non trovata" };
    return { status: r.stato ?? 200, url: u, redirected: false, headers: new Headers({ "content-type": "text/html" }), text: async () => r.testo } as unknown as Response;
  }) as typeof fetch;
}
const sessione = (fetchFn: typeof fetch, richiesteMassime = 30) => new SessioneFonte("TuttoGare", { pausaMs: 0, timeoutMs: 5_000, tentativi: 1, richiesteMassime }, fetchFn);
const hostDi = (u: string) => new URL(u).hostname;

// ═════ A. funzioni pure ═════
function provaFunzioni(): void {
  const [a, b, c, d] = ISTANZE;
  const vuoti = turniTuttoGare(null, ISTANZE, ADESSO);
  controlla("turni assenti: «dal» = adesso, nessuna istanza servita", vuoti.dal === ADESSO.toISOString() && Object.keys(vuoti.servite).length === 0);
  const letti = turniTuttoGare(
    { dal: "2026-11-30T08:00:00.000Z", servite: { [a.host]: "2026-12-01T08:00:00.000Z", [b.host]: "2026-12-05T08:00:00.000Z", [c.host]: "ieri", "altro.esempio.invalid": "2026-12-01T08:00:00.000Z", [d.host]: "2026-12-01T09:00:00+00:00" } },
    ISTANZE,
    ADESSO,
  );
  controlla(
    "turni letti: solo istanze della fonte, istanti validi e mai nel futuro (anche nella forma «+00:00» di Postgres)",
    letti.dal === "2026-11-30T08:00:00.000Z" && Object.keys(letti.servite).sort().join() === [a.host, d.host].sort().join(),
    letti,
  );
  controlla("turni: un «dal» nel futuro o illeggibile vale adesso", turniTuttoGare({ dal: "2027-01-01T00:00:00.000Z" }, ISTANZE, ADESSO).dal === ADESSO.toISOString() && turniTuttoGare({ dal: 5 }, ISTANZE, ADESSO).dal === ADESSO.toISOString());
  const quattro = [a, b, c, d];
  const t: TurniTuttoGare = { dal: "2026-11-30T08:00:00.000Z", servite: { [a.host]: "2026-12-01T10:00:00.000Z", [b.host]: "2026-12-01T08:00:00.000Z", [d.host]: "2026-12-01T08:00:00.000Z" } };
  controlla("ordine: prima le mai servite, poi le servite da più tempo; a parità l'ordine dell'anagrafica", ordinePerTurno(quattro, t).map((i) => i.host).join() === [c, b, d, a].map((i) => i.host).join(), ordinePerTurno(quattro, t).map((i) => i.host));
  const tutteUguali: TurniTuttoGare = { dal: t.dal, servite: Object.fromEntries(quattro.map((i) => [i.host, "2026-12-01T08:00:00.000Z"])) };
  controlla("ordine: tutte servite nello stesso giro → l'ordine dell'anagrafica (nessun cambiamento quando tutte stanno nel tetto)", ordinePerTurno(quattro, tutteUguali).map((i) => i.host).join() === quattro.map((i) => i.host).join() && ordinePerTurno(quattro, { dal: t.dal, servite: {} }).map((i) => i.host).join() === quattro.map((i) => i.host).join());
  const dopo = aggiornaTurniTuttoGare(t, [c.host, "altro.esempio.invalid"], quattro, ADESSO);
  controlla("aggiornamento: le servite con l'istante del giro, le altre come prima, «dal» invariato, mai host fuori dalla fonte", dopo.servite[c.host] === ADESSO.toISOString() && dopo.servite[a.host] === t.servite[a.host] && dopo.servite[b.host] === t.servite[b.host] && dopo.dal === t.dal && !("altro.esempio.invalid" in dopo.servite));
  const r = istanzeInRitardo(quattro, { dal: "2026-11-29T07:00:00.000Z", servite: { [a.host]: "2026-11-30T07:59:00.000Z", [b.host]: "2026-11-30T08:00:00.000Z", [d.host]: ADESSO.toISOString() } }, ADESSO);
  controlla(`ritardo (${ORE_RITARDO_TURNO_TUTTOGARE} ore): servita da più di 48 ore sì, da 48 ore esatte no; mai servita contata da «dal»`, ORE_RITARDO_TURNO_TUTTOGARE === 48 && r.join() === [a.host, c.host].join(), r);
  controlla("ritardo: al primo giro (dal = adesso) nessuna istanza in ritardo", istanzeInRitardo(ISTANZE, vuoti, ADESSO).length === 0);
}

// ═════ B. 45 istanze, tetto 30, più giri ═════
async function provaGiri(): Promise<void> {
  let cursore: CursoreTuttoGare = {};
  let turni = turniTuttoGare(null, ISTANZE, ADESSO);
  const servitaAlGiro = new Map<string, number[]>();
  const tutte: string[] = [];
  let erroriTurno = 0;
  let oltreTetto = 0;
  let fuoriPercorso = 0;
  // l'istanza 3 risponde 500 al giro 1
  const rotte = new Set([ISTANZE[2].host]);
  let ordine2: string[] = [];
  for (let giro = 1; giro <= 10; giro++) {
    const adesso = new Date(ADESSO.getTime() + (giro - 1) * 4 * ORA);
    const ordine = ordinePerTurno(ISTANZE, turni);
    if (giro === 2) ordine2 = ordine.map((i) => i.host);
    const richieste: string[] = [];
    const l = await new LettoreTuttoGare(sessione(reteFinta(risposteDi(ISTANZE, giro <= 1 ? rotte : new Set()), richieste))).leggiIstanze(ordine, cursore, OGGI);
    tutte.push(...richieste);
    if (richieste.length > 30) oltreTetto++;
    fuoriPercorso += richieste.filter((u) => !ISTANZE.some((i) => percorsoAmmessoTuttoGare(u, i))).length;
    erroriTurno += l.errori.filter((e) => /tetto/.test(e.messaggio)).length;
    const servite = [...l.istanze.filter((x) => x.rimandati === 0).map((x) => x.istanza.host), ...l.errori.map((e) => e.host)];
    for (const h of servite) servitaAlGiro.set(h, [...(servitaAlGiro.get(h) ?? []), giro]);
    controlla(`giro ${giro}: istanze lette + in attesa + con errore = tutte, senza doppioni`, new Set([...l.istanze.map((x) => x.istanza.host), ...l.inAttesa, ...l.errori.map((e) => e.host)]).size === 45 && l.istanze.length + l.inAttesa.length + l.errori.length === 45, { lette: l.istanze.length, attesa: l.inAttesa.length, errori: l.errori.length });
    if (giro === 1) {
      controlla("giro 1: le prime istanze dell'anagrafica, home + dettaglio; l'istanza 7 (3 gare, tetto 2) con 2 dettagli rimandati; l'istanza 3 in errore (500), le altre in attesa senza errore", l.istanze[0].istanza.host === ISTANZE[0].host && l.istanze.find((x) => x.istanza.host === ISTANZE[6].host)?.rimandati === 2 && l.errori.length === 1 && l.errori[0].host === ISTANZE[2].host && l.inAttesa.length > 0 && l.inAttesa.every((h) => ISTANZE.findIndex((i) => i.host === h) > 6), { rimandati: l.rimandati, errori: l.errori, attesa: l.inAttesa.length });
    }
    cursore = aggiornaCursoreTuttoGare(cursore, l.istanze.map((x) => ({ host: x.istanza.host, righe: x.righe, trattati: x.trattati })), OGGI);
    turni = aggiornaTurniTuttoGare(turni, servite, ISTANZE, adesso);
  }
  const ist07 = ISTANZE[6].host;
  const giri07 = servitaAlGiro.get(ist07) ?? [];
  controlla("dettagli rimandati: l'istanza 7 NON è servita ai giri 1 e 2 (un dettaglio a giro), è PRIMA nell'ordine del giro 2 e servita al giro 3", ordine2[0] === ist07 && giri07[0] === 3, { primo: ordine2[0], giri: giri07 });
  controlla("errore di un'istanza (500): servita lo stesso al giro 1, al giro 2 è DOPO tutte le mai servite (non si ripete in testa)", (servitaAlGiro.get(ISTANZE[2].host) ?? [])[0] === 1 && ordine2.indexOf(ISTANZE[2].host) >= 30, { posizione: ordine2.indexOf(ISTANZE[2].host) });
  const primaVolta = ISTANZE.map((i) => (servitaAlGiro.get(i.host) ?? [99])[0]);
  controlla("copertura: ogni istanza servita entro il giro 4 (45 istanze, 2 richieste ciascuna al primo passaggio, tetto 30)", primaVolta.every((g) => g <= 4), primaVolta);
  const secondaVolta = ISTANZE.map((i) => (servitaAlGiro.get(i.host) ?? [])[1] ?? 99);
  controlla("equità: nessuna istanza servita due volte in un giro precedente all'ultimo primo passaggio (nello stesso giro le mai servite vanno prima)", Math.min(...secondaVolta) >= Math.max(...primaVolta), { primaVolta: Math.max(...primaVolta), secondaVolta: Math.min(...secondaVolta) });
  const regime = Math.max(...primaVolta);
  const intervalli = ISTANZE.flatMap((i) => {
    const g = (servitaAlGiro.get(i.host) ?? []).filter((x) => x >= regime);
    return g.slice(1).map((x, k) => x - g[k]);
  });
  controlla("a regime (dopo che tutte sono servite; solo home, 30 per giro su 45 istanze): ogni istanza servita almeno ogni 2 giri", intervalli.length > 0 && Math.max(...intervalli) <= 2 && ISTANZE.every((i) => (servitaAlGiro.get(i.host) ?? []).some((x) => x >= 9)), intervalli);
  controlla("mai oltre il tetto di 30 richieste per giro; nessun «tetto» tra gli errori (il turno non è un errore); solo home e dettagli delle istanze", oltreTetto === 0 && erroriTurno === 0 && fuoriPercorso === 0 && !tutte.some((u) => /documenti|allegati/.test(u)));
  controlla("nessun dettaglio letto due volte (il cursore resta valido tra un turno e l'altro)", tutte.filter((u) => /dettaglio/.test(u)).length === new Set(tutte.filter((u) => /dettaglio/.test(u))).size);
  controlla("le istanze vengono interrogate sul loro host", tutte.every((u) => ISTANZE.some((i) => i.host === hostDi(u))));
}

// ═════ C. le istanze di oggi ═════
function provaIstanzeDiOggi(): void {
  const oggi = istanzeAttiveTuttoGare();
  const t0 = turniTuttoGare(null, oggi, ADESSO);
  const t1 = aggiornaTurniTuttoGare(t0, oggi.map((i) => i.host), oggi, ADESSO);
  controlla("TuttoGare di oggi (32 istanze, con le 27 promosse il 01/12): al primo giro con la rotazione e dopo un giro completo l'ordine resta quello dell'anagrafica", oggi.length === 32 && ordinePerTurno(oggi, t0).map((i) => i.host).join() === oggi.map((i) => i.host).join() && ordinePerTurno(oggi, t1).map((i) => i.host).join() === oggi.map((i) => i.host).join());
  controlla("ASMECOMM (un'istanza): la rotazione non cambia nulla", ordinePerTurno(ISTANZE_ASMECOMM, turniTuttoGare(null, ISTANZE_ASMECOMM, ADESSO)).length === 1);
}

// ═════ D. il giro vero su ASMECOMM (database in memoria) ═════
const STAGING = { NEXT_PUBLIC_SUPABASE_URL: "https://ryawdldqiumqsskrnyps.supabase.co" };
const ASM = ISTANZE_ASMECOMM[0];
function mondo(cursore: Record<string, unknown> | null): DbFinto {
  const db = new DbFinto();
  const altre = FONTI_ESECUZIONI.filter((f) => f !== "asmecomm").map((f) => ({ fonte: f, attiva: false, ultimo_successo_il: null, cursore: null, blocco_fino_a: null, conteggi: {}, nascosta_ai_clienti: false, dati_aggiornati_al: null }));
  db.tabelle.radar_fonti_stato = [...altre, { fonte: "asmecomm", attiva: true, ultimo_successo_il: null, cursore, blocco_fino_a: null, conteggi: {}, nascosta_ai_clienti: true, dati_aggiornati_al: null }];
  return db;
}
const CODICI = [126501, 126502, 126503, 126504, 126505, 126506];
const RISPOSTE_ASM: Record<string, Risposta> = {
  [`https://${ASM.host}/`]: { testo: pagina(`<div class="row">${CODICI.map((c) => scheda(c, `Servizio di pulizia degli edifici ${c} (prova sintetica)`)).join("")}</div>`) },
  ...Object.fromEntries(CODICI.map((c) => [`https://${ASM.host}/gare/dettaglio.php?codice=${c}`, { testo: dettaglio(`Servizio di pulizia degli edifici ${c} (prova sintetica)`) }])),
};
const turniDi = (db: DbFinto) => ((db.t("radar_fonti_stato").find((x) => x.fonte === "asmecomm") as { cursore: { tuttogare_turni?: TurniTuttoGare; tuttogare?: unknown } | null }).cursore ?? {}) as { tuttogare_turni?: TurniTuttoGare; tuttogare?: unknown };
async function provaGiroVero(): Promise<void> {
  const db = mondo(null);
  const r1: string[] = [];
  const g1 = await eseguiImportazioneRegionale(db as unknown as SupabaseClient, "asmecomm", { env: STAGING, adesso: () => ADESSO, fetchFn: reteFinta(RISPOSTE_ASM, r1), origine: "script", limiti: { pausaMs: 2_000, tentativi: 1, richiesteMassime: 4 } });
  const c1 = turniDi(db);
  controlla(
    "giro 1 (tetto 4, 6 gare nuove): dettagli rimandati → l'istanza NON è servita; nel cursore i turni con «dal» = inizio del giro; nessun avviso di ritardo",
    g1.eseguita && !g1.errore && r1.length === 4 && g1.allarmi.includes("dettagli_rimandati") && !g1.allarmi.includes("istanza_in_ritardo") && c1.tuttogare_turni?.dal === ADESSO.toISOString() && Object.keys(c1.tuttogare_turni?.servite ?? {}).length === 0 && !!c1.tuttogare,
    g1.eseguita ? { allarmi: g1.allarmi, cursore: c1, r1 } : g1,
  );
  const dopo4 = new Date(ADESSO.getTime() + 4 * ORA);
  const r2: string[] = [];
  const g2 = await eseguiImportazioneRegionale(db as unknown as SupabaseClient, "asmecomm", { env: STAGING, adesso: () => dopo4, fetchFn: reteFinta(RISPOSTE_ASM, r2), origine: "script", limiti: { pausaMs: 2_000, tentativi: 1, richiesteMassime: 10 } });
  const c2 = turniDi(db);
  controlla("giro 2: i dettagli rimasti, nessun dettaglio due volte; l'istanza è SERVITA (istante del giro), «dal» invariato", g2.eseguita && !g2.errore && r2.length === 4 && new Set([...r1.slice(1), ...r2.slice(1)]).size === 6 && c2.tuttogare_turni?.servite[ASM.host] === dopo4.toISOString() && c2.tuttogare_turni?.dal === ADESSO.toISOString(), { r2, cursore: c2 });
  // un'istanza mai servita da 3 giorni (turni scritti a mano nel cursore) e ancora con dettagli rimandati → avviso
  const vecchio = mondo({ tuttogare_turni: { dal: new Date(ADESSO.getTime() - 72 * ORA).toISOString(), servite: {} } });
  const g3 = await eseguiImportazioneRegionale(vecchio as unknown as SupabaseClient, "asmecomm", { env: STAGING, adesso: () => ADESSO, fetchFn: reteFinta(RISPOSTE_ASM, []), origine: "script", limiti: { pausaMs: 2_000, tentativi: 1, richiesteMassime: 3 } });
  controlla("istanza non servita da 72 ore e ancora con dettagli rimandati → allarme del giro «istanza_in_ritardo»", g3.eseguita && g3.allarmi.includes("istanza_in_ritardo"), g3.eseguita ? g3.allarmi : g3);
  // la console: l'allarme del giro diventa un avviso della fonte
  const fonte = (x: Partial<RigaStatoFonte> & { fonte: string }): RigaStatoFonte => ({ attiva: true, ultimo_avvio_il: null, ultimo_successo_il: null, ultimo_errore_il: null, conteggi: null, ...x });
  const riga: RigaEsecuzioneLetta = { fonte: "asmecomm", modo: "incrementale", iniziato_il: ADESSO.toISOString(), finito_il: new Date(ADESSO.getTime() + 20_000).toISOString(), esito: "ok", finestre: { giro_finito: true }, fonte_richieste: 3, db_richieste: 6, avvisi: {}, gare_nuove: 0, allarmi: ["istanza_in_ritardo"], errore: null } as RigaEsecuzioneLetta;
  const sit = allarmiFonti([riga], [fonte({ fonte: "asmecomm", ultimo_successo_il: ADESSO.toISOString() })], new Date(ADESSO.getTime() + 60_000), { cronAttivi: new Set() }).find((s) => s.fonte === "asmecomm");
  const a = sit?.allarmi.find((x) => x.codice === "istanza_in_ritardo");
  controlla("console: «istanza_in_ritardo» mostrato come AVVISO della fonte con il suo messaggio", a?.gravita === "avviso" && /48 ore/.test(a.messaggio), sit?.allarmi);
  controlla("nessuna richiesta alla rete vera in tutta la verifica", richiesteDiRete === 0, richiesteDiRete);
}

async function principale(): Promise<void> {
  provaFunzioni();
  await provaGiri();
  provaIstanzeDiOggi();
  await provaGiroVero();
}
principale()
  .catch((e) => falliti.push(`eccezione: ${e instanceof Error ? e.stack ?? e.message : String(e)}`))
  .finally(() => {
    console.log(`Verifica della rotazione delle istanze TuttoGare: ${ok} ok, ${falliti.length} falliti`);
    for (const f of falliti) console.log(`  FALLITO: ${f}`);
    process.exit(falliti.length ? 1 : 0);
  });
