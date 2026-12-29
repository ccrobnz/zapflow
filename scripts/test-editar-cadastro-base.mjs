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
          'Qual é o seu NOME?': 'Neusa Exemplo',
          'Qual é o número do seu CPF?': '123.456.789-00',
          'Qual é o número do seu CNPJ?': '',
          'Qual é o seu  EMAIL?': 'neusa@example.com',
          'Qual é o seu ENDEREÇO - RUA/AV.': 'Rua Topázio Amarelo',
          'Qual é o NÚMERO DO IMOVEL?': '29',
          'Qual é o COMPLEMENTE?': '',
          'Qual é o seu BAIRRO?': 'Jardim Paulistano',
          'Qual é o seu CEP?': '02812-260',
          'Qual é a sua CIDADE?': 'São Paulo',
          'Qual  é o seu ESTADO?': 'SP',
          'Qual é o seu Whatsapp?': '11 91505-1902',
          'Qual é o seu SEGMENTO?': 'Esteticista',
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
  assert.equal(busca.cliente.address, 'Rua Topázio Amarelo, 29, Jardim Paulistano');
  assert.equal(busca.cliente.notes, 'Segmento: Esteticista');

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
