// Lembrete interno da conversa: tarefa do atendente, sem enviar nada ao cliente.
import { db, uid } from './db.mjs';

db.exec(`
  CREATE TABLE IF NOT EXISTS lembretes (
    id TEXT PRIMARY KEY,
    contact_id TEXT NOT NULL,
    autor_id TEXT,
    autor_nome TEXT NOT NULL DEFAULT '',
    texto TEXT NOT NULL,
    vence_em TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'aberto',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_lembretes_vencimento ON lembretes (status, vence_em);
  CREATE INDEX IF NOT EXISTS idx_lembretes_contato ON lembretes (contact_id, vence_em);
`);

const agora = () => new Date().toISOString();
const publico = (r) => ({
  id: r.id,
  contactId: r.contact_id,
  cliente: r.cliente || '',
  texto: r.texto,
  venceEm: r.vence_em,
  status: r.status,
  autorNome: r.autor_nome,
  createdAt: r.created_at,
});

export function lembretesComoMensagens(contactId) {
  return db.prepare("SELECT * FROM lembretes WHERE contact_id = ? AND (status = 'concluido' OR vence_em <= ?) ORDER BY vence_em ASC").all(contactId, agora()).map((r) => ({
    id: r.id,
    contact_id: r.contact_id,
    sender: 'reminder',
    agent_name: r.autor_nome,
    body: r.texto,
    meta: { lembrete: publico(r) },
    created_at: r.vence_em,
  }));
}

export function resumoLembretesPorContato() {
  const rows = db.prepare("SELECT contact_id, MIN(vence_em) vence_em, COUNT(*) total FROM lembretes WHERE status = 'aberto' AND vence_em <= ? GROUP BY contact_id").all(agora());
  return new Map(rows.map((r) => [r.contact_id, { venceEm: r.vence_em, total: r.total }]));
}

export function registerLembretesRoutes(app) {
  app.get('/api/lembretes/vencidos', (req, res) => {
    if (req.authType !== 'session' || !req.authUser) return res.status(403).json({ error: 'Só a equipe, logada, vê lembretes.' });
    const rows = db.prepare(`
      SELECT l.*, c.name cliente FROM lembretes l JOIN contacts c ON c.id = l.contact_id
      WHERE l.status = 'aberto' AND l.vence_em <= ? AND (l.autor_id = ? OR l.autor_id IS NULL)
      ORDER BY l.vence_em ASC LIMIT 20
    `).all(agora(), req.authUser.id);
    res.json(rows.map(publico));
  });

  app.get('/api/lembretes', (req, res) => {
    if (req.authType !== 'session' || !req.authUser) return res.status(403).json({ error: 'Só a equipe, logada, vê lembretes.' });
    const rows = db.prepare(`
      SELECT l.*, c.name cliente FROM lembretes l JOIN contacts c ON c.id = l.contact_id
      WHERE l.status = 'aberto' AND (l.autor_id = ? OR l.autor_id IS NULL)
      ORDER BY l.vence_em ASC LIMIT 200
    `).all(req.authUser.id);
    res.json(rows.map(publico));
  });

  app.patch('/api/lembretes/:id', (req, res) => {
    if (req.authType !== 'session' || !req.authUser) return res.status(403).json({ error: 'Só a equipe, logada, mexe em lembrete.' });
    const r = db.prepare("SELECT * FROM lembretes WHERE id = ? AND status = 'aberto'").get(req.params.id);
    if (!r) return res.status(404).json({ error: 'Lembrete não encontrado.' });
    const texto = String(req.body?.texto || '').trim();
    const vence = new Date(req.body?.venceEm || '');
    if (!texto) return res.status(400).json({ error: 'Escreva o lembrete.' });
    if (Number.isNaN(vence.getTime())) return res.status(400).json({ error: 'Escolha data e hora válidas.' });
    db.prepare('UPDATE lembretes SET texto = ?, vence_em = ?, updated_at = ? WHERE id = ?')
      .run(texto.slice(0, 500), vence.toISOString(), agora(), r.id);
    res.json({ ok: true });
  });

  app.delete('/api/lembretes/:id', (req, res) => {
    if (req.authType !== 'session' || !req.authUser) return res.status(403).json({ error: 'Só a equipe, logada, mexe em lembrete.' });
    const info = db.prepare("DELETE FROM lembretes WHERE id = ? AND status = 'aberto'").run(req.params.id);
    if (!info.changes) return res.status(404).json({ error: 'Lembrete não encontrado.' });
    res.json({ ok: true });
  });

  app.post('/api/contacts/:id/lembretes', (req, res) => {
    if (req.authType !== 'session' || !req.authUser) return res.status(403).json({ error: 'Só a equipe, logada, cria lembrete.' });
    const contato = db.prepare('SELECT id FROM contacts WHERE id = ?').get(req.params.id);
    if (!contato) return res.status(404).json({ error: 'Contato não encontrado' });
    const texto = String(req.body?.texto || '').trim();
    const vence = new Date(req.body?.venceEm || '');
    if (!texto) return res.status(400).json({ error: 'Escreva o lembrete.' });
    if (Number.isNaN(vence.getTime())) return res.status(400).json({ error: 'Escolha data e hora válidas.' });
    const id = uid('lem');
    const t = agora();
    db.prepare('INSERT INTO lembretes (id, contact_id, autor_id, autor_nome, texto, vence_em, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, contato.id, req.authUser.id, req.authUser.name || '', texto.slice(0, 500), vence.toISOString(), 'aberto', t, t);
    res.status(201).json({ ok: true, id });
  });

  app.post('/api/lembretes/:id/acao', (req, res) => {
    if (req.authType !== 'session' || !req.authUser) return res.status(403).json({ error: 'Só a equipe, logada, mexe em lembrete.' });
    const r = db.prepare('SELECT * FROM lembretes WHERE id = ?').get(req.params.id);
    if (!r) return res.status(404).json({ error: 'Lembrete não encontrado.' });
    const acao = String(req.body?.acao || '');
    const t = agora();
    if (acao === 'concluir') {
      db.prepare("UPDATE lembretes SET status = 'concluido', updated_at = ? WHERE id = ?").run(t, r.id);
    } else if (acao === 'adiar1h' || acao === 'adiarAmanha') {
      const base = acao === 'adiar1h' ? new Date(Date.now() + 3600_000) : (() => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d; })();
      db.prepare("UPDATE lembretes SET vence_em = ?, status = 'aberto', updated_at = ? WHERE id = ?").run(base.toISOString(), t, r.id);
      // Adiar não pode deixar a conversa escondida em Encerradas quando vencer de novo.
      db.prepare('UPDATE contacts SET finalizada_em = NULL WHERE id = ?').run(r.contact_id);
    } else return res.status(400).json({ error: 'Ação inválida.' });
    res.json({ ok: true });
  });
}
