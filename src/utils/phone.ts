/**
 * Extracts up to 10 local Indian mobile digits from user input, stripping a
 * leading 91/+91 country prefix when pasted.
 */
export function extractIndianPhoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) {
    return digits.slice(2, 12);
  }
  return digits.slice(0, 10);
}

/**
 * Validates a 10-digit Indian phone number (with optional +91 prefix) and
 * returns "+91XXXXXXXXXX". Returns "" for empty strings and null when invalid.
 */
export function normalizeIndianPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/\D/g, '');
  const localDigits =
    digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  if (!/^\d{10}$/.test(localDigits)) {
    return null;
  }
  return `+91${localDigits}`;
}
