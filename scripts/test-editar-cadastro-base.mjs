/**
 * Editar cadastro na conversa + base importada de planilha.
 *   node scripts/test-editar-cadastro-base.mjs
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
  const contato = await ok('/api/contacts', {
    method: 'POST',
    body: { name: '.', phone: '5511915051902' },
  });

  const importacao = await ok('/api/base-clientes/import', {
    method: 'POST',
    body: {
      rows: [
        {
          Nome: 'Neusa Exemplo',
          'E-mail': 'neusa@example.com',
          'CPF/CNPJ': '123.456.789-00',
          Telefone: '11 91505-1902',
          Cidade: 'São Paulo',
          Endereço: 'Rua Topázio Amarelo, 29',
          CEP: '02812-260',
          UF: 'SP',
        },
      ],
    },
  });
  assert.equal(importacao.importados, 1);
  assert.equal(importacao.total, 1);

  const busca = await ok('/api/base-clientes/buscar?doc=12345678900');
  assert.equal(busca.found, true);
  assert.equal(busca.cliente.name, 'Neusa Exemplo');
  assert.equal(busca.cliente.email, 'neusa@example.com');
  assert.equal(busca.cliente.cep, '02812260');

  const atualizado = await ok(`/api/customers/${contato.id}`, {
    method: 'PATCH',
    body: {
      name: busca.cliente.name,
      email: busca.cliente.email,
      doc: busca.cliente.doc,
      city: busca.cliente.city,
      address: busca.cliente.address,
      cep: busca.cliente.cep,
      state: busca.cliente.state,
    },
  });
  assert.equal(atualizado.name, 'Neusa Exemplo');
  assert.equal(atualizado.doc, '12345678900');
  assert.equal(atualizado.dossier.cep, '02812260');

  console.log('ok — base da planilha preenche e salva o cadastro da conversa');
} finally {
  await stop();
}
