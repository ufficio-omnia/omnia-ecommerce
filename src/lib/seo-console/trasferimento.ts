// Trasferimento controllato di una pagina del Master Registry al CMS (FASE 09 M1, punto 5.1). Modulo puro (nessun database).
//
// - UNA pagina alla volta, su decisione di una persona amministratrice: niente migrazione massiva.
// - La copia è FEDELE: la prima versione nel CMS è esattamente il contenuto del registro (testi, blocchi, fonti, collegamenti, CTA).
//   L'impronta del registro e un'istantanea (date originali, responsabilità, genitore, versione) restano nel trasferimento.
// - Si trasferiscono solo le pagine editoriali: strumenti e HUB restano nel codice. Una pagina con blocchi che l'editor non gestisce
//   (schermate, piani, sicurezza, strumenti…) NON è trasferibile: i motivi sono elencati, nulla viene adattato in silenzio.
// - La visibilità resta quella del registro: trasferire una pagina non la pubblica (una pagina «in revisione» resta non pubblicata).
import { createHash } from "node:crypto";
import { contenuto } from "@/lib/seo/contenuti";
import { REGISTRO } from "@/lib/seo/registro";
import type { SchedaPagina } from "@/lib/seo/registro-tipi";
import { controllaContenuto, controllaFonti } from "./cms/sanitizza";
import { impronta, serializzaCanonica, type DatiVersione } from "./cms/tipi";
import { bloccanti, confrontiDalRegistro, controlli } from "./cms/workflow";

export type Istantanea = {
  idRegistro: string;
  pubblicataIl: string | null;
  aggiornataIl: string;
  genitore: string | null;
  responsabilita: string;
  versione: number;
  stato: string;
  revisioni: number;
};

/** motivi: impediscono il trasferimento; daCorreggere: regole del CMS (più severe del registro) da sistemare nel CMS PRIMA di pubblicare. */
export type CopiaRegistro = { scheda: SchedaPagina; dati: DatiVersione; improntaDati: string; istantanea: Istantanea; improntaRegistro: string; motivi: string[]; daCorreggere: string[] };

/** Motivi per cui una pagina del registro NON si trasferisce (vuoto = trasferibile). */
export function motiviNonTrasferibile(s: SchedaPagina, d: DatiVersione): string[] {
  if (s.tipo === "strumento") return ["strumento gratuito: componente interattivo del codice, resta nel registro"];
  if (s.tipo === "hub") return ["indice di sezione: generato dal registro e dal CMS, resta nel codice"];
  const idRegistro = new Set(REGISTRO.map((x) => x.id));
  const blocchi = controllaContenuto(d.contenuto, idRegistro).map((p) => `${p.percorso}: ${p.messaggio}`);
  const fonti = controllaFonti(d.fonti).map((p) => `${p.percorso}: ${p.messaggio}`);
  return [...new Set([...blocchi, ...fonti])];
}

/** Copia fedele di una pagina del registro nel formato delle versioni del CMS. */
export function copiaDalRegistro(id: string): CopiaRegistro | null {
  const s = REGISTRO.find((x) => x.id === id);
  if (!s) return null;
  const c = contenuto(id);
  const dati: DatiVersione = {
    title: s.title,
    description: s.description,
    h1: s.h1,
    etichetta: s.etichetta,
    riassunto: s.riassunto ?? "",
    keywordPrincipale: s.keywordPrincipale,
    keywordSecondarie: [...s.keywordSecondarie],
    intento: s.intento,
    cluster: s.cluster,
    ...(s.categoria ? { categoria: s.categoria } : {}),
    collegamenti: [...s.collegamenti],
    fonti: s.fonti.map((f) => ({ ...f })),
    indicizzabile: s.indicizzabile,
    cta: [...s.cta],
    contenuto: structuredClone(c),
  };
  const istantanea: Istantanea = {
    idRegistro: s.id,
    pubblicataIl: s.pubblicataIl,
    aggiornataIl: s.aggiornataIl,
    genitore: s.genitore ?? null,
    responsabilita: s.responsabilita,
    versione: s.versione,
    stato: s.stato,
    revisioni: s.revisioni?.length ?? 0,
  };
  return {
    scheda: s,
    dati,
    improntaDati: impronta(dati),
    istantanea,
    improntaRegistro: createHash("sha256").update(serializzaCanonica({ scheda: s, contenuto: c })).digest("hex"),
    motivi: motiviNonTrasferibile(s, dati),
    daCorreggere: s.tipo === "strumento" || s.tipo === "hub" ? [] : bloccanti(controlli(s.id, "pagina_registro", s.url, dati, confrontiDalRegistro())).map((a) => `${a.percorso}: ${a.messaggio}`),
  };
}

/** Censimento: tutte le pagine del registro con l'esito di trasferibilità (per la pagina della console e il report). */
export function censimentoTrasferibili(): { id: string; url: string; tipo: string; stato: string; trasferibile: boolean; motivi: string[]; daCorreggere: string[] }[] {
  return REGISTRO.map((s) => {
    const c = copiaDalRegistro(s.id)!;
    return { id: s.id, url: s.url, tipo: s.tipo, stato: s.stato, trasferibile: c.motivi.length === 0, motivi: c.motivi, daCorreggere: c.motivi.length ? [] : c.daCorreggere };
  });
}

export type Differenza = { campo: string; registro: string; cms: string; uguale: boolean };

/** Anteprima comparativa registro ↔ versione del CMS: campo per campo, e blocco per blocco (tipo e impronta). */
export function confrontaCopia(registro: DatiVersione, cms: DatiVersione): Differenza[] {
  const testo = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v ?? ""));
  const campi: (keyof DatiVersione)[] = ["title", "description", "h1", "etichetta", "riassunto", "keywordPrincipale", "keywordSecondarie", "intento", "cluster", "categoria", "collegamenti", "fonti", "indicizzabile", "cta"];
  const out: Differenza[] = campi.map((k) => ({ campo: k, registro: testo(registro[k]), cms: testo(cms[k]), uguale: serializzaCanonica(registro[k] ?? null) === serializzaCanonica(cms[k] ?? null) }));
  out.push({ campo: "occhiello", registro: registro.contenuto.occhiello, cms: cms.contenuto.occhiello, uguale: registro.contenuto.occhiello === cms.contenuto.occhiello });
  out.push({ campo: "sottotitolo", registro: registro.contenuto.sottotitolo, cms: cms.contenuto.sottotitolo, uguale: registro.contenuto.sottotitolo === cms.contenuto.sottotitolo });
  const n = Math.max(registro.contenuto.blocchi.length, cms.contenuto.blocchi.length);
  for (let i = 0; i < n; i++) {
    const a = registro.contenuto.blocchi[i];
    const b = cms.contenuto.blocchi[i];
    const desc = (x: typeof a) => (x ? `${x.tipo}${"titolo" in x && x.titolo ? ` · ${x.titolo}` : ""}` : "(assente)");
    out.push({ campo: `blocco ${i + 1}`, registro: desc(a), cms: desc(b), uguale: serializzaCanonica(a ?? null) === serializzaCanonica(b ?? null) });
  }
  return out;
}
