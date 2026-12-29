/**
 * Birden fazla kanıt, mevcut metin kolonunda (`screenshot_url`, `proof`)
 * satır satır saklanır. Tek kanıtlı eski kayıtlar aynen korunur.
 */
export const MAX_PROOFS = 20;

const HTTP_RE = /^https?:\/\//i;
const TRON_TXID_RE = /^[0-9a-f]{64}$/i;

export function parseProofs(value: string | null | undefined): string[] {
  const out: string[] = [];
  for (const line of (value ?? "").split(/\r?\n/)) {
    const v = line.trim();
    if (v && !out.includes(v)) out.push(v);
  }
  return out;
}

/** Kullanıcının yapıştırdığı metin: birden fazla URL boşlukla ayrılmış olabilir. */
export function parseProofInput(input: string): string[] {
  const v = input.trim();
  if (!v) return [];
  const parts = v.split(/\s+/);
  if (parts.length > 1 && parts.every((p) => HTTP_RE.test(p) || TRON_TXID_RE.test(p))) {
    return parseProofs(parts.join("\n"));
  }
  return parseProofs(v);
}

export function serializeProofs(items: string[]): string {
  return parseProofs(items.join("\n")).join("\n");
}

export function appendProofs(value: string | null | undefined, added: string[]): string {
  return serializeProofs([...parseProofs(value), ...added]);
}

export function removeProof(value: string | null | undefined, item: string): string {
  return serializeProofs(parseProofs(value).filter((p) => p !== item));
}

export function isProofUrl(item: string): boolean {
  return HTTP_RE.test(item);
}

export function isTronTxid(item: string): boolean {
  return TRON_TXID_RE.test(item.trim());
}

export function isProofImage(item: string): boolean {
  if (!HTTP_RE.test(item)) return false;
  return (
    /\.(png|jpe?g|gif|webp)(\?|#|$)/i.test(item) ||
    /supabase\.co\/storage/i.test(item) ||
    /gyazo\.com\/[0-9a-f]{32}/i.test(item)
  );
}

/** Gyazo sayfa linkini görsel URL’sine çevir. */
export function proofPreviewSrc(item: string): string {
  const g = item.match(/gyazo\.com\/([0-9a-f]{32})/i);
  return g ? `https://i.gyazo.com/${g[1]}.png` : item;
}

/** Açılabilir link; serbest metin için null. */
export function proofHref(item: string): string | null {
  if (HTTP_RE.test(item)) return item;
  if (isTronTxid(item)) return `https://tronscan.org/#/transaction/${item.trim()}`;
  return null;
}
