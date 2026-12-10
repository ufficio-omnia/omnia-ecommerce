// Collaudo AUT-SERP BIS (report 73): le letture e la scrittura del codice OGGI online (f4b6c17) contro lo stack ISOLATO con la 0152 applicata.
// Stesse query di src/lib/seo-console/intelligence-db.ts e src/app/site-console/azioni/seo-rank.ts di f4b6c17, con la sessione dell'amministratore di prova.
// Uso: npx tsx scripts/prova-isolata/autserp-bis/compatibilita-codice-online.mts <cartella-stack>
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
const progetto = process.argv[2];
const out = execSync(`npx --yes supabase status -o env --workdir "${progetto}"`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const st = Object.fromEntries(out.split(/\r?\n/).filter((r) => r.includes("=")).map((r) => [r.slice(0, r.indexOf("=")), r.slice(r.indexOf("=") + 1).replace(/^"|"$/g, "")]));
if (st.API_URL !== "http://127.0.0.1:55421") throw new Error("GUARDIA");
const db = createClient(st.API_URL, st.ANON_KEY, { auth: { persistSession: false } });
const { error: eL } = await db.auth.signInWithPassword({ email: "admin-collaudo@example.invalid", password: fs.readFileSync(path.join(progetto, "credenziali-collaudo.txt"), "utf8").trim() });
if (eL) throw eL;
let ok = 0, ko = 0;
const prova = (n: string, c: boolean, d?: unknown) => { if (c) ok++; else ko++; console.log(`${c ? "OK" : "KO"}  ${n}${c ? "" : ` → ${JSON.stringify(d)}`}`); };
const k = await db.from("seo_rank_keyword").select("*").order("priorita").order("keyword").limit(500);
prova("f4b6c17 · elenco keyword", !k.error && (k.data?.length ?? 0) > 0, k.error);
const r = await db.from("seo_rank_rilevazioni").select("id, keyword_id, fornitore, stato, profondita_richiesta, profondita_letta, costo_usd, errore, rilevata_il, seo_rank_risultati(tipo, posizione, dominio, url, titolo)").order("rilevata_il", { ascending: false }).limit(300);
prova("f4b6c17 · storico rilevazioni con risultati (colonne nuove ignorate)", !r.error && (r.data?.length ?? 0) > 0, r.error);
const s = await db.from("seo_rank_rilevazioni").select("costo_usd").neq("fornitore", "simulato").gte("rilevata_il", new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString());
prova("f4b6c17 · spesa del mese (somma dei costi)", !s.error, s.error);
const c = await db.from("seo_concorrenti").select("domini").eq("stato", "attivo");
prova("f4b6c17 · concorrenti attivi", !c.error, c.error);
const u = await db.from("seo_rank_rilevazioni").select("rilevata_il, seo_rank_keyword(keyword), seo_rank_risultati(tipo, posizione, dominio, url, titolo)").eq("stato", "completata").order("rilevata_il", { ascending: false }).limit(200);
prova("f4b6c17 · ultime completate per la scoperta dei candidati", !u.error, u.error);
const w = await db.rpc("seo_rank_rilevazione_registra", { p_keyword_id: k.data![0].id, p_fornitore: "dataforseo", p_stato: "completata", p_profondita_richiesta: 100, p_profondita_letta: 10, p_costo: 0, p_errore: null, p_rilevata_il: new Date().toISOString(), p_risultati: [] });
prova("f4b6c17 · la vecchia registrazione diretta è RIFIUTATA (permesso tolto dalla 0152)", !!w.error && /permission denied/i.test(w.error.message), w.error ?? "nessun errore");
const stati = new Set((r.data ?? []).map((x) => x.stato));
console.log(`stati presenti nello storico letto dal codice online: ${[...stati].join(", ")}`);
console.log(`RIEPILOGO: ${ok} superate, ${ko} fallite`);
