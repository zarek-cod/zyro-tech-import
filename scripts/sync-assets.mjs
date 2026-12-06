import { cp, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const variants = ['horizontal.webp','horizontal-light.webp','symbol.webp','symbol-light.webp','vertical.webp','vertical-light.webp',
  'icon-48.png','icon-192.png','icon-512.png','social-v2.webp'];
for (const app of ['storefront','admin','lab']) {
  const out = resolve(root, 'apps', app, 'public', 'brand');
  await mkdir(out, { recursive: true });
  await cp(resolve(root, 'assets/brand/logo.webp'), resolve(out, 'logo.webp'));
  for (const image of variants) await cp(resolve(root,'assets/brand',image),resolve(out,image));
  if (app !== 'lab') await cp(resolve(root,'assets/editorial'),resolve(root,'apps',app,'public','editorial'),{recursive:true});
  else {
    const editorial=resolve(root,'apps','lab','public','editorial');
    await mkdir(editorial,{recursive:true});
    await cp(resolve(root,'assets/editorial/navidad.webp'),resolve(editorial,'navidad.webp'));
  }
}
