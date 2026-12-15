import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { leggiCandidati, leggiConcorrenti } from "@/lib/seo-console/intelligence-db";
import { cambiaStatoConcorrente, decidiCandidato, salvaConcorrente, segnalaCandidato } from "../../../azioni/seo-concorrenti";
import { scopriCandidati } from "../../../azioni/seo-esplorazione";
import { Badge, Pannello, Tessera } from "../../../_componenti/elementi";
import { TestataSeoGeo } from "../../../_componenti/seo-geo/comuni";
import AnalisiCoordinata from "../../../_componenti/seo-geo/analisi-coordinata";
import FormAzione from "../../../_componenti/seo-geo/form-azione";

export const metadata: Metadata = { title: "SEO & GEO · Concorrenti" };
// AUT-5 BIS: le Server Action di questa pagina eseguono un'elaborazione strategica con Claude Fable 5.2 in streaming (fino a ~12 minuti con
// fino a 28.000/24.000 token di uscita entro il tetto per job, AUT-5 TER). Solo qui 800 s (limite Vercel Pro con Fluid Compute); il resto del progetto resta al predefinito.
export const maxDuration = 800;

const data = (s: string | null | undefined) => (s ? new Date(s).toLocaleString("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "short" }) : "—");

// Competitor Intelligence (FASE 09 M2): registro gestito dall'amministratore, analisi con livelli (osservato / dichiarato / non
// disponibile) e fonte, rilevazioni pubbliche moderate, scoperta assistita. Nessuna stima di traffico, fatturato, clienti o qualità.
export default async function PaginaConcorrenti() {
  await richiediAdminPagina();
  const { disponibile, concorrenti, analisiPerConcorrente, ultimaRilevazione } = await leggiConcorrenti();
  const candidati = disponibile ? await leggiCandidati() : [];
  const sottoschede = (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      <Link className="cn-btn" href="/seo-geo/concorrenti/rank" prefetch={false}>
        SEO Rank Tracker
      </Link>
      <Link className="cn-btn" href="/seo-geo/concorrenti/autorevolezza" prefetch={false}>
        Autorevolezza esterna
      </Link>
    </div>
  );
  if (!disponibile)
    return (
      <>
        <TestataSeoGeo attiva="concorrenti" titolo="Competitor Intelligence" sottotitolo="Registro dei concorrenti, analisi con fonte, rilevazioni pubbliche." azioni={sottoschede} />
        <div className="cn-seo-stato">
          <Badge tono="avviso">non disponibile</Badge>
          <p>Le tabelle della FASE 09 non sono presenti in questo database (proposta di migrazione 0149 non applicata). Nessun dato mostrato.</p>
        </div>
      </>
    );
  const attivi = concorrenti.filter((c) => c.stato === "attivo");
  const daDecidere = candidati.filter((c) => c.stato === "proposto");
  const totAnalisi = Object.values(analisiPerConcorrente).reduce((s, x) => s + x.osservato + x.dichiarato + x.non_disponibile, 0);
  return (
    <>
      <TestataSeoGeo
        attiva="concorrenti"
        titolo="Competitor Intelligence"
        sottotitolo="Registro gestito dall'amministratore. Ogni affermazione ha un livello (osservato, dichiarato, non disponibile), una fonte e una data. Traffico, fatturato, clienti e qualità degli output dei concorrenti non si stimano."
        azioni={sottoschede}
      />
      <div className="cn-tessere">
        <Tessera etichetta="Concorrenti attivi" valore={attivi.length} dettaglio={`${concorrenti.length - attivi.length} sospesi`} />
        <Tessera etichetta="Affermazioni con fonte" valore={totAnalisi} dettaglio="analisi attive, tutte le aree" />
        <Tessera etichetta="Candidati da decidere" valore={daDecidere.length} dettaglio="scoperta assistita: decide una persona" tono={daDecidere.length ? "avviso" : "neutro"} />
      </div>
      <Pannello titolo="Analisi coordinata dei concorrenti attivi">
        <div className="cn-pannello-corpo">
          <p className="cn-seo-fonte">Per ogni concorrente attivo, in sequenza: esplorazione a turni (robots.txt, limiti di rete, checkpoint), analisi strategica (stessi blocchi di spesa del motore) e registrazione delle proposte nel Growth Engine come «nuove». Nessuna proposta viene approvata in automatico. Le richieste reali partono solo se l&apos;esplorazione è autorizzata nelle impostazioni.</p>
          <AnalisiCoordinata concorrenti={attivi.map((c) => ({ id: c.id, nome: c.nome }))} etichetta={`Analizza tutti gli attivi (${attivi.length})`} />
        </div>
      </Pannello>
      <Pannello titolo="Registro dei concorrenti">
        <div className="cn-pannello-corpo cn-scorri">
          <table className="cn-tab">
            <thead>
              <tr>
                <th>Priorità</th>
                <th>Concorrente</th>
                <th>Domini</th>
                <th>Analisi (oss. / dich. / n.d.)</th>
                <th>Ultima rilevazione</th>
                <th>Stato</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {concorrenti.map((c) => {
                const a = analisiPerConcorrente[c.id];
                return (
                  <tr key={c.id}>
                    <td>
                      <Badge tono={c.priorita === "P1" ? "accento" : "neutro"}>{c.priorita}</Badge>
                    </td>
                    <td>
                      <Link href={`/seo-geo/concorrenti/${c.id}`} prefetch={false}>
                        <b>{c.nome}</b>
                      </Link>
                      {c.domini.length > 1 && <div className="cn-seo-fonte">{c.ecosistemaVerificato ? "stesso ecosistema: verificato" : "stesso ecosistema: da verificare"}</div>}
                    </td>
                    <td className="mono">{c.domini.join(", ")}</td>
                    <td>{a ? `${a.osservato} / ${a.dichiarato} / ${a.non_disponibile}` : "nessuna analisi importata"}</td>
                    <td>{data(ultimaRilevazione[c.id])}</td>
                    <td>
                      <Badge tono={c.stato === "attivo" ? "ok" : "avviso"}>{c.stato}</Badge>
                    </td>
                    <td>
                      <FormAzione azione={cambiaStatoConcorrente} etichetta={c.stato === "attivo" ? "Sospendi" : "Riattiva"} secondario>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="revisione" value={c.revisione} />
                        <input type="hidden" name="stato" value={c.stato === "attivo" ? "sospeso" : "attivo"} />
                      </FormAzione>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Pannello>
      <div className="cn-seo-griglia">
        <Pannello titolo="Aggiungi un concorrente">
          <div className="cn-pannello-corpo">
            <FormAzione azione={salvaConcorrente} etichetta="Aggiungi al registro">
              <label>
                Nome
                <input name="nome" required maxLength={80} />
              </label>
              <label>
                Domini (separati da virgola; più domini solo se dello stesso ecosistema)
                <input name="domini" required maxLength={600} placeholder="esempio.it, esempio.ai" />
              </label>
              <label>
                URL principale (https)
                <input name="url" maxLength={300} placeholder="https://esempio.it/" />
              </label>
              <label>
                Priorità
                <select name="priorita" defaultValue="P2">
                  <option>P1</option>
                  <option>P2</option>
                  <option>P3</option>
                </select>
              </label>
              <label>
                <input type="checkbox" name="ecosistema" /> Ecosistema verificato (stessa società, contatti o link reciproci osservati)
              </label>
              <label>
                Note
                <textarea name="note" maxLength={1000} rows={2} />
              </label>
            </FormAzione>
          </div>
        </Pannello>
        <Pannello titolo="Scoperta assistita: candidati">
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">I candidati arrivano dai domini ricorrenti nelle SERP rilevate dal Rank Tracker o da una segnalazione manuale. Portali, enti, social e siti generici sono esclusi in automatico. Nessun candidato entra nel registro senza una decisione.</p>
            {daDecidere.length === 0 ? (
              <p>Nessun candidato da decidere.</p>
            ) : (
              <table className="cn-tab">
                <thead>
                  <tr>
                    <th>Dominio</th>
                    <th>Fonte ed evidenze</th>
                    <th>Decisione</th>
                  </tr>
                </thead>
                <tbody>
                  {daDecidere.map((c) => (
                    <tr key={c.dominio}>
                      <td className="mono">{c.dominio}</td>
                      <td>
                        {c.fonte} · {data(c.proposto_il)}
                        <div className="cn-seo-fonte">{JSON.stringify(c.evidenze).slice(0, 220)}</div>
                      </td>
                      <td>
                        <FormAzione azione={decidiCandidato} etichetta="Aggiungi al registro">
                          <input type="hidden" name="dominio" value={c.dominio} />
                          <input type="hidden" name="stato" value="accettato" />
                          <input name="nome" placeholder="nome del concorrente" maxLength={80} />
                        </FormAzione>
                        <FormAzione azione={decidiCandidato} etichetta="Scarta" secondario>
                          <input type="hidden" name="dominio" value={c.dominio} />
                          <input type="hidden" name="stato" value="scartato" />
                          <input name="motivo" placeholder="motivo" maxLength={300} />
                        </FormAzione>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <FormAzione azione={scopriCandidati} etichetta="Scoperta assistita (citazioni GEO e collegamenti dei concorrenti)" secondario />
            <FormAzione azione={segnalaCandidato} etichetta="Segnala un candidato" secondario>
              <label>
                Dominio
                <input name="dominio" required maxLength={200} />
              </label>
              <label>
                Perché è un possibile concorrente
                <input name="nota" required maxLength={200} />
              </label>
            </FormAzione>
            {candidati.length > daDecidere.length && <p className="cn-seo-fonte">{candidati.length - daDecidere.length} candidati già decisi (accettati o scartati) restano nello storico.</p>}
          </div>
        </Pannello>
      </div>
    </>
  );
}
