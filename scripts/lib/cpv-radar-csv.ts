// Lettura del file CPV approvato (separatore «;», intestazione codice_cpv;codice_cpv_8_cifre;descrizione;settore;ricerca, eventuale BOM,
// righe CRLF). Usata dal generatore (scripts/genera-cpv-radar.ts) e dal controllo di corrispondenza (scripts/verifica-radar-fondamenta.ts).
//
// Colonna «ricerca» (fase B5, decisione dell'utente D-B5-02 del 19/11/2026): «si» = il codice entra nelle query delle fonti (TED), «no» = il
// codice serve SOLO a classificare le gare arrivate per altre vie (codici di installazione e codici che valgono solo con il contesto).
import fs from "fs";

export type RigaCsvCpv = { codice: string; cpv: string; descrizione: string; settore: string; ricerca: boolean };

// Cifra di controllo del CPV (Regolamento (CE) n. 213/2008): somma delle 8 cifre pesate 3, 7, 1, 3, 7, 1, 3, 7, modulo 10. Verificata su
// tutti i codici del file e sull'Allegato I in italiano (src/lib/seo/strumenti/cpv-2008-it.json).
export function cifraDiControlloCpv(cpv: string): number {
  const pesi = [3, 7, 1, 3, 7, 1, 3, 7];
  return [...cpv].reduce((s, c, i) => s + Number(c) * pesi[i], 0) % 10;
}

export function leggiCsvCpvSettori(percorso: string): RigaCsvCpv[] {
  const testo = fs.readFileSync(percorso, "utf-8").replace(/^﻿/, "");
  const righe = testo.split(/\r?\n/).filter((r) => r.trim() !== "");
  const intestazione = righe.shift()?.split(";").map((c) => c.trim());
  if (JSON.stringify(intestazione) !== JSON.stringify(["codice_cpv", "codice_cpv_8_cifre", "descrizione", "settore", "ricerca"])) {
    throw new Error(`Intestazione inattesa nel file CPV: ${JSON.stringify(intestazione)}`);
  }
  return righe.map((r, i) => {
    const campi = r.split(";").map((c) => c.trim());
    if (campi.length !== 5 || campi.some((c) => c === "")) throw new Error(`Riga ${i + 2} del file CPV non valida: ${r}`);
    const [codice, cpv, descrizione, settore, ricerca] = campi;
    if (!/^\d{8}-\d$/.test(codice) || !/^\d{8}$/.test(cpv) || !codice.startsWith(cpv)) throw new Error(`Codice CPV non valido alla riga ${i + 2}: ${codice} / ${cpv}`);
    if (Number(codice.slice(9)) !== cifraDiControlloCpv(cpv)) throw new Error(`Cifra di controllo errata alla riga ${i + 2}: ${codice}`);
    if (ricerca !== "si" && ricerca !== "no") throw new Error(`Colonna «ricerca» non valida alla riga ${i + 2} (si o no): ${ricerca}`);
    return { codice, cpv, descrizione, settore, ricerca: ricerca === "si" };
  });
}
