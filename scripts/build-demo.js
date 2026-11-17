// Publish the original interactive hackathon snapshot as the public homepage.
// All figures are synthetic. No credentials or upstream API calls are required.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(root, 'dashboard.html'), 'utf8');
const match = source.match(/<script id="snapshot-data" type="application\/json">([\s\S]*?)<\/script>/);
if (!match) throw new Error('The demo snapshot is missing.');
const data = JSON.parse(match[1]);
if (!data.info.creatives.length || !Object.keys(data.daily).length) throw new Error('The demo dataset is empty.');
const files = [...new Set(source.match(/dashboard_files\/previews\/[\w.-]+/g) || [])];
for (const file of files) {
  if (!fs.existsSync(path.join(root, file))) throw new Error(`Missing creative preview: ${file}`);
}

// Keep the original layout and every offline reporting interaction. Hide only
// controls that require a server connection, rather than offer broken demo actions.
const demoStyle = `<style>
[data-view="settings"], [data-view="connect"], [data-refresh], .aibtn { display:none!important; }
</style>`;
// Detail metrics are frozen for the default model/window. The comparison chart
// retains the separate five-model attribution dataset bundled in the snapshot.
data.info.twModels = [data.info.defaultModel];
const dataStart = match.index + match[0].indexOf('>') + 1;
let html = source.slice(0, dataStart) + JSON.stringify(data).replace(/</g, '\\u003c') + source.slice(dataStart + match[1].length);
html = html.replace('</head>', `${demoStyle}</head>`);
html = html.replace('Click for the live dashboard.', 'Synthetic demo data; not actual Fabergé campaign results.');
html = html.replace("a.href = DATA.live;", "a.href = '#view=data';");
html = html.replace("a.target = '_blank';", "a.target = '_self';");
html = html.replace("a.textContent = 'Snapshot · '", "a.textContent = 'Demo · '");
fs.mkdirSync(path.join(root, 'public'), { recursive: true });
fs.writeFileSync(path.join(root, 'public/index.html'), html);
for (const file of files) {
  const target = path.join(root, 'public', file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  // Preview filenames are content hashes, so existing assets can be reused.
  if (!fs.existsSync(target)) {
    fs.copyFileSync(path.join(root, file), target);
  }
}
console.log(`Demo ready: ${data.info.creatives.length} creatives, ${data.info.weeks.length} weeks, ${files.length} previews. Data through ${data.info.dataThrough}.`);
