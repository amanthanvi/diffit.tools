/**
 * Print a complete HTML document via a hidden iframe.
 *
 * The on-screen diff is virtualized: only the rows near the viewport exist in
 * the DOM, so `window.print()` on the page itself produces whatever happened to
 * be scrolled into view. Printing the standalone export instead is the only way
 * a PDF contains the whole diff.
 *
 * An iframe rather than `window.open` — a popup blocker can refuse the latter
 * even from a click handler, and there is no way to detect that reliably.
 */
export function printHtml(html: string): void {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';

  frame.addEventListener('load', () => {
    const view = frame.contentWindow;
    if (!view) {
      frame.remove();
      return;
    }

    // Removing the frame while the print dialog is open cancels it, so this
    // waits for the dialog to close. `afterprint` does not fire everywhere,
    // hence the timeout as a backstop against leaking one frame per export.
    const cleanup = () => frame.remove();
    view.addEventListener('afterprint', cleanup, { once: true });
    setTimeout(cleanup, 60_000);

    view.focus();
    view.print();
  });

  document.body.append(frame);
  frame.srcdoc = html;
}
