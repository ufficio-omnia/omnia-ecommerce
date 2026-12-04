// Operazioni su un'opportunità del Growth Engine (FASE 09 BIS), condivise dall'elenco e dalla scheda di dettaglio.
import Link from "next/link";
import { archivioCms } from "@/lib/seo-console/cms/contesto";
import type { OpportunitaDb } from "@/lib/seo-console/intelligence-db";
import { REGISTRO } from "@/lib/seo/registro";
import { decidiOpportunita } from "../../azioni/seo-crescita";
import { elaboraPaginaCompleta } from "../../azioni/seo-elaborazione";
import FormAzione from "./form-azione";

const BASE = "/seo-geo/piano/opportunita";
const NUOVA_PAGINA = new Set(["nuovo_contenuto", "magazine", "commerciale"]);

export type Collegamenti = { anteprima: Map<string, string>; esistenti: Set<string>; domani: string; traUnMese: string };

/** Collegamenti operativi di un'opportunità: anteprima (registro o CMS), motore precompilato, pagina esistente da migliorare. */
export async function collegamentiOperativi(): Promise<Collegamenti> {
  const anteprima = new Map<string, string>(REGISTRO.map((s) => [s.url, `/anteprima-seo/${s.id}`]));
  try {
    for (const c of await (await archivioCms()).archivio.confronti()) anteprima.set(c.url, `/seo-geo/contenuti/${c.id}`);
  } catch {
    // archivio non disponibile: solo le pagine del registro hanno l'anteprima
  }
  const giorno = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  return { anteprima, esistenti: new Set(anteprima.keys()), domani: giorno(1), traUnMese: giorno(30) };
}

/** Le otto operazioni: Analizza, Pianifica, Genera nuovo contenuto, Migliora pagina esistente, Anteprima, Scarta, Rinvia, Rivaluta. */
export function AzioniOpportunita({ r, coll }: { r: OpportunitaDb; coll: Collegamenti }) {
  const daDecidere = r.stato === "nuova" || r.stato === "da_rivalutare";
  const nuova = r.url_proposto && NUOVA_PAGINA.has(r.tipo) && !coll.esistenti.has(r.url_proposto);
  const esistente = r.url_proposto && coll.esistenti.has(r.url_proposto) ? r.url_proposto : null;
  const { domani, traUnMese } = coll;
  // AUT-6A BIS (lacuna 8): generare, migliorare ed elaborare SOLO da un'opportunità approvata («pianificata»); server e database ricontrollano
  const approvata = r.stato === "pianificata";
  return (
    <div className="cn-seo-azioni">
      <Link className="cn-btn" href={`${BASE}/${r.id}`} prefetch={false}>
        Analizza
      </Link>
      {approvata && (nuova || esistente) && (
        <form action={elaboraPaginaCompleta}>
          <input type="hidden" name="opportunita" value={r.id} />
          <button type="submit" className="cn-btn primario" title="Contesto, ricerca, verifica delle fonti, redazione, SEO, GEO, Visual, impaginazione, bozza nel CMS e anteprima in un solo processo con checkpoint">
            ELABORA PAGINA COMPLETA
          </button>
        </form>
      )}
      {approvata && nuova && (
        <Link className="cn-btn" href={`/seo-geo/motore?opportunita=${r.id}`} prefetch={false}>
          Genera nuovo contenuto
        </Link>
      )}
      {!approvata && (nuova || esistente) && (
        <span className="cn-seo-fonte" title="Le operazioni di generazione richiedono una decisione umana">Genera ed elabora: dopo «Pianifica»</span>
      )}
      {approvata && esistente && (
        <Link className="cn-btn" href={`/seo-geo/motore?migliora=${encodeURIComponent(esistente)}&opportunita=${r.id}`} prefetch={false}>
          Migliora la pagina esistente
        </Link>
      )}
      {esistente && coll.anteprima.get(esistente) && (
        <Link className="cn-btn" href={coll.anteprima.get(esistente)!} prefetch={false} target="_blank">
          Anteprima
        </Link>
      )}
      {daDecidere && (
        <>
          <FormAzione azione={decidiOpportunita} etichetta={nuova ? "Pianifica (entra nel piano)" : "Pianifica"}>
            <input type="hidden" name="id" value={r.id} />
            <input type="hidden" name="stato" value="pianificata" />
          </FormAzione>
          <FormAzione azione={decidiOpportunita} etichetta="Rinvia" secondario>
            <input type="hidden" name="id" value={r.id} />
            <input type="hidden" name="stato" value="rinviata" />
            <label>
              Fino al
              <input type="date" name="al" required min={domani} defaultValue={traUnMese} />
            </label>
            <label>
              Motivo
              <input name="motivo" maxLength={300} />
            </label>
          </FormAzione>
          <FormAzione azione={decidiOpportunita} etichetta="Scarta" secondario>
            <input type="hidden" name="id" value={r.id} />
            <input type="hidden" name="stato" value="scartata" />
            <label>
              Motivo (obbligatorio)
              <input name="motivo" required minLength={3} maxLength={300} />
            </label>
          </FormAzione>
        </>
      )}
      {!daDecidere && (
        <FormAzione azione={decidiOpportunita} etichetta="Rivaluta" secondario>
          <input type="hidden" name="id" value={r.id} />
          <input type="hidden" name="stato" value="rivaluta" />
          <label>
            Motivo (obbligatorio)
            <input name="motivo" required minLength={3} maxLength={300} />
          </label>
        </FormAzione>
      )}
    </div>
  );
}

