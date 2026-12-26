const JPEG_MAGIC = [0xff, 0xd8, 0xff];
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47];
const RIFF_MAGIC = [0x52, 0x49, 0x46, 0x46];
const WEBP_MAGIC = [0x57, 0x45, 0x42, 0x50];

const BASE64_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function startsWith(bytes: Uint8Array, magic: number[], offset = 0): boolean {
  if (bytes.length < offset + magic.length) return false;
  return magic.every((value, index) => bytes[offset + index] === value);
}

export function sniffQuickPrintImageFormat(
  bytes: Uint8Array,
): "jpeg" | "png" | "webp" | null {
  if (startsWith(bytes, JPEG_MAGIC)) return "jpeg";
  if (startsWith(bytes, PNG_MAGIC)) return "png";
  if (startsWith(bytes, RIFF_MAGIC) && startsWith(bytes, WEBP_MAGIC, 8)) {
    return "webp";
  }
  return null;
}

export function pngDimensions(
  bytes: Uint8Array,
): { width: number; height: number } | null {
  if (!startsWith(bytes, PNG_MAGIC) || bytes.length < 24) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  if (width === 0 || height === 0) return null;
  return { width, height };
}

function decodeBase64Strict(payload: string): Uint8Array | null {
  const compact = payload.replace(/\s+/g, "");
  if (!compact || compact.length % 4 !== 0) return null;
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(compact)) return null;
  if (compact.includes("=") && !compact.endsWith("=")) return null;

  const output: number[] = [];
  for (let index = 0; index < compact.length; index += 4) {
    const chunk = compact.slice(index, index + 4);
    const padding = chunk.endsWith("==") ? 2 : chunk.endsWith("=") ? 1 : 0;
    const values = chunk
      .slice(0, 4 - padding)
      .split("")
      .map((char) => BASE64_ALPHABET.indexOf(char));
    if (values.some((value) => value < 0)) return null;

    const a = values[0]!;
    const b = values[1] ?? 0;
    const c = values[2] ?? 0;
    const d = values[3] ?? 0;
    output.push((a << 2) | (b >> 4));
    if (padding < 2) output.push(((b & 0x0f) << 4) | (c >> 2));
    if (padding < 1) output.push(((c & 0x03) << 6) | d);
  }
  return Uint8Array.from(output);
}

export type QuickPrintLogo = {
  format: "jpeg" | "png" | "webp";
  bytes: Uint8Array;
};

/**
 * Parses a merchant logo data URI strictly enough for ephemeral PDF use.
 *
 * The MIME label is never trusted: bytes must match a JPEG/PNG/WEBP signature
 * and base64 must be canonical, so a renamed file or malformed inline payload
 * cannot reach `pdf-lib`.
 */
export function decodeQuickPrintLogo(
  uri: string | undefined,
): QuickPrintLogo | null {
  if (!uri) return null;
  const match =
    /^data:image\/(?:png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(
      uri.trim(),
    );
  if (!match) return null;
  const bytes = decodeBase64Strict(match[1]!);
  if (!bytes || bytes.length === 0) return null;
  const format = sniffQuickPrintImageFormat(bytes);
  if (!format) return null;
  return { format, bytes };
}
