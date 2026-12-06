import { readFile } from 'node:fs/promises';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import type { AstroIntegration } from 'astro';
import { expoUpdateDisclosure } from './src/privacy.ts';

const privacySurfaces = ['privacy/index.html', 'llms.txt'];

function plainText(html: string): string {
  return html
    .replaceAll('&#39;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&');
}

const privacyAgreement: AstroIntegration = {
  name: 'privacy-agreement',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      for (const surface of privacySurfaces) {
        const text = plainText(await readFile(new URL(surface, dir), 'utf8'));
        if (!text.includes(expoUpdateDisclosure))
          throw new Error(
            `${surface} does not state the Expo Update disclosure from src/privacy.ts; render expoUpdateDisclosure there instead of its own wording, because the privacy page and the machine-readable index must declare the same data and purposes.`,
          );
      }
    },
  },
};

export default defineConfig({
  site: 'https://porcelain.fabiofiorita.com',
  devToolbar: { enabled: false },
  integrations: [privacyAgreement],
  vite: {
    plugins: [tailwindcss()],
  },
});
