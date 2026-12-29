/**
 * Botão "Limpar dados de exemplo": remove só a demonstração do seed,
 * preserva cliente real e pode ser chamado de novo sem apagar nada.
 *   node scripts/test-limpar-dados-exemplo.mjs
 */
import assert from 'node:assert/strict';
import { startTestServer } from './lib/servidor-de-teste.mjs';

const { api, stop } = await startTestServer();
const ok = async (p, init) => {
  const r = await api(p, init);
  assert.ok(r.status < 300, `${init?.method || 'GET'} ${p} → ${r.status} ${r.text}`);
  return r.json;
};

try {
  const antes = await ok('/api/bootstrap');
  assert.ok(antes.contacts.some((c) => c.id === 'cnt_demo1'), 'seed criou Mariana');
  assert.ok(antes.contacts.some((c) => c.id === 'cnt_demo2'), 'seed criou Carlos');
  assert.ok(antes.products.some((p) => p.id === 'prod_kit'), 'seed criou produto exemplo');

  await ok('/api/contacts', {
    method: 'POST',
    body: { name: 'Cliente Real', phone: '5531900007777' },
  });

  const limpeza = await ok('/api/system/clear-demo', { method: 'POST' });
  assert.equal(limpeza.removed.contacts, 2);
  assert.equal(limpeza.removed.products, 4);
  assert.equal(limpeza.removed.orders, 1);
  assert.equal(limpeza.removed.suppliers, 1);
  assert.equal(limpeza.removed.expenses, 1);

  const depois = await ok('/api/bootstrap');
  assert.ok(!depois.contacts.some((c) => c.id.startsWith('cnt_demo')), 'clientes demo saíram');
  assert.ok(depois.contacts.some((c) => c.name === 'Cliente Real'), 'cliente real ficou');
  assert.ok(!depois.products.some((p) => ['prod_site', 'prod_nutri', 'prod_adv', 'prod_kit'].includes(p.id)), 'produtos demo saíram');
  assert.ok(!depois.orders.some((o) => o.id === 'ord_demo1'), 'pedido demo saiu');
  assert.ok(!depois.suppliers.some((s) => s.id === 'sup_demo1'), 'fornecedor demo saiu');
  assert.ok(!depois.expenses.some((e) => e.id === 'exp_demo1'), 'despesa demo saiu');

  const segunda = await ok('/api/system/clear-demo', { method: 'POST' });
  assert.equal(segunda.removed.contacts, 0, 'segunda limpeza não apaga cliente real');
  const final = await ok('/api/bootstrap');
  assert.ok(final.contacts.some((c) => c.name === 'Cliente Real'), 'cliente real continua');

  console.log('ok — limpar dados de exemplo remove a demonstração e preserva dados reais');
} finally {
  await stop();
}
