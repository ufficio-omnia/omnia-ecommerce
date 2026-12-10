// Collaudo UI AUT-SERP BIS (report 73): semina lo stack Supabase ISOLATO «autserp-bis-collaudo» (127.0.0.1:55421) con un amministratore di
// prova e rilevazioni prodotte da RISPOSTE DATAFORSEO SIMULATE (dichiarate tali), passate dal codice vero (interrogaFornitore con fetch
// finto, valutaRispostaDataForSeo) e registrate con le funzioni vere della 0152 (riserva → invia → registra / incerta / invalida).
// Nessuna chiamata di rete verso fornitori. Nessun dato reale. Uso: npx tsx scripts/prova-isolata/autserp-bis/semina-ui.ts <cartella-stack>
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { interrogaFornitore } from "../../../src/lib/seo-console/rank/rete";
import { costoStimato } from "../../../src/lib/seo-console/rank/fornitori";

const progetto = process.argv[2];
if (!progetto || !fs.existsSync(path.join(progetto, "supabase"))) throw new Error("cartella dello stack mancante");
const out = execSync(`npx --yes supabase status -o env --workdir "${progetto}"`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const st = Object.fromEntries(out.split(/\r?\n/).filter((r) => r.includes("=")).map((r) => [r.slice(0, r.indexOf("=")), r.slice(r.indexOf("=") + 1).replace(/^"|"$/g, "")]));
if (st.API_URL !== "http://127.0.0.1:55421") throw new Error("GUARDIA: non è lo stack isolato");
const servizio = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const EMAIL = "admin-collaudo@example.invalid";
const fileCred = path.join(progetto, "credenziali-collaudo.txt"); // solo stack locale, nella cartella temporanea della sessione
const password = fs.existsSync(fileCred) ? fs.readFileSync(fileCred, "utf8").trim() : crypto.randomBytes(18).toString("base64url");
fs.writeFileSync(fileCred, password);

type El = { type: string; rank_group?: number; domain?: string; url?: string; title?: string; checks?: string[] | null; breadcrumb?: string };
const org = (n: number, d: string, p = "/", x: Partial<El> = {}): El => ({ type: "organic", rank_group: n, domain: d, url: `https://${d}${p}`, title: `Risultato simulato ${n} · ${d}`, ...x });
const risposta = (kw: string, items: El[], cambi: Record<string, unknown> = {}, task: Record<string, unknown> = {}) => ({
  tasks: [{ id: crypto.randomUUID(), status_code: 20000, status_message: "Ok.", cost: 0.022, data: { device: "desktop", keyword: kw, depth: 100 }, ...task,
    result: [{ keyword: kw, se_domain: "google.it", location_code: 2380, language_code: "it", check_url: `https://www.google.it/search?q=${encodeURIComponent(kw)}&hl=it&gl=IT&ie=UTF-8`, datetime: new Date().toISOString().replace("T", " ").slice(0, 19) + " +00:00", pages_count: 10, items_count: items.length, items, ...cambi }] }],
});
const sane = (seme: number, omnia: number | null, conc: Record<number, string> = {}): El[] =>
  Array.from({ length: 40 }, (_, i) => { const n = i + 1; if (n === omnia) return org(n, "omnia-ai.it", "/software-gare-appalto"); if (conc[n]) return org(n, conc[n], "/"); return org(n, `sito-simulato-${(seme * 7 + n) % 50}.example`, `/pagina-${n}`); });

async function main() {
  // amministratore di prova (solo stack locale)
  const { data: elenco } = await servizio.auth.admin.listUsers();
  let uid = elenco?.users.find((u) => u.email === EMAIL)?.id;
  if (!uid) {
    const { data, error } = await servizio.auth.admin.createUser({ email: EMAIL, password, email_confirm: true });
    if (error) throw error;
    uid = data.user.id;
  } else await servizio.auth.admin.updateUserById(uid, { password });
  const { error: eU } = await servizio.from("users").upsert({ id: uid, email: EMAIL, role: "admin" });
  if (eU) throw eU;

  await servizio.from("seo_configurazione").upsert({ chiave: "rank_tracker", valore: { fornitore: "dataforseo", attivo: true, tettoMensileUsd: 2, sogliaAvviso: 1 }, aggiornato_da: "collaudo" });
  const kws = ["omnia ai", "software per gare d'appalto", "ai per gare d'appalto", "gare d'appalto pulizie", "bandi di gara servizi", "piattaforma gare telematiche", "relazione tecnica gara"];
  for (const k of kws) await servizio.from("seo_rank_keyword").insert({ keyword: k, dispositivo: "desktop", priorita: "P1", origine: "commerciali", creato_da: "collaudo" }); // un doppione viene rifiutato dal vincolo: ignorato
  const { data: righe, error: eK } = await servizio.from("seo_rank_keyword").select("id, keyword, profondita");
  if (eK) throw eK;
  const id = (k: string) => (righe as { id: number; keyword: string }[]).find((r) => r.keyword === k)!.id;

  const db = createClient(st.API_URL, st.ANON_KEY, { auth: { persistSession: false } });
  const { error: eL } = await db.auth.signInWithPassword({ email: EMAIL, password });
  if (eL) throw eL;
  const env = { SEO_DATAFORSEO_LOGIN: "finto", SEO_DATAFORSEO_PASSWORD: "finto" };
  const finto = (fn: () => Response | Promise<Response>) => (async () => fn()) as unknown as typeof fetch;
  const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
  const FIX = JSON.parse(fs.readFileSync("scripts/fixture/autserp-bis-serp-degradata-2026-12-09.json", "utf8"));

  // stessa sequenza dell'azione avviaRilevazioni, con la risposta simulata dichiarata
  async function rileva(kw: string, rispostaFinta: () => Response | Promise<Response>, quando?: string) {
    const op = crypto.randomUUID();
    const k = { keyword: kw, dispositivo: "desktop" as const, localita: null, profondita: 100 as const };
    const { error: eR } = await db.rpc("seo_rank_operazione_riserva", { p_id: op, p_ciclo: crypto.randomUUID(), p_keyword_id: id(kw), p_fornitore: "dataforseo", p_costo: costoStimato("dataforseo", 100) });
    if (eR) return console.log(`${kw}: riserva rifiutata — ${eR.message}`);
    const { data: si } = await db.rpc("seo_rank_operazione_invia", { p_id: op });
    if (si !== "inviata") return console.log(`${kw}: invio annullato`);
    const r = await interrogaFornitore("dataforseo", k, env, ["omnia-ai.it", "get-cato.com", "fareappalti.it", "edicta.io", "easygara.it"], finto(rispostaFinta));
    if (r.tipo === "incerta") {
      await db.rpc("seo_rank_operazione_incerta", { p_id: op, p_nota: `${r.motivo} dopo l'invio: verificare il task nel pannello del fornitore e riconciliare` });
      return console.log(`${kw}: INCERTA (${r.motivo})`);
    }
    const e = r.esito;
    const stato = e.qualita === "valida" || e.qualita === "valida_ripristinata" ? "completata" : e.qualita === "errore" ? "fallita" : "non_attendibile";
    const organici = e.risultati.filter((x) => x.tipo === "organico");
    const letta = stato === "fallita" ? 0 : stato === "completata" ? e.profonditaLetta : Math.min(100, Math.max(0, ...organici.map((x) => x.posizione)));
    const risultati = stato === "fallita" ? [] : e.risultati.filter((x) => x.tipo === "annuncio" || x.posizione <= letta).slice(0, 220);
    const { data: ril, error: eG } = await db.rpc("seo_rank_operazione_registra", { p_id: op, p_stato: stato, p_qualita: e.qualita, p_motivi: e.motivi, p_meta: e.meta, p_profondita_letta: letta, p_costo: e.costoUsd, p_errore: e.errore, p_rilevata_il: quando ?? new Date().toISOString(), p_risultati: risultati });
    if (eG) throw eG;
    console.log(`${kw}: ${stato} / ${e.qualita} · letti ${letta} · ${e.costoUsd} USD`);
    return ril as string;
  }

  // 1. «omnia ai»: la SERP degradata del 09/12 (fixture ripulita dai token), poi invalidata con motivo, poi una rilevazione valida
  const storica = await rileva("omnia ai", () => json(FIX), "2026-12-09T14:57:49Z");
  if (storica) {
    const { error } = await db.rpc("seo_rank_rilevazione_invalida", { p_id: storica, p_motivo: "SERP avvelenata del 09/12/2026 (report 71): link google.it/goto, ordine non affidabile — dati di collaudo" });
    if (error) throw error;
    console.log("omnia ai: rilevazione del 09/12 INVALIDATA");
  }
  await rileva("omnia ai", () => json(risposta("omnia ai", sane(1, 1, { 4: "get-cato.com", 9: "edicta.io" }))));
  // 2. valida
  await rileva("software per gare d'appalto", () => json(risposta("software per gare d'appalto", sane(2, 7, { 2: "fareappalti.it", 3: "get-cato.com", 12: "easygara.it" }))));
  // 3. valida con risultati ripristinati (from_web)
  const it3 = sane(3, 11, { 1: "get-cato.com", 5: "edicta.io" });
  it3[2] = { ...it3[2], checks: ["from_web"] };
  it3[6] = { ...it3[6], checks: ["from_web"] };
  await rileva("ai per gare d'appalto", () => json(risposta("ai per gare d'appalto", it3)));
  // 4. parziale: mancano check_url e data della risposta
  await rileva("gare d'appalto pulizie", () => json(risposta("gare d'appalto pulizie", sane(4, 15), { check_url: null, datetime: null })));
  // 5. errore del fornitore con costo comunicato (0)
  await rileva("bandi di gara servizi", () => json({ tasks: [{ id: "12101234-0000-0000-0000-000000000005", status_code: 40501, status_message: "Invalid Field: 'udm'.", cost: 0 }] }));
  // 6. timeout dopo l'invio → operazione incerta da riconciliare (riserva mantenuta)
  await rileva("piattaforma gare telematiche", () => Promise.reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
  // 7. degradata (SERP con reindirizzamenti non risolti) su un'altra keyword, NON invalidata: resta «non attendibile»
  const it7 = sane(7, 5, { 2: "get-cato.com" }).map((x, i) => (i % 3 === 0 ? { ...x, domain: "google.it", url: `https://google.it/goto?url=https://${x.domain}/` } : x));
  await rileva("relazione tecnica gara", () => json(risposta("relazione tecnica gara", it7)));

  const { data: spesa } = await db.rpc("seo_rank_spesa_mese");
  console.log(`spesa del mese impegnata (stack locale): ${spesa} USD`);
  console.log(`amministratore di prova: ${EMAIL} (password nella cartella dello stack locale, mai stampata)`);
}
main().catch((e) => { console.error(e); process.exit(1); });
