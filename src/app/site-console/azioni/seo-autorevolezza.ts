"use server";

// Autorevolezza esterna (FASE 09 M2). Solo fonti dichiarate: esportazione del rapporto «Link» di Search Console, Bing Webmaster Tools,
// osservazione manuale con URL. Nessun acquisto di link, nessuna metrica proprietaria dei fornitori, nessun fornitore a pagamento attivo.
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { leggiEsportazioneLink, STATI_AUTOREVOLEZZA, TIPI_AUTOREVOLEZZA, type RigaAutorevolezza, type StatoAutorevolezza, type TipoAutorevolezza } from "@/lib/seo-console/autorevolezza";
import { dominioDa } from "@/lib/seo-console/concorrenti/modello";
import { MIGRAZIONE_ASSENTE } from "@/lib/seo-console/intelligence-db";
import type { EsitoAzione } from "./seo-geo";

const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const PAG = "/seo-geo/concorrenti/autorevolezza";
const erroreDb = (e: { code?: string; message?: string }) =>
  e.code === "PT409" ? "Modificato nel frattempo: ricarica la pagina." : MIGRAZIONE_ASSENTE(e.code) ? "Sezione non disponibile: la migrazione della FASE 09 non è applicata." : e.code === "42501" ? "Serve un amministratore (persona)." : e.code === "P0001" || e.code === "P0002" ? (e.message ?? "Operazione rifiutata.").replace(/^seo:\s*/, "") : "Operazione non riuscita.";
const data = (v: FormDataEntryValue | null) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && v <= new Date().toISOString().slice(0, 10) ? v : null);
const soggettoValido = (s: string) => dominioDa(s) === s;

export async function importaLinkGsc(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const file = form.get("file");
  if (!(file instanceof File) || !file.size || file.size > 2_000_000 || !/\.csv$/i.test(file.name)) return { ok: false, messaggio: "Carica il file CSV esportato dal rapporto «Link» di Search Console (al massimo 2 MB)." };
  const il = data(form.get("data"));
  if (!il) return { ok: false, messaggio: "Indica la data dell'esportazione (non futura)." };
  const { righe, avvisi } = leggiEsportazioneLink(await file.text(), "omnia-ai.it", il);
  if (!righe.length) return { ok: false, messaggio: `Nessuna riga importata: ${avvisi[0] ?? "file non riconosciuto"}.` };
  const { data: n, error } = await (await createClient()).rpc("seo_autorevolezza_salva", { p_righe: righe.slice(0, 2000) });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath(PAG);
  return { ok: true, messaggio: `${n} osservazioni nuove da Search Console (${righe.length} lette; le già presenti non si duplicano)${avvisi.length ? `. Avvisi: ${avvisi.slice(0, 3).join("; ")}` : ""}.` };
}

export async function aggiungiOsservazione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const tipo = String(form.get("tipo") ?? "") as TipoAutorevolezza;
  const stato = String(form.get("stato") ?? "osservato") as StatoAutorevolezza;
  const soggetto = String(form.get("soggetto") ?? "omnia-ai.it");
  const url = String(form.get("url") ?? "").trim().slice(0, 600);
  const dom = dominioDa(url || String(form.get("dominio") ?? ""));
  const il = data(form.get("data"));
  const fonte = String(form.get("fonte") ?? "manuale");
  if (!(tipo in TIPI_AUTOREVOLEZZA) || !(stato in STATI_AUTOREVOLEZZA) || !soggettoValido(soggetto) || !["manuale", "bing", "gsc_esportazione"].includes(fonte)) return { ok: false, messaggio: "Richiesta non valida." };
  if (!dom || !il) return { ok: false, messaggio: "Indica un dominio o un URL valido e la data dell'osservazione." };
  if (url && !/^https?:\/\/\S+$/.test(url)) return { ok: false, messaggio: "URL non valido." };
  if (stato === "osservato" && !url) return { ok: false, messaggio: "Un'osservazione «osservata» richiede l'URL dove si vede il link o la menzione." };
  const riga: RigaAutorevolezza = { soggetto, tipo, dominioSorgente: dom, urlSorgente: url || null, urlDestinazione: null, fonte, stato, note: String(form.get("note") ?? "").trim().slice(0, 500) || null, rilevatoIl: il };
  const { data: n, error } = await (await createClient()).rpc("seo_autorevolezza_salva", { p_righe: [riga] });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath(PAG);
  return { ok: n > 0, messaggio: n > 0 ? "Osservazione registrata." : "Osservazione già presente." };
}

export async function cambiaStatoAutorevolezza(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = Number(form.get("id"));
  const rev = Number(form.get("revisione"));
  const stato = String(form.get("stato") ?? "") as StatoAutorevolezza;
  if (!Number.isInteger(id) || !Number.isInteger(rev) || !(stato in STATI_AUTOREVOLEZZA)) return { ok: false, messaggio: "Richiesta non valida." };
  const { error } = await (await createClient()).rpc("seo_autorevolezza_stato", { p_id: id, p_revisione: rev, p_stato: stato, p_note: String(form.get("note") ?? "").slice(0, 500) });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath(PAG);
  return { ok: true, messaggio: `Stato aggiornato: ${STATI_AUTOREVOLEZZA[stato]}.` };
}
