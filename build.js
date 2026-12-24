const fs = require('fs');
const path = require('path');
const dir = __dirname;
const code = ['data', 'atlas', 'engine', 'ai', 'sprites', 'stages', 'render', 'audio', 'main'].map((n) => fs.readFileSync(path.join(dir, 'src', n + '.js'), 'utf8')).join('\n');
const page = fs.readFileSync(path.join(dir, 'src/page.html'), 'utf8');
const html = page.replace('/*__CODE__*/', () => code);
const hook = `
window.__errors = [];
window.addEventListener('error', (e) => window.__errors.push(String(e.message) + ' @' + e.lineno));
window.__dbg = { get fight() { return fight; }, get screen() { return screen; }, get run() { return run; }, get pick() { return pick; },
  tick, resume, pause, MF, ctx, canvas, createRenderer, makeStage, resize, animate, drawPose, makeSkin, FR, Assets,
  setTouch(v) { touchMode = v; resize(); updateTouch(); } };`;
fs.mkdirSync(path.join(dir, 'dist'), { recursive: true });
fs.writeFileSync(path.join(dir, 'dist/moonfang-dojo.html'), html);
// GitHub Pages serves this one: a full standalone document with a doctype and tab icon.
const icon = "<link rel=\"icon\" href=\"data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>\u{1F977}</text></svg>\">";
fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html>\n<html lang="en">\n<meta charset="utf-8">\n' + icon + '\n' + html);
fs.writeFileSync(path.join(dir, 'dist/debug.html'), page.replace('<script>', () => '<script>window.MF_BASE = "../assets/";</script>\n<script>').replace('/*__CODE__*/', () => code + hook));
new Function(code); // syntax check
console.log('built', (html.length / 1024).toFixed(1) + ' KB');
