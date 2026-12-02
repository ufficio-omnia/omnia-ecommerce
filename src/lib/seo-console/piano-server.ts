// Caricamento del piano operativo nel server della console (FASE 09 M1): contenuti del CMS + pianificazione salvata + piano del codice.
// Usato SOLO dentro pagine e azioni che hanno già superato richiediAdmin*: la pagina e le azioni vedono lo STESSO piano.
import { archivioCms, archivioDisponibile } from "./cms/contesto";
import { vociPiano, type RigaPianoCms, type VocePiano } from "./piano";
import { leggiPianoDb } from "./piano-archivio";

export async function caricaPiano(): Promise<{ voci: VocePiano[]; cmsDisponibile: boolean; pianoDisponibile: boolean }> {
  const { archivio } = await archivioCms();
  const cms: RigaPianoCms[] = [];
  const cmsDisponibile = !(await archivioDisponibile(archivio));
  if (cmsDisponibile) {
    // a pagine da 200, al massimo 2.000 contenuti (oltre si lavora per stato nell'inventario)
    for (let pagina = 1; pagina <= 10; pagina++) {
      const r = await archivio.elenca({ pagina, perPagina: 200 });
      cms.push(...r.righe);
      if (cms.length >= r.totale) break;
    }
  }
  const db = await leggiPianoDb();
  return { voci: vociPiano(cms, db.righe), cmsDisponibile, pianoDisponibile: db.disponibile };
}
