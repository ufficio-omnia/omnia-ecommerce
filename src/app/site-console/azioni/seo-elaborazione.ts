"use server";

// «ELABORA PAGINA COMPLETA» (FASE 09 RELEASE, AUT-6A BIS). Solo una persona amministratrice prepara, corregge il contesto, autorizza la
// spesa, avvia, riprende e annulla; il database ricontrolla ogni regola (seo_elaborazione_*). I passi avanzano uno per richiesta
// (avanzaElaborazione), così ogni richiesta resta breve, il gettone impedisce doppi avvii e la ripresa riparte dal checkpoint.
// Nessuna approvazione di fatti, immagini o versioni e nessuna pubblicazione automatica.
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import type { Attore } from "@/lib/seo-console/cms/tipi";
import { MODELLI_LAYOUT, type ModelloLayout } from "@/lib/seo-console/layout/composizione";
import { INTENTI_AMMESSI, MAX_COLLEGATE, uniscicollegate, type ContestoElaborazione, type OppContesto } from "@/lib/seo-console/elaborazione/contesto";
import { avanzaUnPasso, costruisciContesto, erroreElaborazioneDb as erroreDb, improntaContesto, leggiElaborazione, stimeDi, type EsitoAvanzamento } from "@/lib/seo-console/elaborazione/server";
import type { IntentoRicerca } from "@/lib/seo/registro-tipi";
import type { EsitoAzione } from "./seo-geo";

const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const URL_SITO = /^\/[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)*$/;
const PAG = "/seo-geo/elaborazioni";
const attoreDa = (a: { userId: string; email: string }): Attore => ({ tipo: "amministratore", id: a.userId, email: a.email });
const intero = (v: FormDataEntryValue | null) => (typeof v === "string" && /^\d{1,9}$/.test(v) ? Number(v) : null);
const aggiorna = (id?: string) => {
  revalidatePath(PAG);
  if (id) revalidatePath(`${PAG}/${id}`);
};

/**
 * Pulsante «ELABORA PAGINA COMPLETA» (opportunità approvata, voce del piano o pagina esistente). Prepara l'elaborazione SENZA spesa e
 * porta alla sua pagina, dove si vedono contesto, piano dei 13 passi e stima. Doppio clic: la stessa elaborazione.
 */
export async function elaboraPaginaCompleta(form: FormData): Promise<void> {
  if (!(await richiediAdminAzione())) redirect(`${PAG}?errore=${encodeURIComponent("Non autorizzato.")}`);
  const opportunita = UUID.test(String(form.get("opportunita") ?? "")) ? String(form.get("opportunita")) : null;
  const voce = URL_SITO.test(String(form.get("voce") ?? "")) ? String(form.get("voce")) : null;
  const migliora = URL_SITO.test(String(form.get("migliora") ?? "")) ? String(form.get("migliora")) : null;
  const urlPersona = URL_SITO.test(String(form.get("url") ?? "")) ? String(form.get("url")) : undefined;
  const db = await createClient();
  const esito = await preparaInterna(db, { opportunita, voce, migliora }, urlPersona ? { url: urlPersona } : undefined);
  if (!esito.ok) redirect(`${PAG}?errore=${encodeURIComponent(esito.messaggio)}`);
  aggiorna(esito.id);
  redirect(`${PAG}/${esito.id}`);
}

async function preparaInterna(db: Awaited<ReturnType<typeof createClient>>, s: { opportunita: string | null; voce: string | null; migliora: string | null }, persona?: Partial<ContestoElaborazione> & { url?: string }): Promise<{ ok: true; id: string } | { ok: false; messaggio: string }> {
  if (!s.opportunita && !s.voce && !s.migliora) return { ok: false, messaggio: "Indica un'opportunità approvata, una voce del piano o una pagina da migliorare." };
  const c = await costruisciContesto(db, s, persona);
  if (!c.ok) return { ok: false, messaggio: `Elaborazione non preparata: ${c.errori.join("; ")}.` };
  const { contesto, origine, stima } = c.p;
  const { data, error } = await db.rpc("seo_elaborazione_prepara", {
    p_origine: origine,
    p_url: contesto.url,
    p_tipo: contesto.tipo,
    p_opportunita: contesto.ids.opportunita,
    p_voce: contesto.ids.voce,
    p_contenuto: contesto.ids.contenuto,
    p_concorrente: contesto.ids.concorrente,
    p_rilevazione: contesto.ids.rilevazione,
    p_contesto: contesto,
    p_impronta: improntaContesto(contesto),
    p_ricerca: contesto.ricercaNecessaria,
    p_stima: stima,
  });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  return { ok: true, id: String(data) };
}

/** Correzione del contesto prima dell'avvio (valori proposti automaticamente, modificabili). Nuova impronta e nuova stima. */
export async function salvaContestoElaborazione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const revisione = intero(form.get("revisione"));
  if (!UUID.test(id) || revisione === null) return { ok: false, messaggio: "Richiesta non valida." };
  const db = await createClient();
  const el = await leggiElaborazione(db, id);
  if (!el) return { ok: false, messaggio: "Elaborazione inesistente." };
  if (el.stato !== "pronta") return { ok: false, messaggio: "Il contesto si corregge solo prima dell'avvio." };
  const testo = (k: string, max: number) => String(form.get(k) ?? "").trim().slice(0, max);
  const intento = INTENTI_AMMESSI.find((i) => i === form.get("intento")) as IntentoRicerca | undefined;
  const modello = (Object.keys(MODELLI_LAYOUT) as ModelloLayout[]).find((m) => m === form.get("modelloLayout"));
  const prov = { ...el.contesto.provenienza };
  const nuovo: ContestoElaborazione = { ...el.contesto };
  const imposta = <K extends keyof ContestoElaborazione>(k: K, v: ContestoElaborazione[K]) => {
    if (JSON.stringify(v) !== JSON.stringify(nuovo[k])) {
      nuovo[k] = v;
      prov[k as string] = "persona";
    }
  };
  imposta("titolo", testo("titolo", 200) || nuovo.titolo);
  imposta("argomento", testo("argomento", 160) || nuovo.argomento);
  imposta("keywordPrincipale", testo("keywordPrincipale", 120) || nuovo.keywordPrincipale);
  imposta("keywordSecondarie", testo("keywordSecondarie", 1500).split(/[,;\n]/).map((k) => k.trim().slice(0, 120)).filter(Boolean).slice(0, 10));
  if (intento) imposta("intento", intento);
  imposta("cluster", testo("cluster", 80) || "vari");
  imposta("pubblico", testo("pubblico", 200) || nuovo.pubblico);
  imposta("ricercaNecessaria", form.get("ricercaNecessaria") === "on");
  imposta("domandaRicerca", testo("domandaRicerca", 500) || nuovo.domandaRicerca);
  imposta("visual", { immaginiAi: form.get("immaginiAi") === "on", modelloLayout: modello ?? nuovo.visual.modelloLayout });
  nuovo.provenienza = prov;
  // AUT-2 BIS: opportunità collegate (stesso tema) in UNA pagina: evidenze e angoli nel contesto, nessuna modifica alle opportunità
  const idCollegate = [...new Set(form.getAll("collegate").map(String).filter((x) => UUID.test(x)))].slice(0, MAX_COLLEGATE + 1);
  if (idCollegate.length || nuovo.ids.collegate?.length) {
    const { data: righe } = idCollegate.length ? await db.from("seo_opportunita").select("*").in("id", idCollegate) : { data: [] };
    const u = uniscicollegate(nuovo, (righe ?? []) as OppContesto[]);
    if (u.errori.length) return { ok: false, messaggio: `Opportunità collegate non valide: ${u.errori.join("; ")}.` };
    Object.assign(nuovo, u.contesto);
    prov.evidenze = "persona";
  }
  if (nuovo.argomento.length < 8 || nuovo.keywordPrincipale.length < 3) return { ok: false, messaggio: "Argomento (almeno 8 caratteri) e keyword principale sono obbligatori." };
  const st = await stimeDi(nuovo);
  const { error } = await db.rpc("seo_elaborazione_contesto", { p_id: id, p_revisione: revisione, p_contesto: nuovo, p_impronta: improntaContesto(nuovo), p_ricerca: nuovo.ricercaNecessaria, p_stima: st.totale });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  aggiorna(id);
  return { ok: true, messaggio: `Contesto salvato. Nuova stima: ${st.totale.toFixed(4)} USD.` };
}

/** Avvio: la persona vede la stima totale e autorizza un importo (≥ stima). Con spesa reale serve la frase «AUTORIZZO». */
export async function avviaElaborazione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const revisione = intero(form.get("revisione"));
  const importo = Number(String(form.get("autorizzato") ?? "0").replace(",", "."));
  if (!UUID.test(id) || revisione === null || !Number.isFinite(importo)) return { ok: false, messaggio: "Richiesta non valida." };
  const db = await createClient();
  const el = await leggiElaborazione(db, id);
  if (!el) return { ok: false, messaggio: "Elaborazione inesistente." };
  // la stima si ricalcola ADESSO (configurazioni e listino possono essere cambiati dopo la preparazione)
  const st = await stimeDi(el.contesto);
  if (st.totale > el.stima_usd + 1e-6) return { ok: false, messaggio: `La stima è salita a ${st.totale.toFixed(4)} USD dopo la preparazione: salva di nuovo il contesto per aggiornarla.` };
  if (importo > 0 && String(form.get("conferma") ?? "").trim() !== "AUTORIZZO") return { ok: false, messaggio: "Per autorizzare una spesa reale scrivi «AUTORIZZO». Nessuna chiamata è partita." };
  const { error } = await db.rpc("seo_elaborazione_avvia", { p_id: id, p_revisione: revisione, p_autorizzato: importo });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  aggiorna(id);
  return { ok: true, messaggio: `Elaborazione avviata con ${importo.toFixed(4)} USD autorizzati (stima ${el.stima_usd.toFixed(4)} USD). I passi procedono uno alla volta.` };
}

/** Nuova autorizzazione di spesa (es. dopo «spesa autorizzata insufficiente»). */
export async function autorizzaSpesaElaborazione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const revisione = intero(form.get("revisione"));
  const importo = Number(String(form.get("autorizzato") ?? "").replace(",", "."));
  if (!UUID.test(id) || revisione === null || !Number.isFinite(importo)) return { ok: false, messaggio: "Richiesta non valida." };
  if (String(form.get("conferma") ?? "").trim() !== "AUTORIZZO") return { ok: false, messaggio: "Per cambiare l'importo autorizzato scrivi «AUTORIZZO»." };
  const { error } = await (await createClient()).rpc("seo_elaborazione_autorizza", { p_id: id, p_revisione: revisione, p_autorizzato: importo });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  aggiorna(id);
  return { ok: true, messaggio: `Importo autorizzato: ${importo.toFixed(4)} USD.` };
}

/** UN passo. Il client lo richiama finché l'elaborazione resta «in corso» (sospensioni, errori e blocchi lo fermano). */
export async function avanzaElaborazione(id: string): Promise<EsitoAvanzamento> {
  const admin = await richiediAdminAzione();
  if (!admin) return { ok: false, messaggio: "Non autorizzato.", stato: null, passo: null, continua: false };
  if (!UUID.test(id)) return { ok: false, messaggio: "Richiesta non valida.", stato: null, passo: null, continua: false };
  const r = await avanzaUnPasso(await createClient(), id, attoreDa(admin));
  aggiorna(id);
  return r;
}

/** Ripresa dal checkpoint dopo una sospensione (fonti o visual) o un errore. */
export async function riprendiElaborazione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const revisione = intero(form.get("revisione"));
  if (!UUID.test(id) || revisione === null) return { ok: false, messaggio: "Richiesta non valida." };
  const { error } = await (await createClient()).rpc("seo_elaborazione_riprendi", { p_id: id, p_revisione: revisione });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  aggiorna(id);
  return { ok: true, messaggio: "Elaborazione ripresa dal checkpoint: i passi già conclusi non si ripetono." };
}

export async function annullaElaborazione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return { ok: false, messaggio: "Richiesta non valida." };
  const { error } = await (await createClient()).rpc("seo_elaborazione_annulla", { p_id: id, p_motivo: String(form.get("motivo") ?? "").slice(0, 300) });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  aggiorna(id);
  return { ok: true, messaggio: "Elaborazione annullata: i passi nuovi non partono, costi e storico restano. La bozza già creata nel CMS resta in bozza." };
}
