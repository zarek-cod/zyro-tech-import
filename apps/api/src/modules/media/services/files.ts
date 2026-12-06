import { imageSize } from 'image-size';
import { imageFileError, imageRules } from '@zyro/domain';
import { type ApiContext, Problem, bytes } from '../../../core/http';

export async function multipart(c: ApiContext, maxImages = imageRules.maxCount) {
  const contentType = c.req.header('content-type');
  if (!contentType?.startsWith('multipart/form-data;')) throw new Problem(415, 'CONTENT_TYPE', 'Usa un formulario con adjuntos.');
  const body = await bytes(c, maxImages * imageRules.maxBytes + 48 * 1024);
  try { return await new Response(body, { headers: { 'Content-Type': contentType } }).formData(); }
  catch { throw new Problem(400, 'FORM_DATA', 'El formulario de adjuntos no es válido.'); }
}
export async function images(form: FormData, max = 3) {
  const values = form.getAll('photos');
  const reject = (message: string) => new Problem(400, 'IMAGE_INVALID', 'Revisa las fotos.', { photos: message });
  if (values.length > max || values.some(value => typeof value === 'string')) throw reject(`Adjunta hasta ${max} imágenes.`);
  const files = values as File[];
  const error = imageFileError(files);
  if (error) throw reject(error);
  return Promise.all(files.map(async file => {
    const data = new Uint8Array(await file.arrayBuffer());
    try {
      const image = imageSize(data);
      const view = new DataView(data.buffer);
      const valid = image.type === 'png'
        ? view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a && view.getUint32(data.length - 8) === 0x49454e44
        : image.type === 'jpg'
          ? view.getUint16(0) === 0xffd8 && view.getUint16(data.length - 2) === 0xffd9
          : image.type === 'webp' && view.getUint32(0) === 0x52494646 && view.getUint32(4, true) + 8 === data.length;
      const type = image.type === 'jpg' ? 'image/jpeg' : `image/${image.type}`;
      if (!valid || file.type !== type || !image.width || !image.height || image.width * image.height > 24_000_000) throw reject('El contenido, formato o dimensiones de la imagen no son válidos.');
      return { id: crypto.randomUUID(), type, data };
    } catch { throw reject('La foto debe ser un archivo JPG, PNG o WebP válido con hasta 24 megapíxeles.'); }
  }));
}
export async function serve(c: ApiContext, id: string, type: string, publicImage: boolean) {
  const body = await c.env.MEDIA.get(id);
  if (!body) throw new Problem(404, 'MEDIA', 'Archivo no encontrado.');
  return new Response(body.body, { headers: {
    'Content-Type': type, 'Content-Length': String(body.size), 'X-Content-Type-Options': 'nosniff',
    'Cache-Control': publicImage ? 'public, max-age=300' : 'private, no-store',
    'Content-Disposition': publicImage ? 'inline' : `attachment; filename="foto.${type.split('/')[1]}"`,
  } });
}
