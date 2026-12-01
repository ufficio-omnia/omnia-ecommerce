import type { CategoriaGuida } from "./registro-tipi";

// Categorie del Knowledge Center (FASE 05). L'indice mostra una categoria solo se contiene almeno una guida visibile.
export const ETICHETTE_CATEGORIE: Record<CategoriaGuida, string> = {
  "offerta-tecnica": "Offerta tecnica",
  "criteri-punteggi": "Criteri e punteggi",
  "documenti-di-gara": "Documenti di gara",
  personale: "Personale e clausola sociale",
  sostenibilita: "CAM e sostenibilità",
  organizzazione: "Organizzazione dell'ufficio gare",
};
