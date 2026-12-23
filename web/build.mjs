import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'

// The same Go source feeds the offline example and the API, including prompts.
const example = execFileSync('go', ['run', './cmd/example'], { encoding: 'utf8' }).trim()
const { outputFiles } = await build({
  entryPoints: ['web/main.tsx'],
  bundle: true,
  minify: true,
  write: false,
  outdir: 'bundle',
  target: 'es2022',
  jsx: 'automatic',
  legalComments: 'inline',
  loader: { '.woff2': 'dataurl' },
  define: { 'process.env.NODE_ENV': '"production"', __EXAMPLE__: example },
})
const code = outputFiles.find((f) => f.path.endsWith('.js')).text
const css = outputFiles.find((f) => f.path.endsWith('.css')).text
const notices = await Promise.all(
  [
    'react',
    'react-dom',
    'scheduler',
    'lucide-react',
    '@fontsource-variable/manrope',
    '@fontsource-variable/dm-sans',
  ].map(
    async (name) => name + '\n' + (await readFile('node_modules/' + name + '/LICENSE', 'utf8')),
  ),
)
const html = `<!doctype html>
<html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><title>DriftLab · Perbandingan eksperimen</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%23534bdf'/%3E%3Cpath stroke='white' stroke-width='3' fill='none' d='M6 16H12C19 16 14 8 24 8M12 16C19 16 14 24 24 24'/%3E%3C/svg%3E">
<style>${css}</style></head>
<body><div id="root"></div><noscript>Aktifkan JavaScript untuk membuka DriftLab.</noscript>
<script>${code.replace(/<\/script/gi, '<\\/script')}</script>
<!--${notices.join('\n\n').replaceAll('--', '- -')}-->
</body></html>`
await writeFile('Demo.html', html)
console.log('Demo.html  ' + Math.ceil(Buffer.byteLength(html) / 1024) + ' KiB')
