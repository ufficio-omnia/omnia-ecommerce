"use server";

// Azioni della Keyword Intelligence (FASE 08 BIS). OGNI azione verifica per prima cosa l'amministratore. Flusso completo dalla console,
// senza bisogno di Claude Code: caricamento → validazione e anteprima → attesa → approvazione («APPROVO») → rigenerazione controllata
// (versione CANDIDATA con il confronto) → attivazione esplicita («ATTIVA»; se sparirebbero voci strategiche serve anche «RIMUOVI
// STRATEGICHE») → rollback riattivando una versione superata. Idempotente e non distruttivo: nulla si cancella, ogni versione resta.
import { revalidatePath } from "next/cache";
import { richiediAdminAzione } from "@/lib/console/accesso";
import { anteprimaImportazione, LIMITE_BYTE, type Anteprima } from "@/lib/seo-console/keyword";
import { ErroreKeyword, nuovaFonte } from "@/lib/seo-console/keyword/archivio";
import { archivioKeyword } from "@/lib/seo-console/keyword/contesto";
import { confronta, ErroreRigenerazione, numeriConfronto, rigenera } from "@/lib/seo-console/keyword/rigenerazione";
import type { EsitoAzione } from "./seo-geo";

const NON_AUTORIZZATO: EsitoAzione = { ok: false, messaggio: "Non autorizzato." };
const ID_FONTE = /^(kp-\d{4}-\d{2}-\d{2}-\d{2}|[0-9a-f]{12})$/;
const ID_VERSIONE = /^\d{1,9}$/;
const ricarica = () => {
  revalidatePath("/seo-geo/keyword");
  revalidatePath("/seo-geo/keyword/importa");
};
const messaggio = (e: unknown): EsitoAzione => ({ ok: false, messaggio: e instanceof ErroreKeyword || e instanceof ErroreRigenerazione ? e.message : "Operazione non riuscita: archivio non disponibile." });

export type EsitoImportazione = EsitoAzione & { anteprima?: Anteprima };

export async function caricaEsportazione(_: EsitoImportazione | null, form: FormData): Promise<EsitoImportazione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  const file = form.get("file");
  if (!(file instanceof File)) return { ok: false, messaggio: "Nessun file." };
  if (file.size > LIMITE_BYTE) return { ok: false, messaggio: "File troppo grande." };
  const buf = Buffer.from(await file.arrayBuffer());
  try {
    const a = await archivioKeyword();
    const fonti = await a.fonti();
    const ant = anteprimaImportazione(file.name, buf, fonti.filter((f) => f.stato !== "scartata"));
    if (!ant.ok || ant.giaImportato) return { ok: false, messaggio: ant.giaImportato ? "File già importato: nessuna duplicazione." : "File non valido.", anteprima: ant };
    const f = nuovaFonte(file.name, buf, String(form.get("gruppo") ?? "").trim(), new Date().toISOString().slice(0, 10), fonti.map((x) => x.id));
    await a.carica(f, buf, admin.email);
    ricarica();
    return { ok: true, messaggio: `File in attesa di approvazione (${f.id}): il Master non è stato modificato.`, anteprima: ant };
  } catch (e) {
    return messaggio(e);
  }
}

export async function decidiImportazione(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  const decisione = form.get("decisione") === "approvata" ? "approvata" : "scartata";
  if (!ID_FONTE.test(id)) return { ok: false, messaggio: "Fonte non valida." };
  if (decisione === "approvata" && String(form.get("conferma") ?? "").trim() !== "APPROVO") return { ok: false, messaggio: "Per approvare scrivi «APPROVO»." };
  try {
    await (await archivioKeyword()).decidi(id, decisione, admin.email);
    ricarica();
    return { ok: true, messaggio: decisione === "approvata" ? "Fonte approvata. Ora puoi rigenerare il Master: la nuova versione resterà candidata finché non la attivi." : "File scartato (resta nello storico)." };
  } catch (e) {
    return messaggio(e);
  }
}

/** Rigenerazione: TUTTE le fonti approvate + lista strategica del motore → versione candidata con il confronto rispetto all'attiva. */
export async function rigeneraMaster(): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  try {
    const a = await archivioKeyword();
    const approvate = (await a.fonti()).filter((f) => f.stato === "approvata");
    const conFile = await Promise.all(approvate.map(async (f) => ({ fonte: f, contenuto: (await a.contenuto(f.id))! })));
    if (conFile.some((x) => !x.contenuto)) return { ok: false, messaggio: "Manca il file originale di una fonte approvata: rigenerazione rifiutata." };
    const r = rigenera(conFile);
    const attiva = await a.attiva();
    const c = confronta(attiva ? await a.master(attiva.id) : null, r);
    if (c.identico && attiva) return { ok: true, messaggio: `Nessuna differenza rispetto alla versione attiva (${r.conteggi.voci} voci): nessuna nuova versione creata.` };
    const id = await a.creaVersione(r, c, approvate.map((f) => f.id), admin.email);
    ricarica();
    const n = numeriConfronto(c);
    return { ok: true, messaggio: `Versione candidata ${id}: ${r.conteggi.voci} voci (${n.aggiunte} aggiunte, ${n.rimosse} rimosse, ${n.volumi} volumi, ${n.priorita} priorità cambiate${n.strategicheRimosse ? `, ATTENZIONE ${n.strategicheRimosse} strategiche rimosse` : ""}). Controlla il confronto e attivala.` };
  } catch (e) {
    return messaggio(e);
  }
}

export async function attivaVersioneMaster(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  if (!ID_VERSIONE.test(id)) return { ok: false, messaggio: "Versione non valida." };
  if (String(form.get("conferma") ?? "").trim() !== "ATTIVA") return { ok: false, messaggio: "Per attivare scrivi «ATTIVA»." };
  try {
    const a = await archivioKeyword();
    const v = (await a.versioni()).find((x) => x.id === id);
    if (!v) return { ok: false, messaggio: "Versione inesistente." };
    if (v.stato === "candidata" && (v.confronto?.strategicheRimosse.length ?? 0) > 0 && String(form.get("conferma_strategiche") ?? "").trim() !== "RIMUOVI STRATEGICHE")
      return { ok: false, messaggio: `La versione toglierebbe ${v.confronto!.strategicheRimosse.length} voci strategiche: per procedere scrivi anche «RIMUOVI STRATEGICHE».` };
    await a.attivaVersione(id, admin.email);
    ricarica();
    return { ok: true, messaggio: v.stato === "superata" ? `Rollback: attiva di nuovo la versione ${id}.` : `Versione ${id} attiva.` };
  } catch (e) {
    return messaggio(e);
  }
}

export async function scartaVersioneMaster(_: EsitoAzione | null, form: FormData): Promise<EsitoAzione> {
  const admin = await richiediAdminAzione();
  if (!admin) return NON_AUTORIZZATO;
  const id = String(form.get("id") ?? "");
  if (!ID_VERSIONE.test(id)) return { ok: false, messaggio: "Versione non valida." };
  try {
    await (await archivioKeyword()).scartaVersione(id, admin.email);
    ricarica();
    return { ok: true, messaggio: `Versione ${id} scartata: il Master attivo non cambia.` };
  } catch (e) {
    return messaggio(e);
  }
}
