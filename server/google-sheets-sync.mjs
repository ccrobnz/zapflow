import crypto from 'node:crypto';
import fs from 'node:fs';

const b64url = (v) => Buffer.from(v).toString('base64url');

export function valoresParaLinhas(values = []) {
  const [cabecalhos = [], ...linhas] = values;
  return linhas
    .filter((linha) => linha.some((v) => String(v ?? '').trim()))
    .map((linha) => Object.fromEntries(cabecalhos.map((h, i) => [String(h || `coluna_${i + 1}`), String(linha[i] ?? '')])));
}

export function lerCredencialGoogle(env = process.env) {
  const bruto = env.GOOGLE_SERVICE_ACCOUNT_JSON || '';
  if (bruto) {
    try { return JSON.parse(bruto); } catch { return JSON.parse(Buffer.from(bruto, 'base64').toString('utf8')); }
  }
  const arquivo = env.GOOGLE_SERVICE_ACCOUNT_FILE || '/app/data/google-service-account.json';
  if (fs.existsSync(arquivo)) return JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  return null;
}

async function tokenGoogle(credencial) {
  const agora = Math.floor(Date.now() / 1000);
  const cabecalho = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const corpo = b64url(JSON.stringify({
    iss: credencial.client_email,
    scope: 'https://www.googleapis.com/auth/spreadsheets.readonly',
    aud: 'https://oauth2.googleapis.com/token',
    iat: agora,
    exp: agora + 3600,
  }));
  const assinatura = crypto.createSign('RSA-SHA256').update(`${cabecalho}.${corpo}`).sign(credencial.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${cabecalho}.${corpo}.${assinatura}`,
    }),
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok || !out.access_token) throw new Error(out.error_description || out.error || 'Google recusou a credencial da planilha.');
  return out.access_token;
}

export async function buscarLinhasGoogleSheets({ spreadsheetId, sheetName }) {
  const credencial = lerCredencialGoogle();
  if (!credencial?.client_email || !credencial?.private_key) {
    throw new Error('Credencial do Google não encontrada no servidor.');
  }
  if (!spreadsheetId) throw new Error('ID da planilha do Google não configurado.');
  const token = await tokenGoogle(credencial);
  const range = encodeURIComponent(sheetName || 'Respostas ao formulário 1');
  const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${range}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(out.error?.message || 'Não foi possível ler a planilha do Google.');
  return valoresParaLinhas(out.values || []);
}
