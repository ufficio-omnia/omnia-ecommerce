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
import { contenuto as guidaEsempio } from "./guida-esempio-offerta-tecnica";
import { contenuto as guidaUfficioGare } from "./guida-ufficio-gare";
import { contenuto as guidaOepv } from "./guida-oepv";
import { contenuto as guidaDisciplinare } from "./guida-disciplinare";
import { contenuto as guidaCapitolato } from "./guida-capitolato";
import { contenuto as guidaClausolaSociale } from "./guida-clausola-sociale";
import { contenuto as guidaCriteri } from "./guida-criteri-valutazione";
import { contenuto as guidaCam } from "./guida-cam-pulizie";
import { contenuto as guidaRiparametrazione } from "./guida-riparametrazione";
import { strumenti, strumentoCpv, glossario } from "./strumenti-e-glossario";
import { GLOSSARIO } from "./glossario-voci";
import { calcoloIncidenza, calcoloIva, calcoloPunteggioGara, calcoloRibasso, calcoloRiparametrazione, calcoloScadenze, conversioneOreMinuti } from "./strumenti-calcolatori";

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
  "guida-esempio-offerta-tecnica": guidaEsempio,
  "guida-ufficio-gare": guidaUfficioGare,
  "guida-oepv": guidaOepv,
  "guida-disciplinare": guidaDisciplinare,
  "guida-capitolato": guidaCapitolato,
  "guida-clausola-sociale": guidaClausolaSociale,
  "guida-criteri-valutazione": guidaCriteri,
  "guida-cam-pulizie": guidaCam,
  "guida-riparametrazione": guidaRiparametrazione,
  strumenti,
  "strumento-codici-cpv": strumentoCpv,
  "strumento-calcolo-ribasso": calcoloRibasso,
  "strumento-calcolo-punteggio-gara": calcoloPunteggioGara,
  "strumento-calcolo-scadenze": calcoloScadenze,
  "strumento-calcolo-riparametrazione": calcoloRiparametrazione,
  "strumento-calcolo-iva": calcoloIva,
  "strumento-conversione-ore-minuti": conversioneOreMinuti,
  "strumento-calcolo-incidenza-percentuale": calcoloIncidenza,
  glossario,
  ...GLOSSARIO,
};

export function contenuto(id: string): ContenutoPagina {
  const c = CONTENUTI[id];
  if (!c) throw new Error(`contenuto SEO mancante: ${id}`);
  return c;
}
