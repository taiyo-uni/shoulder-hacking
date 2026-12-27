import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, '..', 'dist');
const assetsDir = path.join(distDir, 'assets');

const files = fs.readdirSync(assetsDir);
const cssFile = files.find((f) => f.endsWith('.css'));
const jsFile = files.find((f) => f.endsWith('.js'));

if (!cssFile || !jsFile) {
  throw new Error('Expected built CSS and JS files in dist/assets');
}

const css = fs.readFileSync(path.join(assetsDir, cssFile), 'utf8');
const js = fs
  .readFileSync(path.join(assetsDir, jsFile), 'utf8')
  .replace(/<\/script/gi, '<\\/script');

const html = `<!doctype html>
<html lang="ja">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <meta name="description" content="カフェで隣の席のPC画面を覗き見し、制限時間内にパスワードを解析する2Dステルス・タイミングゲーム" />
    <title>SHOULDER HACK // STAGE 01: CAFE</title>
    <style>${css}</style>
  </head>
  <body>
    <div id="root"></div>
    <script type="module">${js}</script>
  </body>
</html>
`;

const outPath = path.join(distDir, 'shoulder-hack-stage1.html');
fs.writeFileSync(outPath, html, 'utf8');
console.log(
  `Bundled single-file HTML: ${outPath} (${(Buffer.byteLength(html, 'utf8') / 1024).toFixed(1)} kB)`
);
