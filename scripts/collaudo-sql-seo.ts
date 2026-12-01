// Collaudo REALE della proposta SQL SEO & GEO (FASE 08 BIS) sul Supabase LOCALE isolato (Docker, nessun dato reale).
//
//   SEO_COLLAUDO_SUPABASE_URL=http://127.0.0.1:54321 SEO_COLLAUDO_ANON_KEY=… SEO_COLLAUDO_SERVICE_KEY=… npx tsx scripts/collaudo-sql-seo.ts
//
// GUARDIA: si rifiuta di partire se l'indirizzo non è locale (127.0.0.1 / localhost). Mai produzione, mai staging.
// Applica le due proposte (due volte: idempotenza) dentro il container del database, crea un amministratore e un cliente di collaudo
// (dominio .invalid), poi prova permessi e RLS con i ruoli anon, authenticated (non admin e admin) e service_role, il workflow
// completo, la concorrenza, l'immutabilità, le keyword e i contatori Google. Non fa parte della batteria (serve Docker acceso).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL_DB = process.env.SEO_COLLAUDO_SUPABASE_URL ?? "";
const ANON = process.env.SEO_COLLAUDO_ANON_KEY ?? "";
const SERVICE = process.env.SEO_COLLAUDO_SERVICE_KEY ?? "";
const CONTAINER = process.env.SEO_COLLAUDO_CONTAINER ?? "supabase_db_omnia-seo-collaudo";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(URL_DB) || !ANON || !SERVICE) {
  console.error("Collaudo SQL: serve il Supabase LOCALE (http://127.0.0.1:porta) e le sue chiavi. Nessun altro indirizzo è ammesso.");
  process.exit(2);
}

let ok = 0;
const errori: string[] = [];
function atteso(nome: string, cond: boolean, dettaglio?: unknown) {
  if (cond) {
    ok++;
    console.log(`ok     ${nome}`);
  } else {
    errori.push(nome);
    console.log(`ERRORE ${nome}${dettaglio === undefined ? "" : ` → ${JSON.stringify(dettaglio).slice(0, 300)}`}`);
  }
}

const RADICE = path.join(__dirname, "..");
function psql(sql: string): string {
  return execFileSync("docker", ["exec", "-i", CONTAINER, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-q", "-t", "-A"], { input: sql, encoding: "utf8" });
}
function applica(file: string) {
  psql(fs.readFileSync(path.join(RADICE, "supabase/proposte", file), "utf8"));
}
const sha = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
const client = (chiave: string, token?: string) =>
  createClient(URL_DB, chiave, { auth: { persistSession: false, autoRefreshToken: false }, global: token ? { headers: { Authorization: `Bearer ${token}` } } : undefined });

async function utente(service: SupabaseClient, email: string, password: string, admin: boolean): Promise<string> {
  const esistente = (await service.auth.admin.listUsers({ perPage: 1000 })).data.users.find((u) => u.email === email);
  const id = esistente?.id ?? (await service.auth.admin.createUser({ email, password, email_confirm: true })).data.user!.id;
  await service.from("users").update({ role: admin ? "admin" : "cliente" }).eq("id", id);
  const s = await client(ANON).auth.signInWithPassword({ email, password });
  if (!s.data.session) throw new Error(`accesso di collaudo non riuscito per ${email}`);
  return s.data.session.access_token;
}

async function main() {
  console.log("--- Applicazione (due volte: idempotenza) ---");
  // pulizia dei soli oggetti SEO del collaudo precedente (database locale usa-e-getta)
  psql(`drop table if exists public.seo_concorrenti_rilevazioni, public.seo_concorrenti, public.seo_geo_osservazioni, public.seo_job_agenti,
        public.seo_pubblicazioni, public.seo_contenuti_eventi, public.seo_contenuti_versioni, public.seo_contenuti, public.seo_keyword_voci,
        public.seo_keyword_master_versioni, public.seo_keyword_fonti, public.seo_google_cache, public.seo_google_quote cascade;`);
  for (const giro of [1, 2]) {
    let esito = "ok";
    try {
      applica("seo_geo_01_operativa.sql");
      // FASE 08 RELEASE: la 0147 definitiva incorpora la correzione; la pulizia è un file separato (solo locale e staging)
      applica("seo_geo_01_pulizia_collaudo.sql");
      applica("seo_geo_02_futuro.sql");
    } catch (e) {
      esito = String(e).slice(0, 400);
    }
    atteso(`proposte applicate senza errori (giro ${giro})`, esito === "ok", esito);
  }
  psql("notify pgrst, 'reload schema';");
  await new Promise((r) => setTimeout(r, 1500));

  const service = client(SERVICE);
  const tAdmin = await utente(service, "admin-seo@collaudo.invalid", "collaudo-Admin-2026!", true);
  const tCliente = await utente(service, "cliente-seo@collaudo.invalid", "collaudo-Cliente-2026!", false);
  const anon = client(ANON);
  const admin = client(ANON, tAdmin);
  const cliente = client(ANON, tCliente);

  console.log("--- Permessi e RLS ---");
  const tabelle = ["seo_contenuti", "seo_contenuti_versioni", "seo_contenuti_eventi", "seo_pubblicazioni", "seo_keyword_fonti", "seo_keyword_master_versioni", "seo_keyword_voci", "seo_google_cache", "seo_google_quote", "seo_job_agenti", "seo_geo_osservazioni", "seo_concorrenti"];
  const rls = psql(`select string_agg(relname || ':' || relrowsecurity || relforcerowsecurity, ',') from pg_class where relnamespace = 'public'::regnamespace and relname = any (array['${tabelle.join("','")}'])`).trim();
  atteso("RLS attiva e forzata su tutte le tabelle SEO", tabelle.every((t) => rls.includes(`${t}:truetrue`)), rls);
  const privAnon = psql(`select count(*) from information_schema.role_table_grants where grantee = 'anon' and table_name like 'seo\\_%'`).trim();
  atteso("anon: nessun privilegio su nessuna tabella SEO", privAnon === "0", privAnon);
  const delAuth = psql(`select count(*) from information_schema.role_table_grants where grantee = 'authenticated' and table_name like 'seo\\_%' and privilege_type = 'DELETE'`).trim();
  atteso("authenticated: nessun DELETE sulle tabelle SEO", delAuth === "0", delAuth);
  // FASE 08 TER: funzioni con search_path VUOTO, proprietario postgres, nessun EXECUTE al ruolo PUBLIC (salvo le due pubbliche, ad anon)
  const funzioniSeo = psql(`select p.proname || '|' || coalesce(array_to_string(p.proconfig, ','), '-') || '|' || pg_get_userbyid(p.proowner) || '|' || p.prosecdef
    || '|' || coalesce((select string_agg(case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end, ',') from aclexplode(p.proacl) a where a.privilege_type = 'EXECUTE'), 'default')
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'seo\\_%' order by 1`).trim().split("\n");
  atteso("tutte le funzioni SEO con search_path vuoto", funzioniSeo.length >= 24 && funzioniSeo.every((r) => r.split("|")[1] === 'search_path=""'), funzioniSeo.filter((r) => r.split("|")[1] !== 'search_path=""'));
  atteso("tutte le funzioni SEO di proprietà di postgres", funzioniSeo.every((r) => r.split("|")[2] === "postgres"));
  atteso("nessuna funzione SEO eseguibile dal ruolo PUBLIC (ACL esplicite)", funzioniSeo.every((r) => !r.split("|")[4].split(",").includes("PUBLIC") && r.split("|")[4] !== "default"), funzioniSeo.map((r) => `${r.split("|")[0]}:${r.split("|")[4]}`));
  const conAnon = funzioniSeo.filter((r) => r.split("|")[4].split(",").includes("anon")).map((r) => r.split("|")[0]).sort();
  // FASE 08 TER: nessuna funzione security definer SENZA controllo del chiamante eseguibile da authenticated, salvo le due pubbliche
  const scoperte = psql(`select coalesce(string_agg(proname, ',' order by proname), '') from pg_proc where pronamespace = 'public'::regnamespace and proname like 'seo\\_%' and prosecdef and has_function_privilege('authenticated', oid, 'execute') and not (prosrc ~ 'seo_richiedi_(admin|umano)\\(\\)' or prosrc ~ 'service_role')`).trim();
  atteso("authenticated non esegue funzioni definer senza controllo del chiamante (solo le due pubbliche)", scoperte === "seo_cms_elenco_pubblicati,seo_cms_pubblicato", scoperte);
  atteso("anon esegue SOLO le due funzioni di lettura pubblica", JSON.stringify(conAnon) === JSON.stringify(["seo_cms_elenco_pubblicati", "seo_cms_pubblicato"]), conAnon);
  const seq = psql(`select count(*) from information_schema.role_usage_grants where object_type = 'SEQUENCE' and object_name like 'seo\\_%' and grantee in ('anon','authenticated','PUBLIC')`).trim();
  const seq2 = psql(`select count(*) from information_schema.usage_privileges where object_type = 'SEQUENCE' and object_name like 'seo\\_%' and grantee in ('anon','authenticated','PUBLIC')`).trim();
  atteso("sequenze SEO senza privilegi per anon, authenticated e PUBLIC", seq === "0" && seq2 === "0", { seq, seq2 });
  const tabPublic = psql(`select count(*) from information_schema.role_table_grants where grantee = 'PUBLIC' and table_name like 'seo\\_%'`).trim();
  atteso("nessun privilegio del ruolo PUBLIC sulle tabelle SEO", tabPublic === "0", tabPublic);
  for (const t of tabelle) {
    const r = await anon.from(t).select("*").limit(1);
    atteso(`anon non legge ${t}`, r.error !== null || (r.data ?? []).length === 0, r.error?.code);
  }

  console.log("--- Workflow completo (amministratore) ---");
  const dati1 = { h1: "[COLLAUDO] Guida SQL", title: "[COLLAUDO] Guida SQL", description: "Collaudo.", etichetta: "Guida SQL", contenuto: { occhiello: "", sottotitolo: "", blocchi: [] } };
  const senzaBlocchi = await admin.rpc("seo_cms_crea", { p_url: "/guide/collaudo-forma", p_tipo: "guida", p_dati: { h1: "x" }, p_impronta: "0".repeat(64), p_da: "a" });
  atteso("versione senza la forma minima (blocchi, H1): rifiutata dal database", !!senzaBlocchi.error);
  const cr = await admin.rpc("seo_cms_crea", { p_url: "/guide/collaudo-sql", p_tipo: "guida", p_dati: dati1, p_impronta: sha(dati1), p_da: "amministratore collaudo", p_collaudo: true });
  atteso("admin crea un contenuto", !cr.error && cr.data?.stato === "pianificato", cr.error?.message);
  const id: string = cr.data?.id;

  // non admin e anon: nessuna funzione editoriale
  const crC = await cliente.rpc("seo_cms_crea", { p_url: "/guide/intrusa", p_tipo: "guida", p_dati: dati1, p_impronta: sha(dati1), p_da: "x" });
  atteso("cliente autenticato: creazione rifiutata («non autorizzato»)", !!crC.error && /non autorizzato/.test(crC.error.message), crC.error?.message);
  const crA = await anon.rpc("seo_cms_crea", { p_url: "/guide/intrusa", p_tipo: "guida", p_dati: dati1, p_impronta: sha(dati1), p_da: "x" });
  atteso("anon: funzione editoriale non eseguibile", !!crA.error, crA.error?.code);
  const lettC = await cliente.from("seo_contenuti").select("id");
  atteso("cliente autenticato: non legge i contenuti (RLS)", !lettC.error && (lettC.data ?? []).length === 0, lettC.error?.message);
  const insC = await cliente.from("seo_contenuti").insert({ url: "/guide/intrusa", tipo: "guida", creato_da: "x" });
  atteso("cliente autenticato: non scrive i contenuti (RLS)", !!insC.error, insC.error?.code);
  const verC = await cliente.from("seo_contenuti_versioni").select("numero");
  atteso("cliente autenticato: non legge le versioni (bozze)", (verC.data ?? []).length === 0);
  const uDiretto = await admin.from("seo_contenuti").update({ versione_pubblicata: 1 }).eq("id", id).select("id");
  atteso("nemmeno l'admin scrive a mano sulle tabelle (pubblicare senza approvazione è impossibile): solo funzioni", !!uDiretto.error, uDiretto.error?.code);
  const iDiretto = await admin.from("seo_contenuti_versioni").insert({ contenuto_id: id, numero: 99, dati: {}, impronta: "0".repeat(64), creata_da: "x", motivo: "x" });
  atteso("nemmeno l'admin inserisce versioni a mano", !!iDiretto.error);
  atteso("l'admin legge i propri contenuti (RLS select)", ((await admin.from("seo_contenuti").select("id")).data ?? []).length >= 1);

  // URL non ammessi
  for (const u of ["/guide/pagina", "/glossario/categoria", "/piani", "/guide/Maiuscole", "/guide/a/b", "/dashboard/x"]) {
    const r = await admin.rpc("seo_cms_crea", { p_url: u, p_tipo: "guida", p_dati: dati1, p_impronta: sha(dati1), p_da: "a" });
    atteso(`URL fuori dai percorsi del CMS rifiutato: ${u}`, !!r.error);
  }
  const dup = await admin.rpc("seo_cms_crea", { p_url: "/guide/collaudo-sql", p_tipo: "guida", p_dati: dati1, p_impronta: sha(dati1), p_da: "a" });
  atteso("URL duplicato nel CMS rifiutato (indice unico)", !!dup.error);

  const rev = async () => (await admin.from("seo_contenuti").select("*").eq("id", id).single()).data;
  let c = await rev();
  const dati2 = { ...dati1, description: "Collaudo, versione 2." };
  const s2 = await admin.rpc("seo_cms_salva", { p_id: id, p_revisione: c.revisione, p_dati: dati2, p_impronta: sha(dati2), p_da: "a" });
  atteso("salvataggio: versione 2, stato bozza", !s2.error && s2.data.versione_lavoro === 2 && s2.data.stato === "bozza", s2.error?.message);
  const vecchia = await admin.rpc("seo_cms_salva", { p_id: id, p_revisione: c.revisione, p_dati: dati2, p_impronta: sha(dati2), p_da: "a" });
  atteso("revisione vecchia → conflitto (concorrenza ottimistica)", !!vecchia.error && /conflitto/.test(vecchia.error.message), vecchia.error?.message);

  console.log("--- Concorrenza: due salvataggi simultanei sulla stessa revisione ---");
  c = await rev();
  const d3 = { ...dati1, description: "A" };
  const d4 = { ...dati1, description: "B" };
  const [ra, rb] = await Promise.all([
    admin.rpc("seo_cms_salva", { p_id: id, p_revisione: c.revisione, p_dati: d3, p_impronta: sha(d3), p_da: "a" }),
    admin.rpc("seo_cms_salva", { p_id: id, p_revisione: c.revisione, p_dati: d4, p_impronta: sha(d4), p_da: "b" }),
  ]);
  atteso("uno solo dei due riesce, l'altro riceve «conflitto»", [ra, rb].filter((r) => !r.error).length === 1 && [ra, rb].some((r) => /conflitto/.test(r.error?.message ?? "")), [ra.error?.message, rb.error?.message]);

  const passa = async (a: string, impronta?: string) => {
    const x = await rev();
    return admin.rpc("seo_cms_passa", { p_id: id, p_revisione: x.revisione, p_a: a, p_da: "a", p_impronta: impronta ?? null });
  };
  atteso("bozza → approvato direttamente: rifiutato", !!(await passa("approvato")).error);
  atteso("bozza → verifica", !(await passa("verifica")).error);
  atteso("verifica → in approvazione", !(await passa("in_approvazione")).error);
  c = await rev();
  const vLav = (await admin.from("seo_contenuti_versioni").select("impronta").eq("contenuto_id", id).eq("numero", c.versione_lavoro).single()).data!;
  {
    const x = await rev();
    const daServizio = await service.rpc("seo_cms_passa", { p_id: id, p_revisione: x.revisione, p_a: "approvato", p_da: "agente", p_impronta: null });
    atteso("la service_role (come un futuro agente) NON approva", !!daServizio.error && /amministratore \(persona\)|non ammesso|impronta/.test(daServizio.error.message), daServizio.error?.message);
  }
  atteso("approvazione con impronta diversa: rifiutata", !!(await passa("approvato", "0".repeat(64))).error);
  atteso("approvazione con l'impronta esaminata", !(await passa("approvato", vLav.impronta)).error);
  c = await rev();
  const salvaApprovato = await admin.rpc("seo_cms_salva", { p_id: id, p_revisione: c.revisione, p_dati: dati1, p_impronta: sha(dati1), p_da: "a" });
  atteso("un contenuto approvato non si modifica", !!salvaApprovato.error);
  const pubSbagliata = await admin.rpc("seo_cms_pubblica", { p_id: id, p_revisione: c.revisione, p_versione: c.versione_lavoro - 1, p_impronta: vLav.impronta, p_da: "a" });
  atteso("pubblicazione di una versione diversa da quella approvata: rifiutata", !!pubSbagliata.error);
  const pubServizio = await service.rpc("seo_cms_pubblica", { p_id: id, p_revisione: c.revisione, p_versione: c.versione_approvata, p_impronta: c.impronta_approvata, p_da: "agente" });
  atteso("la service_role (come un futuro agente) NON pubblica", !!pubServizio.error && /persona/.test(pubServizio.error.message), pubServizio.error?.message);
  const pub = await admin.rpc("seo_cms_pubblica", { p_id: id, p_revisione: c.revisione, p_versione: c.versione_approvata, p_impronta: c.impronta_approvata, p_da: "a" });
  atteso("pubblicazione della versione approvata (atomica, riga di pubblicazione aperta)", !pub.error && typeof pub.data === "number", pub.error?.message);
  const vPub = c.versione_approvata as number;
  c = await rev();
  atteso("dopo la pubblicazione: versione pubblicata = approvata, approvazione consumata", c.versione_pubblicata === vPub && c.versione_approvata === null && c.stato === "pubblicato");
  const aperta = (await admin.from("seo_pubblicazioni").select("*").eq("id", pub.data).single()).data!;
  atteso("riga di pubblicazione: cache da invalidare, URL da verificare", aperta.cache === "da_invalidare" && aperta.verifica === "da_verificare");

  console.log("--- Lettura pubblica (anon) ---");
  const pubA = await anon.rpc("seo_cms_pubblicato", { p_url: "/guide/collaudo-sql" });
  atteso("anon legge la versione pubblicata (solo quella)", !pubA.error && pubA.data?.stato === "pubblicato" && pubA.data?.versione === vPub, pubA.error?.message);
  atteso("anon: URL inesistente → null", (await anon.rpc("seo_cms_pubblicato", { p_url: "/guide/inesistente" })).data === null);
  const el = await anon.rpc("seo_cms_elenco_pubblicati");
  atteso("anon: elenco dei pubblicati con i metadati", !el.error && (el.data ?? []).some((r: { url: string; meta: { h1: string } }) => r.url === "/guide/collaudo-sql" && r.meta.h1 === dati1.h1), el.error?.message);
  atteso("l'elenco pubblico non contiene il testo (contenuto e fonti)", !JSON.stringify(el.data).includes('"contenuto"'));

  console.log("--- Nuova bozza su pagina pubblicata: online resta la versione pubblicata ---");
  atteso("pubblicato → da aggiornare", !(await passa("da_aggiornare")).error);
  c = await rev();
  const d5 = { ...dati1, description: "Bozza nuova, NON online." };
  atteso("salvataggio della nuova bozza", !(await admin.rpc("seo_cms_salva", { p_id: id, p_revisione: c.revisione, p_dati: d5, p_impronta: sha(d5), p_da: "a" })).error);
  const ancora = await anon.rpc("seo_cms_pubblicato", { p_url: "/guide/collaudo-sql" });
  atteso("il sito mostra ancora la versione pubblicata, non la bozza", ancora.data?.versione === vPub && ancora.data?.dati?.description !== d5.description, ancora.data?.versione);
  c = await rev();
  atteso("l'URL di un contenuto già pubblicato non cambia", !!(await admin.rpc("seo_cms_salva", { p_id: id, p_revisione: c.revisione, p_dati: d5, p_impronta: sha(d5), p_da: "a", p_url: "/guide/altro-url" })).error);

  console.log("--- Ripristino, ripubblicazione, archiviazione ---");
  c = await rev();
  const rip = await admin.rpc("seo_cms_ripristina", { p_id: id, p_revisione: c.revisione, p_numero: 1, p_da: "a" });
  atteso("ripristino della versione 1: nuova versione, bozza, online invariato", !rip.error && rip.data.versione_lavoro === c.versione_lavoro + 1 && rip.data.versione_pubblicata === vPub, rip.error?.message);
  c = await rev();
  atteso("ripubblicazione di una versione mai pubblicata: rifiutata", !!(await admin.rpc("seo_cms_ripubblica", { p_id: id, p_revisione: c.revisione, p_versione: 1, p_da: "a" })).error);
  atteso("ripubblicazione della versione già pubblicata: ammessa", !(await admin.rpc("seo_cms_ripubblica", { p_id: id, p_revisione: c.revisione, p_versione: vPub, p_da: "a" })).error);
  c = await rev();
  atteso("archiviazione con redirect alla home: rifiutata", !!(await admin.rpc("seo_cms_archivia", { p_id: id, p_revisione: c.revisione, p_esito: "redirect", p_redirect: "/", p_da: "a" })).error);
  const arc = await admin.rpc("seo_cms_archivia", { p_id: id, p_revisione: c.revisione, p_esito: "redirect", p_redirect: "/guide", p_da: "a" });
  atteso("archiviazione con redirect pertinente", !arc.error, arc.error?.message);
  const dopo = await anon.rpc("seo_cms_pubblicato", { p_url: "/guide/collaudo-sql" });
  atteso("dopo l'archiviazione il sito riceve «archiviato» con il redirect", dopo.data?.stato === "archiviato" && dopo.data?.redirect === "/guide", dopo.data);
  const elDopo = ((await anon.rpc("seo_cms_elenco_pubblicati")).data ?? []) as { url: string; stato: string; redirect_a: string | null; meta: unknown }[];
  atteso("dopo l'archiviazione: fuori dai pubblicati (HUB e sitemap), nell'indice come «archiviato» con il redirect e senza metadati",
    !elDopo.some((r) => r.url === "/guide/collaudo-sql" && r.stato === "pubblicato") && elDopo.some((r) => r.url === "/guide/collaudo-sql" && r.stato === "archiviato" && r.redirect_a === "/guide" && r.meta === null), elDopo);

  console.log("--- Immutabilità (anche con service_role) ---");
  const modV = await service.from("seo_contenuti_versioni").update({ motivo: "riscritto" }).eq("contenuto_id", id).eq("numero", 1);
  atteso("versioni non modificabili", !!modV.error, modV.error?.message);
  const delV = await service.from("seo_contenuti_versioni").delete().eq("contenuto_id", id);
  atteso("versioni non cancellabili", !!delV.error);
  const modE = await service.from("seo_contenuti_eventi").update({ nota: "x" }).eq("contenuto_id", id);
  atteso("registro delle operazioni non modificabile", !!modE.error);
  const modP = await service.from("seo_pubblicazioni").update({ url: "/guide/x" }).eq("id", pub.data);
  atteso("storico delle pubblicazioni non riscrivibile", !!modP.error);
  const esito = await admin.rpc("seo_cms_esito_pubblicazione", { p_pubblicazione: pub.data, p_cache: "invalidata", p_verifica: "ok", p_dettaglio: "collaudo", p_da: "a" });
  atteso("esito della pubblicazione registrabile (solo cache/verifica)", !esito.error, esito.error?.message);
  const ev = (await admin.from("seo_contenuti_eventi").select("azione").eq("contenuto_id", id)).data ?? [];
  atteso("registro completo: creazione, modifiche, approvazione, pubblicazione, ripristino, ripubblicazione, archiviazione, verifica",
    ["creazione", "modifica", "approvazione", "pubblicazione", "ripristino", "ripubblicazione", "archiviazione", "verifica_url"].every((a) => ev.some((e) => e.azione === a)), ev.map((e) => e.azione));

  console.log("--- Contenuto di collaudo invisibile dove app.seo_ambiente = 'produzione' ---");
  const visibile = psql(`begin; set local app.seo_ambiente = 'produzione'; select count(*) from public.seo_cms_elenco_pubblicati(); rollback;`).trim().split("\n").filter(Boolean).pop();
  atteso("con app.seo_ambiente = 'produzione' i contenuti di collaudo non escono", visibile === "0", visibile);

  console.log("--- Keyword: fonti, versioni del Master, attivazione e rollback ---");
  const contenutoCsv = "\\x" + Buffer.from("Keyword\tAvg. monthly searches\nprova\t10\n", "utf16le").toString("hex");
  const fonte = (id: string) => ({ p_fonte: { id, nomeFile: "collaudo.csv", checksumSha256: "a".repeat(64), provenienza: "collaudo", gruppoRicerca: "collaudo", acquisitaIl: "2026-12-01", periodo: null, righeDati: 1, codifica: "UTF-16LE", separatore: "tab", anomalie: [] }, p_contenuto: contenutoCsv, p_da: "a" });
  const f1 = await admin.rpc("seo_keyword_carica_fonte", fonte("kp-2026-12-01-01"));
  atteso("admin carica una fonte (file conservato nel database, in attesa)", !f1.error, f1.error?.message);
  atteso("stesso checksum: rifiutato (nessun file importato due volte)", !!(await admin.rpc("seo_keyword_carica_fonte", fonte("kp-2026-12-01-02"))).error);
  atteso("cliente: non carica fonti", !!(await cliente.rpc("seo_keyword_carica_fonte", fonte("kp-2026-12-01-03"))).error);
  atteso("cliente: non legge le fonti", ((await cliente.from("seo_keyword_fonti").select("id")).data ?? []).length === 0);
  const voci = [{ id: "k1", keyword: "prova", priorita: "P1", cluster: "x", intento: "commerciale", pagina: null, punteggio: 90, volume: null, strategica: true, dati: {} }];
  const versione = (strategiche: string | null) => admin.rpc("seo_keyword_crea_versione", { p_fonti: ["kp-2026-12-01-01"], p_strategiche: strategiche, p_motore: "collaudo", p_conteggi: { voci: 1 }, p_confronto: {}, p_voci: voci, p_da: "a" });
  atteso("Master da una fonte NON approvata: rifiutato", !!(await versione("b".repeat(64))).error);
  atteso("approvazione della fonte", !(await admin.rpc("seo_keyword_decidi_fonte", { p_id: "kp-2026-12-01-01", p_decisione: "approvata", p_da: "a" })).error);
  atteso("rigenerazione SENZA lista strategica: rifiutata", !!(await versione(null)).error);
  const r1 = await versione("b".repeat(64));
  const r2 = await versione("b".repeat(64));
  atteso("due versioni candidate create in una transazione ciascuna (con le voci)", !r1.error && !r2.error, r1.error?.message);
  const v1 = r1.data as number;
  const v2 = r2.data as number;
  atteso("voci della versione salvate", ((await admin.from("seo_keyword_voci").select("id").eq("versione_id", v1)).data ?? []).length === 1);
  atteso("attivazione della prima versione", !(await admin.rpc("seo_keyword_attiva", { p_versione: v1, p_da: "a" })).error);
  atteso("attivazione della seconda (la prima diventa superata)", !(await admin.rpc("seo_keyword_attiva", { p_versione: v2, p_da: "a" })).error);
  const stati = (await admin.from("seo_keyword_master_versioni").select("id, stato").in("id", [v1, v2])).data ?? [];
  atteso("una sola versione attiva", stati.filter((s) => s.stato === "attiva").length === 1 && stati.find((s) => s.id === v2)?.stato === "attiva", stati);
  atteso("rollback: si riattiva la versione superata", !(await admin.rpc("seo_keyword_attiva", { p_versione: v1, p_da: "a" })).error);
  const doppia = psql(`update public.seo_keyword_master_versioni set stato = 'attiva' where id = ${v2}`);
  void doppia;
}

main()
  .catch((e) => {
    const m = String(e);
    if (/seo_keyword_master_una_attiva|duplicate key/.test(m)) {
      ok++;
      console.log("ok     indice unico: due versioni attive impossibili anche a mano");
    } else {
      errori.push(`eccezione: ${m.slice(0, 300)}`);
      console.log(`ERRORE ${m.slice(0, 300)}`);
    }
  })
  .then(contatori)
  .finally(() => {
    console.log(`\n${ok} controlli superati · ${errori.length} errori`);
    if (errori.length) process.exit(1);
  });

async function contatori() {
  if (errori.some((e) => e.startsWith("eccezione"))) return;
  console.log("--- Google: contatori atomici e prenotazioni tra «istanze» concorrenti ---");
  const service = client(SERVICE);
  const tAdmin = await utente(service, "admin-seo@collaudo.invalid", "collaudo-Admin-2026!", true);
  const tCliente = await utente(service, "cliente-seo@collaudo.invalid", "collaudo-Cliente-2026!", false);
  const istanze = Array.from({ length: 8 }, () => client(ANON, tAdmin));
  psql("delete from public.seo_google_quote; delete from public.seo_google_cache;");
  const consumi = await Promise.all(istanze.map((d) => d.rpc("seo_google_consuma", { p_api: "urlInspection", p_tetto: 3 })));
  atteso("8 tentativi simultanei con tetto 3: esattamente 3 consentiti", consumi.filter((r) => r.data === true).length === 3, consumi.map((r) => r.data ?? r.error?.message));
  const contati = psql("select tentativi from public.seo_google_quote where api = 'urlInspection'").trim();
  atteso("contatore persistente = 3", contati === "3", contati);
  const pren = await Promise.all(istanze.map((d) => d.rpc("seo_google_prenota", { p_chiave: "gsc:sa:collaudo", p_api: "searchAnalytics", p_secondi: 60 })));
  atteso("8 prenotazioni simultanee della stessa chiave: una sola vince", pren.filter((r) => r.data === true).length === 1, pren.map((r) => r.data ?? r.error?.message));
  const cl = await client(ANON, tCliente).rpc("seo_google_consuma", { p_api: "ga4", p_tetto: 10 });
  atteso("cliente: contatori Google non accessibili", !!cl.error);

  const adminC = client(ANON, tAdmin);
  console.log("--- Autore ricavato dalla sessione, mai dal chiamante (FASE 08 RELEASE) ---");
  const datiA = { h1: "Autore", title: "Autore", description: "x", etichetta: "x", contenuto: { occhiello: "", sottotitolo: "", blocchi: [] } };
  const fintoAutore = await adminC.rpc("seo_cms_crea", { p_url: `/guide/collaudo-autore-${Date.now().toString(36)}`, p_tipo: "guida", p_dati: datiA, p_impronta: "d".repeat(64), p_da: "qualcun-altro@esempio.invalid", p_collaudo: true });
  atteso("contenuto creato dall'amministratore dichiarando un altro autore", !fintoAutore.error, fintoAutore.error?.message);
  const autori = psql(`select c.creato_da || '|' || v.creata_da || '|' || e.da from public.seo_contenuti c join public.seo_contenuti_versioni v on v.contenuto_id = c.id join public.seo_contenuti_eventi e on e.contenuto_id = c.id where c.id = '${fintoAutore.data?.id}'`).trim();
  atteso("persona: contenuto, versione ed evento registrano l'email della SESSIONE, non quella dichiarata", autori === "amministratore admin-seo@collaudo.invalid|amministratore admin-seo@collaudo.invalid|amministratore admin-seo@collaudo.invalid", autori);
  const servizioPersona = await service.rpc("seo_cms_crea", { p_url: `/guide/collaudo-servizio-${Date.now().toString(36)}`, p_tipo: "guida", p_dati: datiA, p_impronta: "d".repeat(64), p_da: "amministratore titolare@esempio.invalid", p_collaudo: true });
  atteso("servizio: non può dichiararsi persona (email rifiutata)", !!servizioPersona.error && /dichiararsi persona/.test(servizioPersona.error.message), servizioPersona.error?.message);
  const agente = await service.rpc("seo_cms_crea", { p_url: `/guide/collaudo-agente-${Date.now().toString(36)}`, p_tipo: "guida", p_dati: datiA, p_impronta: "d".repeat(64), p_da: "agente scrittura", p_collaudo: true });
  atteso("servizio: registrato come «agente scrittura», distinto dalle persone", !agente.error && psql(`select creato_da from public.seo_contenuti where id = '${agente.data?.id}'`).trim() === "agente scrittura", agente.error?.message);
  for (const [nome, db] of [["anon", client(ANON)], ["cliente", client(ANON, tCliente)], ["amministratore", adminC]] as const)
    atteso(`${nome}: seo_attore non eseguibile direttamente`, !!(await db.rpc("seo_attore", { p_da: "x" })).error);
  const stato = await adminC.rpc("seo_stato_installazione");
  atteso("amministratore: stato dell'installazione leggibile (pulizia presente in locale)", !stato.error && stato.data?.pulizia_collaudo_installata === true, stato.error?.message ?? stato.data);
  atteso("cliente e anon: stato dell'installazione negato", !!(await client(ANON, tCliente).rpc("seo_stato_installazione")).error && !!(await client(ANON).rpc("seo_stato_installazione")).error);
  let collaudoVietato = false;
  try {
    psql(`begin; set local app.seo_ambiente = 'produzione'; set local role service_role; select set_config('request.jwt.claims', '{"role":"service_role"}', true); select public.seo_cms_crea('/guide/collaudo-in-produzione', 'guida', '{"h1":"x","title":"x","description":"x","etichetta":"x","contenuto":{"occhiello":"","sottotitolo":"","blocchi":[]}}'::jsonb, '${"e".repeat(64)}', 'agente scrittura', 'P2', null, true); rollback;`);
  } catch (e) {
    collaudoVietato = /collaudo vietati in produzione/.test(String((e as { stderr?: string }).stderr ?? e));
  }
  atteso("con app.seo_ambiente = 'produzione' un contenuto di collaudo è rifiutato", collaudoVietato);

  console.log("--- Pulizia dei soli dati di collaudo (FASE 08 TER) ---");
  const datiVeri = { h1: "Contenuto NON di collaudo", title: "Contenuto NON di collaudo", description: "x", etichetta: "x", contenuto: { occhiello: "", sottotitolo: "", blocchi: [] } };
  const vero = await adminC.rpc("seo_cms_crea", { p_url: `/guide/non-collaudo-${Date.now().toString(36)}`, p_tipo: "guida", p_dati: datiVeri, p_impronta: "c".repeat(64), p_da: "a", p_collaudo: false });
  atteso("contenuto NON di collaudo creato", !vero.error, vero.error?.message);
  atteso("amministratore: pulizia rifiutata (solo service_role)", !!(await adminC.rpc("seo_pulizia_collaudo")).error);
  atteso("cliente: pulizia rifiutata", !!(await client(ANON, tCliente).rpc("seo_pulizia_collaudo")).error);
  atteso("anon: pulizia rifiutata", !!(await client(ANON).rpc("seo_pulizia_collaudo")).error);
  let vietataInProduzione = false;
  try {
    psql(`begin; set local app.seo_ambiente = 'produzione'; set local role service_role; select set_config('request.jwt.claims', '{"role":"service_role"}', true); select public.seo_pulizia_collaudo(); rollback;`);
  } catch (e) {
    vietataInProduzione = /pulizia vietata in produzione/.test(String((e as { stderr?: string }).stderr ?? e));
  }
  atteso("con app.seo_ambiente = 'produzione' la pulizia è rifiutata anche alla service_role", vietataInProduzione);
  const attivaPrima = psql("select id from public.seo_keyword_master_versioni where stato = 'attiva'").trim();
  const collaudoPrima = Number(psql("select count(*) from public.seo_contenuti where collaudo").trim());
  const pul = await service.rpc("seo_pulizia_collaudo");
  atteso("service_role: pulizia eseguita con i conteggi", !pul.error && typeof pul.data?.contenuti === "number" && pul.data.contenuti === collaudoPrima, pul.error?.message ?? pul.data);
  atteso("dopo la pulizia: nessun contenuto di collaudo, nessuna versione o evento orfano", psql("select (select count(*) from public.seo_contenuti where collaudo) + (select count(*) from public.seo_contenuti_versioni v where not exists (select 1 from public.seo_contenuti c where c.id = v.contenuto_id))").trim() === "0");
  atteso("il contenuto NON di collaudo resta, con le sue versioni", psql(`select count(*) from public.seo_contenuti_versioni where contenuto_id = '${vero.data?.id}'`).trim() === "1");
  atteso("la versione ATTIVA del Master resta invariata", psql("select id from public.seo_keyword_master_versioni where stato = 'attiva'").trim() === attivaPrima);
  atteso("fuori dalla pulizia l'immutabilità resta (delete diretto rifiutato)", !!(await service.from("seo_contenuti_versioni").delete().eq("contenuto_id", vero.data?.id)).error);

  console.log("--- Installazione COME IN PRODUZIONE: 0147 definitiva senza il file di pulizia (FASE 08 RELEASE) ---");
  applica("seo_geo_01_rollback.sql");
  applica("seo_geo_01_operativa.sql");
  psql("notify pgrst, 'reload schema';");
  await new Promise((r) => setTimeout(r, 1500));
  const funzioniPulizia = psql("select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('seo_pulizia_collaudo', 'seo_pulizia_in_corso')").trim();
  atteso("produzione: nessuna funzione di pulizia installata", funzioniPulizia === "0", funzioniPulizia);
  const statoProd = await client(ANON, tAdmin).rpc("seo_stato_installazione");
  atteso("produzione: la console vede pulizia_collaudo_installata = false", !statoProd.error && statoProd.data?.pulizia_collaudo_installata === false, statoProd.error?.message ?? statoProd.data);
  const prova = await service.rpc("seo_cms_crea", { p_url: `/guide/collaudo-immutabile-${Date.now().toString(36)}`, p_tipo: "guida", p_dati: datiA, p_impronta: "f".repeat(64), p_da: "agente scrittura", p_collaudo: true });
  let senzaEccezioni = false;
  try {
    psql(`begin; select set_config('app.seo_pulizia_collaudo', 'on', true); delete from public.seo_contenuti_versioni where contenuto_id = '${prova.data?.id}'; rollback;`);
  } catch (e) {
    senzaEccezioni = /non modificabile/.test(String((e as { stderr?: string }).stderr ?? e));
  }
  atteso("produzione: anche con app.seo_pulizia_collaudo = 'on' le versioni restano immutabili (nessuna eccezione nei trigger)", senzaEccezioni);
  // dichiarazione dell'ambiente nella TABELLA (su Supabase alter database … set app.* non è permesso): il file del titolare
  applica("seo_geo_01_produzione_ambiente.sql");
  const statoAmb = await client(ANON, tAdmin).rpc("seo_stato_installazione");
  atteso("produzione: l'ambiente dichiarato in tabella è visto dalle connessioni dell'API (senza parametri di sessione)", statoAmb.data?.ambiente === "produzione", statoAmb.data ?? statoAmb.error?.message);
  const nonModificabile = (sql: string) => {
    try {
      psql(sql);
      return false;
    } catch (e) {
      return /non si cambia/.test(String((e as { stderr?: string }).stderr ?? e));
    }
  };
  atteso("produzione: l'ambiente non si cambia (anche come postgres)", nonModificabile("update public.seo_impostazioni set valore = 'staging' where chiave = 'ambiente'"));
  atteso("produzione: l'ambiente non si cancella (anche come postgres)", nonModificabile("delete from public.seo_impostazioni where chiave = 'ambiente'"));
  atteso("produzione: la tabella delle impostazioni non è leggibile da cliente e anon", ((await client(ANON, tCliente).from("seo_impostazioni").select("*")).data ?? []).length === 0 && !!(await client(ANON).from("seo_impostazioni").select("*")).error);
  const collaudoInProd = await service.rpc("seo_cms_crea", { p_url: `/guide/collaudo-prod-${Date.now().toString(36)}`, p_tipo: "guida", p_dati: datiA, p_impronta: "f".repeat(64), p_da: "agente scrittura", p_collaudo: true });
  atteso("produzione: contenuto di collaudo rifiutato in base alla tabella (nessun parametro di sessione)", !!collaudoInProd.error && /collaudo vietati in produzione/.test(collaudoInProd.error.message), collaudoInProd.error?.message);
  let installazioneRifiutata = false;
  try {
    applica("seo_geo_01_pulizia_collaudo.sql");
  } catch (e) {
    installazioneRifiutata = /NON si installa in produzione/.test(String((e as { stderr?: string }).stderr ?? e));
  }
  atteso("produzione: il file di pulizia si rifiuta di installarsi (ambiente dalla tabella)", installazioneRifiutata && psql("select count(*) from pg_proc where proname = 'seo_pulizia_collaudo'").trim() === "0");
  // ripristino dello stato locale di collaudo (tabelle ricreate senza ambiente, pulizia disponibile) per gli altri strumenti
  applica("seo_geo_01_rollback.sql");
  applica("seo_geo_01_operativa.sql");
  applica("seo_geo_01_pulizia_collaudo.sql");
  psql("notify pgrst, 'reload schema';");
}
