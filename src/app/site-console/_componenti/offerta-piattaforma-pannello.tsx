import type { OffertaPiattaformaCliente } from "@/lib/console/offerta-piattaforma";
import { LIMITE_NOTA_OFFERTA, LIMITI_PACCHETTO_GARE, formattaEuroOfferta, giornoItaliano, oggiRoma, testoInclusiBreve, pacchettoAcquistabile, testoGare, testoPacchetto } from "@/lib/omnia-ai-offerta-piattaforma-calcoli";
import { creaOffertaPiattaforma, creaPacchettoGare, revocaOffertaPiattaforma, revocaPacchettoGare } from "../azioni/offerta-piattaforma";
import ModuloAzione from "./modulo-azione";
import PulsanteAzione from "./pulsante-azione";
import { Badge, Pannello } from "./elementi";
import { formattaData, formattaDataOra } from "./formati";

// Riquadro della scheda cliente: offerta dedicata «piattaforma + pacchetti di gare» (migrazione 0148).
// 1. Abbonamento mensile di sola piattaforma (opportunità comprese) a un prezzo dedicato, con ZERO gare incluse; si offre solo a chi
//    non ha un abbonamento attivo.
// 2. Pacchetti di gare a prezzo deciso qui, quanti se ne vuole, con o senza copertina e piano di lavoro compresi (uno per gara). Il primo abbonamento si attiva SOLO comprando insieme un pacchetto;
//    dopo, il cliente compra da solo quello che vuole fra i pacchetti aperti.
export default function OffertaPiattaformaPannello({ userId, dati, abbonamentoAttivo }: { userId: string; dati: OffertaPiattaformaCliente; abbonamentoAttivo: boolean }) {
  const oggi = oggiRoma();
  const aperta = dati.offerte.find((o) => o.stato === "attiva") ?? null;
  const acquistata = dati.offerte.find((o) => o.stato === "acquistata") ?? null;
  const pacchettiAperti = dati.pacchetti.filter((p) => pacchettoAcquistabile(p, oggi));

  return (
    <div className="cn-sezione">
      <Pannello titolo="Offerta dedicata: piattaforma + pacchetti di gare">
        <div className="cn-pannello-corpo">
          {!dati.disponibile ? (
            <p className="cn-nota-inline">L&apos;offerta dedicata non è disponibile (migrazione 0148 non ancora eseguita).</p>
          ) : (
            <>
              <p className="cn-nota-inline" style={{ marginTop: 0 }}>
                Un abbonamento mensile di <strong>sola piattaforma</strong> (opportunità comprese, <strong>nessuna gara inclusa</strong>) a un prezzo
                dedicato, più i <strong>pacchetti di gare</strong> che decidi tu, ognuno con o senza copertina e piano di lavoro compresi. Per il primo abbonamento il cliente deve acquistare insieme un pacchetto (un solo pagamento); ai rinnovi paga
                solo la piattaforma. Finite le gare, compra da solo il pacchetto che vuole dalla pagina Abbonamento. Tutto compare solo nella sua area riservata.
              </p>

              {/* ── 1. Piattaforma ── */}
              <h3 className="cn-sottotitolo" style={{ marginTop: 14 }}>
                1. Abbonamento della piattaforma
              </h3>

              {acquistata && (
                <p className="cn-nota-inline">
                  <Badge tono="ok">acquistata</Badge> Piattaforma a {formattaEuroOfferta(acquistata.prezzoCentesimi)} al mese, acquistata il{" "}
                  {formattaData(acquistata.acquistataIl ?? "")}. Si rinnova a questo prezzo finché il cliente non disdice.
                </p>
              )}

              {aperta && (
                <div style={{ marginTop: 8 }}>
                  <p className="cn-nota-inline" style={{ marginTop: 0 }}>
                    <Badge tono="accento">offerta aperta</Badge> Piattaforma a {formattaEuroOfferta(aperta.prezzoCentesimi)} al mese. Creata il{" "}
                    {formattaDataOra(aperta.creataIl)} da {aperta.creataDa}
                    {aperta.nota ? ` — nota: ${aperta.nota}` : ""}.{" "}
                    {pacchettiAperti.length === 0 ? <strong>Il cliente non può ancora attivarla: crea almeno un pacchetto di gare qui sotto.</strong> : `Il cliente può attivarla scegliendo fra ${pacchettiAperti.length} ${pacchettiAperti.length === 1 ? "pacchetto" : "pacchetti"}.`}
                  </p>
                  <PulsanteAzione
                    azione={revocaOffertaPiattaforma}
                    campi={{ id: aperta.id }}
                    conferma="Revocare l'offerta della piattaforma? Il cliente non la vedrà più nella sua area riservata (i pacchetti restano)."
                    etichetta="Revoca l'offerta"
                    etichettaInCorso="Revoco…"
                    variante="neutro"
                  />
                </div>
              )}

              {abbonamentoAttivo ? (
                <p className="cn-nota-inline">{acquistata ? "" : "Il cliente ha già un abbonamento attivo: l'offerta della piattaforma si propone solo a chi deve ancora abbonarsi."}</p>
              ) : (
                <div style={{ marginTop: 12 }}>
                  <p className="cn-nota-inline" style={{ marginTop: 0, marginBottom: 6 }}>
                    {aperta ? "Una nuova offerta sostituisce quella aperta." : "Offri la piattaforma a un prezzo dedicato:"}
                  </p>
                  <ModuloAzione azione={creaOffertaPiattaforma} campi={{ userId }} etichetta="Offri la piattaforma" etichettaInCorso="Creo…" messaggioOk="Offerta creata: il cliente la vede nella sua area." variante="primario" svuota classe="cn-modulo-linea">
                    <div>
                      <label className="cn-etichetta" htmlFor="piattaforma-prezzo">
                        Prezzo mensile (€, IVA inclusa)
                      </label>
                      <input className="cn-input" id="piattaforma-prezzo" name="prezzo" required inputMode="decimal" placeholder="es. 199" autoComplete="off" style={{ maxWidth: 130 }} />
                    </div>
                    <div>
                      <label className="cn-etichetta" htmlFor="piattaforma-nota">
                        Nota interna (facoltativa)
                      </label>
                      <input className="cn-input" id="piattaforma-nota" name="nota" maxLength={LIMITE_NOTA_OFFERTA} autoComplete="off" />
                    </div>
                  </ModuloAzione>
                </div>
              )}

              {/* ── 2. Pacchetti ── */}
              <h3 className="cn-sottotitolo" style={{ marginTop: 18 }}>
                2. Pacchetti di gare
              </h3>
              {dati.pacchetti.length === 0 ? (
                <p className="cn-vuoto">Nessun pacchetto di gare.</p>
              ) : (
                <div className="cn-scorri">
                  <table className="cn-tab">
                    <thead>
                      <tr>
                        <th>Pacchetto</th>
                        <th>Compresi</th>
                        <th>Tipo</th>
                        <th>Valido fino al</th>
                        <th className="num">Acquisti</th>
                        <th>Stato</th>
                        <th>Azione</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dati.pacchetti.map((p) => {
                        const acquistabile = pacchettoAcquistabile(p, oggi);
                        return (
                          <tr key={p.id}>
                            <td className="cn-cella-doppia">
                              {testoPacchetto(p)}
                              <small>
                                creato il {formattaDataOra(p.creatoIl)} da {p.creatoDa}
                                {p.nota ? ` — ${p.nota}` : ""}
                              </small>
                            </td>
                            <td>{testoInclusiBreve(p)}</td>
                            <td>{p.ripetibile ? "ripetibile" : "una sola volta"}</td>
                            <td>{p.scadeIl ? giornoItaliano(p.scadeIl) : "—"}</td>
                            <td className="num">{p.acquisti}</td>
                            <td>
                              {p.stato === "revocato" ? (
                                <Badge>revocato</Badge>
                              ) : p.stato === "acquistato" ? (
                                <Badge tono="ok">acquistato</Badge>
                              ) : acquistabile ? (
                                <Badge tono="accento">acquistabile</Badge>
                              ) : (
                                <Badge tono="avviso">scaduto</Badge>
                              )}
                            </td>
                            <td>
                              {p.stato === "attivo" ? (
                                <PulsanteAzione
                                  azione={revocaPacchettoGare}
                                  campi={{ id: p.id }}
                                  conferma={`Revocare il pacchetto di ${testoGare(p.gare)}? Il cliente non potrà più comprarlo; le gare già acquistate restano sue.`}
                                  etichetta="Revoca"
                                  etichettaInCorso="Revoco…"
                                  variante="neutro"
                                />
                              ) : (
                                "—"
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div style={{ marginTop: 12 }}>
                <p className="cn-nota-inline" style={{ marginTop: 0, marginBottom: 6 }}>
                  Nuovo pacchetto (le gare vanno nel saldo del cliente: non scadono a fine mese, si estinguono alla cessazione dell&apos;abbonamento):
                </p>
                <ModuloAzione azione={creaPacchettoGare} campi={{ userId }} etichetta="Crea il pacchetto" etichettaInCorso="Creo…" messaggioOk="Pacchetto creato: il cliente lo vede nella sua area." variante="primario" svuota classe="cn-modulo-linea">
                  <div>
                    <label className="cn-etichetta" htmlFor="pacchetto-gare">
                      Gare
                    </label>
                    <input className="cn-input" id="pacchetto-gare" name="gare" type="number" required min={LIMITI_PACCHETTO_GARE.gareMin} max={LIMITI_PACCHETTO_GARE.gareMax} step={1} placeholder="es. 10" style={{ maxWidth: 100 }} />
                  </div>
                  <div>
                    <label className="cn-etichetta" htmlFor="pacchetto-prezzo">
                      Prezzo del pacchetto (€, IVA inclusa)
                    </label>
                    <input className="cn-input" id="pacchetto-prezzo" name="prezzo" required inputMode="decimal" placeholder="es. 1.200" autoComplete="off" style={{ maxWidth: 140 }} />
                  </div>
                  <div>
                    <label className="cn-etichetta" htmlFor="pacchetto-scadenza">
                      Acquistabile fino al (facoltativo)
                    </label>
                    <input className="cn-input" id="pacchetto-scadenza" name="scadeIl" type="date" min={oggi} />
                  </div>
                  <div>
                    <label className="cn-etichetta" htmlFor="pacchetto-nota">
                      Nota interna (facoltativa)
                    </label>
                    <input className="cn-input" id="pacchetto-nota" name="nota" maxLength={LIMITE_NOTA_OFFERTA} autoComplete="off" />
                  </div>
                  <div>
                    <label className="cn-etichetta" htmlFor="pacchetto-copertina" style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <input id="pacchetto-copertina" name="includeCopertina" type="checkbox" /> copertina compresa (una per gara)
                    </label>
                  </div>
                  <div>
                    <label className="cn-etichetta" htmlFor="pacchetto-piano-lavoro" style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <input id="pacchetto-piano-lavoro" name="includePianoLavoro" type="checkbox" /> piano di lavoro compreso (uno per gara)
                    </label>
                  </div>
                  <div>
                    <label className="cn-etichetta" htmlFor="pacchetto-una-volta" style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <input id="pacchetto-una-volta" name="unaVolta" type="checkbox" /> acquistabile una sola volta
                    </label>
                  </div>
                </ModuloAzione>
              </div>
            </>
          )}
        </div>
      </Pannello>
    </div>
  );
}
