// Inventario dei contenuti (FASE 08 BIS): Master Registry (pagine nel codice) + CMS (contenuti nuovi), con criticità. Solo server.
// Paginazione LATO SERVER su due fonti: il registro (poche decine di pagine nel codice) si filtra in memoria; il CMS si pagina nel
// database (archivio.elenca con intervallo): si legge solo la fetta che serve, mai l'archivio intero.
import { REGISTRO } from "@/lib/seo/registro";
import { lottoDi } from "@/lib/seo/lotti";
import type { ArchivioCms } from "./cms/archivio";
import { onlineSulSito, pubblicazioneSulSitoAttiva, TIPI_CMS as TIPI_CMS_CONSOLE, type ContenutoCms, type StatoCms, type TipoCms } from "./cms/tipi";
import { GIORNI_RICONTROLLO_FONTI } from "./indicatori";

export type VoceInventario = {
  id: string;
  url: string;
  title: string;
  tipo: string;
  keywordPrincipale: string;
  stato: string;
  origine: "registro" | "cms";
  hub: string | null;
  priorita: string;
  pubblicataIl: string | null;
  aggiornataIl: string;
  online: boolean;
  menu: boolean;
  piede: boolean;
  lotto: string | null;
  criticita: string[];
};

export type FiltroInventario = { tipo?: string; stato?: string; origine?: string; q?: string; pagina?: number; per?: number };

export function vociRegistro(oggi: Date): VoceInventario[] {
  const limite = oggi.getTime() - GIORNI_RICONTROLLO_FONTI * 86_400_000;
  return REGISTRO.map((s): VoceInventario => {
    const criticita: string[] = [];
    if (s.stato === "pubblicata" && s.fonti.some((f) => Date.parse(`${f.verificataIl}T00:00:00Z`) < limite)) criticita.push("fonti da ricontrollare");
    if (s.stato !== "pubblicata" && lottoDi(s.id) === "A2") criticita.push("in revisione per informazioni commerciali");
    if (s.description.length > 170) criticita.push("description lunga");
    if (s.title.length > 70) criticita.push("title lungo");
    return {
      id: s.id,
      url: s.url,
      title: s.title,
      tipo: s.tipo,
      keywordPrincipale: s.keywordPrincipale,
      stato: s.stato,
      origine: "registro",
      hub: s.genitore ?? null,
      priorita: s.priorita,
      pubblicataIl: s.pubblicataIl,
      aggiornataIl: s.aggiornataIl,
      online: s.stato === "pubblicata",
      menu: Boolean(s.navigazione?.menu),
      piede: Boolean(s.navigazione?.piede),
      lotto: lottoDi(s.id) ?? null,
      criticita,
    };
  });
}

export function voceCms(c: ContenutoCms & { titolo: string; keyword: string }): VoceInventario {
  const criticita: string[] = [];
  if (c.collaudo) criticita.push("dato di collaudo");
  if (REGISTRO.some((s) => s.url === c.url)) criticita.push("ERRORE BLOCCANTE: URL anche nel Master Registry");
  if (c.versionePubblicata !== null && c.archiviatoIl === null && !pubblicazioneSulSitoAttiva()) criticita.push("registrato come pubblicato, ma il CMS pubblico è spento: NON è sul sito");
  if (c.versionePubblicata !== null && c.versioneLavoro !== c.versionePubblicata && c.stato !== "archiviato") criticita.push(`online la v${c.versionePubblicata}, in lavorazione la v${c.versioneLavoro}`);
  return {
    id: c.id,
    url: c.url,
    title: c.titolo,
    tipo: c.tipo,
    keywordPrincipale: c.keyword,
    stato: c.stato,
    origine: "cms",
    hub: c.tipo === "pagina_registro" ? "registro (copia trasferita)" : TIPI_CMS_CONSOLE[c.tipo].hub,
    priorita: c.priorita,
    pubblicataIl: c.pubblicatoIl?.slice(0, 10) ?? null,
    aggiornataIl: c.aggiornatoIl.slice(0, 10),
    online: onlineSulSito(c),
    menu: false,
    piede: false,
    lotto: null,
    criticita,
  };
}

const TIPI_CMS = [...Object.keys(TIPI_CMS_CONSOLE), "pagina_registro"];
const STATI_CMS = ["pianificato", "bozza", "verifica", "in_approvazione", "approvato", "pubblicato", "da_aggiornare", "archiviato"];

/** Pagina dell'inventario: prima le voci del registro filtrate, poi quelle del CMS (lette dal database solo nell'intervallo necessario). */
export async function paginaInventario(arch: ArchivioCms | null, f: FiltroInventario, oggi: Date) {
  const per = Math.min(Math.max(f.per ?? 50, 1), 200);
  const q = f.q?.toLowerCase().trim();
  const registro =
    f.origine === "cms"
      ? []
      : vociRegistro(oggi).filter((x) => (!f.tipo || x.tipo === f.tipo) && (!f.stato || x.stato === f.stato) && (!q || x.url.includes(q) || x.title.toLowerCase().includes(q) || x.keywordPrincipale.toLowerCase().includes(q)));
  // il CMS ha i suoi tipi e stati: un filtro che non lo riguarda lo esclude senza interrogare il database
  const cmsAmmesso = arch && f.origine !== "registro" && (!f.tipo || TIPI_CMS.includes(f.tipo)) && (!f.stato || STATI_CMS.includes(f.stato));
  const filtroCms = { tipo: f.tipo as TipoCms | undefined, stato: f.stato as StatoCms | undefined, testo: q };
  const totaleCms = cmsAmmesso ? (await arch.elenca({ ...filtroCms, pagina: 1, perPagina: 1 })).totale : 0;
  const totale = registro.length + totaleCms;
  const pagine = Math.max(1, Math.ceil(totale / per));
  const pagina = Math.min(Math.max(1, f.pagina ?? 1), pagine);
  const inizio = (pagina - 1) * per;
  const daRegistro = registro.slice(inizio, inizio + per);
  let daCms: VoceInventario[] = [];
  const restanti = per - daRegistro.length;
  if (cmsAmmesso && restanti > 0 && totaleCms > 0) {
    // offset nel CMS = posizione oltre la fine del registro; due letture al massimo se la fetta sta a cavallo di due pagine del database
    const offset = Math.max(0, inizio - registro.length);
    const pa = Math.floor(offset / per) + 1;
    const a = await arch.elenca({ ...filtroCms, pagina: pa, perPagina: per });
    let righe = a.righe.slice(offset % per);
    if (righe.length < restanti && pa * per < totaleCms) righe = [...righe, ...(await arch.elenca({ ...filtroCms, pagina: pa + 1, perPagina: per })).righe];
    daCms = righe.slice(0, restanti).map(voceCms);
  }
  return { totale, totaleRegistro: registro.length, totaleCms, pagine, pagina, righe: [...daRegistro, ...daCms] };
}
