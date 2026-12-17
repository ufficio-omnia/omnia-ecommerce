import type { Metadata } from "next";
import Link from "next/link";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { filtroDaParametri, leggiPrenotazioni, type FiltroPrenotazioni } from "@/lib/console/gestione-demo";
import { dataOraItaliana, durataLeggibile } from "@/lib/demo-promemoria/calcoli";
import { ETICHETTA_ESITO } from "@/lib/demo-promemoria/tipi";
import { Badge, Pannello } from "../../../_componenti/elementi";
import { EsitoLettura, PallinoComunicazione, TestataGestioneDemo } from "../../../_componenti/gestione-demo/comuni";

export const metadata: Metadata = { title: "Prenotazioni · Gestione Demo" };
export const dynamic = "force-dynamic";

const VISTE: { id: FiltroPrenotazioni["vista"]; etichetta: string }[] = [
  { id: "prossime", etichetta: "Prossime" },
  { id: "passate", etichetta: "Passate" },
  { id: "annullate", etichetta: "Annullate" },
  { id: "prova", etichetta: "Prove" },
  { id: "tutte", etichetta: "Tutte" },
];

export default async function PaginaPrenotazioni({ searchParams }: { searchParams: Promise<{ vista?: string; q?: string }> }) {
  await richiediAdminPagina();
  const filtro = filtroDaParametri(await searchParams);
  const lettura = await leggiPrenotazioni(filtro, new Date().getTime());
  const url = (vista: string) => `/gestione-demo/prenotazioni?vista=${vista}${filtro.testo ? `&q=${encodeURIComponent(filtro.testo)}` : ""}`;
  return (
    <>
      <TestataGestioneDemo attiva="prenotazioni" sottotitolo="Ogni prenotazione letta da Google Calendar con lo stato delle cinque comunicazioni" />
      <div className="cn-barra-strumenti" style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", marginBottom: 14 }}>
        <nav className="cn-filtri" aria-label="Vista">
          {VISTE.map((v) => (
            <Link key={v.id} href={url(v.id)} className={v.id === filtro.vista ? "attivo" : undefined} prefetch={false}>
              {v.etichetta}
            </Link>
          ))}
        </nav>
        <form method="get" className="cn-modulo-linea">
          <input type="hidden" name="vista" value={filtro.vista} />
          <input className="cn-input" name="q" defaultValue={filtro.testo} placeholder="Cerca per email o nome" aria-label="Cerca per email o nome" style={{ width: 240 }} />
          <button type="submit" className="cn-btn piccolo">
            Cerca
          </button>
        </form>
        <a className="cn-btn piccolo" href={`/gestione-demo/esporta?formato=csv&vista=${filtro.vista}`}>
          Esporta CSV
        </a>
        <a className="cn-btn piccolo" href={`/gestione-demo/esporta?formato=pdf&vista=${filtro.vista}`}>
          Esporta PDF
        </a>
      </div>
      {lettura.stato !== "ok" ? (
        <EsitoLettura lettura={lettura} />
      ) : (
        <Pannello titolo={`Prenotazioni (${lettura.dati.length})`}>
          {lettura.dati.length === 0 ? (
            <p className="cn-vuoto">Nessuna prenotazione in questa vista.</p>
          ) : (
            <div className="cn-scorri">
              <table className="cn-tab">
                <thead>
                  <tr>
                    <th>Inizio (ora italiana)</th>
                    <th>Durata</th>
                    <th>Destinatario</th>
                    <th>Stato</th>
                    <th>Comunicazioni 01–05</th>
                    <th>Esito commerciale</th>
                  </tr>
                </thead>
                <tbody>
                  {lettura.dati.map(({ appuntamento: a, cinque }) => (
                    <tr key={a.id} className={a.prova ? "cn-riga-prova" : undefined}>
                      <td className="nowrap">
                        <Link href={`/gestione-demo/prenotazioni/${a.id}`}>{dataOraItaliana(a.inizio)}</Link>
                        {a.versione > 1 && <> <Badge>v{a.versione}</Badge></>}
                        {a.prova && <> <Badge>prova</Badge></>}
                        {a.origine === "storico" && <> <Badge>storico</Badge></>}
                      </td>
                      <td className="nowrap">{durataLeggibile(a.durataMinuti) ?? "—"}</td>
                      <td className="tronca">
                        {a.destinatarioNome ? `${a.destinatarioNome} · ` : ""}
                        {a.destinatarioEmail ?? <Badge tono="avviso">{a.problemaDestinatario ?? "assente"}</Badge>}
                      </td>
                      <td>{a.stato === "annullato" ? <Badge tono="avviso">annullata</Badge> : <Badge tono="ok">confermata</Badge>}</td>
                      <td>
                        <span className="cn-gd-pallini">
                          {cinque.map((x) => (
                            <PallinoComunicazione key={x.tipo} numero={x.numero} c={x.corrente} />
                          ))}
                        </span>
                      </td>
                      <td>{ETICHETTA_ESITO[a.esitoCommerciale]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Pannello>
      )}
    </>
  );
}
