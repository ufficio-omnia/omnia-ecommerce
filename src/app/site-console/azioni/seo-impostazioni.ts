"use server";

// Interruttori amministrativi, budget per categoria e connettori GEO via API (FASE 09 TER). Solo persone amministratrici; nessuna
// chiamata esterna parte da qui. Lo spegnimento del CMS pubblico invalida SUBITO la cache del sito (updateTag).
import { revalidatePath, updateTag } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { CONNETTORI, CONFIG_CONNETTORE_PREDEFINITA, type ConfigConnettore, type ConfigGeoConnettori, type IdConnettore } from "@/lib/seo-console/geo-connettori";
import { leggiConfigurazione, MIGRAZIONE_ASSENTE } from "@/lib/seo-console/intelligence-db";
import { CATEGORIE_BUDGET, DESCRIZIONE_INTERRUTTORI, interruttoriDa, validaBudget, type ConfigBudget, type Interruttori } from "@/lib/seo-console/interruttori";
import { TAG_CMS } from "@/lib/seo/cms-pubblico";
import type { EsitoAzione } from "./seo-geo";

const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const PAG = "/seo-geo/impostazioni";
const erroreDb = (e: { code?: string; message?: string }) =>
  MIGRAZIONE_ASSENTE(e.code) ? "Non disponibile: la migrazione 0149 non è applicata." : e.code === "42501" ? "Serve un amministratore (persona)." : e.code === "PT409" ? "Configurazione modificata nel frattempo: ricarica la pagina." : e.code === "P0001" || e.code === "P0002" ? (e.message ?? "Operazione rifiutata.").replace(/^seo:\s*/, "") : "Operazione non riuscita.";
const revisione = (f: FormData) => {
  const r = String(f.get("revisione") ?? "");
  return /^\d+$/.test(r) ? Number(r) : null;
};
const numero = (v: FormDataEntryValue | null) => Number(String(v ?? "").replace(",", "."));

export async function salvaInterruttori(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const prima = interruttoriDa((await leggiConfigurazione<Partial<Interruttori>>("interruttori", {})).valore);
  const valore = interruttoriDa(Object.fromEntries((Object.keys(DESCRIZIONE_INTERRUTTORI) as (keyof Interruttori)[]).map((k) => [k, form.get(k) === "on"])));
  const spegneControlli = (Object.keys(valore) as (keyof Interruttori)[]).some((k) => prima[k] && !valore[k]);
  if (spegneControlli && String(form.get("conferma") ?? "").trim() !== "RIATTIVA") return { ok: false, messaggio: "Per togliere un blocco scrivi «RIATTIVA»." };
  const { error } = await (await createClient()).rpc("seo_configurazione_salva", { p_chiave: "interruttori", p_revisione: revisione(form), p_valore: valore });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  if (prima.disabilitaCmsPubblico !== valore.disabilitaCmsPubblico) updateTag(TAG_CMS);
  revalidatePath(PAG);
  const accesi = (Object.keys(valore) as (keyof Interruttori)[]).filter((k) => valore[k]).map((k) => DESCRIZIONE_INTERRUTTORI[k].etichetta.toLowerCase());
  return { ok: true, messaggio: `Interruttori salvati, effetto immediato: ${accesi.length ? accesi.join(", ") : "nessun blocco acceso"}.${prima.disabilitaCmsPubblico !== valore.disabilitaCmsPubblico ? " Cache del CMS pubblico invalidata." : ""}` };
}

export async function salvaBudget(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const margine = form.get("margine_autorizzato") === "on";
  // EDITORIAL FACTORY (0156): il margine comune copre gli sforamenti di categoria solo con un'autorizzazione scritta del titolare
  if (margine && String(form.get("conferma_margine") ?? "").trim() !== "MARGINE") return { ok: false, messaggio: "Per autorizzare l'uso del margine comune scrivi «MARGINE». Nulla è stato salvato." };
  const b: ConfigBudget = { totaleUsd: numero(form.get("totale")), categorie: Object.fromEntries(CATEGORIE_BUDGET.map((c) => [c, numero(form.get(c))])) as ConfigBudget["categorie"], margineAutorizzato: margine };
  const errore = validaBudget(b);
  if (errore) return { ok: false, messaggio: `Budget non valido: ${errore}.` };
  const { error } = await (await createClient()).rpc("seo_configurazione_salva", { p_chiave: "budget", p_revisione: revisione(form), p_valore: b });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath(PAG);
  return { ok: true, messaggio: `Budget mensile salvato: ${b.totaleUsd} USD; margine comune ${margine ? "AUTORIZZATO per gli sforamenti di categoria" : "non autorizzato"}. Il database lo applica a ogni job a pagamento (prenotazione atomica). Nessuna spesa è stata autorizzata: restano i blocchi del motore.` };
}

export async function salvaGeoConnettori(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const connettori: ConfigGeoConnettori["connettori"] = {};
  for (const id of Object.keys(CONNETTORI) as IdConnettore[]) {
    const modello = String(form.get(`${id}_modello`) ?? "").trim().slice(0, 80);
    const c: ConfigConnettore = {
      ...CONFIG_CONNETTORE_PREDEFINITA,
      attivo: form.get(`${id}_attivo`) === "on",
      modello: /^[a-z0-9.\-_]*$/i.test(modello) ? modello : "",
      ripetizioni: Math.max(1, Math.min(10, Math.floor(numero(form.get(`${id}_ripetizioni`)) || 3))),
      frequenzaGiorni: Math.max(1, Math.min(90, Math.floor(numero(form.get(`${id}_frequenza`)) || 14))),
      maxUscita: Math.max(200, Math.min(4000, Math.floor(numero(form.get(`${id}_uscita`)) || 1500))),
    };
    const pi = numero(form.get(`${id}_prezzo_in`));
    const po = numero(form.get(`${id}_prezzo_out`));
    if (pi > 0 && po > 0 && pi < 200 && po < 400) Object.assign(c, { prezzoIngresso: pi, prezzoUscita: po });
    connettori[id] = c;
  }
  const attivo = form.get("attivo") === "on";
  if (attivo && String(form.get("conferma") ?? "").trim() !== "ATTIVA") return { ok: false, messaggio: "Per autorizzare le osservazioni via API a pagamento scrivi «ATTIVA»." };
  const tettoMensileUsd = Math.max(0, Math.min(100, numero(form.get("tetto_mese")) || 0));
  const tettoPerOsservazioneUsd = Math.max(0, Math.min(5, numero(form.get("tetto_oss")) || 0));
  const { error } = await (await createClient()).rpc("seo_configurazione_salva", { p_chiave: "geo_api", p_revisione: revisione(form), p_valore: { attivo, tettoMensileUsd, tettoPerOsservazioneUsd, motori: (Object.keys(connettori) as IdConnettore[]).filter((k) => connettori[k]?.attivo).map((k) => CONNETTORI[k].motore), connettori } });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath(PAG);
  return { ok: true, messaggio: "Connettori GEO salvati. Nessuna osservazione parte da questa fase: la frequenza è solo memorizzata (nessun cron)." };
}
