// Inventario dei contenuti (FASE 08): Master Registry (pagine nel codice) + CMS (contenuti nuovi), con le criticità calcolate. Solo server.
import { REGISTRO } from "@/lib/seo/registro";
import { lottoDi } from "@/lib/seo/lotti";
import type { ContenutoCms } from "./cms/tipi";
import { controlliPubblicazione } from "./cms/workflow";
import { GIORNI_RICONTROLLO_FONTI } from "./indicatori";

export type VoceInventario = {
  id: string;
  url: string;
  title: string;
  tipo: string;
  cluster: string;
  keywordPrincipale: string;
  intento: string;
  stato: string;
  origine: "registro" | "cms";
  hub: string | null;
  priorita: string;
  pubblicataIl: string | null;
  aggiornataIl: string;
  fonti: number;
  menu: boolean;
  piede: boolean;
  lotto: string | null;
  criticita: string[];
};

export function inventario(cms: ContenutoCms[], oggi: Date): VoceInventario[] {
  const limite = oggi.getTime() - GIORNI_RICONTROLLO_FONTI * 86_400_000;
  const dalRegistro = REGISTRO.map((s): VoceInventario => {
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
      cluster: s.cluster,
      keywordPrincipale: s.keywordPrincipale,
      intento: s.intento,
      stato: s.stato,
      origine: "registro",
      hub: s.genitore ?? null,
      priorita: s.priorita,
      pubblicataIl: s.pubblicataIl,
      aggiornataIl: s.aggiornataIl,
      fonti: s.fonti.length,
      menu: Boolean(s.navigazione?.menu),
      piede: Boolean(s.navigazione?.piede),
      lotto: lottoDi(s.id) ?? null,
      criticita,
    };
  });
  const dalCms = cms.map((c): VoceInventario => ({
    id: c.id,
    url: c.url,
    title: c.title,
    tipo: c.tipo,
    cluster: c.cluster,
    keywordPrincipale: c.keywordPrincipale,
    intento: c.intento,
    stato: c.stato,
    origine: "cms",
    hub: c.genitore ?? null,
    priorita: c.priorita,
    pubblicataIl: c.pubblicatoIl ?? null,
    aggiornataIl: c.aggiornatoIl.slice(0, 10),
    fonti: c.fonti.length,
    menu: Boolean(c.navigazione?.menu),
    piede: Boolean(c.navigazione?.piede),
    lotto: null,
    criticita: [...(c.collaudo ? ["dato di collaudo locale"] : []), ...controlliPubblicazione(c, cms).slice(0, 3).map((p) => `${p.percorso}: ${p.messaggio}`)],
  }));
  return [...dalRegistro, ...dalCms];
}

export function filtraInventario(v: VoceInventario[], f: { tipo?: string; stato?: string; origine?: string; q?: string; pagina?: number; per?: number }) {
  const q = f.q?.toLowerCase();
  const righe = v.filter((x) => (!f.tipo || x.tipo === f.tipo) && (!f.stato || x.stato === f.stato) && (!f.origine || x.origine === f.origine) && (!q || x.url.includes(q) || x.title.toLowerCase().includes(q) || x.keywordPrincipale.toLowerCase().includes(q)));
  const per = f.per ?? 50;
  const pagine = Math.max(1, Math.ceil(righe.length / per));
  const pagina = Math.min(Math.max(1, f.pagina ?? 1), pagine);
  return { totale: righe.length, pagine, pagina, righe: righe.slice((pagina - 1) * per, pagina * per) };
}
