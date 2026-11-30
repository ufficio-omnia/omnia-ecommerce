import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { leggiDettaglioCliente, leggiGareDelMese, leggiRiferimentoAbbonamento, type GareDelMese } from "@/lib/console/costi";
import { calcolaMeseAbbonamento, offsetDaTesto, periodoDaMeseAbbonamento } from "@/lib/console/mese-abbonamento";
import { calcolaPeriodo, type Periodo } from "@/lib/console/periodo";
import CostiDettaglioVista from "../../../_componenti/costi-dettaglio-vista";

export const metadata: Metadata = { title: "Costi del cliente" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// /costi/<uuid del cliente>, oppure /costi/piattaforma per i costi senza cliente.
// ?p=abbonamento&m=-1: il mese di abbonamento del cliente (0 = in corso, -1 = precedente, …).
export default async function PaginaCostiCliente({
  params,
  searchParams,
}: {
  params: Promise<{ utente: string }>;
  searchParams: Promise<{ p?: string; dal?: string; al?: string; m?: string; prova?: string }>;
}) {
  await richiediAdminPagina();
  const { utente } = await params;
  const piattaforma = utente === "piattaforma";
  if (!piattaforma && !UUID.test(utente)) notFound();

  const parametri = await searchParams;
  const adesso = new Date();
  const riferimento = piattaforma ? null : await leggiRiferimentoAbbonamento(utente);

  let periodo: Periodo;
  let gareDelMese: GareDelMese | null = null;
  if (parametri.p === "abbonamento" && riferimento) {
    periodo = periodoDaMeseAbbonamento(calcolaMeseAbbonamento(riferimento, offsetDaTesto(parametri.m), adesso), adesso);
    gareDelMese = await leggiGareDelMese(utente, periodo, riferimento, adesso);
  } else {
    periodo = calcolaPeriodo(parametri, adesso);
  }

  const includiProva = parametri.prova === "1";
  const dettaglio = await leggiDettaglioCliente(piattaforma ? null : utente, periodo, { includiProva });

  return (
    <CostiDettaglioVista
      periodo={periodo}
      dettaglio={dettaglio}
      piattaforma={piattaforma}
      idUtente={utente}
      includiProva={includiProva}
      conAbbonamento={riferimento !== null}
      gareDelMese={gareDelMese}
    />
  );
}
