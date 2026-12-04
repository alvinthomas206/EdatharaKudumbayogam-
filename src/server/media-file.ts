import sharp from 'sharp';
import { PDFArray, PDFDict, PDFDocument, PDFName } from 'pdf-lib';

export const maxBytes = 4 * 1024 * 1024;

export async function uploadBody(request: Request): Promise<Buffer | null> {
    if (!request.body || Number(request.headers.get('content-length')) > maxBytes) return null;
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done) return Buffer.concat(chunks, size);
            size += value.byteLength;
            if (size > maxBytes) {
                await reader.cancel();
                return null;
            }
            chunks.push(value);
        }
    } finally {
        reader.releaseLock();
    }
}

export function format(body: Buffer): { contentType: string; extension: string } | null {
    if (body.length >= 4 && body[0] === 255 && body[1] === 216 && body[2] === 255) {
        return { contentType: 'image/jpeg', extension: 'jpg' };
    }
    if (body.length >= 8 && body.toString('hex', 0, 8) === '89504e470d0a1a0a') {
        return { contentType: 'image/png', extension: 'png' };
    }
    if (body.toString('ascii', 0, 4) === 'RIFF' && body.toString('ascii', 8, 12) === 'WEBP') {
        return { contentType: 'image/webp', extension: 'webp' };
    }
    if (body.toString('ascii', 0, 5) === '%PDF-') {
        return { contentType: 'application/pdf', extension: 'pdf' };
    }
    return null;
}


const activePdfKeys = ['AA', 'JS', 'JavaScript', 'EmbeddedFiles', 'RichMedia', 'XFA', 'Collection'].map(PDFName.of);
const unsafePdfActions = new Set(['/JavaScript', '/Launch', '/SubmitForm', '/ImportData', '/GoToR', '/GoToE', '/Rendition']);

export async function validateFile(data: Buffer, extension: string): Promise<Uint8Array<ArrayBuffer> | null> {
    try {
        if (extension === 'txt') {
            const text = new TextDecoder('utf-8', { fatal: true }).decode(data);
            const invalidControl = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(text);
            if (invalidControl || !text.trim()) return null;
            return new Uint8Array(new TextEncoder().encode(text));
        }
        if (extension === 'pdf') {
            const pdf = await PDFDocument.load(data, { throwOnInvalidObject: true, updateMetadata: false });
            const openAction = pdf.catalog.lookup(PDFName.of('OpenAction'));
            if (!pdf.getPageCount() || (openAction && !(openAction instanceof PDFArray))) return null;
            for (const [, object] of pdf.context.enumerateIndirectObjects()) {
                if (!(object instanceof PDFDict)) continue;
                if (activePdfKeys.some((key) => object.has(key)) ||
                    unsafePdfActions.has(object.lookup(PDFName.of('S'))?.toString() ?? '')) return null;
            }
            return new Uint8Array(await pdf.save());
        }

        const image = sharp(data, { limitInputPixels: 36_000_000, failOn: 'warning' }).autoOrient();
        const safe = await image.toFormat(extension === 'jpg' ? 'jpeg' : extension === 'png' ? 'png' : 'webp').toBuffer();
        return new Uint8Array(safe);
    } catch {
        return null;
    }
}
