"use server";

// Azioni di Competitor Intelligence (FASE 09 M2). Ogni azione verifica PER PRIMA COSA l'amministratore; il database ricontrolla che sia
// una persona (seo_richiedi_umano) e ricava l'autore dalla sessione. Nessuno scraping di motori di ricerca, nessun servizio a pagamento:
// la rilevazione legge solo robots.txt, sitemap e pagina principale del concorrente (al massimo 9 richieste, robots.txt rispettato).
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { areeDi, dominioDa, generico, idDaNome, leggiAnalisiMarkdown } from "@/lib/seo-console/concorrenti/modello";
import { AGENTE, rileva } from "@/lib/seo-console/concorrenti/rilevazione";
import { esplorazioneSimulataAmmessa, scaricatoreSimulato } from "@/lib/seo-console/concorrenti/sito-simulato";
import { scaricatoreSicuro } from "@/lib/seo-console/rete-sicura";
import { leggiConfigEsplorazione, MIGRAZIONE_ASSENTE } from "@/lib/seo-console/intelligence-db";
import type { EsitoAzione } from "./seo-geo";

const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const PRIORITA = ["P1", "P2", "P3"] as const;
const erroreDb = (e: { code?: string; message?: string }) =>
  e.code === "PT409"
    ? "Il dato è stato modificato nel frattempo: ricarica la pagina."
    : MIGRAZIONE_ASSENTE(e.code)
      ? "Competitor Intelligence non disponibile: la migrazione della FASE 09 non è applicata a questo database."
      : e.code === "42501"
        ? "Serve un amministratore (persona)."
        : e.code === "P0001" || e.code === "P0002"
          ? (e.message ?? "Operazione rifiutata.").replace(/^seo:\s*/, "")
          : "Operazione non riuscita.";
const intero = (v: FormDataEntryValue | null) => (typeof v === "string" && /^\d{1,9}$/.test(v) ? Number(v) : null);
const testo = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const ricarica = (id?: string) => {
  revalidatePath("/seo-geo/concorrenti");
  if (id) revalidatePath(`/seo-geo/concorrenti/${id}`);
};

export async function salvaConcorrente(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const nome = testo(form, "nome", 80);
  const domini = [...new Set(testo(form, "domini", 600).split(/[\s,;]+/).filter(Boolean).map(dominioDa))];
  if (nome.length < 2) return { ok: false, messaggio: "Indica il nome del concorrente." };
  if (!domini.length || domini.some((d) => !d)) return { ok: false, messaggio: "Domini non validi: scrivili separati da virgola (es. esempio.it, esempio.ai)." };
  if (domini.length > 10) return { ok: false, messaggio: "Al massimo 10 domini per concorrente." };
  const url = testo(form, "url", 300) || `https://${domini[0]}/`;
  if (!/^https:\/\/[^\s]+$/.test(url) || !domini.includes(dominioDa(url) ?? "")) return { ok: false, messaggio: "L'URL principale deve essere https e appartenere a uno dei domini indicati." };
  const priorita = String(form.get("priorita") ?? "P2");
  if (!PRIORITA.includes(priorita as (typeof PRIORITA)[number])) return { ok: false, messaggio: "Priorità non valida." };
  const rev = intero(form.get("revisione"));
  const id = rev === null ? idDaNome(nome) : testo(form, "id", 60);
  const { error } = await (await createClient()).rpc("seo_concorrente_salva", {
    p_id: id,
    p_revisione: rev,
    p_nome: nome,
    p_domini: domini as string[],
    p_url: url,
    p_priorita: priorita,
    p_origine: testo(form, "origine", 20) === "scoperta" ? "scoperta" : "console",
    p_ecosistema_verificato: form.get("ecosistema") === "on",
    p_note: testo(form, "note", 1000),
  });
  if (error) return { ok: false, messaggio: error.code === "23505" ? "Esiste già un concorrente con questo nome o dominio." : erroreDb(error) };
  ricarica(id);
  return { ok: true, messaggio: rev === null ? `Concorrente «${nome}» aggiunto al registro.` : `Concorrente «${nome}» aggiornato.` };
}

export async function cambiaStatoConcorrente(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = testo(form, "id", 60);
  const stato = String(form.get("stato") ?? "");
  const rev = intero(form.get("revisione"));
  if (!["attivo", "sospeso"].includes(stato) || rev === null) return { ok: false, messaggio: "Richiesta non valida." };
  const { error } = await (await createClient()).rpc("seo_concorrente_stato", { p_id: id, p_revisione: rev, p_stato: stato });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  ricarica(id);
  return { ok: true, messaggio: stato === "sospeso" ? "Concorrente sospeso: nessuna nuova rilevazione finché non viene riattivato." : "Concorrente riattivato." };
}

/** Importa un'analisi in Markdown con livelli (### Area, - [OSSERVATO] … (fonte: https://…)). Le righe senza livello o fonte sono scartate. */
export async function importaAnalisi(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = testo(form, "id", 60);
  const file = form.get("file");
  const md = file instanceof File && file.size > 0 ? (file.size > 400_000 ? "" : await file.text()) : String(form.get("testo") ?? "");
  if (!md.trim()) return { ok: false, messaggio: "Carica un file Markdown (al massimo 400 KB) o incolla il testo dell'analisi." };
  const data = testo(form, "data", 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return { ok: false, messaggio: "Indica la data della rilevazione." };
  const { righe, scartate } = leggiAnalisiMarkdown(md, data, areeDi(id));
  if (!righe.length) return { ok: false, messaggio: `Nessuna affermazione con livello e fonte trovata${scartate.length ? ` (${scartate.length} scartate: ${scartate[0].motivo})` : ""}.` };
  if (righe.length > 400) return { ok: false, messaggio: `Troppe affermazioni (${righe.length}): al massimo 400 per lotto.` };
  const { error } = await (await createClient()).rpc("seo_concorrente_analisi_importa", { p_id: id, p_righe: righe });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  ricarica(id);
  const n = (l: string) => righe.filter((r) => r.livello === l).length;
  return { ok: true, messaggio: `Importate ${righe.length} affermazioni (${n("osservato")} osservate, ${n("dichiarato")} dichiarate, ${n("non_disponibile")} non disponibili) in ${new Set(righe.map((r) => r.area)).size} aree${scartate.length ? `; ${scartate.length} scartate perché senza fonte` : ""}. Le analisi precedenti delle stesse aree restano nello storico.` };
}

/** Rilevazione pubblica (robots.txt, sitemap, pagina principale) di un concorrente attivo: ogni passo si salva così com'è, con data. */
export async function avviaRilevazione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = testo(form, "id", 60);
  const db = await createClient();
  const { data: c, error: e1 } = await db.from("seo_concorrenti").select("id, url_principale, stato").eq("id", id).maybeSingle();
  if (e1) return { ok: false, messaggio: erroreDb(e1) };
  if (!c || c.stato !== "attivo") return { ok: false, messaggio: "Concorrente inesistente o sospeso." };
  const urlScelto = testo(form, "url", 300) || (c.url_principale as string);
  const { data: dom } = await db.from("seo_concorrenti").select("domini").eq("id", id).maybeSingle();
  const domini = (dom?.domini as string[]) ?? [];
  if (!/^https:\/\//.test(urlScelto) || !domini.includes(dominioDa(urlScelto) ?? "")) return { ok: false, messaggio: "L'URL da rilevare deve essere https e appartenere ai domini del concorrente." };
  // AUT-1 BIS: la rilevazione pubblica segue le STESSE regole dell'esplorazione: richieste reali solo se autorizzate nella configurazione
  // «esplorazione» (attivo, scritto «ATTIVA» da una persona) e solo attraverso la rete sicura (https/443, domini del concorrente, nessun
  // IP privato, DNS fissato, redirect ricontrollati, dimensione e tipo limitati). Prima andava in rete con fetch semplice e senza blocco.
  const { valore: cfg } = await leggiConfigEsplorazione();
  const simulata = esplorazioneSimulataAmmessa(process.env);
  if (!simulata && !cfg.attivo) return { ok: false, messaggio: "Rilevazione ferma: le richieste reali ai siti dei concorrenti non sono autorizzate (configurazione «esplorazione»). Nessuna richiesta." };
  const scarica = simulata ? scaricatoreSimulato(new URL(urlScelto).origin) : scaricatoreSicuro(domini, AGENTE);
  const esito = await rileva(urlScelto, scarica, simulata ? async () => {} : undefined);
  for (const p of esito.passi) {
    const { error } = await db.rpc("seo_concorrente_rilevazione_registra", { p_id: id, p_url: p.url.slice(0, 400), p_tipo: p.tipo, p_esito: p.esito, p_dati: p.tipo === "robots" ? { ...p.dati, riepilogo: { ...esito.riepilogo, pagina: undefined, richieste: esito.richieste } } : p.dati });
    if (error) return { ok: false, messaggio: erroreDb(error) };
  }
  // il riepilogo (famiglie, sitemap lette/non lette, avvertenza) sta sulla riga di robots.txt, la prima di ogni rilevazione
  ricarica(id);
  const r = esito.riepilogo;
  return { ok: true, messaggio: `Rilevazione completata con ${esito.richieste} richieste: ${r.urlInSitemapLette} URL nelle ${r.sitemapLette} sitemap lette${r.sitemapNonLette ? ` (${r.sitemapNonLette} non lette per il limite)` : ""}; pagina principale ${r.pagina ? "letta" : "non letta"}. ${r.avvertenza}` };
}

/** Scoperta assistita: segnalazione manuale di un dominio candidato (con il motivo). Decide sempre una persona. */
export async function segnalaCandidato(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const d = dominioDa(testo(form, "dominio", 200));
  if (!d) return { ok: false, messaggio: "Dominio non valido." };
  if (generico(d)) return { ok: false, messaggio: "Dominio generico (portale, social, ente): non è un concorrente." };
  const nota = testo(form, "nota", 200);
  if (nota.length < 3) return { ok: false, messaggio: "Scrivi perché è un possibile concorrente." };
  const { error } = await (await createClient()).rpc("seo_concorrente_candidato_proponi", { p_dominio: d, p_fonte: "manuale", p_evidenza: { nota, il: new Date().toISOString().slice(0, 10) } });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  ricarica();
  return { ok: true, messaggio: `«${d}» proposto come candidato (se non è già nel registro).` };
}

export async function decidiCandidato(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const d = dominioDa(testo(form, "dominio", 200));
  const stato = String(form.get("stato") ?? "");
  if (!d || !["accettato", "scartato"].includes(stato)) return { ok: false, messaggio: "Richiesta non valida." };
  const db = await createClient();
  if (stato === "accettato") {
    const nome = testo(form, "nome", 80) || d;
    const { error: e } = await db.rpc("seo_concorrente_salva", { p_id: idDaNome(nome), p_revisione: null, p_nome: nome, p_domini: [d], p_url: `https://${d}/`, p_priorita: "P3", p_origine: "scoperta", p_ecosistema_verificato: false, p_note: "accettato dalla scoperta assistita" });
    if (e) return { ok: false, messaggio: erroreDb(e) };
  }
  const { error } = await db.rpc("seo_concorrente_candidato_decidi", { p_dominio: d, p_stato: stato, p_motivo: testo(form, "motivo", 300) });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  ricarica();
  return { ok: true, messaggio: stato === "accettato" ? `«${d}» aggiunto al registro (priorità P3, da rivedere).` : `«${d}» scartato.` };
}
