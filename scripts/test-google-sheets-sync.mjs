import assert from 'node:assert/strict';
import { valoresParaLinhas } from '../server/google-sheets-sync.mjs';

const linhas = valoresParaLinhas([
  ['Qual é o seu NOME?', 'Qual é o seu Whatsapp?'],
  ['Cliente Exemplo', '11999999999'],
  ['', ''],
]);
assert.deepEqual(linhas, [{ 'Qual é o seu NOME?': 'Cliente Exemplo', 'Qual é o seu Whatsapp?': '11999999999' }]);
console.log('ok — valores do Google Sheets viram linhas da base');
