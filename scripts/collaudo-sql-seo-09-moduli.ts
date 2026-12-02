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
