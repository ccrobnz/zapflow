/**
 * Excluir contato: remove cadastro e conversa, preserva outro contato
 * e responde 404 ao tentar excluir o mesmo contato de novo.
 *   node scripts/test-excluir-contato.mjs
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
  const excluir = await ok('/api/contacts', {
    method: 'POST',
    body: { name: 'Contato para excluir', phone: '5531900008888' },
  });
  const manter = await ok('/api/contacts', {
    method: 'POST',
    body: { name: 'Contato para manter', phone: '5531900009999' },
  });

  const out = await ok(`/api/contacts/${excluir.id}`, { method: 'DELETE' });
  assert.equal(out.ok, true);
  assert.equal(out.removed.contacts, 1);

  const contatos = await ok('/api/contacts');
  assert.ok(!contatos.some((c) => c.id === excluir.id), 'contato excluído saiu da lista');
  assert.ok(contatos.some((c) => c.id === manter.id), 'outro contato ficou');

  const segunda = await api(`/api/contacts/${excluir.id}`, { method: 'DELETE' });
  assert.equal(segunda.status, 404, 'segunda exclusão responde contato não encontrado');

  console.log('ok — excluir contato remove só o cadastro escolhido');
} finally {
  await stop();
}
