// Prove per modulo del collaudo SQL FASE 09 (richiamate da collaudo-sql-seo-09.ts). Ogni modulo nuovo aggiunge qui la propria funzione
// e i prefissi dei propri oggetti (per la prova del ripristino).
import type { SupabaseClient } from "@supabase/supabase-js";

type Atteso = (nome: string, cond: boolean, dettaglio?: unknown) => void;
type Psql = (sql: string) => string;
type Contesto = { service: SupabaseClient; admin: SupabaseClient; cliente: SupabaseClient; anon: SupabaseClient };

/** Prefissi degli oggetti delle sezioni successive (M2–M5): il ripristino li deve togliere tutti. */
export const PREFISSI_FASE09: string[] = [];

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
