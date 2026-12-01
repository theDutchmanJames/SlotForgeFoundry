// Reads a layered drawing for STL Edit's "Layered drawing to 3D", by its file type.
import { readDxfArt, type Art } from './art.ts';
import { readSvgArt } from './svg.ts';
import { readPdfArt } from './pdf-art.ts';

export async function readArt(name: string, bytes: Uint8Array): Promise<Art> {
  const ext = name.split('.').at(-1)!.toLowerCase(); // split gives one part at least
  const text = () => new TextDecoder('utf-8').decode(bytes);
  if (ext === 'dxf') {
    // DXF from older programs is in the system code page: latin-1 keeps every byte as a character.
    const t = text();
    return readDxfArt(t.includes('�') ? new TextDecoder('latin1').decode(bytes) : t);
  }
  if (ext === 'svg') return readSvgArt(text());
  if (ext === 'ai' || ext === 'pdf') return readPdfArt(bytes);
  throw Error('Choose an SVG, DXF, Illustrator (.ai) or PDF drawing.');
}
