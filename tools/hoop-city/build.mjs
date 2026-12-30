// Bundles the game into one self-contained HTML file. Usage: node tools/hoop-city/build.mjs [entry] [out]
import { mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const here = dirname(fileURLToPath(import.meta.url)),
  root = resolve(here, '../..');
const req = createRequire(process.env.ESBUILD_FROM || join(here, 'x.js'));
const esbuild = req('esbuild');
const entry = process.argv[2] ? resolve(process.argv[2]) : join(here, 'src/main.js'),
  out = process.argv[3] ? resolve(process.argv[3]) : join(root, 'hoops-nation.html');
const bundle = f =>
  esbuild
    .build({
      entryPoints: [f],
      bundle: true,
      format: 'iife',
      minify: !process.env.DEV,
      write: false,
      target: 'es2021',
      legalComments: 'none',
      alias: { three: join(root, 'vendor/three-r170.module.min.js') },
    })
    .then(r => r.outputFiles[0].text.replaceAll('</script', '<\\/script'));
const js = await bundle(entry),
  b64 = f => readFileSync(f).toString('base64');
const tex = readdirSync(join(here, 'assets/tex'))
  .filter(f => f.endsWith('.webp'))
  .map(f => {
    const n = f.replace('.webp', '');
    return `<script type="text/plain" id="tex-${n}" data-tex="${n}">${b64(join(here, 'assets/tex', f))}</script>`;
  })
  .join('\n');
const put = (s, k, v) => s.split(k).join(v);
let html = readFileSync(join(here, 'src/index.html'), 'utf8');
const font = w =>
  `@font-face{font-family:"Barlow Condensed";font-weight:${w};font-display:block;src:url(data:font/woff2;base64,${b64(join(here, `assets/fonts/bc${w}.woff2`))}) format("woff2")}`;
const fonts = font(600) + font(800);
html = put(html, '/*CSS*/', fonts + readFileSync(join(here, 'src/style.css'), 'utf8'));
html = put(html, '<!--ASSETS-->', `<script type="text/plain" id="asset-human">${b64(join(here, 'assets/human.bin.gz'))}</script>\n${tex}`);
html = put(html, '<!--JS-->', `<script>\n${js}\n</script>`);
writeFileSync(out, html);
console.log(out, (html.length / 1048576).toFixed(2) + ' MB', 'js ' + ((js.length / 1024) | 0) + ' KB');

// The small page a phone opens to become a controller. It is not a game, so it lives outside the root.
if (!process.argv[2]) {
  const page = join(root, 'controller/hoop-city.html');
  let p = readFileSync(join(here, 'src/pad/index.html'), 'utf8');
  p = put(p, '/*CSS*/', fonts + readFileSync(join(here, 'src/pad/pad.css'), 'utf8'));
  p = put(p, '<!--JS-->', `<script>\n${await bundle(join(here, 'src/pad/pad.js'))}\n</script>`);
  mkdirSync(dirname(page), { recursive: true });
  writeFileSync(page, p);
  console.log(page, ((p.length / 1024) | 0) + ' KB');
}
