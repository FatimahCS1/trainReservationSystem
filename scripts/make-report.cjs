// Converts the JUnit XML produced by `node --test` into a readable HTML report.
const fs = require('node:fs');
const files = { Functional: 'test-report/functional.xml', 'Non-functional': 'test-report/nonfunctional.xml' };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let rows = '', total = 0, failed = 0;
for (const [suite, file] of Object.entries(files)) {
  if (!fs.existsSync(file)) continue;
  const xml = fs.readFileSync(file, 'utf8');
  for (const m of xml.matchAll(/<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g)) {
    const name = (/name="([^"]*)"/.exec(m[1]) || [])[1] || '';
    const time = (/time="([^"]*)"/.exec(m[1]) || [])[1] || '0';
    const fail = /<failure/.test(m[3] || '');
    total++; if (fail) failed++;
    rows += `<tr class="${fail ? 'f' : 'p'}"><td>${suite}</td><td>${esc(name.replace(/&#10;/g, ' '))}</td><td>${(+time * 1000).toFixed(1)} ms</td><td>${fail ? 'FAIL' : 'PASS'}</td></tr>`;
  }
}
const html = `<!doctype html><meta charset="utf-8"><title>Test Report</title>
<style>body{font-family:Arial;margin:2rem}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px 10px;text-align:left}
th{background:#222;color:#fff}tr.p td:last-child{color:#0a7d2c;font-weight:bold}tr.f td:last-child{color:#c00;font-weight:bold}</style>
<h1>Train Reservation System - Automated Test Report</h1>
<p>Generated: ${new Date().toISOString()}<br>Total: <b>${total}</b> &nbsp; Passed: <b>${total - failed}</b> &nbsp; Failed: <b>${failed}</b></p>
<table><tr><th>Type</th><th>Test</th><th>Time</th><th>Result</th></tr>${rows}</table>`;
fs.writeFileSync('test-report/report.html', html);
console.log(`Report written: ${total} tests, ${failed} failed`);
