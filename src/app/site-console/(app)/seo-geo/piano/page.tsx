import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { riconciliazione } from "@/lib/seo-console/piano";
import { caricaPiano } from "@/lib/seo-console/piano-server";
import { aggiungiVocePiano } from "../../../azioni/seo-piano";
import { calcolaIndicatori } from "@/lib/seo-console/indicatori";
import { indiceSicuro } from "@/lib/seo/cms-pubblico";
import { Pannello } from "../../../_componenti/elementi";
import FormAzione from "../../../_componenti/seo-geo/form-azione";
import PianoOperativo, { type Vista } from "../../../_componenti/seo-geo/piano-operativo";
import { intero, TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · Piano editoriale" };

const VISTE = [
  { id: "tabella", etichetta: "Tabella" },
  { id: "calendario", etichetta: "Calendario" },
  { id: "kanban", etichetta: "Kanban" },
  { id: "cluster", etichetta: "Per cluster" },
  { id: "priorita", etichetta: "Per priorità" },
  { id: "stato", etichetta: "Per stato" },
] as const;

// Piano editoriale: piano dei contenuti del motore + stato reale (registro) + date previste (CMS). Nessuna pubblicazione automatica,
// nessun processo schedulato: i promemoria sono elenchi calcolati all'apertura.
export default async function PaginaPiano({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await richiediAdminPagina();
  const p = await searchParams;
  const vista = VISTE.find((v) => v.id === p.vista)?.id ?? "tabella";
  const { voci, cmsDisponibile, pianoDisponibile } = await caricaPiano();
  // 86-bis: contenuti del CMS pubblicati dalla stessa fonte della sitemap pubblica
  const { pubblicati } = await indiceSicuro();
  const r = riconciliazione(pubblicati);
  const ind = calcolaIndicatori(new Date(), undefined, pubblicati);
  return (
    <>
      <TestataSeoGeo
        attiva="piano"
        titolo="Piano editoriale"
        sottotitolo="Roadmap verso circa 318 pagine: obiettivi approvati invariati, avanzamento misurato sulle fonti reali."
        azioni={
          <Link className="cn-btn" href="/seo-geo/piano/opportunita" prefetch={false}>
            Opportunità di crescita
          </Link>
        }
      />
      <div className="cn-seo-griglia" style={{ marginTop: 0 }}>
        <Pannello titolo="Tappe">
          <div className="cn-pannello-corpo">
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>Tappa</th>
                  <th className="num">Obiettivo</th>
                  <th className="num">Conteggio del piano</th>
                  <th>Avanzamento</th>
                </tr>
              </thead>
              <tbody>
                {r.tappe.map((t) => (
                  <tr key={t.tappa}>
                    <td>
                      {t.tappa}
                      {t.nota ? ` · ${t.nota}` : ""}
                    </td>
                    <td className="num">≈ {t.obiettivo}</td>
                    <td className="num">{t.conteggioPiano}</td>
                    <td style={{ minWidth: 140 }}>
                      <div className="cn-seo-barra" aria-label={`${Math.min(100, Math.round((r.urlSitemap / t.obiettivo) * 100))}%`}>
                        <span style={{ width: `${Math.min(100, (r.urlSitemap / t.obiettivo) * 100)}%` }} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Pannello>
        <Pannello titolo="Riconciliazione dei numeri">
          <div className="cn-pannello-corpo">
            <ul className="cn-seo-elenco">
              <li>Schede del Master Registry: {r.schedeRegistro} (pubblicate {r.pubblicateRegistro}).</li>
              <li>
                URL in sitemap: {r.urlSitemap} = {r.urlSitemap - r.urlSitemapFissi - r.urlSitemapCategorie - r.urlSitemapCms - r.urlSitemapHubDinamici} pagine del registro indicizzabili + {r.urlSitemapFissi} pagine fisse del sito + {r.urlSitemapCms} contenuti del CMS + {r.urlSitemapCategorie} sotto-HUB per categoria + {r.urlSitemapHubDinamici} HUB dinamici (stessa funzione della sitemap pubblica).
              </li>
              <li>Pagine del piano: {r.pagineDelPiano} singole, più le famiglie delle tappe 2–4 (glossario, Magazine, archivio…).</li>
              <li>Il conteggio del piano include anche 17 pagine pubbliche fuori dal registro (accesso, documenti legali…), non tutte in sitemap.</li>
            </ul>
          </div>
        </Pannello>
        <Pannello titolo={`Promemoria: fonti da ricontrollare (${ind.fontiDaRicontrollare.length})`}>
          <div className="cn-pannello-corpo">
            {ind.fontiDaRicontrollare.length === 0 ? (
              <p className="cn-vuoto">Nessuna fonte oltre i 180 giorni dalla verifica.</p>
            ) : (
              <ul className="cn-seo-elenco">
                {ind.fontiDaRicontrollare.slice(0, 20).map((f) => (
                  <li key={f.url + f.fonte}>
                    {f.url}: {f.fonte} ({f.verificataIl})
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Pannello>
      </div>

      {pianoDisponibile && (
        <div style={{ marginTop: 14 }}>
          <Pannello titolo="Aggiungi una voce al piano">
            <div className="cn-pannello-corpo">
              <FormAzione azione={aggiungiVocePiano} etichetta="Aggiungi al piano">
                <input name="url" placeholder="/guide/nuova-guida" maxLength={200} required />
                <input name="tipo" placeholder="tipologia (es. guida)" maxLength={40} />
                <input name="cluster" placeholder="cluster" maxLength={80} />
                <input name="keyword" placeholder="keyword principale" maxLength={200} />
                <select name="priorita" defaultValue="P2" aria-label="Priorità">
                  <option>P1</option>
                  <option>P2</option>
                  <option>P3</option>
                </select>
                <input type="date" name="data" aria-label="Data prevista" />
                <textarea name="motivazione" placeholder="motivazione (perché questo contenuto)" maxLength={2000} rows={2} />
              </FormAzione>
            </div>
          </Pannello>
        </div>
      )}

      <div style={{ marginTop: 14 }}>
        <Pannello
          titolo={`Contenuti del piano · ${intero(voci.length)}`}
          azioni={
            <nav className="cn-filtri" aria-label="Vista">
              {VISTE.map((v) => (
                <Link key={v.id} href={`/seo-geo/piano?vista=${v.id}`} prefetch={false} style={v.id === vista ? { borderColor: "var(--cn-accento)", color: "var(--cn-testo)" } : undefined}>
                  {v.etichetta}
                </Link>
              ))}
            </nav>
          }
        >
          <div className="cn-pannello-corpo">
            {!pianoDisponibile && <p className="cn-seo-problemi">Pianificazione non ancora disponibile (migrazione della FASE 09 non applicata): il piano si consulta ma non si modifica.</p>}
            {!cmsDisponibile && <p className="cn-seo-problemi">Archivio del CMS non disponibile: gli stati dei contenuti non sono aggiornati.</p>}
            <PianoOperativo voci={voci} vista={vista as Vista} modificabile={pianoDisponibile} />
          </div>
        </Pannello>
      </div>
    </>
  );
}
