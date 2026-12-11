import type { ExportFile } from "./designFormats";

const crcTable = Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  return crc >>> 0;
});
function crc32(data: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of data) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Deterministic, UTF-8 ZIP storage for small text packages, with no compression dependency. */
export function zipTextFiles(files: readonly ExportFile[]): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const entries = files.map(file => {
    if (!/^[a-zA-Z0-9._-]+$/.test(file.name)) throw new Error("Invalid export filename.");
    const name = encoder.encode(file.name), content = encoder.encode(file.content);
    return { name, content, crc: crc32(content) };
  });
  if (new Set(files.map(file => file.name)).size !== files.length || files.length > 65535) throw new Error("Invalid ZIP entries.");
  const localSize = entries.reduce((sum, entry) => sum + 30 + entry.name.length + entry.content.length, 0);
  const centralSize = entries.reduce((sum, entry) => sum + 46 + entry.name.length, 0);
  const bytes = new Uint8Array(localSize + centralSize + 22), view = new DataView(bytes.buffer);
  let local = 0, central = localSize;
  const word = (offset: number, value: number) => view.setUint16(offset, value, true);
  const long = (offset: number, value: number) => view.setUint32(offset, value, true);
  for (const entry of entries) {
    long(local, 0x04034b50); word(local + 4, 20); word(local + 6, 0x0800); word(local + 12, 0x0021);
    long(local + 14, entry.crc); long(local + 18, entry.content.length); long(local + 22, entry.content.length); word(local + 26, entry.name.length);
    bytes.set(entry.name, local + 30); bytes.set(entry.content, local + 30 + entry.name.length);
    long(central, 0x02014b50); word(central + 4, 20); word(central + 6, 20); word(central + 8, 0x0800); word(central + 14, 0x0021);
    long(central + 16, entry.crc); long(central + 20, entry.content.length); long(central + 24, entry.content.length); word(central + 28, entry.name.length); long(central + 42, local);
    bytes.set(entry.name, central + 46);
    local += 30 + entry.name.length + entry.content.length;
    central += 46 + entry.name.length;
  }
  long(central, 0x06054b50); word(central + 8, entries.length); word(central + 10, entries.length); long(central + 12, centralSize); long(central + 16, localSize);
  return bytes;
}
