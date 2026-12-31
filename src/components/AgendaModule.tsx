import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BuscaCliente } from './ui/BuscaCliente';
import {
  Bell,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  History,
  Pencil,
  Plus,
  RefreshCw,
  Settings,
  Trash2,
  User,
  Users,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import type { BootstrapData, MeetingItem } from '../types';
import { emitZapFlowSync } from '../lib/liveSync';

interface LembreteAgenda {
  id: string;
  contactId: string;
  cliente: string;
  texto: string;
  venceEm: string;
  status: string;
}

interface AvailabilitySlot {
  start: string;
  end: string;
  time: string;
  available: boolean;
  conflictSource: string | null;
  conflictTitle: string | null;
}

interface Props {
  data: BootstrapData;
  initialContactId?: string;
  initialShowNew?: boolean;
  onConsumedShowNew?: () => void;
  reloadBootstrap: () => Promise<void>;
  toast: (msg: string) => void;
  openGoogleSettings: () => void;
}

export function AgendaModule({
  data,
  initialContactId = '',
  initialShowNew = false,
  onConsumedShowNew,
  reloadBootstrap,
  toast,
  openGoogleSettings,
}: Props) {
  const [calMonth, setCalMonth] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });
  const [selectedDay, setSelectedDay] = useState(() => new Date().toISOString().slice(0, 10));
  const [availability, setAvailability] = useState<AvailabilitySlot[]>([]);
  const [availLoading, setAvailLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lembretesAbertos, setLembretesAbertos] = useState(false);
  const [lembretes, setLembretes] = useState<LembreteAgenda[]>([]);
  const [editandoLembrete, setEditandoLembrete] = useState<LembreteAgenda | null>(null);
  const [lembreteTexto, setLembreteTexto] = useState('');
  const [lembreteQuando, setLembreteQuando] = useState('');

  // Drawer de criar / editar reunião
  const [drawerMode, setDrawerMode] = useState<'none' | 'create' | 'detail'>('none');
  const [selectedMeeting, setSelectedMeeting] = useState<MeetingItem | null>(null);
  const [meetingHistory, setMeetingHistory] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);

  // Form criar
  const [formContactId, setFormContactId] = useState(initialContactId || data.contacts[0]?.id || '');
  const [formAgentId, setFormAgentId] = useState(data.agents[0]?.id || '');
  const [formDealId, setFormDealId] = useState('');
  const [formTitle, setFormTitle] = useState('Reunião de alinhamento');
  const [formDate, setFormDate] = useState(() => `${new Date().toISOString().slice(0, 10)}T14:00`);
  const [formDuration, setFormDuration] = useState('30');
  const [formAttendees, setFormAttendees] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formCreateMeet, setFormCreateMeet] = useState(true);
  const [formManualMeet, setFormManualMeet] = useState('');
  const [formSendConfirm, setFormSendConfirm] = useState(true);

  // Form reagendar / cancelar
  const [reschedDate, setReschedDate] = useState('');
  const [reschedDuration, setReschedDuration] = useState('30');
  const [reschedTitle, setReschedTitle] = useState('');
  const [reschedNotes, setReschedNotes] = useState('');
  const [cancelReason, setCancelReason] = useState('');

  useEffect(() => {
    if (initialContactId) setFormContactId(initialContactId);
  }, [initialContactId]);

  useEffect(() => {
    if (initialShowNew) {
      setDrawerMode('create');
      onConsumedShowNew?.();
    }
  }, [initialShowNew, onConsumedShowNew]);

  useEffect(() => {
    if (drawerMode === 'none') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerMode('none');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerMode]);

  const gcal = data.googleCalendar;

  const carregarLembretes = useCallback(async () => {
    try {
      const r = await fetch('/api/lembretes');
      const out = await r.json().catch(() => []);
      if (r.ok && Array.isArray(out)) setLembretes(out);
    } catch {}
  }, []);

  useEffect(() => { void carregarLembretes(); }, [carregarLembretes]);

  const gruposLembretes = useMemo(() => {
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const amanha = new Date(hoje); amanha.setDate(amanha.getDate() + 1);
    const depois = new Date(amanha); depois.setDate(depois.getDate() + 1);
    return [
      ['Hoje', lembretes.filter((l) => new Date(l.venceEm) < amanha)],
      ['Amanhã', lembretes.filter((l) => { const d = new Date(l.venceEm); return d >= amanha && d < depois; })],
      ['Próximos dias', lembretes.filter((l) => new Date(l.venceEm) >= depois)],
    ] as const;
  }, [lembretes]);

  function abrirEdicaoLembrete(l: LembreteAgenda) {
    const d = new Date(l.venceEm);
    const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    setEditandoLembrete(l);
    setLembreteTexto(l.texto);
    setLembreteQuando(local);
  }

  async function salvarLembrete() {
    if (!editandoLembrete) return;
    const r = await fetch(`/api/lembretes/${editandoLembrete.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texto: lembreteTexto, venceEm: new Date(lembreteQuando).toISOString() }),
    });
    const out = await r.json().catch(() => ({}));
    if (!r.ok) return toast(out.error || 'Não foi possível salvar o lembrete.');
    setEditandoLembrete(null);
    await carregarLembretes();
    toast('Lembrete atualizado.');
  }

  async function excluirLembrete(l: LembreteAgenda) {
    if (!window.confirm(`Excluir o lembrete de ${l.cliente || 'cliente'}?`)) return;
    const r = await fetch(`/api/lembretes/${l.id}`, { method: 'DELETE' });
    if (!r.ok) return toast('Não foi possível excluir o lembrete.');
    await carregarLembretes();
    toast('Lembrete excluído.');
  }

  const loadAvailability = useCallback(async (dayIso: string, dur = 30) => {
    setAvailLoading(true);
    try {
      const r = await fetch(`/api/meetings/availability?date=${encodeURIComponent(dayIso)}&duration=${dur}`);
      const out = await r.json();
      if (out.ok) setAvailability(out.slots || []);
    } catch {
      setAvailability([]);
    } finally {
      setAvailLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAvailability(selectedDay, Number(formDuration) || 30);
  }, [selectedDay, formDuration, data.meetings.length, loadAvailability]);

  const openMeetingDetail = async (m: MeetingItem) => {
    setSelectedMeeting(m);
    setReschedDate(m.scheduled_at.slice(0, 16));
    setReschedDuration(String(m.duration_minutes || 30));
    setReschedTitle(m.title);
    setReschedNotes(m.notes || '');
    setCancelReason('');
    setDrawerMode('detail');
    try {
      const r = await fetch(`/api/meetings/${m.id}/history`);
      const out = await r.json();
      if (out.ok) setMeetingHistory(out.history || []);
    } catch {
      setMeetingHistory([]);
    }
  };

  const handleSyncGoogle = async () => {
    setSyncing(true);
    try {
      const r = await fetch('/api/integrations/google-calendar/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const out = await r.json();
      if (!r.ok || !out.ok) {
        toast(out.error || 'Falha na sincronização com Google Calendar.');
      } else {
        await reloadBootstrap();
        await loadAvailability(selectedDay, Number(formDuration) || 30);
        emitZapFlowSync(['agenda', 'dashboard']);
        toast(`Google Calendar sincronizado: +${out.created} novo(s), ${out.updated} atualizado(s), ${out.canceled} cancelado(s).`);
      }
    } catch {
      toast('Erro ao sincronizar Google Calendar.');
    } finally {
      setSyncing(false);
    }
  };

  const handleCreateMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formContactId) {
      toast('Selecione um cliente para agendar.');
      return;
    }
    setSaving(true);
    try {
      const attendees = formAttendees
        .split(/[,;\n]/)
        .map((s) => s.trim())
        .filter((s) => s.includes('@'));
      const r = await fetch('/api/meetings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contact_id: formContactId,
          agent_id: formAgentId || null,
          deal_id: formDealId || null,
          title: formTitle.trim() || 'Reunião',
          scheduled_at: formDate,
          duration_minutes: Number(formDuration) || 30,
          attendees,
          notes: formNotes,
          create_meet: formCreateMeet,
          meet_url: formManualMeet.trim(),
          send_confirmation: formSendConfirm,
        }),
      });
      const out = await r.json();
      if (!r.ok || !out.ok) {
        toast(out.error || 'Não foi possível agendar a reunião.');
        return;
      }
      setSelectedDay(formDate.slice(0, 10));
      setDrawerMode('none');
      setFormNotes('');
      setFormManualMeet('');
      await reloadBootstrap();
      emitZapFlowSync(['agenda', 'kanban', 'dashboard']);
      if (out.googleSyncWarning) {
        toast(out.googleSyncWarning);
      } else if (out.meeting?.meet_url) {
        toast('Reunião criada com link oficial do Google Meet.');
      } else {
        toast('Reunião agendada na Agenda.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleReschedule = async () => {
    if (!selectedMeeting) return;
    setSaving(true);
    try {
      const r = await fetch(`/api/meetings/${selectedMeeting.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: reschedTitle.trim() || selectedMeeting.title,
          scheduled_at: reschedDate,
          duration_minutes: Number(reschedDuration) || 30,
          notes: reschedNotes,
        }),
      });
      const out = await r.json();
      if (!r.ok || !out.ok) {
        toast(out.error || 'Erro ao reagendar.');
        return;
      }
      setSelectedMeeting(out.meeting);
      setSelectedDay(reschedDate.slice(0, 10));
      await reloadBootstrap();
      emitZapFlowSync(['agenda', 'dashboard']);
      const hr = await fetch(`/api/meetings/${selectedMeeting.id}/history`);
      const ho = await hr.json();
      if (ho.ok) setMeetingHistory(ho.history || []);
      toast(out.linkChanged ? 'Reagendada e novo link Google Meet atualizado.' : 'Reunião reagendada (link preservado).');
    } finally {
      setSaving(false);
    }
  };

  const handleMarkDone = async () => {
    if (!selectedMeeting) return;
    setSaving(true);
    try {
      const r = await fetch(`/api/meetings/${selectedMeeting.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'done', send_notification: false }),
      });
      const out = await r.json();
      if (out.ok) {
        setSelectedMeeting(out.meeting);
        await reloadBootstrap();
        emitZapFlowSync(['agenda', 'dashboard']);
        toast('Reunião marcada como realizada.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = async () => {
    if (!selectedMeeting) return;
    setSaving(true);
    try {
      const r = await fetch(`/api/meetings/${selectedMeeting.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: cancelReason }),
      });
      const out = await r.json();
      if (!r.ok || !out.ok) {
        toast(out.error || 'Erro ao cancelar reunião.');
        return;
      }
      setSelectedMeeting(out.meeting);
      await reloadBootstrap();
      emitZapFlowSync(['agenda', 'dashboard']);
      toast('Reunião cancelada e sincronizada.');
    } finally {
      setSaving(false);
    }
  };

  // Cálculo do calendário mensal + grade semanal
  const year = calMonth.getFullYear();
  const month = calMonth.getMonth();
  const firstDow = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();
  const cells: { iso: string; day: number; inMonth: boolean }[] = [];
  for (let i = firstDow - 1; i >= 0; i--) {
    const d = prevMonthDays - i;
    const dt = new Date(year, month - 1, d);
    cells.push({ iso: dt.toISOString().slice(0, 10), day: d, inMonth: false });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(year, month, d);
    cells.push({ iso: dt.toISOString().slice(0, 10), day: d, inMonth: true });
  }
  while (cells.length % 7 !== 0) {
    const d = cells.length - firstDow - daysInMonth + 1;
    const dt = new Date(year, month + 1, d);
    cells.push({ iso: dt.toISOString().slice(0, 10), day: d, inMonth: false });
  }
  const monthLabel = calMonth.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const activeMeetings = useMemo(() => data.meetings.filter((m) => m.status !== 'canceled'), [data.meetings]);
  const dayMeetings = useMemo(
    () => data.meetings.filter((m) => m.scheduled_at.startsWith(selectedDay)),
    [data.meetings, selectedDay]
  );

  const selDateObj = new Date(`${selectedDay}T12:00:00`);
  const startOfWeek = new Date(selDateObj);
  startOfWeek.setDate(selDateObj.getDate() - selDateObj.getDay());
  const weekDays = Array.from({ length: 7 }, (_, idx) => {
    const d = new Date(startOfWeek);
    d.setDate(startOfWeek.getDate() + idx);
    return {
      iso: d.toISOString().slice(0, 10),
      label: `${d.getDate()} · ${['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][idx]}`,
    };
  });
  const hours = ['08', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18'];

  return (
    <div className="miolo" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Faixa de status Google Calendar & Google Meet */}
      <div className="ag-status-bar">
        <div className="ag-status-left">
          <span className={`fin-status-dot tone-${gcal?.connected ? 'ok' : 'warn'}`}>
            {gcal?.connected
              ? `Google Calendar conectado · ${gcal.email || ''} (${gcal.selectedCalendarSummary})`
              : 'Agenda em modo local — conecte o Google Calendar em Conexões para gerar links oficiais do Google Meet'}
          </span>
          {gcal?.lastSyncAt && (
            <span className="ag-sync-meta mono">
              Última sync: {new Date(gcal.lastSyncAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
        </div>
        <div className="ag-status-actions">
          {gcal?.connected && (
            <button type="button" className="btn" disabled={syncing} onClick={handleSyncGoogle}>
              <RefreshCw size={13} /> {syncing ? 'Sincronizando...' : 'Sincronizar Google'}
            </button>
          )}
          <button type="button" className="btn btn-quieto" onClick={openGoogleSettings}>
            <Settings size={13} /> {gcal?.connected ? 'Gerenciar Google Calendar' : 'Conectar Google Calendar'}
          </button>
        </div>
      </div>

      <div className="agenda-layout">
        {/* Esquerda: Grade Semanal Horária */}
        <section className="semana-wrap">
          <div className="semana-topo">
            <div>
              <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.025em' }}>
                {weekDays[0].label.split(' · ')[0]}–{weekDays[6].label.split(' · ')[0]} {monthLabel}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--tinta-3)' }}>
                Clique em um horário livre para agendar ou em um compromisso para reagendar, ver histórico e link Meet.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button
                className="btn"
                type="button"
                onClick={() => {
                  const prev = new Date(selDateObj);
                  prev.setDate(prev.getDate() - 7);
                  setSelectedDay(prev.toISOString().slice(0, 10));
                  setCalMonth(new Date(prev.getFullYear(), prev.getMonth(), 1));
                }}
                aria-label="Semana anterior"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                className="btn"
                type="button"
                onClick={() => {
                  const now = new Date();
                  setCalMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                  setSelectedDay(now.toISOString().slice(0, 10));
                }}
              >
                Hoje
              </button>
              <button
                className="btn"
                type="button"
                onClick={() => {
                  const next = new Date(selDateObj);
                  next.setDate(next.getDate() + 7);
                  setSelectedDay(next.toISOString().slice(0, 10));
                  setCalMonth(new Date(next.getFullYear(), next.getMonth(), 1));
                }}
                aria-label="Próxima semana"
              >
                <ChevronRight size={16} />
              </button>
              <button
                className="btn btn-acao"
                type="button"
                onClick={() => {
                  setFormDate(`${selectedDay}T14:00`);
                  setDrawerMode('create');
                }}
              >
                <Plus size={15} /> Nova reunião
              </button>
            </div>
          </div>

          <div className="semana-grade">
            <div className="semana-cab" style={{ cursor: 'default' }}>Hora</div>
            {weekDays.map((wd) => (
              <button
                key={wd.iso}
                type="button"
                className={`semana-cab ${wd.iso === selectedDay ? 'hoje' : ''}`}
                onClick={() => setSelectedDay(wd.iso)}
              >
                {wd.label}
              </button>
            ))}

            {hours.map((hh) => (
              <React.Fragment key={hh}>
                <div className="semana-hora">{hh}:00</div>
                {weekDays.map((wd, dayIdx) => {
                  const slotMeetings = activeMeetings.filter(
                    (m) => m.scheduled_at.startsWith(wd.iso) && m.scheduled_at.slice(11, 13) === hh
                  );
                  return (
                    <section
                      key={`${wd.iso}-${hh}`}
                      className="semana-cel"
                      onClick={() => {
                        setSelectedDay(wd.iso);
                        setFormDate(`${wd.iso}T${hh}:00`);
                        setDrawerMode('create');
                      }}
                    >
                      {slotMeetings.map((m, evIdx) => (
                        <button
                          key={m.id}
                          type="button"
                          className={`evento-bloco ev-${(dayIdx + evIdx) % 4} ${m.status === 'done' ? 'is-done' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            openMeetingDetail(m);
                          }}
                        >
                          <strong style={{ lineHeight: 1.2 }}>{m.title}</strong>
                          <span style={{ fontSize: 11, opacity: 0.85 }}>{m.contact_name || 'Sem cliente'}</span>
                          <span className="evento-pill-ok">
                            <Video size={11} /> {m.meet_url ? 'Meet' : 'Agenda'} · {m.scheduled_at.slice(11, 16)}
                          </span>
                        </button>
                      ))}
                      {lembretes.filter((l) => { const d = new Date(l.venceEm); const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; return iso === wd.iso && String(d.getHours()).padStart(2, '0') === hh; }).map((l) => (
                        <button key={l.id} type="button" onClick={(e) => { e.stopPropagation(); abrirEdicaoLembrete(l); }} title="Editar lembrete" style={{ display: 'block', width: '100%', marginTop: 4, padding: '5px 7px', borderRadius: 8, border: '1px solid #f59e0b', background: '#fef3c7', color: '#92400e', fontSize: 11, fontWeight: 700, textAlign: 'left', cursor: 'pointer' }}>
                          Lembrete · {l.cliente || 'Cliente'}
                        </button>
                      ))}
                    </section>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
        </section>

        {/* Direita: Mini-Calendário + Disponibilidade + Compromissos do Dia */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <button type="button" className="btn" style={{ width: '100%', justifyContent: 'center', background: '#fef3c7', borderColor: '#f59e0b', color: '#92400e', fontWeight: 700 }} onClick={() => { setLembretesAbertos((v) => !v); void carregarLembretes(); }}>
            <Bell size={15} /> Lembretes {lembretes.length > 0 ? `(${lembretes.length})` : ''}
          </button>

          {lembretesAbertos && (
            <section className="trk-panel" style={{ maxHeight: 360, overflowY: 'auto' }}>
              <div className="trk-panel-head">
                <div>
                  <h3>Lembretes programados</h3>
                  <p>Editar ou excluir sem abrir a conversa.</p>
                </div>
              </div>
              {lembretes.length === 0 ? (
                <div className="raia-vazia">Nenhum lembrete programado.</div>
              ) : gruposLembretes.map(([titulo, itens]) => itens.length > 0 && (
                <div key={titulo} style={{ marginTop: 12 }}>
                  <strong style={{ fontSize: 12.5 }}>{titulo}</strong>
                  <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
                    {itens.map((l) => (
                      <article key={l.id} style={{ border: '1px solid var(--linha)', borderRadius: 12, padding: 12, background: 'var(--superficie)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                          <strong style={{ fontSize: 13.5 }}>{l.cliente || 'Cliente'}</strong>
                          <span style={{ display: 'flex', gap: 4 }}>
                            <button type="button" className="btn btn-quieto" aria-label="Editar lembrete" title="Editar lembrete" onClick={() => abrirEdicaoLembrete(l)}><Pencil size={14} /></button>
                            <button type="button" className="btn btn-quieto" aria-label="Excluir lembrete" title="Excluir lembrete" onClick={() => void excluirLembrete(l)}><Trash2 size={14} /></button>
                          </span>
                        </div>
                        <p style={{ margin: '6px 0', fontSize: 13 }}>{l.texto}</p>
                        <span style={{ fontSize: 12, color: 'var(--tinta-3)' }}>{new Date(l.venceEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                      </article>
                    ))}
                  </div>
                </div>
              ))}
            </section>
          )}

          <section className="cal-active-card">
            <div className="cal-topo">
              <div className="cal-mes">{monthLabel}</div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="cal-nav-btn" type="button" onClick={() => setCalMonth(new Date(year, month - 1, 1))} aria-label="Mês anterior">
                  <ChevronLeft size={16} />
                </button>
                <button className="cal-nav-btn" type="button" onClick={() => setCalMonth(new Date(year, month + 1, 1))} aria-label="Próximo mês">
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>

            <div className="cal-grade">
              {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((w, i) => (
                <div key={i} className="cal-semana">{w}</div>
              ))}
              {cells.map((c) => {
                const items = activeMeetings.filter((m) => m.scheduled_at.startsWith(c.iso)); const temLembrete = lembretes.some((l) => { const d = new Date(l.venceEm); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` === c.iso; });
                return (
                  <button
                    key={c.iso}
                    type="button"
                    className={`cal-dia ${c.inMonth ? '' : 'fora'} ${items.length > 0 ? 'tem-evento' : ''} ${selectedDay === c.iso ? 'selecionado' : ''}`}
                    onClick={() => setSelectedDay(c.iso)}
                  >
                    <span className="cal-dia-num">{c.day}</span>
                    {(items.length > 0 || temLembrete) && <span className="cal-dia-ponto" aria-hidden="true" style={temLembrete ? { background: '#f59e0b' } : undefined} />}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Disponibilidade do dia */}
          <section className="trk-panel">
            <div className="trk-panel-head">
              <div>
                <h3>Horários disponíveis ({selectedDay.slice(8, 10)}/{selectedDay.slice(5, 7)})</h3>
                <p>
                  {availLoading
                    ? 'Verificando disponibilidade...'
                    : `${availability.filter((s) => s.available).length} livre(s) · ${availability.filter((s) => !s.available).length} ocupado(s)`}
                </p>
              </div>
            </div>
            <div className="ag-slots-grid">
              {availability.slice(0, 16).map((slot) => (
                <button
                  key={slot.start}
                  type="button"
                  disabled={!slot.available}
                  className={`ag-slot-btn mono ${slot.available ? 'is-free' : 'is-busy'}`}
                  title={slot.available ? `Agendar às ${slot.time}` : `Ocupado: ${slot.conflictTitle || 'Compromisso'}`}
                  onClick={() => {
                    setFormDate(slot.start);
                    setDrawerMode('create');
                  }}
                >
                  {slot.time}
                </button>
              ))}
            </div>
          </section>

          {/* Compromissos do dia */}
          <section className="trk-panel">
            <div className="trk-panel-head">
              <div>
                <h3>Dia {selectedDay.slice(8, 10)}/{selectedDay.slice(5, 7)}</h3>
                <p>{dayMeetings.length} compromisso(s)</p>
              </div>
            </div>
            {dayMeetings.length === 0 ? (
              <div className="raia-vazia">Dia livre. Clique em um horário disponível para agendar.</div>
            ) : (
              <div className="trk-flat-list">
                {dayMeetings.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className="fin-ops-row"
                    onClick={() => openMeetingDetail(m)}
                  >
                    <div>
                      <strong>{m.title}</strong>
                      <span>
                        {m.contact_name || 'Sem cliente'} · {m.scheduled_at.slice(11, 16)} ({m.duration_minutes || 30}m)
                        {m.agent_name ? ` · ${m.agent_name}` : ''}
                      </span>
                    </div>
                    <span className={`fin-status-dot tone-${m.status === 'canceled' ? 'alerta' : m.status === 'done' ? 'ok' : 'warn'}`}>
                      {m.status === 'canceled' ? 'Cancelada' : m.status === 'done' ? 'Realizada' : m.meet_url ? 'Meet' : 'Agendada'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* DRAWER: CRIAR NOVA REUNIÃO */}
      {editandoLembrete && (
        <div role="dialog" aria-modal="true" aria-label="Editar lembrete" style={{ position: 'fixed', inset: 0, zIndex: 80, display: 'grid', placeItems: 'center', background: 'rgba(0,0,0,.35)', padding: 16 }} onClick={() => setEditandoLembrete(null)}>
          <section style={{ width: 'min(440px, 100%)', borderRadius: 16, padding: 18, background: 'var(--superficie)', color: 'var(--tinta-1)' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Editar lembrete</h3>
            <p style={{ color: 'var(--tinta-3)', fontSize: 13 }}>{editandoLembrete.cliente}</p>
            <label style={{ display: 'grid', gap: 6, fontSize: 13 }}>Texto
              <textarea value={lembreteTexto} onChange={(e) => setLembreteTexto(e.target.value)} rows={3} />
            </label>
            <label style={{ display: 'grid', gap: 6, fontSize: 13, marginTop: 12 }}>Data e hora
              <input type="datetime-local" value={lembreteQuando} onChange={(e) => setLembreteQuando(e.target.value)} />
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
              <button type="button" className="btn" onClick={() => setEditandoLembrete(null)}>Cancelar</button>
              <button type="button" className="btn btn-acao" onClick={() => void salvarLembrete()}>Salvar</button>
            </div>
          </section>
        </div>
      )}

      {drawerMode === 'create' && (
        <aside className="proposal-drawer-backdrop" role="dialog" aria-modal="true" aria-label="Agendar reunião" onClick={() => setDrawerMode('none')}>
          <section className="proposal-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="proposal-drawer-head">
              <div>
                <span className="proposal-kicker">AGENDA & GOOGLE MEET</span>
                <h3>Agendar reunião</h3>
              </div>
              <button type="button" className="btn btn-quieto" aria-label="Fechar" onClick={() => setDrawerMode('none')}>
                <X size={16} />
              </button>
            </div>

            <form className="proposal-fields" onSubmit={handleCreateMeeting}>
              <label>
                Cliente
                <BuscaCliente required clientes={data.contacts} valor={formContactId} onChange={(id) => setFormContactId(id)} />
              </label>

              <label>
                Assunto da reunião
                <input required value={formTitle} onChange={(e) => setFormTitle(e.target.value)} placeholder="Ex.: Apresentação de proposta" />
              </label>

              <div className="sys-form-grid">
                <label>
                  Data e hora
                  <input required type="datetime-local" className="mono" value={formDate} onChange={(e) => setFormDate(e.target.value)} />
                </label>
                <label>
                  Duração
                  <select value={formDuration} onChange={(e) => setFormDuration(e.target.value)}>
                    <option value="15">15 min</option>
                    <option value="30">30 min</option>
                    <option value="45">45 min</option>
                    <option value="60">1 hora</option>
                    <option value="90">1h30</option>
                  </select>
                </label>
              </div>

              <div className="sys-form-grid">
                <label>
                  Agente responsável
                  <select value={formAgentId} onChange={(e) => setFormAgentId(e.target.value)}>
                    <option value="">Sem agente vinculado</option>
                    {data.agents.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Pedido / Negociação (opcional)
                  <select value={formDealId} onChange={(e) => setFormDealId(e.target.value)}>
                    <option value="">Nenhum</option>
                    {data.orders.map((o) => (
                      <option key={o.id} value={o.id}>{o.customer_name} · {o.item_name}</option>
                    ))}
                  </select>
                </label>
              </div>

              <label>
                Convidados (e-mails separados por vírgula)
                <input value={formAttendees} onChange={(e) => setFormAttendees(e.target.value)} placeholder="cliente@empresa.com, socio@empresa.com" />
              </label>

              <label>
                Observações / pauta
                <textarea rows={2} value={formNotes} onChange={(e) => setFormNotes(e.target.value)} placeholder="Pontos principais da conversa..." />
              </label>

              {gcal?.connected ? (
                <label className="trk-check-row">
                  <input type="checkbox" checked={formCreateMeet} onChange={(e) => setFormCreateMeet(e.target.checked)} />
                  Gerar link oficial do Google Meet automaticamente via Google Calendar
                </label>
              ) : (
                <div className="ag-info-note">
                  <span>Google Calendar não conectado — nenhum link fictício será inventado. Conecte em Conexões ou informe um link manual abaixo.</span>
                  <input value={formManualMeet} onChange={(e) => setFormManualMeet(e.target.value)} placeholder="Link de vídeo opcional (https://meet.google.com/...)" />
                </div>
              )}

              <label className="trk-check-row">
                <input type="checkbox" checked={formSendConfirm} onChange={(e) => setFormSendConfirm(e.target.checked)} />
                Enviar confirmação automática no WhatsApp ({data.whatsapp.status === 'connected' ? 'WhatsApp online' : 'WhatsApp desconectado'})
              </label>

              <div className="proposal-drawer-actions">
                <button type="button" className="btn" onClick={() => setDrawerMode('none')}>Cancelar</button>
                <button type="submit" className="btn btn-acao" disabled={saving}>
                  <Calendar size={14} /> {saving ? 'Agendando...' : 'Confirmar agendamento'}
                </button>
              </div>
            </form>
          </section>
        </aside>
      )}

      {/* DRAWER: DETALHES, REAGENDAMENTO, CANCELAMENTO E HISTÓRICO */}
      {drawerMode === 'detail' && selectedMeeting && (
        <aside className="proposal-drawer-backdrop" role="dialog" aria-modal="true" aria-label="Detalhes da reunião" onClick={() => setDrawerMode('none')}>
          <section className="proposal-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="proposal-drawer-head">
              <div>
                <span className="proposal-kicker">
                  {selectedMeeting.google_event_id ? 'SINCRONIZADO COM GOOGLE CALENDAR' : 'COMPROMISSO LOCAL'}
                </span>
                <h3>{selectedMeeting.title}</h3>
              </div>
              <button type="button" className="btn btn-quieto" aria-label="Fechar" onClick={() => setDrawerMode('none')}>
                <X size={16} />
              </button>
            </div>

            <div className="proposal-fields">
              <ul className="trk-cov-list">
                <li>
                  <span><User size={12} /> Cliente</span>
                  <strong>{selectedMeeting.contact_name || '—'}</strong>
                </li>
                <li>
                  <span><Clock size={12} /> Horário</span>
                  <strong className="mono">
                    {selectedMeeting.scheduled_at.slice(8, 10)}/{selectedMeeting.scheduled_at.slice(5, 7)}/{selectedMeeting.scheduled_at.slice(0, 4)} às {selectedMeeting.scheduled_at.slice(11, 16)} ({selectedMeeting.duration_minutes || 30}m)
                  </strong>
                </li>
                <li>
                  <span>Status</span>
                  <strong className={`fin-status-dot tone-${selectedMeeting.status === 'canceled' ? 'alerta' : selectedMeeting.status === 'done' ? 'ok' : 'warn'}`}>
                    {selectedMeeting.status === 'canceled' ? 'Cancelada' : selectedMeeting.status === 'done' ? 'Realizada' : 'Agendada'}
                  </strong>
                </li>
                {selectedMeeting.agent_name && (
                  <li><span>Agente</span><strong>{selectedMeeting.agent_name}</strong></li>
                )}
                <li>
                  <span><Video size={12} /> Google Meet</span>
                  {selectedMeeting.meet_url ? (
                    <a href={selectedMeeting.meet_url} target="_blank" rel="noreferrer" className="btn btn-quieto" style={{ minHeight: 28, padding: '2px 8px' }}>
                      Abrir Meet <ExternalLink size={12} />
                    </a>
                  ) : (
                    <strong style={{ color: 'var(--tinta-3)' }}>Indisponível (sem link gerado)</strong>
                  )}
                </li>
                {(selectedMeeting.attendees || []).length > 0 && (
                  <li>
                    <span><Users size={12} /> Participantes</span>
                    <strong>{(selectedMeeting.attendees || []).map((a) => a.email).join(', ')}</strong>
                  </li>
                )}
              </ul>

              {selectedMeeting.status === 'scheduled' && (
                <>
                  <h4 className="fin-subhead">Reagendar ou editar</h4>
                  <label>
                    Assunto
                    <input value={reschedTitle} onChange={(e) => setReschedTitle(e.target.value)} />
                  </label>
                  <div className="sys-form-grid">
                    <label>
                      Nova data e hora
                      <input type="datetime-local" className="mono" value={reschedDate} onChange={(e) => setReschedDate(e.target.value)} />
                    </label>
                    <label>
                      Duração (min)
                      <select value={reschedDuration} onChange={(e) => setReschedDuration(e.target.value)}>
                        <option value="15">15 min</option>
                        <option value="30">30 min</option>
                        <option value="45">45 min</option>
                        <option value="60">60 min</option>
                        <option value="90">90 min</option>
                      </select>
                    </label>
                  </div>
                  <label>
                    Observações
                    <textarea rows={2} value={reschedNotes} onChange={(e) => setReschedNotes(e.target.value)} />
                  </label>

                  <div className="proposal-drawer-actions">
                    <button type="button" className="btn btn-acao" disabled={saving} onClick={handleReschedule}>
                      Salvar / Reagendar
                    </button>
                    <button type="button" className="btn" disabled={saving} onClick={handleMarkDone}>
                      <CheckCircle2 size={14} /> Concluir
                    </button>
                  </div>

                  <h4 className="fin-subhead">Cancelar compromisso</h4>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      className="input"
                      placeholder="Motivo do cancelamento (opcional)"
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                    />
                    <button type="button" className="btn" disabled={saving} onClick={handleCancel}>
                      <XCircle size={14} /> Cancelar
                    </button>
                  </div>
                </>
              )}

              <h4 className="fin-subhead"><History size={12} /> Histórico de alterações</h4>
              {meetingHistory.length === 0 ? (
                <p className="cli-d-muted">Sem registros adicionais.</p>
              ) : (
                <div className="trk-flat-list">
                  {meetingHistory.map((h) => (
                    <div key={h.id} className="trk-flat-item">
                      <div className="trk-flat-main">
                        <strong>{h.summary || h.action}</strong>
                        <span>{h.actor} · {h.action}</span>
                      </div>
                      <span className="mono" style={{ fontSize: 11, color: 'var(--tinta-3)', whiteSpace: 'nowrap' }}>
                        {String(h.created_at || '').slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </aside>
      )}
    </div>
  );
}
