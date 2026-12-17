import type { Metadata } from "next";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { configurazioneDeploy, leggiCruscotto } from "@/lib/console/gestione-demo";
import CruscottoVista from "../../_componenti/gestione-demo/cruscotto-vista";
import { EsitoLettura, TestataGestioneDemo } from "../../_componenti/gestione-demo/comuni";
import { PulsanteSincronizza } from "../../_componenti/gestione-demo/pulsanti";

export const metadata: Metadata = { title: "Gestione Demo" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Il controllo admin sta qui oltre che nel layout: il layout non si riesegue nelle navigazioni interne.
export default async function PaginaGestioneDemo() {
  await richiediAdminPagina();
  const adessoMs = new Date().getTime();
  const lettura = await leggiCruscotto(adessoMs);
  return (
    <>
      <TestataGestioneDemo
        attiva="cruscotto"
        sottotitolo="Prenotazioni delle demo da Google Calendar (sola lettura) e i quattro promemoria inviati da OMNIA AI con Resend"
        azioni={<PulsanteSincronizza />}
      />
      {lettura.stato === "ok" ? <CruscottoVista d={lettura.dati} conf={configurazioneDeploy()} adessoMs={adessoMs} /> : <EsitoLettura lettura={lettura} />}
    </>
  );
}
