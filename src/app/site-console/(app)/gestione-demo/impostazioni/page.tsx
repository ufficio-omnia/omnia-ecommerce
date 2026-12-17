import type { Metadata } from "next";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { configurazioneDeploy, leggiImpostazioniConsole, modalitaEffettiva } from "@/lib/console/gestione-demo";
import { EsitoLettura, TestataGestioneDemo } from "../../../_componenti/gestione-demo/comuni";
import ImpostazioniVista from "../../../_componenti/gestione-demo/impostazioni-vista";

export const metadata: Metadata = { title: "Impostazioni · Gestione Demo" };
export const dynamic = "force-dynamic";
// verifica dei collegamenti, sincronizzazione manuale e invio di prova fanno chiamate di rete con tempi massimi di 15-20 secondi
export const maxDuration = 60;

export default async function PaginaImpostazioniGestioneDemo() {
  await richiediAdminPagina();
  const lettura = await leggiImpostazioniConsole();
  return (
    <>
      <TestataGestioneDemo attiva="impostazioni" sottotitolo="Interruttori, arresto di emergenza, modelli, prove e collegamenti. Ogni modifica resta nel registro di audit." />
      {lettura.stato === "ok" ? (
        <ImpostazioniVista imp={lettura.dati.impostazioni} conf={configurazioneDeploy()} modalita={modalitaEffettiva(lettura.dati.impostazioni)} prove={lettura.dati.prove} />
      ) : (
        <EsitoLettura lettura={lettura} />
      )}
    </>
  );
}
