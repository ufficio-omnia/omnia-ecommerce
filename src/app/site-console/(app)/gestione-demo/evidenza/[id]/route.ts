import { NextResponse } from "next/server";
import { richiediAdminPagina } from "@/lib/console/accesso";
import { archivioConsole } from "@/lib/console/gestione-demo";

// «Visualizza evidenza»: il file caricato a mano, dal bucket PRIVATO «demo-evidenze», sempre come ALLEGATO (mai interpretato dal browser
// nella pagina della console), con l'impronta SHA-256 registrata all'arrivo nell'intestazione, per confrontarla.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  await richiediAdminPagina();
  const { id } = await params;
  if (!UUID.test(id)) return new NextResponse("Non trovata", { status: 404 });
  const a = archivioConsole();
  const e = await a.evidenzaPerId(id).catch(() => null);
  if (!e || !e.percorsoFile) return new NextResponse("Non trovata", { status: 404 });
  const contenuto = await a.scaricaFile(e.percorsoFile);
  if (!contenuto) return new NextResponse("File non disponibile", { status: 404 });
  const nome = (e.nomeFile ?? "evidenza").replace(/[^\w.\- ]/g, "_");
  return new NextResponse(Buffer.from(contenuto), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${nome}"; filename*=UTF-8''${encodeURIComponent(e.nomeFile ?? "evidenza")}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
      ...(e.sha256 ? { "X-Evidenza-Sha256": e.sha256 } : {}),
    },
  });
}
