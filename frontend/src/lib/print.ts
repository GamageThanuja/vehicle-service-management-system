import { api } from '@/lib/api';

/**
 * Fetches a generated PDF and either saves it or sends it straight to the print dialog.
 *
 * Auto-print renders the blob in a hidden iframe and calls `print()` on it. The browser still
 * owns the dialog — a web page cannot pick the printer or force the copy count, which is why
 * the print profile drives page setup and repeats server-side instead.
 */
export async function fetchPdf(
  url: string,
  filename: string,
  opts: { autoPrint?: boolean } = {},
): Promise<void> {
  const res = await api.get(url, { responseType: 'blob' });
  const objectUrl = URL.createObjectURL(res.data as Blob);

  if (!opts.autoPrint) {
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(objectUrl);
    return;
  }

  const frame = document.createElement('iframe');
  frame.style.position = 'fixed';
  frame.style.right = '0';
  frame.style.bottom = '0';
  frame.style.width = '0';
  frame.style.height = '0';
  frame.style.border = '0';
  frame.src = objectUrl;

  frame.onload = () => {
    try {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    } catch {
      // Some browsers refuse to print a cross-origin-ish blob frame; fall back to saving so
      // the user still ends up with the document.
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = filename;
      a.click();
    }
    // Leave the frame alive long enough for the dialog to read it, then clean up.
    window.setTimeout(() => {
      frame.remove();
      URL.revokeObjectURL(objectUrl);
    }, 60_000);
  };

  document.body.appendChild(frame);
}
