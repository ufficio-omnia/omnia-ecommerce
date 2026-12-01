"use client";

import { useEffect } from "react";

// Nell'iframe dell'anteprima il tema del sito è quello di base (chiaro): l'attributo vale solo per il documento dell'iframe.
export default function TemaAnteprima() {
  useEffect(() => {
    document.documentElement.dataset.tema = "chiaro";
    document.body.style.background = "transparent";
  }, []);
  return null;
}
