import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { leggiPrenotazione } from "@/lib/console/gestione-demo";
import { EsitoLettura, TestataGestioneDemo } from "../../../../_componenti/gestione-demo/comuni";
import PrenotazioneVista from "../../../../_componenti/gestione-demo/prenotazione-vista";

export const metadata: Metadata = { title: "Prenotazione · Gestione Demo" };
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PaginaPrenotazione({ params }: { params: Promise<{ id: string }> }) {
  await richiediAdminPagina();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const lettura = await leggiPrenotazione(id);
  if (lettura.stato !== "ok") {
    return (
      <>
        <TestataGestioneDemo attiva="prenotazioni" sottotitolo="Scheda della prenotazione" />
        <EsitoLettura lettura={lettura} />
      </>
    );
  }
  if (!lettura.dati) notFound();
  return <PrenotazioneVista d={lettura.dati} />;
}
