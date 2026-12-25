const path = require('path'), fs = require('fs'), es = require('esbuild'); const out = path.join(__dirname, '../dist'); fs.mkdirSync(out, { recursive: true });
es.buildSync({ entryPoints: [path.join(__dirname, 'char-preview.js')], bundle: true, format: 'iife', outfile: out + '/char.js' });
fs.writeFileSync(out + '/char.html', '<!doctype html><meta charset=utf-8><body style="margin:0;background:#000"><canvas id=c style="width:1280px;height:720px;display:block"></canvas><canvas id=s style="display:block"></canvas><script src="char.js"></script>'); console.log('ok');
