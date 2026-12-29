/**
 * Abrir a conversa tira o status de esperando; concluir move para Encerradas
 * e uma mensagem nova da cliente reabre a espera.
 *   node scripts/test-conversa-lida-encerradas.mjs
 */
import assert from 'node:assert/strict';
import { startTestServer } from './lib/servidor-de-teste.mjs';

const { api, stop, base } = await startTestServer();
try {
  await api('/api/settings/auto-reply', { method: 'POST', body: { enabled: false } });
  const info = (await api('/api/whatsapp/webhook-info')).json;
  let n = 0;
  async function chega(texto) {
    n += 1;
    const tel = '5531999001122';
    const url = `${base}${info.path}${info.path.includes('?') ? '&' : '?'}token=${encodeURIComponent(info.token)}`;
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        entry: [{ changes: [{ value: { contacts: [{ wa_id: tel, profile: { name: 'Denize' } }], messages: [{ from: tel, id: `wamid.lida${n}`, text: { body: texto } }] } }] }],
      }),
    });
    assert.equal(r.status, 200, await r.text());
    return (await api('/api/contacts')).json.find((x) => x.phone === tel);
  }

  const antes = (await api('/api/conversas/central')).json;
  const denize = await chega('OK');
  let central = (await api('/api/conversas/central')).json;
  assert.equal(central.esperando, antes.esperando + 1, 'mensagem nova espera resposta');

  const lida = await api(`/api/conversas/${denize.id}/lida`, { method: 'POST', body: {} });
  assert.equal(lida.status, 200, lida.text);
  central = (await api('/api/conversas/central')).json;
  assert.equal(central.esperando, antes.esperando, 'abrir e visualizar tira da espera');

  const concluir = await api(`/api/conversas/${denize.id}/atendimento`, {
    method: 'POST',
    body: { acao: 'finalizar', semMensagem: true },
  });
  assert.equal(concluir.status, 200, concluir.text);
  const contato = (await api('/api/contacts')).json.find((x) => x.id === denize.id);
  assert.ok(contato.finalizada_em, 'conversa fica marcada como encerrada');

  await new Promise((r) => setTimeout(r, 20));
  await chega('Preciso de mais uma coisa');
  central = (await api('/api/conversas/central')).json;
  assert.equal(central.esperando, antes.esperando + 1, 'mensagem nova reabre e volta a esperar');

  console.log('ok — conversa lida sai da espera e concluída reabre com mensagem nova');
} finally {
  await stop();
}
