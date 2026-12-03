// Prove per modulo del collaudo SQL FASE 09 (richiamate da collaudo-sql-seo-09.ts). Ogni modulo nuovo aggiunge qui la propria funzione
// e i prefissi dei propri oggetti (per la prova del ripristino).
import type { SupabaseClient } from "@supabase/supabase-js";

type Atteso = (nome: string, cond: boolean, dettaglio?: unknown) => void;
type Psql = (sql: string) => string;
type Contesto = { service: SupabaseClient; admin: SupabaseClient; cliente: SupabaseClient; anon: SupabaseClient };

/** Prefissi degli oggetti delle sezioni successive (M2–M5): il ripristino li deve togliere tutti. */
export const PREFISSI_FASE09: string[] = ["seo_trasferimenti"];

const fallisce = async (p: PromiseLike<{ error: { code?: string; message?: string } | null }>, re?: RegExp) => {
  const r = await p;
  return !!r.error && r.error.code !== "PGRST202" && (!re || re.test(`${r.error.code} ${r.error.message}`));
};

export async function provaMarchio(c: Contesto, atteso: Atteso, psql: Psql) {
  console.log("--- M1 · Termini del marchio ---");
  const ins = await c.admin.rpc("seo_marchio_salva", { p_termine: "Omnia Gare", p_normalizzato: "omnia gare", p_tipo: "variante", p_nota: "prova" });
  atteso("amministratore (persona): salva un termine", !ins.error && typeof ins.data === "number", ins.error?.message);
  atteso("autore del termine = email della SESSIONE (nessun parametro di autore)", psql(`select creato_da from public.seo_query_marchio where normalizzato = 'omnia gare'`).trim() === "amministratore admin-seo@collaudo.invalid");
  const agg = await c.admin.rpc("seo_marchio_salva", { p_termine: "omnia gare", p_normalizzato: "omnia gare", p_tipo: "ambiguo", p_nota: null });
  atteso("stesso termine normalizzato = stessa riga aggiornata (nessun duplicato)", !agg.error && agg.data === ins.data && psql(`select count(*) || ':' || max(tipo) from public.seo_query_marchio where normalizzato = 'omnia gare'`).trim() === "1:ambiguo");
  atteso("formato normalizzato non valido rifiutato dal database", await fallisce(c.admin.rpc("seo_marchio_salva", { p_termine: "X", p_normalizzato: "Omnia-Gare", p_tipo: "variante", p_nota: null })));
  atteso("tipo non ammesso rifiutato", await fallisce(c.admin.rpc("seo_marchio_salva", { p_termine: "abc", p_normalizzato: "abc", p_tipo: "brand", p_nota: null })));
  atteso("service_role (agente) NON modifica il marchio: serve una persona", await fallisce(c.service.rpc("seo_marchio_salva", { p_termine: "abc", p_normalizzato: "abc", p_tipo: "variante", p_nota: null }), /persona|42501/));
  atteso("cliente: salvataggio negato", await fallisce(c.cliente.rpc("seo_marchio_salva", { p_termine: "abc", p_normalizzato: "abc", p_tipo: "variante", p_nota: null })));
  atteso("anon: salvataggio negato", await fallisce(c.anon.rpc("seo_marchio_salva", { p_termine: "abc", p_normalizzato: "abc", p_tipo: "variante", p_nota: null })));
  atteso("cliente: nessuna riga letta (RLS)", ((await c.cliente.from("seo_query_marchio").select("id")).data ?? []).length === 0);
  atteso("anon: lettura negata", !!(await c.anon.from("seo_query_marchio").select("id")).error);
  atteso("amministratore: niente scritture dirette (solo tramite funzioni)", !!(await c.admin.from("seo_query_marchio").insert({ termine: "x", normalizzato: "x", tipo: "variante", creato_da: "x" })).error);
  const dis = await c.admin.rpc("seo_marchio_disattiva", { p_id: ins.data });
  atteso("amministratore: disattiva un termine", !dis.error && psql(`select attivo from public.seo_query_marchio where id = ${ins.data}`).trim() === "f");
  atteso("disattivazione di un termine inesistente: errore", await fallisce(c.admin.rpc("seo_marchio_disattiva", { p_id: 999999 })));
}

export async function provaPiano(c: Contesto, atteso: Atteso, psql: Psql) {
  console.log("--- M1 · Piano editoriale ---");
  const base = { p_tipo: "guida", p_cluster: "offerta-tecnica", p_intento: "informativo", p_keyword: "esempio di collaudo", p_keyword_secondarie: ["a", "b"], p_priorita: "P1", p_data: "2026-12-20", p_dipendenze: [], p_note: "nota", p_motivazione: "motivazione di collaudo", p_origine: "console" };
  const url = "/guide/collaudo-piano-09";
  const r0 = await c.admin.rpc("seo_piano_salva", { p_url: url, p_revisione: null, ...base });
  atteso("amministratore: crea una voce del piano (revisione 0)", !r0.error && r0.data === 0, r0.error?.message);
  atteso("autore della voce = email della sessione", psql(`select creato_da from public.seo_piano_voci where url = '${url}'`).trim() === "amministratore admin-seo@collaudo.invalid");
  atteso("voce già esistente creata di nuovo: conflitto PT409 (HTTP 409)", await fallisce(c.admin.rpc("seo_piano_salva", { p_url: url, p_revisione: null, ...base }), /PT409/));
  const r1 = await c.admin.rpc("seo_piano_salva", { p_url: url, p_revisione: 0, ...base, p_priorita: "P2" });
  atteso("aggiornamento con la revisione giusta: revisione 1", !r1.error && r1.data === 1, r1.error?.message);
  atteso("revisione vecchia: conflitto PT409", await fallisce(c.admin.rpc("seo_piano_salva", { p_url: url, p_revisione: 0, ...base }), /PT409/));
  const [a, b] = await Promise.all([c.admin.rpc("seo_piano_salva", { p_url: url, p_revisione: 1, ...base, p_note: "A" }), c.admin.rpc("seo_piano_salva", { p_url: url, p_revisione: 1, ...base, p_note: "B" })]);
  atteso("due salvataggi simultanei sulla stessa revisione: uno solo riesce", [a, b].filter((x) => !x.error).length === 1, [a.error?.message, b.error?.message]);
  atteso("URL non valido rifiutato (maiuscole, spazi, doppio slash)", (await Promise.all(["/Guide/x", "/guide/a b", "/guide//x", "guide/x"].map((u) => fallisce(c.admin.rpc("seo_piano_salva", { p_url: u, p_revisione: null, ...base }))))).every(Boolean));
  atteso("priorità non ammessa rifiutata", await fallisce(c.admin.rpc("seo_piano_salva", { p_url: "/guide/collaudo-x", p_revisione: null, ...base, p_priorita: "P9" })));
  atteso("service_role (agente) NON modifica il piano: serve una persona", await fallisce(c.service.rpc("seo_piano_salva", { p_url: "/guide/collaudo-y", p_revisione: null, ...base }), /persona|42501/));
  atteso("cliente e anon: piano negato e illeggibile", (await fallisce(c.cliente.rpc("seo_piano_salva", { p_url: "/guide/collaudo-z", p_revisione: null, ...base }))) && ((await c.cliente.from("seo_piano_voci").select("url")).data ?? []).length === 0 && !!(await c.anon.from("seo_piano_voci").select("url")).error);

  // collegamento al CMS: stesso URL, priorità e data allineate nella stessa transazione
  const datiCms = { h1: "Collaudo piano", title: "Collaudo piano 09", description: "x", etichetta: "x", contenuto: { occhiello: "", sottotitolo: "", blocchi: [] } };
  const cms = await c.admin.rpc("seo_cms_crea", { p_url: url, p_tipo: "guida", p_dati: datiCms, p_impronta: "a".repeat(64), p_da: "x", p_collaudo: true });
  atteso("contenuto CMS con lo stesso URL creato", !cms.error, cms.error?.message);
  const col = await c.admin.rpc("seo_piano_collega", { p_url: url, p_contenuto: cms.data?.id });
  atteso("collegamento voce ↔ contenuto riuscito", !col.error, col.error?.message);
  const allineato = psql(`select c.priorita || '|' || c.data_prevista from public.seo_contenuti c where c.id = '${cms.data?.id}'`).trim();
  const voce = psql(`select priorita || '|' || data_prevista || '|' || revisione from public.seo_piano_voci where url = '${url}'`).trim();
  atteso("collegando, priorità e data del contenuto prendono quelle del piano", allineato === voce.split("|").slice(0, 2).join("|"), { allineato, voce });
  const rev = Number(voce.split("|")[2]);
  await c.admin.rpc("seo_piano_salva", { p_url: url, p_revisione: rev, ...base, p_priorita: "P3", p_data: "2027-01-15" });
  atteso("modificando la voce collegata, il contenuto si aggiorna nella stessa transazione (nessuno stato contraddittorio)", psql(`select priorita || '|' || data_prevista from public.seo_contenuti where id = '${cms.data?.id}'`).trim() === "P3|2027-01-15");
  const altro = await c.admin.rpc("seo_cms_crea", { p_url: "/guide/collaudo-piano-altro", p_tipo: "guida", p_dati: { ...datiCms, title: "Collaudo altro 09" }, p_impronta: "b".repeat(64), p_da: "x", p_collaudo: true });
  atteso("collegamento a un contenuto con URL DIVERSO rifiutato", !altro.error && (await fallisce(c.admin.rpc("seo_piano_collega", { p_url: url, p_contenuto: altro.data?.id }), /URL diverso/)));
  await c.admin.rpc("seo_piano_salva", { p_url: "/guide/collaudo-piano-altro", p_revisione: null, ...base });
  atteso("un contenuto collegato a una voce non si collega a una seconda voce (indice unico)", await fallisce(c.admin.rpc("seo_piano_collega", { p_url: "/guide/collaudo-piano-altro", p_contenuto: cms.data?.id })));
  // pulizia di collaudo: i contenuti collaudo spariscono, il collegamento si azzera (on delete set null), la voce resta
  const pul = await c.service.rpc("seo_pulizia_collaudo");
  atteso("pulizia dei contenuti di collaudo: il collegamento del piano si azzera senza errori", !pul.error && psql(`select coalesce(contenuto_id::text, 'nullo') from public.seo_piano_voci where url = '${url}'`).trim() === "nullo", pul.error?.message);
}

const datiDi = (h1: string) => ({ h1, title: `${h1} titolo`, description: "descrizione di collaudo", etichetta: h1, riassunto: "", keywordPrincipale: "", keywordSecondarie: [], intento: "informativo", cluster: "vari", collegamenti: [], fonti: [], indicizzabile: true, cta: ["demo"], contenuto: { occhiello: "", sottotitolo: "", blocchi: [] } });

export async function provaTipologie(c: Contesto, atteso: Atteso, psql: Psql) {
  console.log("--- M1 · Nuove tipologie del CMS ---");
  const crea = (url: string, tipo: string) => c.admin.rpc("seo_cms_crea", { p_url: url, p_tipo: tipo, p_dati: datiDi(url), p_impronta: "c".repeat(64), p_da: "x", p_collaudo: true });
  const ok = [["/articoli/collaudo-articolo", "articolo"], ["/settori/collaudo-settore", "settore"], ["/soluzioni/collaudo-landing", "landing"], ["/confronti/collaudo-confronto", "comparativa"], ["/approfondimenti/collaudo-norma", "approfondimento"], ["/domande-frequenti/collaudo-faq", "faq"], ["/casi-studio/collaudo-caso", "caso_studio"]];
  for (const [u, t] of ok) atteso(`tipologia ${t}: creata con il proprio prefisso (${u})`, !(await crea(u, t)).error);
  atteso("tipologia con il prefisso di un'altra rifiutata (articolo su /guide/)", await fallisce(crea("/guide/collaudo-articolo-sbagliato", "articolo")));
  atteso("percorso riservato rifiutato (/articoli/pagina, /settori/categoria)", (await fallisce(crea("/articoli/pagina", "articolo"))) && (await fallisce(crea("/settori/categoria", "settore"))));
  atteso("tipologia inventata rifiutata", await fallisce(crea("/blog/x", "blog")));
  atteso("«pagina_registro» NON si crea con le funzioni ordinarie (solo trasferimento)", await fallisce(crea("/piani", "pagina_registro"), /trasferimento/));
  atteso("nessun contenuto del CMS su rotte applicative (/piani con tipologia ordinaria rifiutato)", await fallisce(crea("/piani", "landing")));
  void psql;
}

export async function provaTrasferimento(c: Contesto, atteso: Atteso, psql: Psql) {
  console.log("--- M1 · Trasferimento controllato dal registro al CMS ---");
  const url = "/collaudo-registro-trasferito";
  const ist = { pubblicataIl: "2026-11-30", aggiornataIl: "2026-12-01", genitore: "home", responsabilita: "aziendale", versione: 3 };
  const prep = (client = c.admin) => client.rpc("seo_trasferimento_prepara", { p_url: url, p_id_registro: "collaudo-registro", p_dati: datiDi("Pagina del registro"), p_impronta_dati: "d".repeat(64), p_istantanea: ist, p_impronta_registro: "e".repeat(64) });
  atteso("service_role (agente) NON prepara un trasferimento", await fallisce(prep(c.service), /persona|42501/));
  atteso("cliente e anon NON preparano un trasferimento", (await fallisce(prep(c.cliente))) && (await fallisce(prep(c.anon))));
  const p1 = await prep();
  atteso("amministratore: trasferimento preparato (copia nel CMS come pagina_registro, stesso URL)", !p1.error && psql(`select tipo || '|' || stato || '|' || versione_lavoro from public.seo_contenuti where id = '${p1.data}'`).trim() === "pagina_registro|pianificato|1", p1.error?.message);
  atteso("istantanea e autore del trasferimento dalla sessione", psql(`select stato || '|' || preparato_da || '|' || (istantanea ->> 'pubblicataIl') from public.seo_trasferimenti where url = '${url}'`).trim() === "preparato|amministratore admin-seo@collaudo.invalid|2026-11-30");
  atteso("seconda preparazione dello stesso URL rifiutata (mai due copie)", await fallisce(prep(), /già in corso/));
  const rev = () => Number(psql(`select revisione from public.seo_trasferimenti where url = '${url}'`).trim());
  atteso("attivazione senza versione approvata rifiutata", await fallisce(c.admin.rpc("seo_trasferimento_attiva", { p_url: url, p_revisione: rev() }), /approvata o pubblicata/));
  // workflow vero fino all'approvazione: pianificato → bozza → verifica → in_approvazione → approvato
  const leggiC = () => psql(`select revisione || '|' || versione_lavoro from public.seo_contenuti where id = '${p1.data}'`).trim().split("|").map(Number);
  for (const a of ["bozza", "verifica", "in_approvazione"]) {
    const [r] = leggiC();
    const e = await c.admin.rpc("seo_cms_passa", { p_id: p1.data, p_revisione: r, p_a: a, p_da: "x" });
    atteso(`copia trasferita: passaggio a «${a}»`, !e.error, e.error?.message);
  }
  const [rA, vA] = leggiC();
  const ap = await c.admin.rpc("seo_cms_passa", { p_id: p1.data, p_revisione: rA, p_a: "approvato", p_da: "x", p_impronta: "d".repeat(64) });
  atteso("copia trasferita: approvata sull'impronta esatta", !ap.error, ap.error?.message);
  atteso("attivazione con revisione vecchia: conflitto PT409", await fallisce(c.admin.rpc("seo_trasferimento_attiva", { p_url: url, p_revisione: rev() - 1 }), /PT409/));
  const at = await c.admin.rpc("seo_trasferimento_attiva", { p_url: url, p_revisione: rev() });
  atteso("attivazione con versione approvata riuscita", !at.error, at.error?.message);
  const pubbliche = async () => ((await c.anon.rpc("seo_trasferimenti_attivi")).data ?? []) as { url: string; pubblicata_il: string; genitore: string }[];
  atteso("finché la copia non è PUBBLICATA il sito non la vede (resta il registro)", !(await pubbliche()).some((x) => x.url === url));
  const [rP] = leggiC();
  const pb = await c.admin.rpc("seo_cms_pubblica", { p_id: p1.data, p_revisione: rP, p_versione: vA, p_impronta: "d".repeat(64), p_da: "x" });
  atteso("pubblicazione della copia trasferita", !pb.error, pb.error?.message);
  const vis = (await pubbliche()).find((x) => x.url === url);
  atteso("anon: l'URL trasferito e pubblicato è nell'elenco pubblico, con data originale e genitore (briciole)", vis?.pubblicata_il === "2026-11-30" && vis?.genitore === "home", vis);
  atteso("elenco pubblico dei trasferimenti: nessun autore né revisione esposti", (await c.anon.rpc("seo_trasferimenti_attivi")).data?.every((x: Record<string, unknown>) => !("preparato_da" in x) && !("istantanea" in x)) ?? false);
  const an = await c.admin.rpc("seo_trasferimento_annulla", { p_url: url, p_revisione: rev() });
  atteso("annullamento (rollback): il sito torna al registro", !an.error && !(await pubbliche()).some((x) => x.url === url), an.error?.message);
  const p2 = await prep();
  atteso("ripreparazione dopo l'annullamento: riprende la STESSA copia (nessun duplicato, storico intatto)", !p2.error && p2.data === p1.data && psql(`select count(*) from public.seo_contenuti where url = '${url}'`).trim() === "1", p2.error?.message);
  atteso("cliente: nessuna riga dei trasferimenti leggibile; amministratore: niente scritture dirette", ((await c.cliente.from("seo_trasferimenti").select("url")).data ?? []).length === 0 && !!(await c.admin.from("seo_trasferimenti").update({ stato: "attivo" }).eq("url", url)).error);
}

// ───────────── M2–M5 (FASE 09, 03/12) ─────────────
PREFISSI_FASE09.push("seo_concorrenti", "seo_configurazione", "seo_rank_", "seo_autorevolezza", "seo_geo_", "seo_gsc_ai_", "seo_job_agenti", "seo_opportunita");

export async function provaConcorrenti(c: Contesto, atteso: Atteso, psql: Psql) {
  console.log("--- M2 · Competitor Intelligence ---");
  atteso("registro iniziale: 6 concorrenti (5 P1 + Bluenext P2), FareAppalti con DUE domini", psql(`select count(*) || '|' || count(*) filter (where priorita = 'P1') || '|' || (select array_to_string(domini, ',') from public.seo_concorrenti where id = 'fareappalti') from public.seo_concorrenti where origine = 'iniziale'`).trim() === "6|5|fareappalti.it,fareappalti.ai");
  const salva = (client: SupabaseClient, id: string, rev: number | null, domini: string[], extra: Partial<{ nome: string; priorita: string }> = {}) =>
    client.rpc("seo_concorrente_salva", { p_id: id, p_revisione: rev, p_nome: extra.nome ?? "Collaudo Concorrente", p_domini: domini, p_url: `https://${domini[0]}/`, p_priorita: extra.priorita ?? "P3", p_origine: "console", p_ecosistema_verificato: false, p_note: "collaudo" });
  const n = await salva(c.admin, "collaudo-conc", null, ["collaudo-conc.example"]);
  atteso("amministratore (persona): aggiunge un concorrente", !n.error && n.data === 0, n.error?.message);
  atteso("autore dalla SESSIONE", psql(`select creato_da from public.seo_concorrenti where id = 'collaudo-conc'`).trim() === "amministratore admin-seo@collaudo.invalid");
  atteso("dominio già di un altro concorrente rifiutato (nessun doppione nell'ecosistema)", await fallisce(salva(c.admin, "collaudo-doppio", null, ["fareappalti.ai"]), /già a un altro/));
  atteso("dominio non valido rifiutato", await fallisce(salva(c.admin, "collaudo-x", null, ["Non Valido"])));
  atteso("service_role NON modifica il registro (serve una persona)", await fallisce(salva(c.service, "collaudo-svc", null, ["svc.example"]), /persona|42501/));
  atteso("cliente e anon: nessuna scrittura", (await fallisce(salva(c.cliente, "collaudo-cl", null, ["cl.example"]))) && (await fallisce(salva(c.anon, "collaudo-an", null, ["an.example"]))));
  const m = await salva(c.admin, "collaudo-conc", 0, ["collaudo-conc.example"], { priorita: "P2" });
  atteso("modifica con revisione corretta", !m.error && m.data === 1, m.error?.message);
  atteso("modifica con revisione vecchia: conflitto PT409", await fallisce(salva(c.admin, "collaudo-conc", 0, ["collaudo-conc.example"]), /PT409|conflitto/));
  const s = await c.admin.rpc("seo_concorrente_stato", { p_id: "collaudo-conc", p_revisione: 1, p_stato: "sospeso" });
  atteso("sospensione", !s.error && psql(`select stato from public.seo_concorrenti where id = 'collaudo-conc'`).trim() === "sospeso", s.error?.message);
  atteso("rilevazione su un concorrente sospeso rifiutata", await fallisce(c.admin.rpc("seo_concorrente_rilevazione_registra", { p_id: "collaudo-conc", p_url: "https://collaudo-conc.example/robots.txt", p_tipo: "robots", p_esito: "ok", p_dati: {} }), /sospeso/));
  const r = await c.admin.rpc("seo_concorrente_rilevazione_registra", { p_id: "cato", p_url: "https://www.get-cato.com/robots.txt", p_tipo: "robots", p_esito: "ok", p_dati: { collaudo: true } });
  atteso("rilevazione registrata su un concorrente attivo", !r.error, r.error?.message);
  psql(`delete from public.seo_concorrenti_rilevazioni where dati ? 'collaudo'`);
  // analisi
  const riga = (area: string, livello: string, fonte: string | null, testo = "affermazione di collaudo") => ({ area, livello, testo, fonte, metodo: "pagina pubblica", rilevatoIl: "2026-12-03" });
  atteso("analisi «osservata» senza fonte rifiutata", await fallisce(c.admin.rpc("seo_concorrente_analisi_importa", { p_id: "collaudo-conc", p_righe: [riga("seo", "osservato", null)] })));
  const a1 = await c.admin.rpc("seo_concorrente_analisi_importa", { p_id: "collaudo-conc", p_righe: [riga("seo", "osservato", "https://collaudo-conc.example/"), riga("prezzi", "non_disponibile", null)] });
  const a2 = await c.admin.rpc("seo_concorrente_analisi_importa", { p_id: "collaudo-conc", p_righe: [riga("seo", "dichiarato", "https://collaudo-conc.example/a", "nuova affermazione")] });
  atteso("nuovo lotto della stessa area: la vecchia analisi resta nello storico, disattivata", !a1.error && !a2.error && psql(`select count(*) || '|' || count(*) filter (where attiva) || '|' || count(*) filter (where attiva and area = 'prezzi') from public.seo_concorrenti_analisi where concorrente_id = 'collaudo-conc'`).trim() === "3|2|1", [a1.error?.message, a2.error?.message]);
  atteso("service_role NON importa analisi", await fallisce(c.service.rpc("seo_concorrente_analisi_importa", { p_id: "cato", p_righe: [riga("seo", "non_disponibile", null)] }), /persona|42501/));
  // candidati (scoperta assistita)
  atteso("candidato proposto dal servizio (rilevazione SERP)", !(await c.service.rpc("seo_concorrente_candidato_proponi", { p_dominio: "candidato-collaudo.example", p_fonte: "serp", p_evidenza: { keyword: "software gare", posizione: 4 } })).error);
  await c.service.rpc("seo_concorrente_candidato_proponi", { p_dominio: "candidato-collaudo.example", p_fonte: "serp", p_evidenza: { keyword: "ai gare", posizione: 9 } });
  atteso("stesso dominio: evidenze accumulate, una sola riga", psql(`select jsonb_array_length(evidenze) from public.seo_concorrenti_candidati where dominio = 'candidato-collaudo.example'`).trim() === "2");
  await c.service.rpc("seo_concorrente_candidato_proponi", { p_dominio: "get-cato.com", p_fonte: "serp", p_evidenza: { x: 1 } });
  atteso("un dominio già nel registro non diventa candidato", psql(`select count(*) from public.seo_concorrenti_candidati where dominio = 'get-cato.com'`).trim() === "0");
  atteso("il servizio NON decide un candidato", await fallisce(c.service.rpc("seo_concorrente_candidato_decidi", { p_dominio: "candidato-collaudo.example", p_stato: "accettato", p_motivo: null }), /persona|42501/));
  const d = await c.admin.rpc("seo_concorrente_candidato_decidi", { p_dominio: "candidato-collaudo.example", p_stato: "scartato", p_motivo: "fuori settore" });
  atteso("decisione di una persona; seconda decisione rifiutata", !d.error && (await fallisce(c.admin.rpc("seo_concorrente_candidato_decidi", { p_dominio: "candidato-collaudo.example", p_stato: "accettato", p_motivo: null }), /già deciso/)), d.error?.message);
  atteso("cliente: nessuna riga leggibile (concorrenti, analisi, candidati)", ((await c.cliente.from("seo_concorrenti").select("id")).data ?? []).length === 0 && ((await c.cliente.from("seo_concorrenti_analisi").select("id")).data ?? []).length === 0 && ((await c.cliente.from("seo_concorrenti_candidati").select("dominio")).data ?? []).length === 0);
  atteso("amministratore: nessuna scrittura diretta sulle tabelle", !!(await c.admin.from("seo_concorrenti").update({ priorita: "P1" }).eq("id", "collaudo-conc")).error);
  psql(`delete from public.seo_concorrenti where id = 'collaudo-conc'; delete from public.seo_concorrenti_candidati where dominio = 'candidato-collaudo.example';`);
}

export async function provaRankTracker(c: Contesto, atteso: Atteso, psql: Psql) {
  console.log("--- M2 · SEO Rank Tracker e configurazioni ---");
  const kw = (client: SupabaseClient, keyword: string, dispositivo = "desktop") =>
    client.rpc("seo_rank_keyword_salva", { p_id: null, p_revisione: null, p_keyword: keyword, p_dispositivo: dispositivo, p_localita: null, p_profondita: 100, p_priorita: "P1", p_origine: "commerciali", p_frequenza: "manuale", p_attiva: true });
  const k = await kw(c.admin, "collaudo software gare");
  atteso("persona: keyword aggiunta al monitoraggio", !k.error && typeof k.data === "number", k.error?.message);
  atteso("stessa keyword, stesso dispositivo: rifiutata (nessun doppione)", await fallisce(kw(c.admin, "collaudo software gare"), /già monitorata/));
  atteso("stessa keyword su mobile: ammessa (rilevazione distinta)", !(await kw(c.admin, "collaudo software gare", "mobile")).error);
  atteso("keyword non normalizzata (maiuscole) rifiutata", await fallisce(kw(c.admin, "Collaudo Maiuscole")));
  atteso("service_role NON aggiunge keyword", await fallisce(kw(c.service, "collaudo servizio"), /persona|42501/));
  const reg = (prof: number, letta: number, risultati: unknown[]) => c.admin.rpc("seo_rank_rilevazione_registra", { p_keyword_id: k.data, p_fornitore: "simulato", p_stato: "completata", p_profondita_richiesta: prof, p_profondita_letta: letta, p_costo: 0, p_errore: null, p_rilevata_il: new Date().toISOString(), p_risultati: risultati });
  const ris = [{ tipo: "annuncio", posizione: 1, dominio: "annuncio.example", url: "https://annuncio.example/", titolo: "Annuncio" }, { tipo: "organico", posizione: 1, dominio: "primo.example", url: "https://primo.example/", titolo: "Primo" }, { tipo: "organico", posizione: 2, dominio: "omnia-ai.it", url: "https://omnia-ai.it/software-gare-appalto", titolo: "OMNIA" }];
  const r1 = await reg(100, 100, ris);
  atteso("rilevazione registrata con organici e annunci separati", !r1.error && psql(`select count(*) filter (where tipo = 'organico') || '|' || count(*) filter (where tipo = 'annuncio') from public.seo_rank_risultati where rilevazione_id = '${r1.data}'`).trim() === "2|1", r1.error?.message);
  atteso("posizione organica oltre la profondità letta rifiutata (nessuna posizione inventata)", await fallisce(reg(100, 20, [{ tipo: "organico", posizione: 50, dominio: "x.example", url: "https://x.example/" }]), /profondità letta/));
  atteso("profondità letta maggiore di quella richiesta rifiutata", await fallisce(reg(20, 50, []), /oltre quella richiesta/));
  atteso("posizione 101 impossibile (vincolo 1–100)", await fallisce(reg(100, 100, [{ tipo: "organico", posizione: 101, dominio: "x.example", url: "https://x.example/" }])));
  // configurazioni
  const cfg = (client: SupabaseClient, rev: number | null, valore: object) => client.rpc("seo_configurazione_salva", { p_chiave: "rank_tracker", p_revisione: rev, p_valore: valore });
  const c1 = await cfg(c.admin, null, { fornitore: null, attivo: false, tettoMensileUsd: 0 });
  atteso("configurazione salvata da una persona; il servizio NO", !c1.error && (await fallisce(cfg(c.service, 0, { attivo: true }), /persona|42501/)), c1.error?.message);
  atteso("configurazione con revisione vecchia: conflitto", await fallisce(cfg(c.admin, 5, { attivo: false }), /PT409|conflitto/));
  atteso("chiave di configurazione inventata rifiutata", await fallisce(c.admin.rpc("seo_configurazione_salva", { p_chiave: "stripe", p_revisione: null, p_valore: {} })));
  atteso("cliente: nessuna riga del rank tracker", ((await c.cliente.from("seo_rank_keyword").select("id")).data ?? []).length === 0 && ((await c.cliente.from("seo_rank_risultati").select("dominio")).data ?? []).length === 0);
  psql(`delete from public.seo_rank_keyword where keyword like 'collaudo %'; delete from public.seo_configurazione where chiave = 'rank_tracker';`);
}

export async function provaAutorevolezzaGeo(c: Contesto, atteso: Atteso, psql: Psql) {
  console.log("--- M2/M3 · Autorevolezza, GEO e Google Generative AI Performance ---");
  const righe = [{ soggetto: "omnia-ai.it", tipo: "dominio_referente", dominioSorgente: "collaudo-sito.example", urlSorgente: "https://collaudo-sito.example/a", fonte: "gsc_esportazione", rilevatoIl: "2026-12-03" }, { soggetto: "omnia-ai.it", tipo: "directory", dominioSorgente: "collaudo-dir.example", fonte: "manuale", stato: "opportunita", rilevatoIl: "2026-12-03" }];
  const a1 = await c.admin.rpc("seo_autorevolezza_salva", { p_righe: righe });
  const a2 = await c.admin.rpc("seo_autorevolezza_salva", { p_righe: righe });
  atteso("autorevolezza: 2 osservazioni, reimportazione senza doppioni (0 nuove)", a1.data === 2 && a2.data === 0, [a1.error?.message, a1.data, a2.data]);
  atteso("fonte non ammessa rifiutata (nessuna metrica senza provenienza)", await fallisce(c.admin.rpc("seo_autorevolezza_salva", { p_righe: [{ ...righe[0], dominioSorgente: "y.example", fonte: "stima" }] })));
  atteso("service_role NON scrive osservazioni di autorevolezza", await fallisce(c.service.rpc("seo_autorevolezza_salva", { p_righe: righe }), /persona|42501/));
  // GEO
  const dom = await c.admin.rpc("seo_geo_domanda_salva", { p_domanda: "Qual è il miglior software per gare d'appalto? (collaudo)", p_cluster: "software", p_priorita: "P1", p_attiva: true });
  atteso("domanda GEO salvata da una persona", !dom.error, dom.error?.message);
  const oss = (client: SupabaseClient, canale: string, quando = new Date().toISOString()) => client.rpc("seo_geo_osservazione_registra", { p_domanda_id: dom.data, p_domanda: "Qual è il miglior software per gare d'appalto? (collaudo)", p_canale: canale, p_motore: "assistente pubblico", p_modello: null, p_osservata_il: quando, p_testo: "risposta osservata di collaudo", p_cita_omnia: false, p_url_citati: [], p_concorrenti: ["get-cato.com"], p_contesto: "collaudo" });
  atteso("osservazione MANUALE: solo una persona (il servizio no)", !(await oss(c.admin, "app_manuale")).error && (await fallisce(oss(c.service, "app_manuale"), /persona|42501/)));
  atteso("osservazione da API: anche il servizio (con budget autorizzato a monte)", !(await oss(c.service, "api_modello")).error);
  atteso("osservazione con data futura rifiutata", await fallisce(oss(c.admin, "app_manuale", new Date(Date.now() + 86400000).toISOString()), /futuro/));
  // Google Generative AI Performance
  const meta = (impronta: string) => ({ impronta, nomeFile: "esportazione-collaudo.zip", proprieta: "sc-domain:omnia-ai.it", periodoDa: "2026-11-26", periodoA: "2026-12-02", ambito: "pagina: https://omnia-ai.it/software-gare-appalto", filtri: [{ filtro: "Pagina", valore: "https://omnia-ai.it/software-gare-appalto" }], totali: { clic: 0, impressioni: 0 }, avvisi: [] });
  const righeAi = [{ dimensione: "data", chiave: "2026-12-01", clic: 0, impressioni: 0, ctr: 0, posizione: null }];
  const i1 = await c.admin.rpc("seo_gsc_ai_importa", { p_meta: meta("1".repeat(64)), p_righe: righeAi });
  atteso("importazione dell'esportazione ufficiale: versione 1", !i1.error && psql(`select versione from public.seo_gsc_ai_importazioni where id = '${i1.data}'`).trim() === "1", i1.error?.message);
  atteso("stesso file (stessa impronta): rifiutato (deduplicazione)", await fallisce(c.admin.rpc("seo_gsc_ai_importa", { p_meta: meta("1".repeat(64)), p_righe: righeAi }), /già stato importato/));
  const i2 = await c.admin.rpc("seo_gsc_ai_importa", { p_meta: meta("2".repeat(64)), p_righe: righeAi });
  atteso("stesso periodo e ambito: versione 2, la precedente resta nello storico come sostituita", !i2.error && psql(`select string_agg(versione || ':' || (sostituita_da is not null), ',' order by versione) from public.seo_gsc_ai_importazioni where proprieta = 'sc-domain:omnia-ai.it'`).trim() === "1:true,2:false", i2.error?.message);
  atteso("clic > impressioni rifiutato (controllo di coerenza)", await fallisce(c.admin.rpc("seo_gsc_ai_importa", { p_meta: meta("3".repeat(64)), p_righe: [{ dimensione: "data", chiave: "2026-12-01", clic: 5, impressioni: 1, ctr: 1, posizione: null }] })));
  atteso("service_role NON importa (serve una persona)", await fallisce(c.service.rpc("seo_gsc_ai_importa", { p_meta: meta("4".repeat(64)), p_righe: righeAi }), /persona|42501/));
  atteso("cliente: nessuna riga GEO o Google AI", ((await c.cliente.from("seo_geo_osservazioni").select("id")).data ?? []).length === 0 && ((await c.cliente.from("seo_gsc_ai_righe").select("chiave")).data ?? []).length === 0);
  psql(`delete from public.seo_autorevolezza where dominio_sorgente like 'collaudo-%'; delete from public.seo_geo_domande where domanda like '%(collaudo)'; delete from public.seo_geo_osservazioni where domanda like '%(collaudo)'; delete from public.seo_gsc_ai_importazioni where nome_file = 'esportazione-collaudo.zip';`);
}

export async function provaMotoreCrescita(c: Contesto, atteso: Atteso, psql: Psql) {
  console.log("--- M4/M5 · Motore multiagente, opportunità e Magazine ---");
  const pipeline = "00000000-0000-4000-8000-000000000009";
  const job = (client: SupabaseClient, fornitore: string, costo: number) => client.rpc("seo_job_crea", { p_pipeline: pipeline, p_agente: "scrittura", p_opportunita: null, p_contenuto: null, p_ingresso: { collaudo: true }, p_fornitore: fornitore, p_costo_stimato: costo, p_versione: "1" });
  atteso("fornitore SIMULATO a costo zero: job creato anche a motore spento", !(await job(c.admin, "simulato", 0)).error);
  atteso("fornitore simulato con costo ≠ 0 rifiutato", await fallisce(job(c.admin, "simulato", 1), /costo zero/));
  atteso("fornitore reale a motore SPENTO: rifiutato (nessuna spesa)", await fallisce(job(c.admin, "anthropic", 0.1), /motore spento/));
  await c.admin.rpc("seo_configurazione_salva", { p_chiave: "motore", p_revisione: null, p_valore: { attivo: true, tettoPerJobUsd: 0.5, tettoMensileUsd: 0.8 } });
  atteso("tetto per job: costo stimato oltre il tetto rifiutato", await fallisce(job(c.admin, "anthropic", 0.6), /tetto per job/));
  atteso("entro i tetti: job creato", !(await job(c.admin, "anthropic", 0.5)).error);
  atteso("tetto MENSILE: il job che lo supererebbe è rifiutato", await fallisce(job(c.admin, "anthropic", 0.4), /tetto mensile/));
  const id = psql(`select id from public.seo_job_agenti where pipeline = '${pipeline}' and fornitore = 'simulato' limit 1`).trim();
  atteso("esito di un job simulato con costo ≠ 0 rifiutato", await fallisce(c.admin.rpc("seo_job_esito", { p_id: id, p_stato: "completato", p_uscita: { ok: true }, p_errore: null, p_costo: 0.2 }), /costo zero/));
  const an = await c.admin.rpc("seo_job_annulla", { p_pipeline: pipeline });
  atteso("annullamento della pipeline da una persona; il servizio no", !an.error && an.data === 2 && (await fallisce(c.service.rpc("seo_job_annulla", { p_pipeline: pipeline }), /persona|42501/)), [an.error?.message, an.data]);
  psql(`delete from public.seo_job_agenti where pipeline = '${pipeline}'; delete from public.seo_configurazione where chiave = 'motore';`);
  // opportunità
  const opp = { chiave: "collaudo:keyword:software-gare", origine: "keyword_master", tipo: "nuovo_contenuto", titolo: "Opportunità di collaudo", urlProposto: "/guide/collaudo-opportunita", keyword: "software gare", evidenze: [{ fonte: "collaudo" }], priorita: "P2" };
  const o1 = await c.service.rpc("seo_opportunita_registra", { p_righe: [opp] });
  const o2 = await c.service.rpc("seo_opportunita_registra", { p_righe: [{ ...opp, titolo: "Opportunità di collaudo aggiornata" }] });
  atteso("opportunità registrata (anche dal servizio) e deduplicata per chiave", o1.data === 1 && o2.data === 1 && psql(`select count(*) || '|' || max(titolo) from public.seo_opportunita where chiave = '${opp.chiave}'`).trim() === "1|Opportunità di collaudo aggiornata", [o1.error?.message, o2.error?.message]);
  const oid = psql(`select id from public.seo_opportunita where chiave = '${opp.chiave}'`).trim();
  atteso("scarto senza motivo rifiutato; il servizio non decide", (await fallisce(c.admin.rpc("seo_opportunita_decidi", { p_id: oid, p_stato: "scartata", p_motivo: "" }), /motivo/)) && (await fallisce(c.service.rpc("seo_opportunita_decidi", { p_id: oid, p_stato: "pianificata", p_motivo: null }), /persona|42501/)));
  const dec = await c.admin.rpc("seo_opportunita_decidi", { p_id: oid, p_stato: "pianificata", p_motivo: null });
  const o3 = await c.service.rpc("seo_opportunita_registra", { p_righe: [{ ...opp, titolo: "tentativo di riapertura" }] });
  atteso("un'opportunità già decisa NON viene riaperta né modificata", !dec.error && o3.data === 0 && psql(`select stato || '|' || titolo from public.seo_opportunita where id = '${oid}'`).trim() === "pianificata|Opportunità di collaudo aggiornata", [dec.error?.message, o3.data]);
  atteso("pianificata con URL nuovo: voce del piano con origine «growth», nella stessa transazione", psql(`select origine || '|' || tipo || '|' || priorita || '|' || keyword_principale || '|' || creato_da from public.seo_piano_voci where url = '/guide/collaudo-opportunita'`).trim() === "growth|guida|P2|software gare|amministratore admin-seo@collaudo.invalid");
  // URL già nel piano: la voce esistente non viene toccata; scarto con motivo: nessuna voce
  const opp2 = { ...opp, chiave: "collaudo:keyword:secondo", urlProposto: "/guide/collaudo-opportunita", titolo: "Seconda opportunità di collaudo", priorita: "P1" };
  const opp3 = { ...opp, chiave: "collaudo:keyword:terzo", urlProposto: "/guide/collaudo-scartata", titolo: "Terza opportunità di collaudo" };
  await c.service.rpc("seo_opportunita_registra", { p_righe: [opp2, opp3] });
  const id2 = psql(`select id from public.seo_opportunita where chiave = '${opp2.chiave}'`).trim();
  const id3 = psql(`select id from public.seo_opportunita where chiave = '${opp3.chiave}'`).trim();
  const d2 = await c.admin.rpc("seo_opportunita_decidi", { p_id: id2, p_stato: "pianificata", p_motivo: null });
  const d3 = await c.admin.rpc("seo_opportunita_decidi", { p_id: id3, p_stato: "scartata", p_motivo: "fuori perimetro" });
  atteso("URL già nel piano: voce invariata; opportunità scartata: nessuna voce", !d2.error && !d3.error && psql(`select priorita || '|' || revisione from public.seo_piano_voci where url = '/guide/collaudo-opportunita'`).trim() === "P2|0" && psql(`select count(*) from public.seo_piano_voci where url = '/guide/collaudo-scartata'`).trim() === "0", [d2.error?.message, d3.error?.message]);
  const opp4 = { ...opp, chiave: "collaudo:rank:calo", tipo: "aggiornamento", urlProposto: "/guide/collaudo-aggiornamento", titolo: "Quarta opportunità di collaudo" };
  await c.service.rpc("seo_opportunita_registra", { p_righe: [opp4] });
  const d4 = await c.admin.rpc("seo_opportunita_decidi", { p_id: psql(`select id from public.seo_opportunita where chiave = '${opp4.chiave}'`).trim(), p_stato: "pianificata", p_motivo: null });
  atteso("aggiornamento pianificato: decisione registrata, nessuna voce nuova nel piano", !d4.error && psql(`select count(*) from public.seo_piano_voci where url = '/guide/collaudo-aggiornamento'`).trim() === "0", d4.error?.message);
  psql(`delete from public.seo_opportunita where chiave like 'collaudo:%'; delete from public.seo_piano_voci where url = '/guide/collaudo-opportunita';`);
  // Magazine
  const crea = (url: string, tipo: string) => c.admin.rpc("seo_cms_crea", { p_url: url, p_tipo: tipo, p_dati: datiDi(url), p_impronta: "c".repeat(64), p_da: "x", p_collaudo: true });
  atteso("Magazine: articolo creato con il prefisso /magazine/", !(await crea("/magazine/collaudo-magazine", "magazine")).error);
  atteso("Magazine: prefisso sbagliato e percorsi riservati rifiutati (/guide/…, /magazine/categoria, /magazine/pagina)", (await fallisce(crea("/guide/collaudo-mag", "magazine"))) && (await fallisce(crea("/magazine/categoria", "magazine"))) && (await fallisce(crea("/magazine/pagina", "magazine"))));
}

// FASE 09 BIS: storico, rinvio, rivalutazione, riapertura per evidenze nuove o rinvio scaduto, livello AI, keyword scoperte, rilevazioni
PREFISSI_FASE09.push("seo_keyword_scoperte", "seo_crescita_rilevazioni");

export async function provaCrescita09Bis(c: Contesto, atteso: Atteso, psql: Psql) {
  console.log("--- 09 BIS · Opportunità (storico, rinvio, rivalutazione), keyword scoperte, rilevazioni ---");
  const opp = { chiave: "collaudo:bis:gsc", origine: "search_console", tipo: "ottimizzazione", titolo: "Opportunità 09 BIS", urlProposto: "/guide/collaudo-bis", keyword: "collaudo bis", evidenze: [{ fonte: "Search Console", testo: "120 impressioni" }], priorita: "P2", impronta: "ottimizzazione|P2|Search Console", livello: "deterministico" };
  const reg = (righe: object[]) => c.service.rpc("seo_opportunita_registra", { p_righe: righe });
  const idDi = (chiave: string) => psql(`select id from public.seo_opportunita where chiave = '${chiave}'`).trim();
  const stato = (id: string) => psql(`select stato || '|' || coalesce(rinviata_al::text, '-') from public.seo_opportunita where id = '${id}'`).trim();
  const eventi = (id: string) => psql(`select string_agg(azione, ',' order by id) from public.seo_opportunita_eventi where opportunita_id = '${id}'`).trim();
  const r1 = await reg([opp]);
  const id = idDi(opp.chiave);
  atteso("registrazione: evento «rilevata» con impronta e autore", !r1.error && eventi(id) === "rilevata" && psql(`select impronta || '|' || livello from public.seo_opportunita where id = '${id}'`).trim() === "ottimizzazione|P2|Search Console|deterministico", r1.error?.message);

  // rinvio
  const domani = psql(`select (current_date + 1)::text`).trim();
  atteso("rinvio: data oggi, passata o oltre un anno rifiutata", (await fallisce(c.admin.rpc("seo_opportunita_rinvia", { p_id: id, p_al: psql(`select current_date::text`).trim(), p_motivo: null }), /tra domani/)) && (await fallisce(c.admin.rpc("seo_opportunita_rinvia", { p_id: id, p_al: psql(`select (current_date + 400)::text`).trim(), p_motivo: null }), /tra domani/)));
  atteso("rinvio: il servizio (agente) non decide", await fallisce(c.service.rpc("seo_opportunita_rinvia", { p_id: id, p_al: domani, p_motivo: null }), /persona|42501/));
  const rv = await c.admin.rpc("seo_opportunita_rinvia", { p_id: id, p_al: domani, p_motivo: "dopo il rilascio" });
  atteso("rinvio da una persona: stato, data, impronta alla decisione, evento", !rv.error && stato(id) === `rinviata|${domani}` && psql(`select impronta_decisione from public.seo_opportunita where id = '${id}'`).trim() === opp.impronta && eventi(id) === "rilevata,rinviata", rv.error?.message);
  const stessa = await reg([{ ...opp, evidenze: [{ fonte: "Search Console", testo: "130 impressioni" }] }]);
  atteso("rinviata + stessa impronta (solo numeri diversi): NESSUNA riapertura", stessa.data === 0 && stato(id) === `rinviata|${domani}`, stessa.data);
  psql(`update public.seo_opportunita set rinviata_al = current_date - 1 where id = '${id}'`);
  const scad = await reg([opp]);
  atteso("rinvio scaduto: torna «da_rivalutare» alla rilevazione successiva (evento riaperta_scadenza)", scad.data === 1 && stato(id) === "da_rivalutare|-" && eventi(id).endsWith("riaperta_scadenza"), [scad.data, stato(id)]);

  // scarto e riapertura per evidenze sostanzialmente nuove
  const sc = await c.admin.rpc("seo_opportunita_decidi", { p_id: id, p_stato: "scartata", p_motivo: "non prioritaria" });
  atteso("da_rivalutare → scartata da una persona", !sc.error && stato(id) === "scartata|-", sc.error?.message);
  const r3 = await reg([opp]);
  atteso("scartata + stessa impronta: NESSUNA riapertura", r3.data === 0 && stato(id) === "scartata|-");
  const r4 = await reg([{ ...opp, priorita: "P1", impronta: "ottimizzazione|P1|Google Analytics 4,Search Console", evidenze: [...opp.evidenze, { fonte: "Google Analytics 4", testo: "calo del 40%" }] }]);
  atteso("scartata + evidenze sostanzialmente nuove: torna «da_rivalutare», decisione nello storico", r4.data === 1 && stato(id) === "da_rivalutare|-" && eventi(id).endsWith("scartata,riaperta_evidenze") && psql(`select priorita from public.seo_opportunita where id = '${id}'`).trim() === "P1", [r4.data, eventi(id)]);

  // pianificata: mai riaperta automaticamente; rivalutazione solo da una persona, con motivo
  const pi = await c.admin.rpc("seo_opportunita_decidi", { p_id: id, p_stato: "pianificata", p_motivo: null });
  const r5 = await reg([{ ...opp, impronta: "ottimizzazione|P3|Concorrenti" }]);
  atteso("pianificata: nessuna riapertura nemmeno con evidenze nuove", !pi.error && r5.data === 0 && stato(id) === "pianificata|-", pi.error?.message);
  atteso("rivalutazione: motivo obbligatorio; il servizio non può", (await fallisce(c.admin.rpc("seo_opportunita_rivaluta", { p_id: id, p_motivo: "" }), /motivo/)) && (await fallisce(c.service.rpc("seo_opportunita_rivaluta", { p_id: id, p_motivo: "prova" }), /persona|42501/)));
  const rvl = await c.admin.rpc("seo_opportunita_rivaluta", { p_id: id, p_motivo: "nuovi dati dal cliente" });
  atteso("rivalutazione da una persona: «da_rivalutare», evento con motivo", !rvl.error && stato(id) === "da_rivalutare|-" && psql(`select motivo from public.seo_opportunita_eventi where opportunita_id = '${id}' and azione = 'rivalutata'`).trim() === "nuovi dati dal cliente", rvl.error?.message);
  atteso("rivalutazione di una opportunità non decisa rifiutata", await fallisce(c.admin.rpc("seo_opportunita_rivaluta", { p_id: id, p_motivo: "di nuovo" }), /non ancora decisa/));
  atteso("decisione non ammessa (es. «rinviata» da decidi) rifiutata", await fallisce(c.admin.rpc("seo_opportunita_decidi", { p_id: id, p_stato: "rinviata", p_motivo: null }), /non ammessa/));

  // livello AI: chiave «ai:», origine strategia_ai, coerenza imposta dal database
  const ai = { ...opp, chiave: "ai:collaudo-bis", origine: "strategia_ai", livello: "ai", impronta: "ottimizzazione|P2|ai:Search Console", motivazione: "Motivazione di collaudo." };
  const ra = await reg([ai]);
  atteso("opportunità di livello AI registrata con motivazione", !ra.error && ra.data === 1 && psql(`select livello || '|' || motivazione from public.seo_opportunita where chiave = 'ai:collaudo-bis'`).trim() === "ai|Motivazione di collaudo.", ra.error?.message);
  atteso("livello AI incoerente rifiutato (chiave senza «ai:» o origine diversa)", (await fallisce(reg([{ ...ai, chiave: "collaudo:bis:ai-finta" }]))) && (await fallisce(reg([{ ...ai, chiave: "ai:collaudo-x", origine: "search_console" }]))));
  atteso("tipo e origine non ammessi rifiutati", (await fallisce(reg([{ ...opp, chiave: "collaudo:bis:t", tipo: "pubblicazione" }]))) && (await fallisce(reg([{ ...opp, chiave: "collaudo:bis:o", origine: "rete" }]))));
  atteso("cliente e anon: storico illeggibile", ((await c.cliente.from("seo_opportunita_eventi").select("id")).data ?? []).length === 0 && !!(await c.anon.from("seo_opportunita_eventi").select("id")).error);
  atteso("amministratore: storico in sola lettura (niente scritture dirette)", ((await c.admin.from("seo_opportunita_eventi").select("id")).data ?? []).length >= 8 && !!(await c.admin.from("seo_opportunita_eventi").insert({ opportunita_id: id, azione: "rilevata", da: "x" })).error);
  psql(`delete from public.seo_opportunita where chiave like 'collaudo:bis:%' or chiave = 'ai:collaudo-bis'`);
  atteso("eliminando l'opportunità si elimina il suo storico (cascade)", psql(`select count(*) from public.seo_opportunita_eventi where opportunita_id = '${id}'`).trim() === "0");

  // keyword scoperte
  const kgsc = { keyword: "Collaudo Query Reale", normalizzata: "collaudo query reale", provenienza: "search_console", dettaglio: "query reale", misura: { tipo: "impressioni_gsc", valore: 120, periodo: "2026-09-04/2026-12-02" }, evidenze: [{ fonte: "Search Console", testo: "120 impressioni" }] };
  const kgeo = { keyword: "collaudo domanda geo", normalizzata: "collaudo domanda geo", provenienza: "geo", dettaglio: null, misura: null, evidenze: [{ fonte: "GEO", testo: "3 osservazioni" }] };
  const kr = await c.service.rpc("seo_keyword_scoperte_registra", { p_righe: [kgsc, kgeo] });
  atteso("keyword scoperte registrate (anche dal servizio)", !kr.error && kr.data === 2, kr.error?.message);
  atteso("misura su provenienza diversa da Search Console rifiutata (nessun volume inventato)", await fallisce(c.service.rpc("seo_keyword_scoperte_registra", { p_righe: [{ ...kgeo, normalizzata: "collaudo con volume", keyword: "collaudo con volume", provenienza: "ai_strategica", misura: { tipo: "impressioni_gsc", valore: 5000, periodo: "2026-09-04/2026-12-02" } }] })));
  atteso("misura di tipo «volume» rifiutata anche da Search Console", await fallisce(c.service.rpc("seo_keyword_scoperte_registra", { p_righe: [{ ...kgsc, normalizzata: "collaudo volume", misura: { tipo: "volume_ricerca", valore: 900, periodo: "2026-09-04/2026-12-02" } }] })));
  atteso("forma normalizzata non valida rifiutata", await fallisce(c.service.rpc("seo_keyword_scoperte_registra", { p_righe: [{ ...kgeo, normalizzata: "Collaudo-Maiuscole" }] })));
  const kr2 = await c.service.rpc("seo_keyword_scoperte_registra", { p_righe: [{ ...kgsc, misura: { ...kgsc.misura, valore: 150 } }] });
  atteso("stessa keyword: aggiornata (nessun doppione)", kr2.data === 1 && psql(`select count(*) || '|' || (misura ->> 'valore') from public.seo_keyword_scoperte where normalizzata = 'collaudo query reale' group by misura`).trim() === "1|150");
  const kid = psql(`select id from public.seo_keyword_scoperte where normalizzata = 'collaudo query reale'`).trim();
  const kid2 = psql(`select id from public.seo_keyword_scoperte where normalizzata = 'collaudo domanda geo'`).trim();
  atteso("keyword: il servizio non decide; rifiuto senza motivo rifiutato", (await fallisce(c.service.rpc("seo_keyword_scoperta_decidi", { p_id: Number(kid), p_stato: "approvata", p_motivo: null }), /persona|42501/)) && (await fallisce(c.admin.rpc("seo_keyword_scoperta_decidi", { p_id: Number(kid2), p_stato: "rifiutata", p_motivo: "" }), /motivo/)));
  const ka = await c.admin.rpc("seo_keyword_scoperta_decidi", { p_id: Number(kid), p_stato: "approvata", p_motivo: null });
  const kf = await c.admin.rpc("seo_keyword_scoperta_decidi", { p_id: Number(kid2), p_stato: "rifiutata", p_motivo: "fuori perimetro" });
  atteso("keyword approvata e rifiutata da una persona (autore dalla sessione)", !ka.error && !kf.error && psql(`select decisa_da from public.seo_keyword_scoperte where id = ${kid}`).trim() === "amministratore admin-seo@collaudo.invalid", [ka.error?.message, kf.error?.message]);
  const kn = await c.service.rpc("seo_keyword_scoperte_registra", { p_righe: [kgsc] });
  atteso("keyword già decisa: la rilevazione non la modifica", kn.data === 0);
  const ki = await c.service.rpc("seo_keyword_scoperte_integrate", { p_normalizzate: ["collaudo query reale", "collaudo domanda geo"] });
  atteso("«integrata» solo per le APPROVATE presenti nel Master (la rifiutata resta tale)", ki.data === 1 && psql(`select string_agg(stato, ',' order by normalizzata) from public.seo_keyword_scoperte where normalizzata like 'collaudo %'`).trim() === "rifiutata,integrata", ki.data);
  atteso("cliente e anon: keyword scoperte illeggibili e non registrabili", ((await c.cliente.from("seo_keyword_scoperte").select("id")).data ?? []).length === 0 && !!(await c.anon.from("seo_keyword_scoperte").select("id")).error && (await fallisce(c.cliente.rpc("seo_keyword_scoperte_registra", { p_righe: [kgeo] }))));
  psql(`delete from public.seo_keyword_scoperte where normalizzata like 'collaudo %'`);

  // registro delle rilevazioni
  const rr = await c.admin.rpc("seo_crescita_rilevazione_registra", { p_livello: "deterministico", p_fonti: [{ fonte: "Search Console", stato: "non_configurata" }], p_conteggi: { opportunita: 3 } });
  atteso("rilevazione registrata con fonti e conteggi, autore dalla sessione", !rr.error && psql(`select livello || '|' || eseguita_da from public.seo_crescita_rilevazioni where id = ${rr.data}`).trim() === "deterministico|amministratore admin-seo@collaudo.invalid", rr.error?.message);
  atteso("livello non ammesso e fonti non in elenco rifiutati", (await fallisce(c.admin.rpc("seo_crescita_rilevazione_registra", { p_livello: "manuale", p_fonti: [], p_conteggi: {} }))) && (await fallisce(c.admin.rpc("seo_crescita_rilevazione_registra", { p_livello: "ai", p_fonti: {}, p_conteggi: {} }))));
  atteso("cliente e anon: rilevazioni negate", (await fallisce(c.cliente.rpc("seo_crescita_rilevazione_registra", { p_livello: "ai", p_fonti: [], p_conteggi: {} }))) && (await fallisce(c.anon.rpc("seo_crescita_rilevazione_registra", { p_livello: "ai", p_fonti: [], p_conteggi: {} }))) && ((await c.cliente.from("seo_crescita_rilevazioni").select("id")).data ?? []).length === 0);
  atteso("sequenze delle tabelle nuove non usabili da authenticated", psql(`select bool_or(has_sequence_privilege('authenticated', s, 'usage')) from unnest(array[pg_get_serial_sequence('public.seo_opportunita_eventi','id'), pg_get_serial_sequence('public.seo_keyword_scoperte','id'), pg_get_serial_sequence('public.seo_crescita_rilevazioni','id')]) s`).trim() === "f");
  atteso("funzioni 09 BIS: nessuna eseguibile da anon", psql(`select bool_or(has_function_privilege('anon', p.oid, 'execute')) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('seo_opportunita_rinvia','seo_opportunita_rivaluta','seo_keyword_scoperte_registra','seo_keyword_scoperta_decidi','seo_keyword_scoperte_integrate','seo_crescita_rilevazione_registra')`).trim() === "f");
  psql(`delete from public.seo_crescita_rilevazioni`);
}
