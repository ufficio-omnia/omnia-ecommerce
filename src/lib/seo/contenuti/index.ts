// Contenuti delle pagine del Master Registry, uno per file (stesso id della scheda). Modulo puro.
import type { ContenutoPagina } from "../registro-tipi";
import { contenuto as offertaTecnica } from "./offerta-tecnica";
import { contenuto as softwareGareAppalto } from "./software-gare-appalto";
import { contenuto as analisiDocumentiGara } from "./analisi-documenti-gara";
import { contenuto as revisioneOffertaTecnica } from "./revisione-offerta-tecnica";
import { contenuto as pianoDiLavoroPulizie } from "./piano-di-lavoro-pulizie";
import { contenuto as aiSpecialistica } from "./ai-specialistica-vs-ai-generica";
import { contenuto as settori } from "./settori";
import { contenuto as settorePulizie } from "./settore-pulizie-sanificazione";
import { contenuto as settoreFacility } from "./settore-facility-management";
import { contenuto as settoreVigilanza } from "./settore-portierato-vigilanza";
import { contenuto as settoreFacchinaggio } from "./settore-facchinaggio";
import { contenuto as settoreAusiliariato } from "./settore-ausiliariato";
import { contenuto as chiSiamo } from "./chi-siamo";
import { contenuto as politicaEditoriale } from "./politica-editoriale";
import { contenuto as guide } from "./guide";
import { contenuto as guidaOffertaTecnica } from "./guida-offerta-tecnica";

export const CONTENUTI: Record<string, ContenutoPagina> = {
  "offerta-tecnica": offertaTecnica,
  "software-gare-appalto": softwareGareAppalto,
  "analisi-documenti-gara": analisiDocumentiGara,
  "revisione-offerta-tecnica": revisioneOffertaTecnica,
  "piano-di-lavoro-pulizie": pianoDiLavoroPulizie,
  "ai-specialistica-vs-ai-generica": aiSpecialistica,
  settori,
  "settore-pulizie-sanificazione": settorePulizie,
  "settore-facility-management": settoreFacility,
  "settore-portierato-vigilanza": settoreVigilanza,
  "settore-facchinaggio": settoreFacchinaggio,
  "settore-ausiliariato": settoreAusiliariato,
  "chi-siamo": chiSiamo,
  "politica-editoriale": politicaEditoriale,
  guide,
  "guida-offerta-tecnica": guidaOffertaTecnica,
};

export function contenuto(id: string): ContenutoPagina {
  const c = CONTENUTI[id];
  if (!c) throw new Error(`contenuto SEO mancante: ${id}`);
  return c;
}
