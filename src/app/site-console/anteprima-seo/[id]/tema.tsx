"use client";

import { useEffect } from "react";

// Nell'iframe dell'anteprima il tema del sito è quello di base (chiaro): l'attributo vale solo per il documento dell'iframe.
// I collegamenti interni del contenuto sono percorsi del SITO (/guide, /demo…): sul dominio della console non esistono, quindi un clic
// apre la pagina pubblica corrispondente in una nuova scheda invece di navigare dentro la console.
export default function TemaAnteprima() {
  useEffect(() => {
    document.documentElement.dataset.tema = "chiaro";
    document.body.style.background = "transparent";
    const clic = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest("a");
      const href = a?.getAttribute("href");
      if (!href || !href.startsWith("/") || href.startsWith("//")) return;
      e.preventDefault();
      e.stopPropagation();
      window.open(`https://omnia-ai.it${href}`, "_blank", "noopener,noreferrer");
    };
    document.addEventListener("click", clic, true);
    return () => document.removeEventListener("click", clic, true);
  }, []);
  return null;
}
