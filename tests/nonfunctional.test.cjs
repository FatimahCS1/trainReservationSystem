// Non-functional tests: performance, security and maintainability checks.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

// ---------- minimal in-memory Supabase mock (same idea as the functional tests) ----------
function makeContext() {
  const db = {
    trains: [{ id: 't1', name: 'T', route: 'A-B', standard_seats: 100000, vip_seats: 100000,
      available_standard_seats: 100000, available_vip_seats: 100000, standard_price: 10, vip_price: 30 }],
    passengers: [{ id: 'p1', name: 'P' }], reservations: [], history: []
  };
  let next = 0;
  const client = { from(table) {
    let op = 'select', payload; const filters = [];
    const q = {
      select() { return q; }, eq(k, v) { filters.push([k, v]); return q; },
      update(d) { op = 'update'; payload = d; return q; }, insert(d) { op = 'insert'; payload = d; return q; },
      async run(single) {
        let rows = db[table].filter(r => filters.every(([k, v]) => r[k] === v));
        if (op === 'insert') { const row = { id: 'n' + (++next), ...payload }; db[table].push(row); rows = [row]; }
        if (op === 'update') rows.forEach(r => Object.assign(r, payload));
        if (single && rows.length !== 1) return { data: null, error: { message: 'No matching row' } };
        return { data: JSON.parse(JSON.stringify(single ? rows[0] : rows)), error: null };
      },
      single() { return q.run(true); }, then(a, b) { return q.run(false).then(a, b); }
    };
    return q;
  } };
  const ctx = { supabaseClient: client };
  vm.runInNewContext(fs.readFileSync('data-operations.js', 'utf8'), ctx);
  return { db, ctx };
}

const booking = { passenger_id: 'p1', train_id: 't1', ticket_type: 'Standard', reservation_date: '2026-10-20' };

// ---------- Performance ----------
test('PERFORMANCE: a single booking completes in under 50 ms', async () => {
  const { ctx } = makeContext();
  const start = performance.now();
  await ctx.saveExistingReservation(null, booking);
  const ms = performance.now() - start;
  assert.ok(ms < 50, `booking took ${ms.toFixed(1)} ms`);
});

test('PERFORMANCE: 500 consecutive bookings complete in under 2 seconds', async () => {
  const { db, ctx } = makeContext();
  const start = performance.now();
  for (let i = 0; i < 500; i++) await ctx.saveExistingReservation(null, booking);
  const ms = performance.now() - start;
  assert.equal(db.reservations.length, 500);
  assert.ok(ms < 2000, `500 bookings took ${ms.toFixed(0)} ms`);
});

// ---------- Reliability / data integrity under load ----------
test('RELIABILITY: seat inventory stays consistent after many bookings and cancellations', async () => {
  const { db, ctx } = makeContext();
  for (let i = 0; i < 50; i++) await ctx.saveExistingReservation(null, booking);
  for (const r of db.reservations.slice(0, 20)) await ctx.cancelExistingReservation(r.id);
  assert.equal(db.trains[0].available_standard_seats, 100000 - 30);
});

// ---------- Security (static checks of the source) ----------
const sourceFiles = fs.readdirSync('.').filter(f => /\.(js|html)$/.test(f));

test('SECURITY: no eval() or new Function() in source files', () => {
  for (const f of sourceFiles) {
    const code = fs.readFileSync(f, 'utf8');
    assert.ok(!/\beval\s*\(/.test(code), `${f} uses eval()`);
    assert.ok(!/new\s+Function\s*\(/.test(code), `${f} uses new Function()`);
  }
});

test('SECURITY: no Supabase service-role key or private key committed', () => {
  for (const f of sourceFiles) {
    const code = fs.readFileSync(f, 'utf8');
    assert.ok(!/service_role/i.test(code), `${f} mentions service_role`);
    assert.ok(!/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(code), `${f} contains a private key`);
  }
});

// ---------- Maintainability ----------
test('MAINTAINABILITY: no JavaScript file exceeds 800 lines', () => {
  for (const f of sourceFiles.filter(f => f.endsWith('.js'))) {
    const lines = fs.readFileSync(f, 'utf8').split('\n').length;
    assert.ok(lines <= 800, `${f} has ${lines} lines`);
  }
});

// ---------- Efficiency ----------
test('EFFICIENCY: every HTML page is under 200 KB', () => {
  for (const f of sourceFiles.filter(f => f.endsWith('.html'))) {
    const kb = fs.statSync(f).size / 1024;
    assert.ok(kb < 200, `${f} is ${kb.toFixed(0)} KB`);
  }
});
