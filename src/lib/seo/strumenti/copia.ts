// Copia negli appunti per gli strumenti gratuiti: prima l'API degli appunti (solo in contesto sicuro), poi il metodo classico.
// Nessun valore lascia il browser: il testo va solo negli appunti dell'utente.
export async function copiaTesto(testo: string): Promise<boolean> {
  try {
    if (window.isSecureContext && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(testo);
      return true;
    }
  } catch {
    /* si prova il metodo classico */
  }
  try {
    const area = document.createElement("textarea");
    area.value = testo;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}
