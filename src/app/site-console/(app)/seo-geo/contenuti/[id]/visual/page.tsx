import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { archivioCms } from "@/lib/seo-console/cms/contesto";
import { leggiVisual, type VisualDb } from "@/lib/seo-console/intelligence-db";
import { composizioneDaModello, MODELLI_LAYOUT, modelloPerTipo, type ModelloLayout } from "@/lib/seo-console/layout/composizione";
import type { Blocco } from "@/lib/seo/registro-tipi";
import type { ComposizionePagina, FiguraPubblica } from "@/lib/seo/ambito";
import { stimaImmagine } from "@/lib/seo-console/visual/immagini";
import { leggiConfigVisual } from "@/lib/seo-console/visual/server";
import { inserisciVisual, miglioraGraficaVisual, pianificaVisual, rigeneraVisual, salvaComposizione, statoVisual } from "../../../../../azioni/seo-visual";
import { miglioramentoPer } from "@/lib/seo-console/visual/miglioramenti-grafici";
import { ETICHETTA_RAPPRESENTAZIONE } from "@/lib/seo-console/visual/rappresentazioni";
import { Badge, Pannello } from "../../../../../_componenti/elementi";
import { TestataSeoGeo } from "../../../../../_componenti/seo-geo/comuni";
import FormAzione from "../../../../../_componenti/seo-geo/form-azione";

export const metadata: Metadata = { title: "SEO & GEO · Visual e impaginazione" };
export const maxDuration = 300;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TONO: Record<VisualDb["stato"], "ok" | "neutro" | "avviso"> = { approvato: "ok", bozza: "neutro", ritirato: "avviso" };
const titoloBlocco = (b: Blocco) => ("titolo" in b && typeof b.titolo === "string" && b.titolo) || ("testo" in b && typeof b.testo === "string" && b.testo.slice(0, 60)) || b.tipo;

// Visual Design ed Editorial Layout Architect (FASE 09 TER) per UN contenuto del CMS: elementi visivi in bozza con anteprima privata,
// approvazione, rigenerazione singola, inserimento nella versione di lavoro, editor della composizione con anteprima desktop e mobile.
export default async function PaginaVisual({ params }: { params: Promise<{ id: string }> }) {
  await richiediAdminPagina();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { archivio } = await archivioCms();
  const x = await archivio.leggi(id);
  if (!x) notFound();
  const { disponibile, elementi } = await leggiVisual(id);
  const { valore: cfgVisual } = await leggiConfigVisual();
  const gruppi = new Map<string, VisualDb[]>();
  for (const e of elementi) gruppi.set(e.gruppo, [...(gruppi.get(e.gruppo) ?? []), e]);
  const blocchi = x.lavoro.contenuto?.blocchi ?? [];
  const figure = x.lavoro.immagini ?? [];
  const modelloTipo = modelloPerTipo(x.contenuto.tipo);
  const comp: ComposizionePagina = x.lavoro.composizione ?? composizioneDaModello(modelloTipo, blocchi, figure);
  // 86-bis: miglioramento grafico preparato (tabelle, checklist, albero decisionale dal testo approvato), se esiste per questa pagina
  const miglioramento = miglioramentoPer(x.contenuto.url);
  const miglioramentoApplicabile = !!miglioramento && !x.lavoro.rappresentazioni?.length && x.contenuto.versioneLavoro === miglioramento.versioneBase;
  return (
    <>
      <TestataSeoGeo
        attiva="contenuti"
        titolo={`Visual e impaginazione · ${x.lavoro.h1}`}
        sottotitolo={`${x.contenuto.url} · versione di lavoro ${x.contenuto.versioneLavoro} · ${x.contenuto.stato}`}
        azioni={
          <Link className="cn-btn" href={`/seo-geo/contenuti/${id}`} prefetch={false}>
            ← Contenuto
          </Link>
        }
      />
      {!disponibile && (
        <div className="cn-seo-stato">
          <Badge tono="avviso">non disponibile</Badge>
          <p>Tabelle della FASE 09 TER assenti (proposta 0149 non applicata).</p>
        </div>
      )}
      {miglioramento && (
        <div style={{ marginBottom: 14 }}>
          <Pannello titolo="Miglioramento grafico preparato (nessuna spesa)">
            <div className="cn-pannello-corpo">
              <p className="cn-seo-fonte">
                Rappresentazioni: {miglioramento.rappresentazioni.map((r) => ETICHETTA_RAPPRESENTAZIONE[r]).join(", ")}. Ricavate SOLO dal testo già approvato della versione {miglioramento.versioneBase}: nessun fatto nuovo, nessuna chiamata AI. Crea una nuova versione di lavoro in bozza{miglioramento.schemi.length ? " e le figure SVG dello schema in bozza" : ""}; la pagina online non cambia finché non approvi e pubblichi.
              </p>
              {miglioramentoApplicabile ? (
                <FormAzione azione={miglioraGraficaVisual} etichetta="Applica il miglioramento grafico">
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="revisione" value={x.contenuto.revisione} />
                  <label>
                    Conferma: scrivi MIGLIORA
                    <input name="conferma" autoComplete="off" />
                  </label>
                </FormAzione>
              ) : (
                <p>
                  <Badge tono={x.lavoro.rappresentazioni?.length ? "ok" : "avviso"}>{x.lavoro.rappresentazioni?.length ? "già applicato" : `non applicabile: la versione di lavoro è la ${x.contenuto.versioneLavoro}, il miglioramento è scritto sulla ${miglioramento.versioneBase}`}</Badge>
                </p>
              )}
            </div>
          </Pannello>
        </div>
      )}
      <div className="cn-seo-griglia">
        <Pannello titolo="Piano visivo">
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">
              Diagrammi, schemi, checklist e tabelle sono disegnati dal codice con i dati della bozza (mai numeri non verificati in un&apos;immagine AI). Le immagini AI sono solo atmosfera, senza testo né numeri, con il logo ufficiale applicato dal codice. Tutto nasce in BOZZA e privato.
            </p>
            <FormAzione azione={pianificaVisual} etichetta="Prepara il piano e genera in bozza">
              <input type="hidden" name="id" value={id} />
              <label>
                <input type="checkbox" name="hero" defaultChecked={MODELLI_LAYOUT[modelloTipo].hero} /> Immagine di apertura (hero)
              </label>
            </FormAzione>
          </div>
        </Pannello>
        <Pannello titolo="Inserisci nella pagina">
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">Inserisce le ultime versioni APPROVATE di ogni elemento e la composizione del modello scelto in una nuova versione di lavoro (bozza). Poi servono approvazione e pubblicazione del workflow.</p>
            <FormAzione azione={inserisciVisual} etichetta="Inserisci nella versione di lavoro">
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="revisione" value={x.contenuto.revisione} />
              <label>
                Modello di impaginazione
                <select name="modello" defaultValue={(comp.modello as ModelloLayout) ?? modelloTipo}>
                  {(Object.keys(MODELLI_LAYOUT) as ModelloLayout[]).map((m) => (
                    <option key={m} value={m}>
                      {MODELLI_LAYOUT[m].etichetta}
                    </option>
                  ))}
                </select>
              </label>
            </FormAzione>
          </div>
        </Pannello>
      </div>
      <Pannello titolo={`Elementi visivi (${gruppi.size})`}>
        <div className="cn-pannello-corpo">
          {gruppi.size === 0 && <p>Nessun elemento.</p>}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 16 }}>
            {[...gruppi.values()].map((versioni) => {
              const v = versioni[0];
              return (
                <div key={v.gruppo} className="cn-seo-stato" style={{ display: "block" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- anteprima privata servita dalla console */}
                  <img src={`/seo-geo/visual/${v.id}?w=960`} alt={v.testo_alternativo} style={{ width: "100%", height: "auto", border: "1px solid var(--cn-bordo, #ddd)" }} />
                  {(v.seo_visual_file ?? []).some((f) => f.mime === "image/svg+xml" && f.larghezza === 640) && (
                    <details style={{ marginTop: 6 }}>
                      <summary>Variante mobile (schede verticali, come su smartphone)</summary>
                      {/* eslint-disable-next-line @next/next/no-img-element -- anteprima privata servita dalla console */}
                      <img src={`/seo-geo/visual/${v.id}?w=640`} alt={v.testo_alternativo} style={{ width: 340, maxWidth: "100%", height: "auto", border: "1px solid var(--cn-bordo, #ddd)" }} />
                    </details>
                  )}
                  <p>
                    <Badge tono={TONO[v.stato]}>{v.stato}</Badge> {v.generatore === "simulato" && <Badge tono="avviso">SIMULATA</Badge>} <b>{v.tipo}</b> · v{v.versione} · {v.rapporto} · {v.posizione ?? "—"}
                  </p>
                  <p className="cn-seo-fonte">
                    Alt: {v.testo_alternativo}
                    <br />
                    {v.provenienza} · diritti: {v.diritti} · costo {Number(v.costo_usd).toFixed(4)} USD{v.logo ? " · logo ufficiale" : ""}
                    <br />
                    Varianti: {(v.seo_visual_file ?? []).map((f) => `${f.larghezza}px ${f.mime.replace("image/", "")}`).join(", ")}
                  </p>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {v.stato !== "approvato" && (
                      <FormAzione azione={statoVisual} etichetta="Approva">
                        <input type="hidden" name="asset" value={v.id} />
                        <input type="hidden" name="id" value={id} />
                        <input type="hidden" name="stato" value="approvato" />
                      </FormAzione>
                    )}
                    {v.stato !== "ritirato" && (
                      <FormAzione azione={statoVisual} etichetta="Ritira" secondario>
                        <input type="hidden" name="asset" value={v.id} />
                        <input type="hidden" name="id" value={id} />
                        <input type="hidden" name="stato" value="ritirato" />
                      </FormAzione>
                    )}
                    <FormAzione azione={rigeneraVisual} etichetta="Rigenera solo questo" secondario>
                      <input type="hidden" name="asset" value={v.id} />
                      <input name="alt" placeholder="nuovo testo alternativo (facoltativo)" maxLength={300} />
                      {v.generatore !== "deterministico" && cfgVisual.fornitore === "openai" && (
                        <input name="conferma" autoComplete="off" placeholder={`RIGENERA (stima ${stimaImmagine(cfgVisual, "16:9", 400).toFixed(2)} USD)`} />
                      )}
                    </FormAzione>
                  </div>
                  {versioni.length > 1 && (
                    // EDITORIAL FACTORY (report 84 §6): le versioni precedenti si confrontano e si decidono qui. Nella pagina entra l'ultima
                    // versione APPROVATA del gruppo: per tornare a una versione precedente, approvala e ritira quelle più recenti.
                    <details style={{ marginTop: 8 }} open={versioni.slice(1).some((p) => p.stato !== "ritirato")}>
                      <summary>Versioni precedenti ({versioni.length - 1})</summary>
                      <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 8 }}>
                        {versioni.slice(1).map((p) => (
                          <li key={p.id} style={{ display: "grid", gridTemplateColumns: "96px 1fr", gap: 8, alignItems: "start" }}>
                            {/* eslint-disable-next-line @next/next/no-img-element -- anteprima privata servita dalla console */}
                            <img src={`/seo-geo/visual/${p.id}?w=480`} alt={p.testo_alternativo} width={96} style={{ width: 96, height: "auto", border: "1px solid var(--cn-bordo, #ddd)" }} />
                            <div>
                              <Badge tono={TONO[p.stato]}>{p.stato}</Badge> {p.generatore === "simulato" && <Badge tono="avviso">SIMULATA</Badge>} v{p.versione} · costo {Number(p.costo_usd).toFixed(4)} USD
                              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                                {p.stato !== "approvato" && (
                                  <FormAzione azione={statoVisual} etichetta="Approva" secondario>
                                    <input type="hidden" name="asset" value={p.id} />
                                    <input type="hidden" name="id" value={id} />
                                    <input type="hidden" name="stato" value="approvato" />
                                  </FormAzione>
                                )}
                                {p.stato !== "ritirato" && (
                                  <FormAzione azione={statoVisual} etichetta="Ritira" secondario>
                                    <input type="hidden" name="asset" value={p.id} />
                                    <input type="hidden" name="id" value={id} />
                                    <input type="hidden" name="stato" value="ritirato" />
                                  </FormAzione>
                                )}
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                      <p className="cn-seo-fonte">Nella pagina entra l&apos;ultima versione approvata del gruppo: per usare una versione precedente approvala e ritira quelle più recenti.</p>
                    </details>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </Pannello>
      <Pannello titolo="Composizione della pagina">
        <div className="cn-pannello-corpo">
          <p className="cn-seo-fonte">
            Solo componenti del sito: ordine dei blocchi, coppie affiancate (su desktop; impilate sotto 900 px), figura di apertura e posizione delle figure. Modello «{MODELLI_LAYOUT[comp.modello as ModelloLayout]?.etichetta ?? comp.modello}»: {MODELLI_LAYOUT[comp.modello as ModelloLayout]?.descrizione}.
          </p>
          <FormAzione azione={salvaComposizione} etichetta="Salva la composizione">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="revisione" value={x.contenuto.revisione} />
            <input type="hidden" name="modello" value={comp.modello} />
            <label>
              Ordine dei blocchi (numeri da 1 a {blocchi.length}, separati da virgole)
              <input name="ordine" defaultValue={comp.ordine.map((i) => i + 1).join(", ")} />
            </label>
            <label>
              Coppie affiancate (es. 3+4, 6+7)
              <input name="colonne" defaultValue={comp.colonne.map(([a, b]) => `${a + 1}+${b + 1}`).join(", ")} />
            </label>
            {figure.length > 0 && (
              <label>
                Figura di apertura
                <select name="hero" defaultValue={comp.hero ?? ""}>
                  <option value="">nessuna</option>
                  {figure
                    .filter((f) => f.tipo === "hero")
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.testoAlternativo.slice(0, 60)}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {figure
              .filter((f) => f.id !== comp.hero)
              .map((f) => (
                <label key={f.id}>
                  «{f.testoAlternativo.slice(0, 50)}» dopo il blocco n.
                  <input name={`dopo_${f.id}`} type="number" min={1} max={blocchi.length} defaultValue={(comp.figure.find((g) => g.id === f.id)?.dopo ?? 1) + 1} />
                </label>
              ))}
          </FormAzione>
          <ol className="cn-seo-elenco">
            {blocchi.map((b, i) => (
              <li key={i}>
                <b>{b.tipo}</b> · {titoloBlocco(b)}
              </li>
            ))}
          </ol>
        </div>
      </Pannello>
      <Pannello titolo="Anteprima della struttura: desktop e mobile">
        <div className="cn-pannello-corpo" style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "flex-start" }}>
          <Anteprima larghezza={880} etichetta="Desktop (880 px)" blocchi={blocchi} comp={comp} figure={figure} />
          <Anteprima larghezza={375} etichetta="Mobile (375 px)" blocchi={blocchi} comp={comp} figure={figure} />
        </div>
      </Pannello>
    </>
  );
}

/** Anteprima STRUTTURALE (stesse regole di CorpoComposto del sito): figure dalla rotta privata, blocchi come segnaposto con il titolo. */
function Anteprima({ larghezza, etichetta, blocchi, comp, figure }: { larghezza: number; etichetta: string; blocchi: Blocco[]; comp: ComposizionePagina; figure: FiguraPubblica[] }) {
  const mobile = larghezza < 900;
  const scala = Math.min(1, 440 / larghezza);
  const coppie = new Map(comp.colonne.map(([a, b]) => [a, b] as const));
  const secondi = new Set(coppie.values());
  const f = new Map(figure.map((x) => [x.id, x]));
  const img = (x: FiguraPubblica) => (
    // eslint-disable-next-line @next/next/no-img-element -- anteprima privata
    <img key={x.id} src={`/seo-geo/visual/${x.id}?w=${mobile ? 480 : 960}`} alt={x.testoAlternativo} style={{ width: "100%", height: "auto", display: "block", margin: "8px 0" }} />
  );
  const scatola = (b: Blocco, i: number) => (
    <div key={i} style={{ border: "1px dashed #9aa", padding: 8, margin: "6px 0", fontSize: 13, flex: 1 }}>
      {i + 1}. <b>{b.tipo}</b> · {titoloBlocco(b)}
    </div>
  );
  return (
    <div>
      <p className="cn-seo-fonte">{etichetta}</p>
      <div style={{ width: larghezza * scala, overflow: "hidden", border: "1px solid #ccc", background: "#fff", color: "#111" }}>
        <div style={{ width: larghezza, zoom: scala, padding: 16 }}>
          {comp.hero && f.get(comp.hero) && img(f.get(comp.hero)!)}
          {comp.ordine.map((i) => {
            if (secondi.has(i) || !blocchi[i]) return null;
            const b2 = coppie.get(i);
            const dopo = comp.figure.filter((g) => g.dopo === i || (b2 !== undefined && g.dopo === b2)).map((g) => f.get(g.id)).filter((x): x is FiguraPubblica => !!x);
            return (
              <div key={i}>
                {b2 !== undefined && !mobile ? (
                  <div style={{ display: "flex", gap: 12 }}>
                    {scatola(blocchi[i], i)}
                    {scatola(blocchi[b2], b2)}
                  </div>
                ) : (
                  <>
                    {scatola(blocchi[i], i)}
                    {b2 !== undefined && scatola(blocchi[b2], b2)}
                  </>
                )}
                {dopo.map(img)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
