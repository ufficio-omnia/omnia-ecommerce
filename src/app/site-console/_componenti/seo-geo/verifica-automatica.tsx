"use client";

// Fase 2 della pubblicazione (FASE 08 BIS): appena la pagina mostra un'operazione «da verificare», la verifica dell'URL parte da sola,
// UNA volta, con una seconda azione del server (dopo che l'invalidazione della cache della prima azione è diventata effettiva). Poi la
// pagina si aggiorna con l'esito reale. Nessuna regola qui: l'azione ricontrolla l'amministratore.
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { verificaPubblicazione } from "../../azioni/seo-cms";

export default function VerificaAutomatica({ pubblicazione, contenuto }: { pubblicazione: number; contenuto: string }) {
  const router = useRouter();
  const avviata = useRef(false);
  const [esito, setEsito] = useState<string | null>(null);
  const [, avvia] = useTransition();
  useEffect(() => {
    if (avviata.current) return;
    avviata.current = true;
    avvia(async () => {
      const r = await verificaPubblicazione(pubblicazione, contenuto);
      setEsito(r.messaggio);
      router.refresh();
    });
  }, [pubblicazione, contenuto, router]);
  return (
    <small role="status" aria-live="polite">
      {esito ?? "verifica dell'URL in corso…"}
    </small>
  );
}
