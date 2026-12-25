// node src3d/preview-build.js <stage ids...> -> dist/preview-<ids>.html
const fs = require('fs'), path = require('path'), es = require('esbuild');
const ids = process.argv.slice(2), out = path.join(__dirname, '../dist'); fs.mkdirSync(out, { recursive: true });
const src = fs.readFileSync(path.join(__dirname, 'stage-preview.js'), 'utf8').replace('__STAGES__', '{' + ids.map((i) => i).join(',') + '}');
es.buildSync({ stdin: { contents: ids.map((i) => `import ${i} from './stages/${i}.js';`).join('\n') + src, resolveDir: __dirname }, bundle: true, format: 'iife', outfile: path.join(out, `preview-${ids.join('-')}.js`) });
fs.writeFileSync(path.join(out, `preview-${ids.join('-')}.html`), `<!doctype html><meta charset=utf-8><body style="margin:0;background:#000"><canvas id=c style="width:1280px;height:720px;display:block"></canvas><script src="preview-${ids.join('-')}.js"></script>`);
console.log('ok');
