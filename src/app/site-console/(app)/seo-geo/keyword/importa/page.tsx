import type { Metadata } from "next";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { cartellaArchivio, leggiCoda, LIMITE_BYTE, LIMITE_RIGHE } from "@/lib/seo-console/keyword";
import { caricaEsportazione, decidiImportazione } from "../../../../azioni/seo-geo";
import { Badge, Pannello } from "../../../../_componenti/elementi";
import FormAzione from "../../../../_componenti/seo-geo/form-azione";
import { NonConfigurata, TestataSeoGeo } from "../../../../_componenti/seo-geo/comuni";

export const metadata: Metadata = { title: "SEO & GEO · Importazione keyword" };

// Importazione amministrativa di esportazioni di Keyword Planner. È SOLO nella console (dietro l'accesso degli amministratori): il divieto
// di caricare documenti sul sito pubblico resta assoluto. Flusso: carica → anteprima e controlli → in attesa → approva (APPROVO) o scarta.
export default async function PaginaImporta() {
  await richiediAdminPagina();
  const cartella = cartellaArchivio(process.env);
  const coda = cartella ? leggiCoda(cartella) : [];
  return (
    <>
      <TestataSeoGeo attiva="keyword" titolo="Importa un'esportazione di Keyword Planner" sottotitolo="Anteprima, controlli e approvazione prima che i dati entrino nel Master. I raggruppamenti approvati non cambiano da soli." />
      {!cartella ? (
        <NonConfigurata titolo="Archivio delle keyword" mancanti={["SEO_KEYWORD_ARCHIVIO"]} />
      ) : (
        <div className="cn-seo-griglia">
          <Pannello titolo="1. Carica il file">
            <div className="cn-pannello-corpo">
              <FormAzione azione={caricaEsportazione} etichetta="Controlla e metti in attesa" multipart>
                <label>
                  File (.csv, .tsv o .txt esportato da Keyword Planner, massimo {LIMITE_BYTE / 1024} KB e {LIMITE_RIGHE.toLocaleString("it-IT")} righe)
                  <input type="file" name="file" accept=".csv,.tsv,.txt,text/csv,text/plain" required />
                </label>
                <label>
                  Gruppo di ricerca (come l&apos;hai impostato in Keyword Planner)
                  <input name="gruppo" maxLength={120} placeholder="es. Keyword commerciali generali" />
                </label>
              </FormAzione>
              <ul className="cn-seo-elenco">
                <li>Codifiche riconosciute: UTF-16 (esportazione standard), UTF-8; separatori tabulazione, punto e virgola, virgola.</li>
                <li>Un file già importato (stesso SHA-256) non si duplica.</li>
                <li>Le celle che inizierebbero una formula (=, +, -, @) restano testo e si neutralizzano nelle esportazioni.</li>
              </ul>
            </div>
          </Pannello>
          <Pannello titolo="2. File in attesa di decisione">
            <div className="cn-pannello-corpo">
              {coda.length === 0 ? (
                <p className="cn-vuoto">Nessun file caricato.</p>
              ) : (
                <table className="cn-tab">
                  <thead>
                    <tr>
                      <th>File</th>
                      <th className="num">Righe</th>
                      <th>Caricato</th>
                      <th>Stato</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {coda.map((v) => (
                      <tr key={v.sha256}>
                        <td title={v.sha256}>
                          {v.nomeFile}
                          <br />
                          <small>{v.gruppoRicerca}</small>
                        </td>
                        <td className="num">{v.righe}</td>
                        <td className="nowrap">
                          {v.caricatoIl.slice(0, 10)} · {v.caricatoDa}
                        </td>
                        <td>{v.stato === "in_attesa" ? <Badge tono="avviso">in attesa</Badge> : v.stato === "approvato" ? <Badge tono="ok">approvato</Badge> : <Badge>scartato</Badge>}</td>
                        <td>
                          {v.stato === "in_attesa" && (
                            <>
                              <FormAzione azione={decidiImportazione} etichetta="Approva">
                                <input type="hidden" name="sha256" value={v.sha256} />
                                <input type="hidden" name="decisione" value="approvato" />
                                <input name="conferma" placeholder="scrivi APPROVO" maxLength={10} />
                              </FormAzione>
                              <FormAzione azione={decidiImportazione} etichetta="Scarta" secondario>
                                <input type="hidden" name="sha256" value={v.sha256} />
                                <input type="hidden" name="decisione" value="scartato" />
                              </FormAzione>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <p className="cn-seo-fonte">L&apos;approvazione registra la fonte nel manifest. Il Master si aggiorna solo con la rielaborazione esplicita (comando keyword:elabora con la lista strategica), dopo aver confrontato i conteggi.</p>
            </div>
          </Pannello>
        </div>
      )}
    </>
  );
}
