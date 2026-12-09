// Autotest della sospensione di un account OMNIA AI dalla console (migrazione 0150):
//   - il motivo: obbligatorio, ripulito, con un limite di lunghezza;
//   - la lettura della sospensione: tabella assente = nessuno sospeso, ogni altro errore FERMA (mai «non sospeso»);
//   - le guardie: tutte rifiutano un account sospeso, per il titolare e per i suoi Uffici Gare; solo la pagina
//     «Abbonamento» e le sue azioni passano (e nessun'altra pagina o azione può chiedere l'eccezione);
//   - il layout: con l'account sospeso mostra solo il motivo, e il contenuto della pagina solo al titolare;
//   - la console: azioni dietro la guardia admin, niente sospensione di un Ufficio Gare da solo;
//   - la migrazione: additiva, una sola sospensione in corso, tabella chiusa al cliente.
// Gratuito, nessun database né rete: gira nel livello 1, quindi in prebuild.
import fs from "fs";
import path from "path";
import { LIMITE_MOTIVO_SOSPENSIONE, messaggioAzioneSospesa, validaMotivoSospensione } from "../src/lib/omnia-ai-sospensione-calcoli";
import { ErroreContestoAccount, leggiSospensioneAccount } from "../src/lib/omnia-ai-account";

const fallimenti: string[] = [];
function atteso(nome: string, ok: boolean, dettaglio = "") {
  console.log(`${ok ? "ok    " : "FALLITO"} ${nome}${ok ? "" : ` — ${dettaglio}`}`);
  if (!ok) fallimenti.push(nome);
}
function uguale<T>(nome: string, ottenuto: T, previsto: T) {
  atteso(nome, JSON.stringify(ottenuto) === JSON.stringify(previsto), `ottenuto ${JSON.stringify(ottenuto)}, previsto ${JSON.stringify(previsto)}`);
}
const RADICE = path.join(__dirname, "..");
const leggi = (relativo: string) => fs.readFileSync(path.join(RADICE, relativo), "utf-8").replace(/\r\n/g, "\n");

function fileSotto(cartella: string, estensioni: string[]): string[] {
  const risultato: string[] = [];
  for (const voce of fs.readdirSync(path.join(RADICE, cartella), { withFileTypes: true })) {
    const relativo = `${cartella}/${voce.name}`;
    if (voce.isDirectory()) risultato.push(...fileSotto(relativo, estensioni));
    else if (estensioni.some((e) => voce.name.endsWith(e))) risultato.push(relativo);
  }
  return risultato;
}

type Risposta = { data: { motivo: string; sospeso_il: string }[] | null; error: { code?: string; message: string } | null };
function fintoClient(risposta: Risposta) {
  const filtri: string[] = [];
  const catena: Record<string, unknown> = {};
  for (const metodo of ["select", "eq", "is", "order", "limit", "returns"]) {
    catena[metodo] = (...argomenti: unknown[]) => {
      filtri.push(`${metodo}(${argomenti.map((a) => JSON.stringify(a)).join(",")})`);
      return catena;
    };
  }
  catena.then = (risolvi: (r: Risposta) => unknown) => Promise.resolve(risposta).then(risolvi);
  const client = { from: (tabella: string) => (filtri.push(`from(${tabella})`), catena) };
  return { client: client as never, filtri };
}

async function main() {
  // ───── il motivo ─────
  uguale("motivo valido: ripulito dagli spazi", validaMotivoSospensione("  Pagamento non ricevuto  "), { ok: true, motivo: "Pagamento non ricevuto" });
  atteso("motivo vuoto: rifiutato", !validaMotivoSospensione("   ").ok);
  atteso("motivo assente: rifiutato", !validaMotivoSospensione(null).ok);
  atteso("motivo non testuale: rifiutato", !validaMotivoSospensione(42).ok);
  atteso("motivo al limite: accettato", validaMotivoSospensione("a".repeat(LIMITE_MOTIVO_SOSPENSIONE)).ok);
  atteso("motivo oltre il limite: rifiutato", !validaMotivoSospensione("a".repeat(LIMITE_MOTIVO_SOSPENSIONE + 1)).ok);
  atteso("il limite del codice è quello della migrazione", leggi("supabase/migrations/0150_omnia_ai_sospensioni_account.sql").includes(`between 1 and ${LIMITE_MOTIVO_SOSPENSIONE}`));
  uguale("il rifiuto di un'azione riporta il motivo", messaggioAzioneSospesa({ motivo: "Fattura scaduta", dal: "2026-12-09T10:00:00Z" }), "Account sospeso: Fattura scaduta");

  // ───── la lettura della sospensione ─────
  {
    const f = fintoClient({ data: [], error: null });
    uguale("nessuna sospensione in corso: null", await leggiSospensioneAccount("t-1", f.client), null);
    atteso("legge la tabella giusta, per l'account, solo le sospensioni non riattivate", f.filtri.includes("from(omnia_ai_sospensioni)") && f.filtri.includes('eq("user_id","t-1")') && f.filtri.includes('is("riattivato_il",null)'), f.filtri.join(" "));
  }
  uguale("sospensione in corso: motivo e data", await leggiSospensioneAccount("t-1", fintoClient({ data: [{ motivo: "Insoluto", sospeso_il: "2026-12-09T10:00:00Z" }], error: null }).client), { motivo: "Insoluto", dal: "2026-12-09T10:00:00Z" });
  uguale("tabella assente (migrazione non eseguita): nessuno sospeso", await leggiSospensioneAccount("t-1", fintoClient({ data: null, error: { code: "PGRST205", message: "manca" } }).client), null);
  for (const errore of [{ code: "57014", message: "timeout" }, { code: "42501", message: "permesso negato" }, { message: "senza codice" }]) {
    let fermato = false;
    try {
      await leggiSospensioneAccount("t-1", fintoClient({ data: null, error: errore }).client);
    } catch (e) {
      fermato = e instanceof ErroreContestoAccount;
    }
    atteso(`errore di lettura (${errore.code ?? "senza codice"}): si ferma, mai «non sospeso»`, fermato);
  }

  // ───── le guardie ─────
  const guardie = leggi("src/lib/omnia-ai-account-guardie.ts");
  atteso("la sessione porta la sospensione", guardie.includes("sospensione: SospensioneAccount | null") && guardie.includes("return { user, contesto, sospensione };"));
  atteso("per l'Ufficio Gare conta la sospensione del TITOLARE", guardie.includes("contesto.accountId === user.id ? sospensioneUtente : await leggiSospensioneAccount(contesto.accountId, admin)"));
  atteso("la sospensione si legge con la chiave di servizio", guardie.includes("leggiSospensioneAccount(user.id, admin)") && guardie.includes("const admin = createAdminClient();"));
  const corpo = (nome: string) => {
    const inizio = guardie.indexOf(`export async function ${nome}(`);
    const fine = guardie.indexOf("\n}\n", inizio);
    return inizio < 0 ? "" : guardie.slice(inizio, fine);
  };
  atteso("azioni del titolare: rifiuto se sospeso, salvo ancheSeSospeso", corpo("richiediTitolareAzione").includes("if (sessione.sospensione && !opzioni.ancheSeSospeso) return { ok: false, errore: messaggioAzioneSospesa(sessione.sospensione) };"));
  atteso("pagine del titolare: alla dashboard se sospeso, salvo ancheSeSospeso", corpo("richiediTitolarePagina").includes("if (sessione.sospensione && !opzioni.ancheSeSospeso) redirect(RADICE_AREA);"));
  atteso("azioni del lavoro di gara: rifiuto se sospeso, senza eccezioni", corpo("richiediAccountAzione").includes("if (sessione.sospensione) return { ok: false, errore: messaggioAzioneSospesa(sessione.sospensione) };") && !corpo("richiediAccountAzione").includes("ancheSeSospeso"));
  atteso("pagine del lavoro di gara: vuote se sospeso, senza eccezioni", corpo("richiediAccountPagina").includes("if (sessione.sospensione) return null;") && !corpo("richiediAccountPagina").includes("ancheSeSospeso"));
  atteso("l'eccezione vale per difetto «no»", guardie.includes("opzioni: OpzioniGuardiaTitolare = {}"));

  // Solo la pagina Abbonamento e le azioni che essa usa possono chiedere l'eccezione.
  const permessi = new Set([
    "src/app/site-omnia-ai/dashboard/omnia-ai/abbonamento/page.tsx",
    "src/app/actions/omnia-ai-credits.ts",
    "src/app/actions/omnia-ai-plan-change.ts",
    "src/app/actions/omnia-ai-subscription.ts",
    "src/app/actions/omnia-ai-offerta-piattaforma.ts",
  ]);
  const conEccezione = fileSotto("src", [".ts", ".tsx"]).filter((f) => f !== "src/lib/omnia-ai-account-guardie.ts" && leggi(f).includes("ancheSeSospeso"));
  const fuoriElenco = conEccezione.filter((f) => !permessi.has(f));
  atteso("nessun altro file chiede l'eccezione alla sospensione", fuoriElenco.length === 0, fuoriElenco.join(", "));
  atteso("la pagina Abbonamento è aperta all'account sospeso", leggi("src/app/site-omnia-ai/dashboard/omnia-ai/abbonamento/page.tsx").includes("richiediTitolarePagina({ ancheSeSospeso: true })"));
  for (const f of [...permessi].filter((f) => f.startsWith("src/app/actions/"))) {
    const testo = leggi(f);
    const chiamate = testo.match(/richiediTitolareAzione\([^)]*\)/g) ?? [];
    atteso(`${path.basename(f)}: tutte le sue azioni sono della pagina Abbonamento e passano`, chiamate.length > 0 && chiamate.every((c) => c === "richiediTitolareAzione({ ancheSeSospeso: true })"), chiamate.join(" "));
  }
  // Le azioni usate dalla pagina Abbonamento vengono tutte da file permessi (altrimenti il pulsante sarebbe rifiutato).
  const cartellaAbbonamento = "src/app/site-omnia-ai/dashboard/omnia-ai/abbonamento";
  const importAzioni = fileSotto(cartellaAbbonamento, [".tsx", ".ts"]).flatMap((f) => [...leggi(f).matchAll(/from "@\/app\/actions\/([a-z0-9-]+)"/g)].map((m) => `src/app/actions/${m[1]}.ts`));
  const azioniNonPermesse = importAzioni.filter((f) => !permessi.has(f));
  atteso("ogni azione usata dalla pagina Abbonamento è aperta alla sospensione", importAzioni.length > 0 && azioniNonPermesse.length === 0, azioniNonPermesse.join(", "));

  // Ogni pagina e route dell'area riservata passa da una guardia (che conosce la sospensione).
  const pagine = fileSotto("src/app/site-omnia-ai/dashboard/omnia-ai", ["page.tsx", "route.ts"]);
  const senzaGuardia = pagine.filter((f) => !/richiedi(Titolare|Account|Opportunita)(Pagina|Azione)\(/.test(leggi(f)));
  atteso("ogni pagina dell'area riservata passa da una guardia", pagine.length > 10 && senzaGuardia.length === 0, senzaGuardia.join(", "));
  const guardieOpportunita = leggi("src/lib/radar/guardie-opportunita.ts");
  atteso("le guardie delle opportunità si appoggiano a quelle dell'account (senza eccezioni)", guardieOpportunita.includes("richiediAccountPagina()") && !guardieOpportunita.includes("ancheSeSospeso"));

  // ───── il layout ─────
  const layout = leggi("src/app/site-omnia-ai/dashboard/omnia-ai/layout.tsx");
  const posSospensione = layout.indexOf("if (sessione.sospensione) {");
  atteso("il layout controlla la sospensione prima della vista dell'Ufficio Gare e dell'abbonamento cessato", posSospensione > 0 && posSospensione < layout.lastIndexOf('if (contesto.ruolo === "ufficio_gare")') && posSospensione < layout.lastIndexOf('if (stato.stato === "cessato")'));
  atteso("la schermata mostra il motivo, il pulsante per uscire e il contenuto della pagina solo al titolare", layout.includes("{sospensione.motivo}") && layout.includes("{titolare && children}") && layout.includes('titolare={contesto.ruolo === "titolare"}') && /function SchermataSospensione[\s\S]*signOut/.test(layout));
  atteso("il motivo non è mai inserito come HTML", !layout.includes("dangerouslySetInnerHTML"));

  // ───── la console ─────
  const azioni = leggi("src/app/site-console/azioni/sospensione.ts");
  for (const nome of ["sospendiAccount", "riattivaAccount"]) {
    const inizio = azioni.indexOf(`export async function ${nome}(`);
    const primaRiga = azioni.slice(inizio).split("\n")[1] ?? "";
    atteso(`console: ${nome} parte dalla guardia admin`, inizio > 0 && primaRiga.includes("await richiediAdminAzione()"));
  }
  atteso("console: il motivo è validato dal codice condiviso", azioni.includes("validaMotivoSospensione(formData.get(\"motivo\"))"));
  atteso("console: un Ufficio Gare non si sospende da solo, un errore di controllo non tocca nulla", azioni.includes("leggiTitolareDelMembro(userId, admin)") && azioni.includes('=== "errore") return { errore: MESSAGGIO_CONTROLLO_UFFICIO_GARE_NON_RIUSCITO }') && azioni.includes("if (titolareDelMembro) return { errore: MESSAGGIO_E_UN_UFFICIO_GARE }"));
  atteso("console: solo i clienti", azioni.includes('utente.role !== "cliente"'));
  atteso("console: già sospeso (indice unico) detto chiaramente", azioni.includes('error.code === "23505"'));
  atteso("console: la riattivazione chiude solo una sospensione in corso", azioni.includes('.is("riattivato_il", null)'));
  atteso("console: la scheda legge e mostra la sospensione", leggi("src/app/site-console/(app)/utenti/[id]/page.tsx").includes("leggiSospensioniCliente(id)") && leggi("src/app/site-console/_componenti/scheda-cliente-vista.tsx").includes("<SospensionePannello"));

  // ───── la migrazione ─────
  const sql = leggi("supabase/migrations/0150_omnia_ai_sospensioni_account.sql").toLowerCase();
  atteso("migrazione additiva: nessun drop, delete, alter di tabelle esistenti", !/\bdrop\b|\btruncate\b|\bupdate public\.|delete from/.test(sql) && (sql.match(/alter table/g) ?? []).length === 1 && sql.includes("alter table public.omnia_ai_sospensioni enable row level security"));
  atteso("una sola sospensione in corso per cliente", sql.includes("create unique index if not exists omnia_ai_sospensioni_una_in_corso on public.omnia_ai_sospensioni (user_id) where riattivato_il is null"));
  atteso("tabella chiusa al cliente: nessuna regola, nessun permesso ad anon/authenticated", !sql.includes("create policy") && sql.includes("revoke all on public.omnia_ai_sospensioni from anon, authenticated") && !/grant[^;]*to[^;]*authenticated/.test(sql));
  atteso("permessi alla chiave di servizio", sql.includes("grant select, insert, update on public.omnia_ai_sospensioni to service_role"));
  atteso("eliminando il cliente si eliminano le sue sospensioni", sql.includes("references public.users (id) on delete cascade"));

  if (fallimenti.length > 0) {
    console.log(`\n${fallimenti.length} controlli falliti:\n- ${fallimenti.join("\n- ")}`);
    process.exit(1);
  }
  console.log("\nTutti i controlli sono andati a buon fine.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
