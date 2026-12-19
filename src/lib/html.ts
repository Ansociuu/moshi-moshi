/**
 * Escapes HTML special characters for Telegram parse_mode="HTML".
 */
export function escapeHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function bold(input: string): string {
  return `<b>${escapeHtml(input)}</b>`;
}

export function italic(input: string): string {
  return `<i>${escapeHtml(input)}</i>`;
}

export function code(input: string): string {
  return `<code>${escapeHtml(input)}</code>`;
}
