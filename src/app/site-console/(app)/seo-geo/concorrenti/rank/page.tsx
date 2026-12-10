import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { leggiConcorrenti, leggiConfigRank, leggiRank } from "@/lib/seo-console/intelligence-db";
import { costoStimato, FORNITORI, motiviBlocco } from "@/lib/seo-console/rank/fornitori";
import { gruppoDi, keywordCommerciali, paginaObiettivoDi, valutaLanding, VALUTAZIONE_LANDING } from "@/lib/seo-console/rank/keyword-commerciali";
import { attendibile, avviso, FASCE_TOP, motivoNonAttendibile, posizioneDi, posizionePagina, qualitaDi, quadroCompetitivo, testoPosizione, ultimeDi, variazione, type Posizione, type Rilevazione } from "@/lib/seo-console/rank/modello";
import { ETICHETTE_QUALITA } from "@/lib/seo-console/rank/qualita";
import { MAX_PER_GRUPPO } from "@/lib/seo-console/rank/rete";
import { scheda } from "@/lib/seo/registro";
import { aggiungiCommerciali, aggiungiKeyword, avviaRilevazioni, invalidaRilevazione, modificaKeyword, riconciliaOperazione, salvaConfigRank } from "../../../../azioni/seo-rank";
import { Badge, Pannello, Tessera } from "../../../../_componenti/elementi";
import { TestataSeoGeo } from "../../../../_componenti/seo-geo/comuni";
import FormAzione from "../../../../_componenti/seo-geo/form-azione";
import RilevazioneGruppo from "../../../../_componenti/seo-geo/rilevazione-gruppo";

export const metadata: Metadata = { title: "SEO & GEO · Rank Tracker" };
// AUT-SERP QUATER BIS: durata massima della funzione (anche per le azioni di questa pagina). Una richiesta al server = UNA keyword:
// chiamata Live fino a 265 s (resolve_goto_urls: massimo documentato 260 s) + 35 s per autorizzazione, riserva, validazione, registrazione
// e chiusura. Vercel Pro con Fluid compute ammetterebbe fino a 800 s: non serve, si resta a 300 s. I gruppi fino a 5 li invia il browser.
export const maxDuration = 300;

const OMNIA = ["omnia-ai.it"];
const quando = (s: string) => new Date(s).toLocaleString("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "short" });
const usd = (n: number) => `${n.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} USD`;
const cella = (p: Posizione) => (p.stato === "rilevato" ? <b>{p.posizione}</b> : p.stato === "non_attendibile" ? <Badge tono="avviso">non attendibile</Badge> : <span className="cn-seo-fonte">{testoPosizione(p)}</span>);
const INCERTA_DOPO_MS = 10 * 60_000;
/** Operazioni da riconciliare: incerte, oppure inviate da oltre 10 minuti senza esito (la riserva le chiude solo a mano). */
function daRiconciliareDi<T extends { stato: string; inviataIl: string | null }>(operazioni: T[], ora = Date.now()): T[] {
  return operazioni.filter((o) => o.stato === "incerta" || (o.stato === "inviata" && !!o.inviataIl && ora - Date.parse(o.inviataIl) > INCERTA_DOPO_MS));
}

// SEO Rank Tracker (FASE 09 M2): posizione PUNTUALE (una SERP, una data, un dispositivo) ≠ posizione MEDIA di Search Console.
// Nessuno scraping di Google: solo fornitori SERP autorizzati, nessuno attivo. Oltre la profondità letta: «Non rilevato nei primi N».
export default async function PaginaRank() {
  await richiediAdminPagina();
  const [{ disponibile, affidabilita, keyword, rilevazioni, operazioni, spesoMeseUsd }, cfg, conc] = await Promise.all([leggiRank(), leggiConfigRank(), leggiConcorrenti()]);
  const indietro = (
    <Link className="cn-btn" href="/seo-geo/concorrenti" prefetch={false}>
      ← Competitor Intelligence
    </Link>
  );
  if (!disponibile)
    return (
      <>
        <TestataSeoGeo attiva="concorrenti" titolo="SEO Rank Tracker" sottotitolo="Posizioni puntuali su Google tramite fornitori SERP autorizzati." azioni={indietro} />
        <div className="cn-seo-stato">
          <Badge tono="avviso">non disponibile</Badge>
          <p>Le tabelle della FASE 09 non sono presenti in questo database (proposta 0149 non applicata).</p>
        </div>
      </>
    );
  const c = cfg.valore;
  const simulato = c.fornitore === "simulato";
  const blocco = [...(affidabilita ? [] : ["migrazione 0152 (affidabilità del Rank Tracker) non applicata"]), ...motiviBlocco(c, process.env, spesoMeseUsd, costoStimato(c.fornitore ?? "simulato", 100))];
  const daRiconciliare = daRiconciliareDi(operazioni);
  const nonAttendibili = rilevazioni.filter((r) => r.fornitore !== "simulato" && !attendibile(r) && r.stato !== "fallita").length;
  const attivi = conc.concorrenti.filter((x) => x.stato === "attivo");
  const perKw = new Map<number, Rilevazione[]>();
  for (const r of rilevazioni) perKw.set(r.keywordId, [...(perKw.get(r.keywordId) ?? []), r]);
  const righe = keyword.map((k) => {
    // posizione e variazione SOLO da rilevazioni attendibili; l'ultimo tentativo (anche non attendibile) è mostrato a parte
    const { ultimoTentativo: tentativo, ultima: ult, precedente: prec } = ultimeDi(perKw.get(k.id) ?? []);
    const att = ult ? posizioneDi(ult, OMNIA) : null;
    const pr = prec ? posizioneDi(prec, OMNIA) : null;
    const obiettivo = paginaObiettivoDi(k.keyword);
    const pag = ult && obiettivo ? posizionePagina(ult, OMNIA, obiettivo) : null;
    const scartato = tentativo && tentativo !== ult ? tentativo : null;
    return { k, ult, att, pr, obiettivo, pag, scartato, gruppo: gruppoDi(k.keyword), var: att ? variazione(pr, att) : null, avv: att ? avviso(pr, att, c.sogliaAvviso) : null };
  });
  const avvisi = righe.filter((r) => r.avv);
  const rilevate = righe.filter((r) => r.att?.stato === "rilevato").length;
  const landing = scheda("software-gare-appalto");
  const val = valutaLanding({ title: landing.title, h1: landing.h1, description: landing.description }, "software per gare d'appalto");
  const commerciali = keywordCommerciali();
  // quadro competitivo NON di marchio: ultima rilevazione attendibile di ogni keyword, keyword di controllo del marchio escluse
  const quadro = quadroCompetitivo(keyword, rilevazioni, [{ nome: "OMNIA AI", domini: OMNIA }, ...attivi.map((x) => ({ nome: x.nome, domini: x.domini }))], (kw) => gruppoDi(kw) === "controllo_marchio");
  const giaMonitorate = new Set(keyword.map((k) => k.keyword));
  return (
    <>
      <TestataSeoGeo
        attiva="concorrenti"
        titolo="SEO Rank Tracker"
        sottotitolo="Posizione puntuale su google.it (una ricerca, una data, un dispositivo), letta da un fornitore SERP autorizzato. È un dato DIVERSO dalla posizione media di Search Console, che aggrega impressioni di query e giorni diversi."
        azioni={indietro}
      />
      {simulato && (
        <div className="cn-seo-stato">
          <Badge tono="errore">dati simulati</Badge>
          <p>Fornitore «simulato» del collaudo locale: le posizioni mostrate NON sono reali e non vanno riportate né usate per decisioni.</p>
        </div>
      )}
      <div className="cn-tessere">
        <Tessera etichetta="Keyword monitorate" valore={keyword.length} dettaglio={`${keyword.filter((k) => k.attiva).length} attive · desktop e mobile contano separatamente`} />
        <Tessera etichetta="OMNIA AI rilevato" valore={rilevate} dettaglio={`su ${righe.filter((r) => r.att).length} keyword con almeno una rilevazione`} />
        <Tessera etichetta="Avvisi" valore={avvisi.length} dettaglio={`variazioni ≥ ${c.sogliaAvviso} posizioni, ingressi e uscite`} tono={avvisi.length ? "avviso" : "neutro"} />
        <Tessera etichetta="Spesa del mese" valore={usd(spesoMeseUsd)} dettaglio={`tetto ${usd(c.tettoMensileUsd)} · costi effettivi + riserve aperte · i dati simulati costano 0`} />
        <Tessera etichetta="Non attendibili o invalidate" valore={nonAttendibili} dettaglio="escluse da posizioni, variazioni, avvisi, metriche e Growth Engine" tono={nonAttendibili ? "avviso" : "neutro"} />
        <Tessera etichetta="Da riconciliare" valore={daRiconciliare.length} dettaglio="operazioni con esito incerto (timeout dopo l'invio)" tono={daRiconciliare.length ? "avviso" : "neutro"} />
      </div>
      <div className="cn-seo-stato">
        <Badge tono={blocco.length ? "avviso" : "ok"}>{blocco.length ? "rilevazioni ferme" : "pronto"}</Badge>
        <p>{blocco.length ? `Nessuna rilevazione può partire: ${blocco.join("; ")}.` : `Fornitore ${c.fornitore} pronto; ogni rilevazione parte solo da un clic dell'amministratore (nessun cron).`}</p>
      </div>
      <Pannello titolo="Keyword e posizioni di omnia-ai.it">
        <div className="cn-pannello-corpo cn-scorri">
          <RilevazioneGruppo azione={avviaRilevazioni} voci={keyword.filter((k) => k.attiva).map((k) => ({ id: k.id, keyword: k.keyword, costoPrevistoUsd: costoStimato(c.fornitore ?? "dataforseo", k.profondita) }))} residuoUsd={c.tettoMensileUsd > 0 ? Math.round((c.tettoMensileUsd - spesoMeseUsd) * 10_000) / 10_000 : null}>
            <table className="cn-tab">
              <thead>
                <tr>
                  <th />
                  <th style={{ minWidth: 220 }}>Keyword</th>
                  <th>Pr.</th>
                  <th style={{ minWidth: 150 }}>Disp. · località · prof.</th>
                  <th>Posizione</th>
                  <th>Variazione</th>
                  <th>URL posizionato</th>
                  <th>Concorrenti (prima posizione)</th>
                  <th>Rilevata il</th>
                </tr>
              </thead>
              <tbody>
                {righe.length === 0 && (
                  <tr>
                    <td colSpan={9}>Nessuna keyword monitorata: aggiungile qui sotto.</td>
                  </tr>
                )}
                {righe.map(({ k, ult, att, obiettivo, pag, scartato, gruppo, var: v, avv }) => (
                  <tr key={k.id}>
                    <td>
                      <input type="checkbox" name="id" value={k.id} disabled={!k.attiva} aria-label={`Seleziona ${k.keyword}`} />
                    </td>
                    <td>
                      {k.keyword}
                      <div className="cn-seo-fonte">
                        {k.origine} · {k.paese}/{k.lingua} · {k.frequenza}
                        {!k.attiva && " · sospesa"}
                        {gruppo === "controllo_marchio" && " · controllo del marchio (esclusa dalla visibilità non di marchio)"}
                      </div>
                    </td>
                    <td>{k.priorita}</td>
                    <td>
                      {k.dispositivo} · {k.localita ?? "Italia"} · {k.profondita}
                    </td>
                    <td>
                      {att ? cella(att) : <span className="cn-seo-fonte">mai rilevata</span>}
                      {att && <div className="cn-seo-fonte">migliore posizione del dominio</div>}
                      {pag && obiettivo && (
                        <div className="cn-seo-fonte">
                          pagina obiettivo {obiettivo}: {pag.stato === "rilevato" ? pag.posizione : testoPosizione(pag)}
                        </div>
                      )}
                      {att && (att.stato === "rilevato" || att.stato === "non_rilevato") && att.annuncio && <div className="cn-seo-fonte">presente anche negli annunci</div>}
                      {scartato && (
                        <div className="cn-seo-fonte">
                          <Badge tono="avviso">ultimo tentativo escluso</Badge> {quando(scartato.rilevataIl)}: {motivoNonAttendibile(scartato)}
                        </div>
                      )}
                    </td>
                    <td>
                      {v?.testo ?? "—"}
                      {avv && (
                        <div>
                          <Badge tono="avviso">{avv}</Badge>
                        </div>
                      )}
                    </td>
                    <td className="mono">{att?.stato === "rilevato" ? att.url : "—"}</td>
                    <td>
                      {ult
                        ? attivi
                            .map((x) => ({ x, p: posizioneDi(ult, x.domini) }))
                            .filter((y) => y.p.stato === "rilevato")
                            .map((y) => `${y.x.nome} ${y.p.stato === "rilevato" ? y.p.posizione : ""}`)
                            .join(" · ") || <span className="cn-seo-fonte">nessuno nei primi {ult.profonditaLetta}</span>
                        : "—"}
                    </td>
                    <td>
                      {ult ? (
                        <>
                          {quando(ult.rilevataIl)}
                          <div className="cn-seo-fonte">
                            {ult.fornitore === "simulato" ? "SIMULATO" : ult.fornitore} · letti {ult.profonditaLetta}/{ult.profonditaRichiesta}
                            {ult.errore && ` · ${ult.errore}`}
                          </div>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </RilevazioneGruppo>
          <p className="cn-seo-fonte">Organici e annunci sono separati: la posizione è sempre il primo risultato ORGANICO. Se il dominio non compare entro la profondità letta di una rilevazione ATTENDIBILE: «Non rilevato nei primi N risultati», mai un numero inventato. Una risposta degradata, parziale o invalidata non diventa mai «non rilevato»: resta nello storico come «non attendibile». Al massimo {MAX_PER_GRUPPO} keyword per gruppo, inviate al fornitore una alla volta: ogni rilevazione può richiedere fino a 4 minuti e mezzo e la successiva parte solo se la precedente è attendibile; il gruppo si ferma al primo esito non attendibile, errore, esito economico incerto o anomalia di costo. Chiudendo la pagina nessuna altra keyword parte. Una keyword già rilevata nelle ultime 20 ore non riparte se la rilevazione non viene prima invalidata.</p>
        </div>
      </Pannello>
      <Pannello titolo="Quadro competitivo non di marchio (solo rilevazioni attendibili)">
        <div className="cn-pannello-corpo cn-scorri">
          <p className="cn-seo-fonte">
            {quadro.keywordMisurate} keyword non di marchio con una rilevazione attendibile; {quadro.keywordSenzaDatoAttendibile} senza dato attendibile (mai rilevate, fallite, degradate o invalidate: non contano né come presenza né come assenza). Conteggi di posizioni puntuali, nessun traffico attribuito.
          </p>
          <table className="cn-tab">
            <thead>
              <tr>
                <th>Soggetto</th>
                {FASCE_TOP.map((f) => (
                  <th key={f}>Top {f}</th>
                ))}
                <th>Non rilevato</th>
              </tr>
            </thead>
            <tbody>
              {quadro.righe.map((r) => (
                <tr key={r.soggetto}>
                  <td>
                    {r.soggetto} <span className="cn-seo-fonte">{r.domini.join(", ")}</span>
                  </td>
                  {FASCE_TOP.map((f) => (
                    <td key={f}>{r.fasce[f]}</td>
                  ))}
                  <td>{r.nonRilevate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Pannello>
      {daRiconciliare.length > 0 && (
        <Pannello titolo="Operazioni da riconciliare (esito incerto)">
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">Il fornitore può aver eseguito e addebitato la richiesta anche se la console non ha ricevuto la risposta. Verifica nel pannello del fornitore (Usage → task, per keyword e orario) e registra l&apos;esito: nessuna nuova chiamata parte finché l&apos;operazione resta aperta. Il costo riservato resta impegnato sul tetto fino alla riconciliazione.</p>
            {daRiconciliare.map((o) => {
              const k = keyword.find((x) => x.id === o.keywordId);
              return (
                <details key={o.id}>
                  <summary>
                    {k?.keyword ?? o.keywordId} · {o.fornitore} · inviata {o.inviataIl ? quando(o.inviataIl) : "—"} · riservati {usd(o.costoRiservato)} · {o.nota ?? o.stato}
                  </summary>
                  <FormAzione azione={riconciliaOperazione} etichetta="Registra la verifica" secondario>
                    <input type="hidden" name="id" value={o.id} />
                    <label>
                      Esito nel pannello del fornitore
                      <select name="esito" defaultValue="addebitata">
                        <option value="addebitata">task presente e addebitato</option>
                        <option value="non_addebitata">nessun task / non addebitato</option>
                      </select>
                    </label>
                    <label>
                      Costo addebitato (USD)
                      <input name="costo" inputMode="decimal" />
                    </label>
                    <label>
                      Identificativo del task (facoltativo)
                      <input name="task" maxLength={80} autoComplete="off" />
                    </label>
                    <label>
                      Come è stato verificato
                      <input name="nota" maxLength={300} />
                    </label>
                    <label>
                      Conferma (scrivi «RICONCILIA»)
                      <input name="conferma" autoComplete="off" />
                    </label>
                  </FormAzione>
                </details>
              );
            })}
          </div>
        </Pannello>
      )}
      <div className="cn-seo-griglia">
        <Pannello titolo="Aggiungi keyword">
          <div className="cn-pannello-corpo">
            <FormAzione azione={aggiungiKeyword} etichetta="Aggiungi al monitoraggio">
              <label>
                Keyword (una per riga, al massimo 50)
                <textarea name="keyword" rows={4} maxLength={6000} />
              </label>
              <label>
                Origine
                <select name="origine" defaultValue="manuale">
                  <option value="manuale">manuale</option>
                  <option value="keyword_master">dal Keyword Master</option>
                </select>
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
                Profondità
                <select name="profondita" defaultValue="100">
                  {[10, 20, 50, 100].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <label>
                <input type="checkbox" name="dispositivo" value="desktop" defaultChecked /> desktop
              </label>
              <label>
                <input type="checkbox" name="dispositivo" value="mobile" defaultChecked /> mobile
              </label>
              <label>
                Località (facoltativa, es. «Milano,Lombardia,Italy»)
                <input name="localita" maxLength={80} />
              </label>
            </FormAzione>
          </div>
        </Pannello>
        <Pannello titolo={`Keyword commerciali prioritarie (${commerciali.length})`}>
          <div className="cn-pannello-corpo">
            <p className="cn-seo-fonte">
              Keyword strategiche MONITORATE, scelte dal titolare (report 69 e indicazioni del 09/12/2026): non sono il Keyword Master ufficiale, che resta la fonte dei volumi (Keyword Planner). Nessun volume e nessuna posizione qui: una keyword entra anche senza volume disponibile. Una sola pagina obiettivo per keyword. Il gruppo «controllo del marchio» è separato e non conta come visibilità non di marchio. Prima rilevazione proposta: Google Italia (google.it), lingua italiana, dispositivo e profondità scelti qui sotto; oltre la profondità letta la posizione è «non rilevata», mai zero.
            </p>
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>Keyword</th>
                  <th>Pr.</th>
                  <th>Pagina obiettivo</th>
                  <th>Origine</th>
                </tr>
              </thead>
              <tbody>
                {commerciali.map((k) => (
                  <tr key={k.keyword}>
                    <td>
                      {k.keyword}
                      {giaMonitorate.has(k.keyword) && <Badge tono="ok">monitorata</Badge>}
                      {k.nota && <div className="cn-seo-fonte">{k.nota}</div>}
                    </td>
                    <td>{k.priorita}</td>
                    <td>
                      <span className="mono">{k.pagina}</span> {k.paginaPubblicata ? <Badge tono="ok">pubblicata</Badge> : <Badge tono="avviso">non ancora pubblicata</Badge>}
                    </td>
                    <td className="cn-seo-fonte">
                      {k.gruppo === "controllo_marchio" ? "controllo del marchio · " : ""}
                      {k.origine}
                      {k.nelMaster ? " · anche nella lista strategica del Master" : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <FormAzione azione={aggiungiCommerciali} etichetta="Configura il monitoraggio di tutte (nessuna rilevazione avviata)" secondario>
              <label>
                Dispositivo{" "}
                <select name="dispositivo" defaultValue="desktop">
                  <option value="desktop">desktop</option>
                  <option value="mobile">mobile</option>
                  <option value="entrambi">desktop e mobile</option>
                </select>
              </label>{" "}
              <label>
                Profondità{" "}
                <select name="profondita" defaultValue="100">
                  <option value="10">10</option>
                  <option value="20">20</option>
                  <option value="50">50</option>
                  <option value="100">100</option>
                </select>
              </label>
            </FormAzione>
          </div>
        </Pannello>
      </div>
      <Pannello titolo={`Valutazione della landing ${VALUTAZIONE_LANDING.url} per «${val.keyword}»`}>
        <div className="cn-pannello-corpo">
          <p className="cn-seo-fonte">Search Console: {VALUTAZIONE_LANDING.datiSearchConsole}</p>
          <p>
            <Badge tono="avviso">attenzione</Badge> {VALUTAZIONE_LANDING.attenzione}
          </p>
          <table className="cn-tab">
            <thead>
              <tr>
                <th />
                <th>Elemento</th>
                <th>Testo</th>
                <th>Caratteri</th>
                <th>Contiene la keyword</th>
              </tr>
            </thead>
            <tbody>
              {[...val.attuale.map((r) => ({ ...r, quale: "attuale" })), ...val.proposta.map((r) => ({ ...r, quale: "proposta del titolare" }))].map((r) => (
                <tr key={`${r.quale}-${r.cosa}`}>
                  <td>{r.quale}</td>
                  <td>{r.cosa}</td>
                  <td>{r.testo}</td>
                  <td>
                    {r.caratteri}/{r.limite} {!r.entroIlLimite && <Badge tono="avviso">oltre il limite indicativo</Badge>}
                  </td>
                  <td>{r.contieneKeyword ? <Badge tono="ok">sì</Badge> : <Badge tono="avviso">no</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="cn-seo-fonte">
            Proposta da esaminare: nessuna modifica al sito in questa fase, nessuna seconda landing per la stessa keyword. Il title proposto supera i 60 caratteri indicativi: Google potrebbe troncarlo (la parte con la keyword resta all&apos;inizio). Valutazione completa nel report 52.
          </p>
        </div>
      </Pannello>
      <div className="cn-seo-griglia">
        <Pannello titolo="Configurazione del monitoraggio">
          <div className="cn-pannello-corpo">
            <FormAzione azione={salvaConfigRank} etichetta="Salva la configurazione">
              <input type="hidden" name="revisione" value={cfg.revisione ?? ""} />
              <label>
                Fornitore SERP
                <select name="fornitore" defaultValue={c.fornitore ?? ""}>
                  <option value="">nessuno</option>
                  {FORNITORI.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nome}
                    </option>
                  ))}
                  <option value="simulato">simulato (solo collaudo locale)</option>
                </select>
              </label>
              <label>
                Tetto mensile (USD)
                <input name="tetto" inputMode="decimal" defaultValue={String(c.tettoMensileUsd)} />
              </label>
              <label>
                Soglia di avviso (posizioni)
                <input name="soglia" inputMode="numeric" defaultValue={String(c.sogliaAvviso)} />
              </label>
              <label>
                <input type="checkbox" name="attivo" defaultChecked={c.attivo} /> Monitoraggio a pagamento attivo
              </label>
              <label>
                Conferma (per attivare scrivi «ATTIVA»)
                <input name="conferma" autoComplete="off" />
              </label>
            </FormAzione>
            <p className="cn-seo-fonte">{cfg.aggiornatoIl ? `Ultima modifica di ${cfg.aggiornatoDa} il ${quando(cfg.aggiornatoIl)}.` : "Configurazione mai salvata: valori predefiniti (nessun fornitore, tetto 0)."} Le credenziali si impostano solo come variabili d&apos;ambiente del server, mai qui.</p>
          </div>
        </Pannello>
        <Pannello titolo="Fornitori valutati (03/12/2026)">
          <div className="cn-pannello-corpo">
            <ul className="cn-seo-elenco">
              {FORNITORI.map((f) => (
                <li key={f.id}>
                  <b>{f.nome}</b> — {f.prezzoPaginaUsd !== null ? `al massimo ${usd(costoStimato(f.id, 100))} per rilevazione a profondità 100 (${usd(costoStimato(f.id, 10))} a 10, ${usd(costoStimato(f.id, 50))} a 50)` : "abbonamento"}. {f.nota} Variabili: <code>{f.variabili.join(", ")}</code>.
                </li>
              ))}
              <li>Scraping diretto di Google: escluso (vietato dai termini di Google). Custom Search API: non adatta (indice diverso dalla SERP reale, chiusa ai nuovi clienti).</li>
              <li>Stima: {commerciali.length} keyword × 1 dispositivo × profondità 100 con DataForSEO (metodo Live) = al massimo {usd(Math.round(commerciali.length * costoStimato("dataforseo", 100) * 10_000) / 10_000)} per rilevazione (resolve_poisoned_results compreso); una a settimana ≈ {usd(commerciali.length * costoStimato("dataforseo", 100) * 4.33)} al mese. Versamento minimo del fornitore: 50 USD. Nessun servizio attivato senza autorizzazione.</li>
            </ul>
          </div>
        </Pannello>
      </div>
      {keyword.length > 0 && (
        <Pannello titolo="Modifica il monitoraggio">
          <div className="cn-pannello-corpo">
            {keyword.map((k) => (
              <details key={k.id}>
                <summary>
                  {k.keyword} · {k.dispositivo} · {k.priorita} · {k.attiva ? "attiva" : "sospesa"}
                </summary>
                <FormAzione azione={modificaKeyword} etichetta="Salva" secondario>
                  <input type="hidden" name="id" value={k.id} />
                  <input type="hidden" name="revisione" value={k.revisione} />
                  <label>
                    Priorità
                    <select name="priorita" defaultValue={k.priorita}>
                      <option>P1</option>
                      <option>P2</option>
                      <option>P3</option>
                    </select>
                  </label>
                  <label>
                    Profondità
                    <select name="profondita" defaultValue={String(k.profondita)}>
                      {[10, 20, 50, 100].map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Frequenza desiderata (nessun cron attivo)
                    <select name="frequenza" defaultValue={k.frequenza}>
                      <option value="manuale">manuale</option>
                      <option value="settimanale">settimanale</option>
                      <option value="giornaliera">giornaliera</option>
                    </select>
                  </label>
                  <label>
                    Località
                    <input name="localita" defaultValue={k.localita ?? ""} maxLength={80} />
                  </label>
                  <label>
                    <input type="checkbox" name="attiva" defaultChecked={k.attiva} /> attiva
                  </label>
                </FormAzione>
              </details>
            ))}
          </div>
        </Pannello>
      )}
      {keyword.length > 0 && (
        <Pannello titolo="Storico delle rilevazioni">
          <div className="cn-pannello-corpo cn-scorri">
            <table className="cn-tab">
              <thead>
                <tr>
                  <th>Quando</th>
                  <th>Keyword</th>
                  <th>Fornitore</th>
                  <th>OMNIA AI</th>
                  <th>Primi 3 organici</th>
                  <th>Annunci</th>
                  <th>Costo</th>
                  <th>Qualità e dettaglio</th>
                </tr>
              </thead>
              <tbody>
                {rilevazioni.slice(0, 60).map((r) => {
                  const k = keyword.find((x) => x.id === r.keywordId);
                  const org = r.risultati.filter((x) => x.tipo === "organico").sort((a, b) => a.posizione - b.posizione);
                  return (
                    <tr key={r.id}>
                      <td>{quando(r.rilevataIl)}</td>
                      <td>
                        {k?.keyword} <span className="cn-seo-fonte">({k?.dispositivo})</span>
                      </td>
                      <td>{r.fornitore === "simulato" ? <Badge tono="errore">simulato</Badge> : r.fornitore}</td>
                      <td>{cella(posizioneDi(r, OMNIA))}</td>
                      <td className="mono">{org.slice(0, 3).map((x) => `${x.posizione}. ${x.dominio}`).join(" · ") || "—"}</td>
                      <td>{r.risultati.filter((x) => x.tipo === "annuncio").length}</td>
                      <td>{usd(r.costoUsd)}</td>
                      <td>
                        {r.invalidataIl ? <Badge tono="errore">invalidata</Badge> : attendibile(r) ? <Badge tono="ok">{ETICHETTE_QUALITA[qualitaDi(r).qualita]}</Badge> : <Badge tono="avviso">{ETICHETTE_QUALITA[qualitaDi(r).qualita]}</Badge>}
                        <details>
                          <summary className="cn-seo-fonte">dettaglio</summary>
                          <ul className="cn-seo-elenco">
                            <li>Rilevazione {r.id} · {r.fornitore} · letti {r.profonditaLetta}/{r.profonditaRichiesta} · costo {usd(r.costoUsd)}</li>
                            {qualitaDi(r).motivi.map((m) => (
                              <li key={m}>{m}</li>
                            ))}
                            {r.meta ? (
                              <>
                                <li>
                                  Task {r.meta.taskId ?? "—"} · motore {r.meta.motore ?? "—"} {r.meta.seDomain ?? ""} · località {r.meta.locationCode ?? "—"} · lingua {r.meta.languageCode ?? "—"} · dispositivo {r.meta.dispositivo ?? "—"}
                                </li>
                                <li>
                                  Keyword restituita «{r.meta.keywordRestituita ?? "—"}» · organici {r.meta.organiciRestituiti ?? "—"} · pagine {r.meta.pagine ?? "—"} · elementi {r.meta.elementi ?? "—"} · ripristinati {r.meta.ripristinati ?? 0} · reindirizzamenti non risolti {r.meta.redirectNonRisolti ?? 0} · risposta del {r.meta.rispostaIl ?? "—"}
                                </li>
                                {r.meta.checkUrl && <li className="mono">{r.meta.checkUrl}</li>}
                              </>
                            ) : (
                              <li>Tracciabilità non registrata (rilevazione precedente ad AUT-SERP BIS): qualità ricavata dai risultati salvati.</li>
                            )}
                            {r.invalidataIl && (
                              <li>
                                Invalidata il {quando(r.invalidataIl)} da {r.invalidataDa}: {r.motivoInvalidazione}
                              </li>
                            )}
                          </ul>
                          {!r.invalidataIl && r.fornitore !== "simulato" && affidabilita && (
                            <FormAzione azione={invalidaRilevazione} etichetta="Invalida questa rilevazione" secondario>
                              <input type="hidden" name="id" value={r.id} />
                              <label>
                                Motivo (10–300 caratteri)
                                <input name="motivo" maxLength={300} />
                              </label>
                              <label>
                                Conferma (scrivi «INVALIDA»)
                                <input name="conferma" autoComplete="off" />
                              </label>
                            </FormAzione>
                          )}
                        </details>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Pannello>
      )}
    </>
  );
}
