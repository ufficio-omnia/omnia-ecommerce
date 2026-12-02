// Autotest dell'OFFERTA DEDICATA «piattaforma + pacchetti di gare» di OMNIA AI (migrazione 0148). Dalla console si offre a un
// cliente senza abbonamento la sola piattaforma a un prezzo dedicato (zero gare incluse) e i pacchetti di gare a prezzi decisi
// di volta in volta; il primo abbonamento si attiva solo comprando insieme un pacchetto, ai rinnovi si paga solo la piattaforma.
// Si prova: i moduli della console, le regole dei pacchetti, il punto unico delle gare di un abbonamento (finto database), la
// clausola nel checkout, il webhook, la migrazione e i collegamenti di console e area riservata.
// Gratuito, nessun database né rete: gira nel livello 1, quindi in prebuild.
import fs from "fs";
import path from "path";
import {
  MESSAGGIO_PACCHETTO_OBBLIGATORIO,
  PIANO_VISTA_DEDICATO,
  abbonamentoDellOfferta,
  euroInCentesimi,
  gareInclusePiattaforma,
  oggiRoma,
  pacchettoAcquistabile,
  statoDopoAcquisto,
  testoPacchetto,
  totalePrimoPagamento,
  validaOffertaPiattaforma,
  validaPacchettoGare,
} from "../src/lib/omnia-ai-offerta-piattaforma-calcoli";
import { gareInclusePerAbbonamento } from "../src/lib/omnia-ai-pilot";

const fallimenti: string[] = [];
function atteso(nome: string, ok: boolean, dettaglio = "") {
  console.log(`${ok ? "ok    " : "FALLITO"} ${nome}${ok ? "" : ` — ${dettaglio}`}`);
  if (!ok) fallimenti.push(nome);
}
function uguale<T>(nome: string, ottenuto: T, previsto: T) {
  atteso(nome, JSON.stringify(ottenuto) === JSON.stringify(previsto), `ottenuto ${JSON.stringify(ottenuto)}, previsto ${JSON.stringify(previsto)}`);
}
const leggi = (relativo: string) => fs.readFileSync(path.join(__dirname, "..", relativo), "utf-8").replace(/\r\n/g, "\n");

const OGGI = "2026-12-02";

async function main() {
  console.log("--- Importi ---");
  uguale("399 → 39900", euroInCentesimi("399"), 39900);
  uguale("399,50 → 39950", euroInCentesimi("399,50"), 39950);
  uguale("1.490 → 149000", euroInCentesimi("1.490"), 149000);
  uguale("1.490,5 → 149050", euroInCentesimi("1.490,5"), 149050);
  uguale("1490.5 → 149050", euroInCentesimi("1490.5"), 149050);
  uguale("«199 €» → 19900", euroInCentesimi("199 €"), 19900);
  atteso("testo, negativi, vuoto, tre decimali: rifiutati", ["abc", "-5", "", "1,234", "12,3,4", "1.2.3"].every((t) => euroInCentesimi(t) === null));

  console.log("--- Modulo della piattaforma (console) ---");
  uguale("caso tipico", validaOffertaPiattaforma({ pianoBase: "starter", prezzo: "199", nota: "  cliente X  " }), { ok: true, valori: { pianoBase: "starter", prezzoCentesimi: 19900, nota: "cliente X" } });
  atteso("piano sconosciuto rifiutato", !validaOffertaPiattaforma({ pianoBase: "gold", prezzo: "199", nota: "" }).ok);
  atteso("prezzo 0 o oltre 100.000 € rifiutato", !validaOffertaPiattaforma({ pianoBase: "starter", prezzo: "0", nota: "" }).ok && !validaOffertaPiattaforma({ pianoBase: "starter", prezzo: "100001", nota: "" }).ok);
  uguale("nota vuota → null", (validaOffertaPiattaforma({ pianoBase: "enterprise", prezzo: "1", nota: "   " }) as { valori: { nota: null } }).valori.nota, null);

  console.log("--- Modulo dei pacchetti (console) ---");
  const pacchetto = (c: Partial<{ gare: string; prezzo: string; ripetibile: boolean; scadeIl: string; nota: string }>) => validaPacchettoGare({ gare: "10", prezzo: "1.200", ripetibile: true, scadeIl: "", nota: "", ...c }, OGGI);
  uguale("10 gare a 1.200 €, ripetibile, senza scadenza", pacchetto({}), { ok: true, valori: { gare: 10, prezzoCentesimi: 120000, ripetibile: true, scadeIl: null, nota: null } });
  atteso("gare 0, decimali, oltre 500 o vuote: rifiutate", ["0", "1.5", "501", "", "x"].every((g) => !pacchetto({ gare: g }).ok));
  atteso("scadenza passata rifiutata, oggi accettata", !pacchetto({ scadeIl: "2026-12-01" }).ok && pacchetto({ scadeIl: OGGI }).ok);
  atteso("scadenza non valida rifiutata", !pacchetto({ scadeIl: "31/12/2026" }).ok && !pacchetto({ scadeIl: "2026-13-01" }).ok);
  uguale("una sola volta", (pacchetto({ ripetibile: false }) as { valori: { ripetibile: boolean } }).valori.ripetibile, false);

  console.log("--- Regole dei pacchetti ---");
  atteso("attivo senza scadenza: acquistabile", pacchettoAcquistabile({ stato: "attivo", scadeIl: null }, OGGI));
  atteso("attivo con scadenza oggi: acquistabile (ultimo giorno incluso)", pacchettoAcquistabile({ stato: "attivo", scadeIl: OGGI }, OGGI));
  atteso("attivo scaduto ieri: NON acquistabile", !pacchettoAcquistabile({ stato: "attivo", scadeIl: "2026-12-01" }, OGGI));
  atteso("revocato o acquistato: NON acquistabile", !pacchettoAcquistabile({ stato: "revocato", scadeIl: null }, OGGI) && !pacchettoAcquistabile({ stato: "acquistato", scadeIl: null }, OGGI));
  uguale("ripetibile resta attivo dopo l'acquisto", statoDopoAcquisto({ ripetibile: true, stato: "attivo" }), "attivo");
  uguale("una sola volta si chiude dopo l'acquisto", statoDopoAcquisto({ ripetibile: false, stato: "attivo" }), "acquistato");
  uguale("oggi a Roma: 23:30 UTC del 31/12 è già il 1/1", oggiRoma(new Date("2026-12-31T23:30:00Z")), "2027-01-01");
  uguale("testo del pacchetto", testoPacchetto({ gare: 10, prezzoCentesimi: 120000 }), "10 gare a 1.200,00 € (120,00 € a gara)");
  uguale("testo di una gara sola", testoPacchetto({ gare: 1, prezzoCentesimi: 29000 }), "1 gara a 290,00 €");
  uguale("primo pagamento = piattaforma + pacchetto", totalePrimoPagamento(19900, 120000), 139900);

  console.log("--- Abbonamento della sola piattaforma ---");
  atteso("offerta acquistata con lo stesso abbonamento: sì", abbonamentoDellOfferta({ stato: "acquistata", stripeSubscriptionId: "sub_A" }, "sub_A"));
  atteso("altro abbonamento: no", !abbonamentoDellOfferta({ stato: "acquistata", stripeSubscriptionId: "sub_A" }, "sub_B"));
  atteso("due vuoti NON sono uguali", !abbonamentoDellOfferta({ stato: "acquistata", stripeSubscriptionId: null }, null));
  atteso("offerta ancora aperta: no", !abbonamentoDellOfferta({ stato: "attiva", stripeSubscriptionId: "sub_A" }, "sub_A"));
  uguale("gare incluse: 0 per la piattaforma, altrimenti invariate", [gareInclusePiattaforma(3, true), gareInclusePiattaforma(3, false)], [0, 3]);

  console.log("--- Il punto unico delle gare di un abbonamento (finto database) ---");
  type Risposta = { data: unknown; error: { code?: string; message?: string } | null };
  function finto(piattaforma: Risposta, omaggi: Risposta = { data: [], error: null }) {
    const admin = {
      from: (tabella: string) => {
        const risposta = tabella === "omnia_ai_offerte_piattaforma" ? piattaforma : tabella === "omnia_ai_gare_omaggio" ? omaggi : { data: null, error: null };
        const catena: Record<string, unknown> = {};
        for (const metodo of ["select", "eq", "not", "order", "limit", "is", "gt", "lte"]) catena[metodo] = () => catena;
        catena.maybeSingle = async () => risposta;
        catena.then = (ok: (r: Risposta) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(risposta).then(ok, ko);
        return catena;
      },
    };
    return admin as unknown as Parameters<typeof gareInclusePerAbbonamento>[0]["admin"];
  }
  const ADESSO = new Date("2026-12-02T10:00:00Z");
  const rigaOfferta = (sub: string | null, stato = "acquistata") => ({ id: "o1", user_id: "u1", piano_base: "starter", prezzo_centesimi: 19900, nota: null, stato, creata_il: "2026-12-01T00:00:00Z", creata_da_email: "a@b.it", chiusa_il: null, chiusa_da_email: null, acquistata_il: "2026-12-01T00:00:00Z", stripe_subscription_id: sub });
  const gare = (piattaforma: Risposta, omaggi?: Risposta, sub: string | null = "sub_A") => gareInclusePerAbbonamento({ userId: "u1", piano: "starter", stripeSubscriptionId: sub, adesso: ADESSO, admin: finto(piattaforma, omaggi) });
  uguale("abbonamento della piattaforma: 0 gare incluse", await gare({ data: rigaOfferta("sub_A"), error: null }), 0);
  uguale("…più le gare in omaggio della console", await gare({ data: rigaOfferta("sub_A"), error: null }, { data: [{ gare: 2, dal: "2026-12-01", al: "2026-12-31", revocato_il: null }], error: null }), 2);
  uguale("offerta di un altro abbonamento: le 3 gare dello Starter", await gare({ data: rigaOfferta("sub_X"), error: null }), 3);
  uguale("nessuna offerta: 3", await gare({ data: null, error: null }), 3);
  uguale("tabella assente (migrazione non eseguita): 3, mai un blocco", await gare({ data: null, error: { code: "42P01", message: "relation does not exist" } }), 3);
  uguale("abbonamento senza Stripe (a mano): 3", await gare({ data: rigaOfferta(null), error: null }, undefined, null), 3);

  console.log("--- Migrazione 0148 ---");
  const sql = leggi("supabase/migrations/0148_omnia_ai_offerta_piattaforma_pacchetti.sql");
  atteso("due tabelle nuove, con RLS", /create table if not exists public\.omnia_ai_offerte_piattaforma/.test(sql) && /create table if not exists public\.omnia_ai_pacchetti_gare/.test(sql) && (sql.match(/enable row level security/g) ?? []).length === 2);
  atteso("solo il service role, senza delete", (sql.match(/grant select, insert, update on public\.omnia_ai_(offerte_piattaforma|pacchetti_gare) to service_role/g) ?? []).length === 2 && !/grant[^;]*delete/i.test(sql) && !/to authenticated|to anon/i.test(sql));
  atteso("una sola offerta aperta per cliente (indice unico parziale)", /create unique index if not exists omnia_ai_offerte_piattaforma_una_aperta[\s\S]*where stato = 'attiva'/.test(sql));
  atteso("registro ricariche: pacchetto «dedicato» e collegamento al pacchetto", /'singola', 'pacchetto5', 'dedicato'/.test(sql) && /add column if not exists pacchetto_gare_id/.test(sql));
  atteso("cancellazione a cascata con l'utente", (sql.match(/references public\.users \(id\) on delete cascade/g) ?? []).length === 2);

  console.log("--- Checkout: la clausola del pacchetto obbligatorio ---");
  const azione = leggi("src/app/actions/omnia-ai-offerta-piattaforma.ts");
  const primo = azione.slice(azione.indexOf("export async function startOffertaPiattaformaCheckout"), azione.indexOf("export async function startAcquistoPacchettoGare"));
  atteso("solo il titolare (prima di tutto)", /richiediTitolareAzione\(\)/.test(primo.slice(0, 300)));
  atteso("senza un pacchetto valido il pagamento non parte", primo.indexOf("MESSAGGIO_PACCHETTO_OBBLIGATORIO") > 0 && primo.indexOf("leggiPacchettoAcquistabile") < primo.indexOf("checkout.sessions.create"));
  atteso("prezzi dal database, mai dal modulo", /unit_amount: offerta\.prezzoCentesimi/.test(primo) && /unit_amount: pacchetto\.prezzoCentesimi/.test(primo) && !/formData\.get\("prezzo/.test(azione));
  atteso("canone ricorrente mensile + pacchetto una tantum nello stesso pagamento", /recurring: \{ interval: "month" \}/.test(primo) && (primo.match(/price_data:/g) ?? []).length === 2 && /mode: "subscription"/.test(primo));
  atteso("chi è già abbonato non riparte", /hasActiveSubscription\(user\.id, admin\)\) return \{ error: "Hai già un abbonamento attivo\." \}/.test(primo));
  atteso("metadata per il webhook: offerta, pacchetto, piano di riferimento, accettazioni", /offertaPiattaformaId: offerta\.id/.test(primo) && /pacchettoGareId: pacchetto\.id/.test(primo) && /planSlug: offerta\.pianoBase/.test(primo) && /condizioniAbbonamentoDocId/.test(primo) && /subscription_data: \{ metadata \}/.test(primo));
  atteso("il messaggio della clausola è chiaro", /obbligatorio|scegli il pacchetto/i.test(MESSAGGIO_PACCHETTO_OBBLIGATORIO));
  const dopo = azione.slice(azione.indexOf("export async function startAcquistoPacchettoGare"));
  atteso("pacchetti successivi: solo con abbonamento attivo, pagamento una tantum", /richiediTitolareAzione\(\)/.test(dopo) && /hasActiveSubscription/.test(dopo) && /mode: "payment"/.test(dopo) && /tipo: "omnia_ai_pacchetto_gare"/.test(dopo));

  console.log("--- Webhook ---");
  const webhook = leggi("src/app/api/webhooks/stripe/route.ts");
  atteso("pacchetto successivo: ramo dedicato che accredita", /tipo === "omnia_ai_pacchetto_gare"[\s\S]{0,600}accreditaPacchettoGare/.test(webhook));
  atteso("primo abbonamento: offerta legata all'abbonamento e pacchetto accreditato", /metadata\?\.offertaPiattaformaId[\s\S]{0,400}registraAcquistoOffertaPiattaforma[\s\S]{0,300}accreditaPacchettoGare/.test(webhook));
  atteso("un errore del database fa riprovare Stripe dopo le email", /if \(erroreOffertaPiattaforma\) throw erroreOffertaPiattaforma;\n\}/.test(webhook));
  const lib = leggi("src/lib/omnia-ai-offerta-piattaforma.ts");
  atteso("accredito idempotente: registro unico per sessione prima del saldo", lib.indexOf('from("omnia_ai_credit_purchases").insert') < lib.indexOf('rpc("increment_credits"') && /erroreRegistro\.code === "23505"\) return 0/.test(lib));
  atteso("gare e prezzo dell'accredito dal database", /crediti: pacchetto\.gare/.test(lib) && /importo_centesimi: pacchetto\.prezzoCentesimi/.test(lib));

  console.log("--- Area riservata ---");
  const layout = leggi("src/app/site-omnia-ai/dashboard/omnia-ai/layout.tsx");
  const abbonamento = leggi("src/app/site-omnia-ai/dashboard/omnia-ai/abbonamento/page.tsx");
  atteso("pagina di attivazione e pagina Abbonamento mostrano l'offerta", [layout, abbonamento].every((t) => /leggiOffertaPiattaformaAperta\(user\.id, admin\)/.test(t) && /<OffertaPiattaformaSezione offerta=\{offertaPiattaforma\}/.test(t)));
  atteso("Abbonamento attivo: pacchetti riservati al posto dei crediti di listino, niente cambio piano", /abbonamentoAttivoDedicato\(user\.id\)/.test(abbonamento) && /offertaDedicata \? <PacchettiGareForm/.test(abbonamento) && /const pianoRiconosciuto = offertaDedicata \? null/.test(abbonamento));
  const attivazione = leggi("src/components/omnia-ai/offerta-piattaforma-attivazione.tsx");
  atteso("il pulsante resta spento senza pacchetto scelto", /const canSubmit = Boolean\(scelto\) && acceptCondizioniPrivacy && acceptClausoleSpecifiche/.test(attivazione));
  const sezione = leggi("src/components/omnia-ai/offerta-piattaforma-sezione.tsx");
  atteso("al browser non arrivano le note interne", !/nota/.test(sezione.slice(sezione.indexOf("<OffertaPiattaformaAttivazione"))));
  atteso("cambio piano rifiutato dal server", /leggiOffertaPiattaformaDellAbbonamento\(userId, subscription\.stripe_subscription_id\)\) return \{ error: MESSAGGIO_CAMBIO_PIANO_OFFERTA \}/.test(leggi("src/app/actions/omnia-ai-plan-change.ts")));
  atteso("crediti di listino rifiutati dal server", /abbonamentoAttivoDedicato\(user\.id\)/.test(leggi("src/app/actions/omnia-ai-credits.ts")));
  atteso("gara senza gare: invito ai pacchetti", /pianoAttuale === PIANO_VISTA_DEDICATO\) return <InvitoPacchetti/.test(leggi("src/app/site-omnia-ai/dashboard/omnia-ai/gare/[id]/quota-esaurita-confronto.tsx")) && PIANO_VISTA_DEDICATO.length > 0);

  console.log("--- Console ---");
  const azioni = leggi("src/app/site-console/azioni/offerta-piattaforma.ts");
  const funzioni = ["creaOffertaPiattaforma", "revocaOffertaPiattaforma", "creaPacchettoGare", "revocaPacchettoGare"];
  atteso("ogni azione parte dal controllo admin", funzioni.every((f) => new RegExp(`export async function ${f}\\([^)]*\\)[^{]*\\{\\n  const sessione = await richiediAdminAzione\\(\\);`).test(azioni)));
  atteso("piattaforma solo a chi non è abbonato e senza pilot aperto", /accesso\.stato === "attivo"\) return/.test(azioni) && /leggiOffertaPilotAperta\(userId\)/.test(azioni));
  atteso("revoche solo di righe ancora aperte", /\.eq\("stato", "attiva"\)\n    \.select\("id"\)/.test(azioni) && /\.eq\("stato", "attivo"\)\n    \.select\("id"\)/.test(azioni));
  const scheda = leggi("src/app/site-console/_componenti/scheda-cliente-vista.tsx");
  atteso("la scheda cliente ha il riquadro", /<OffertaPiattaformaPannello userId=\{s\.utente\.id\}/.test(scheda));
  atteso("la pagina della scheda legge l'offerta", /leggiOffertaPiattaformaCliente\(id\)/.test(leggi("src/app/site-console/(app)/utenti/[id]/page.tsx")));

  console.log("");
  if (fallimenti.length > 0) {
    console.error(`${fallimenti.length} controlli falliti:\n - ${fallimenti.join("\n - ")}`);
    process.exit(1);
  }
  console.log("Tutti i controlli sono andati a buon fine.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
