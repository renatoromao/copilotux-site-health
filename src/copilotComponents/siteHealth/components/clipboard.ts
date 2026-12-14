/** Copies text; falls back to a hidden textarea when the async API is blocked (iframes). */
export async function copyText(text: string, doc: Document): Promise<boolean> {
  try {
    const nav: Navigator | undefined = doc.defaultView?.navigator;
    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through
  }
  try {
    const area: HTMLTextAreaElement = doc.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    doc.body.appendChild(area);
    area.select();
    const ok: boolean = doc.execCommand('copy');
    doc.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}
