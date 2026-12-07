"use server";

// Specialist Research Agent (FASE 09 TER). Modalità A «contenuto» (su richiesta, per un contenuto) e B «notizie» (proposte di temi per il
// Magazine, SOLO su clic: nessun monitoraggio programmato). Regole:
// - ricerca e lettura web limitate alle fonti ufficiali configurate (allowed_domains lato modello, fonteAmmessa lato codice);
// - spesa: configurazione «ricerca» attiva («ATTIVA»), tetto per ricerca, chiave dedicata e tetti del motore; il database ricontrolla
//   tetti mensili e categoria «ricerca» in seo_job_crea; costo effettivo registrato;
// - «Una fonte citata non costituisce da sola una verifica»: ogni fatto viene VERIFICATO dal codice rileggendo la fonte (citazione
//   ritrovata, numeri, norme e date presenti nella citazione). Solo i fatti verificati possono essere approvati da una persona, e solo
//   quelli approvati entrano negli agenti.
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { createClient } from "@/lib/supabase/server";
import { trovaCannibalizzazione, type PaginaConfronto } from "@/lib/seo-console/cannibalizzazione";
import { raccogliIngresso } from "@/lib/seo-console/crescita-server";
import { arricchisciOpportunita } from "@/lib/seo-console/elaborazione/contesto";
import { PREZZI } from "@/lib/seo-console/motore/fornitori";
import type { ModalitaRicerca } from "@/lib/seo-console/ricerca/agente";
import { configRicercaDa, fonteAmmessa } from "@/lib/seo-console/ricerca/fonti";
import { erroreRicercaDb as erroreDb, eseguiRicerca, leggiConfigRicerca, verificaFattiRicerca } from "@/lib/seo-console/ricerca/server";
import type { Opportunita } from "@/lib/seo-console/crescita";
import type { EsitoAzione } from "./seo-geo";
import { motivoVincolo, violaVincoliStrategici } from "@/lib/seo-console/vincoli-strategici";

const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const PAG = "/seo-geo/ricerca";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function salvaConfigRicerca(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const attivo = form.get("attivo") === "on";
  if (attivo && String(form.get("conferma") ?? "").trim() !== "ATTIVA") return { ok: false, messaggio: "Per autorizzare ricerche a pagamento e letture reali delle fonti scrivi «ATTIVA»." };
  const modello = String(form.get("modello") ?? "");
  if (!PREZZI[modello]) return { ok: false, messaggio: "Modello non previsto." };
  // fonti: una per riga «dominio | nome | priorità 1-3 | ambito»
  const fonti = String(form.get("fonti") ?? "")
    .split(/\r?\n/)
    .map((r) => r.split("|").map((x) => x.trim()))
    .filter((p) => p[0])
    .map(([dominio, nome, priorita, ambito]) => ({ dominio: dominio.replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, ""), nome: nome || dominio, priorita: Number(priorita) as 1 | 2 | 3, ambito: ambito ?? "" }));
  const valore = configRicercaDa({ attivo, fonti, modello, maxRicerche: Number(form.get("maxRicerche")), maxLetture: Number(form.get("maxLetture")), maxTokenPagina: Number(form.get("maxTokenPagina")), tettoPerRicercaUsd: Number(String(form.get("tetto") ?? "0").replace(",", ".")) });
  if (!valore.fonti.length) return { ok: false, messaggio: "Serve almeno una fonte ufficiale valida." };
  const rev = String(form.get("revisione") ?? "");
  const { error } = await (await createClient()).rpc("seo_configurazione_salva", { p_chiave: "ricerca", p_revisione: /^\d+$/.test(rev) ? Number(rev) : null, p_valore: valore });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath(PAG);
  return { ok: true, messaggio: `Configurazione salvata: ${valore.fonti.length} fonti, fino a ${valore.maxRicerche} ricerche e ${valore.maxLetture} letture per ricerca, tetto ${valore.tettoPerRicercaUsd} USD. Ricerche reali ${attivo ? "AUTORIZZATE" : "non autorizzate"}.` };
}

/**
 * Ricerca su richiesta. AUT-6A BIS: si può avviare DENTRO un'opportunità approvata (campo «opportunita»): la ricerca resta collegata e i
 * suoi fatti, una volta approvati, arrivano da soli all'elaborazione di quella opportunità (nessuna copia a mano).
 */
export async function avviaRicerca(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const modalita: ModalitaRicerca = form.get("modalita") === "notizie" ? "notizie" : "contenuto";
  const domanda = String(form.get("domanda") ?? "").trim().slice(0, 600);
  if (domanda.length < 8) return { ok: false, messaggio: "Scrivi la domanda o il tema (almeno 8 caratteri)." };
  const opportunita = UUID.test(String(form.get("opportunita") ?? "")) ? String(form.get("opportunita")) : null;
  const db = await createClient();
  const esito = await eseguiRicerca(db, modalita, domanda, { opportunita });
  if (!esito.ok) return { ok: false, messaggio: esito.messaggio };
  if (opportunita) {
    const l = await db.rpc("seo_ricerca_collega", { p_ricerca: esito.ricerca, p_opportunita: opportunita });
    if (l.error) return { ok: false, messaggio: `Ricerca registrata ma non collegata all'opportunità: ${erroreDb(l.error)}.` };
  }
  revalidatePath(PAG);
  return { ok: true, messaggio: `Ricerca ${esito.simulata ? "SIMULATA" : "completata"}${opportunita ? " e collegata all'opportunità" : ""}: ${esito.fatti} fatti da verificare, ${esito.proposte} proposte, ${esito.scarti.length} scarti (${esito.scarti.slice(0, 2).join("; ") || "nessuno"}). ${esito.ricercheWeb} ricerche, ${esito.lettureWeb} letture, costo ${esito.costoUsd.toFixed(4)} USD. Ora avvia la verifica.` };
}

/** Verifica DETERMINISTICA di tutti i fatti «da verificare» di una ricerca: rilettura sicura della fonte e confronto. */
export async function verificaRicerca(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("ricerca") ?? "");
  if (!UUID.test(id)) return { ok: false, messaggio: "Ricerca non valida." };
  const v = await verificaFattiRicerca(await createClient(), id);
  if (!v.ok) return { ok: false, messaggio: v.messaggio };
  revalidatePath(PAG);
  return { ok: true, messaggio: `Verifica completata (${v.pagine} pagine lette${v.simulata ? ", SIMULATE" : ""}): ${Object.entries(v.conteggi).map(([k, n]) => `${n} ${k.replace(/_/g, " ")}`).join(", ") || "nessun fatto da verificare"}. Solo i verificati possono essere approvati.` };
}

export async function rivediFatto(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = Number(form.get("fatto"));
  const esito = String(form.get("esito") ?? "");
  if (!Number.isInteger(id) || !["approvato", "respinto"].includes(esito)) return { ok: false, messaggio: "Richiesta non valida." };
  const { error } = await (await createClient()).rpc("seo_ricerca_fatto_rivedi", { p_fatto: id, p_esito: esito });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath(PAG);
  revalidatePath("/seo-geo/elaborazioni", "layout");
  return { ok: true, messaggio: esito === "approvato" ? "Fatto approvato: ora gli agenti possono usarlo." : "Fatto respinto." };
}

/** Modalità B: una proposta di tema diventa un'opportunità «magazine» del Growth Engine (decide poi una persona). Mai pubblicazione. */
export async function proponiTemaMagazine(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  if (!(await richiediAdminAzione())) return NON_AUTORIZZATO;
  const id = String(form.get("ricerca") ?? "");
  const i = Number(form.get("indice"));
  if (!UUID.test(id) || !Number.isInteger(i) || i < 0 || i > 40) return { ok: false, messaggio: "Richiesta non valida." };
  const db = await createClient();
  const { data: r } = await db.from("seo_ricerche").select("id, modalita, proposte, simulata, creata_il").eq("id", id).maybeSingle();
  const p = (r?.proposte as { tema: string; perche: string; fonti: string[] }[] | undefined)?.[i];
  if (!r || r.modalita !== "notizie" || !p) return { ok: false, messaggio: "Proposta inesistente." };
  const { valore: cfg } = await leggiConfigRicerca();
  const fonti = p.fonti.filter((u) => fonteAmmessa(u, cfg.fonti));
  if (!fonti.length) return { ok: false, messaggio: "La proposta non ha fonti ufficiali ammesse: non entra nel Growth Engine." };
  const vincolo = violaVincoliStrategici({ titolo: p.tema, testi: [p.perche] });
  if (vincolo) return { ok: false, messaggio: `La proposta non entra nel Growth Engine: ${motivoVincolo(vincolo)}.` };
  const { ingresso, keywordMaster } = await raccogliIngresso();
  const confronto: PaginaConfronto[] = [...ingresso.pagine.map((x) => ({ url: x.url, titolo: x.titolo, fonte: (x.magazine ? "magazine" : "registro") as PaginaConfronto["fonte"] })), ...(ingresso.vociPiano ?? []).map((v) => ({ url: v.url, titolo: v.keyword ?? v.url, keyword: v.keyword, fonte: "piano" as const }))];
  const doppio = trovaCannibalizzazione({ titolo: p.tema }, confronto);
  const data = String(r.creata_il).slice(0, 10);
  const riga = {
    chiave: `ai:ricerca:${id}:${i}`,
    origine: "magazine",
    tipo: doppio && doppio.fonte !== "piano" ? "aggiornamento" : "magazine",
    titolo: `${r.simulata ? "[SIMULATA] " : ""}${p.tema}`.slice(0, 200),
    urlProposto: doppio && doppio.fonte !== "piano" ? doppio.url : null,
    keyword: null,
    evidenze: [...fonti.slice(0, 4).map((u) => ({ fonte: "Ricerca specialistica (fonte ufficiale)", testo: `${p.perche.slice(0, 200)} (${u})`, data })), ...(doppio ? [{ fonte: "Cannibalizzazione semantica", testo: `sovrapposizione ${doppio.punteggio.toFixed(2)} con ${doppio.url}: ${doppio.motivi.join(", ")}`, data }] : [])],
    priorita: "P3",
    livello: "ai",
    motivazione: `Tema proposto dalla ricerca (modalità notizie). Autore «A cura di OMNIA AI»; serve approvazione umana prima di ogni bozza.${doppio && doppio.fonte === "piano" ? ` Attenzione: simile a una voce del piano (${doppio.url}).` : ""}`,
  };
  const [ricca] = arricchisciOpportunita([riga as Opportunita], { rilevazione: `ricerca:${id}`, master: keywordMaster });
  const { data: n, error } = await db.rpc("seo_opportunita_registra", { p_righe: [ricca] });
  if (error) return { ok: false, messaggio: erroreDb(error) };
  revalidatePath("/seo-geo/piano/opportunita");
  return { ok: true, messaggio: Number(n) ? `Tema registrato nel Growth Engine come ${riga.tipo === "aggiornamento" ? `aggiornamento di ${riga.urlProposto}` : "proposta per il Magazine"}.` : "Tema già presente nel Growth Engine." };
}
