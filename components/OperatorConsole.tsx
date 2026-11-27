'use client';

import { useCallback, useEffect, useState } from 'react';
import { EventHeader } from '@/components/Brand';

// ── Types ────────────────────────────────────────────────────────────────────
interface Story {
  id: string;
  title: string;
  prompt: string;
  sceneAssetIds: string[];
  themeImage?: string;
  synopsis?: string;
  event?: string;
  ts: number;
}
interface Asset {
  id: string;
  name: string;
  url: string;
  assetType: string;
  createTime: string;
}
interface Capture {
  id: string;
  ts: number;
  photoUrl: string;
  name?: string;
  email: string;
  storyId: string;
  storyTitle?: string;
  consent: boolean;
  status: 'pending' | 'generating' | 'done' | 'error';
  startedAt?: number;
  doneAt?: number;
  videoUrl?: string;
  error?: string;
  note?: string;
}
interface HistoryRecord {
  id: string;
  ts: number;
  videoUrl: string;
  title?: string;
  email?: string;
  customerName?: string;
  delivered?: boolean;
  hidden?: boolean;
}

type Tab = 'create' | 'templates' | 'assets' | 'videos';

// ── Small UI helpers ─────────────────────────────────────────────────────────
function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-black/10 bg-white shadow-sm p-4 ${className}`}>{children}</div>;
}
function Btn({ children, onClick, disabled, variant = 'primary', type = 'button' }: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'ghost' | 'danger';
  type?: 'button' | 'submit';
}) {
  const base = 'px-4 py-2 rounded-lg font-medium text-sm disabled:opacity-40 transition';
  const styles = {
    primary: 'bg-brand hover:bg-brand-dark text-white',
    ghost: 'bg-gray-100 hover:bg-gray-200 text-ink',
    danger: 'bg-tiktok-red hover:brightness-95 text-white',
  }[variant];
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={`${base} ${styles}`}>
      {children}
    </button>
  );
}
function StatusBadge({ status }: { status: Capture['status'] }) {
  const map = {
    pending: ['Waiting', 'bg-gray-100 text-gray-600'],
    generating: ['Generating…', 'bg-amber-100 text-amber-700'],
    done: ['Done', 'bg-green-100 text-green-700'],
    error: ['Error', 'bg-red-100 text-tiktok-red'],
  }[status];
  return <span className={`text-[11px] px-2 py-0.5 rounded-full ${map[1]}`}>{map[0]}</span>;
}
// Format a millisecond span as "3m 42s" / "45s" for the queue timers.
function fmtDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m}m ${r.toString().padStart(2, '0')}s` : `${r}s`;
}
// Small monospace timer chip used on Generating (live) and Done (total) cards.
function TimerChip({ ms, live = false }: { ms: number; live?: boolean }) {
  return (
    <span className={`text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded ${live ? 'bg-amber-50 text-amber-700' : 'bg-gray-100 text-gray-500'}`}>
      ⏱ {fmtDuration(ms)}
    </span>
  );
}

export default function OperatorConsole() {
  const [tab, setTab] = useState<Tab>('create');
  const [event, setEvent] = useState('demo-event');
  const [toast, setToast] = useState('');

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(''), 4000);
  };

  useEffect(() => {
    // Single active event — keep whatever the server reports as current.
    fetch('/api/event-config')
      .then((r) => r.json())
      .then((d) => setEvent(d.event || 'demo-event'))
      .catch(() => {});
  }, []);

  return (
    <div className="max-w-5xl mx-auto p-6">
      <header className="flex items-center justify-between flex-wrap gap-4 mb-6">
        <EventHeader size="lg" showName byteplus />
        <span className="text-gray-400 font-semibold text-sm uppercase tracking-wide">Operator console</span>
      </header>

      <nav className="flex gap-2 mb-6 flex-wrap">
        {([
          ['create', 'Guest Queue'],
          ['templates', 'Templates'],
          ['assets', 'Asset Library'],
          ['videos', 'Generated Videos'],
        ] as [Tab, string][]).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === id ? 'bg-brand text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
          >
            {label}
          </button>
        ))}
      </nav>

      {tab === 'create' && <QueueTab event={event} flash={flash} />}
      {tab === 'templates' && <TemplatesTab event={event} flash={flash} />}
      {tab === 'assets' && <AssetsTab flash={flash} />}
      {tab === 'videos' && <VideosTab event={event} flash={flash} />}

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-black/90 border border-white/20 px-4 py-2 rounded-lg text-sm">{toast}</div>
      )}
    </div>
  );
}

// ── Guest Queue tab (capture-driven) ─────────────────────────────────────────
function QueueTab({ event, flash }: { event: string; flash: (m: string) => void }) {
  const [captures, setCaptures] = useState<Capture[]>([]);
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [now, setNow] = useState(() => Date.now());

  // Tick once a second so the live "Generating" elapsed timers update smoothly.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const load = useCallback(() => {
    fetch(`/api/captures?event=${event}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setCaptures(d.captures || []))
      .catch(() => {});
  }, [event]);

  useEffect(() => {
    load();
    const t = setInterval(load, 5000); // reflect generating → done as jobs finish
    return () => clearInterval(t);
  }, [load]);

  async function generate(c: Capture) {
    setBusy((b) => ({ ...b, [c.id]: true }));
    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          captureId: c.id,
          storyId: c.storyId,
          portraitUrl: c.photoUrl, // registered into the Asset Library server-side
          email: c.email,
          customerName: c.name,
          event,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'generate failed');
      flash('Generation started — video will email when ready');
      load();
    } catch (e) {
      flash(e instanceof Error ? e.message : 'generate failed');
    } finally {
      setBusy((b) => ({ ...b, [c.id]: false }));
    }
  }

  const errored = captures.filter((c) => c.status === 'error');
  const active = captures.filter((c) => c.status === 'generating' || c.status === 'pending');
  const done = captures.filter((c) => c.status === 'done');

  return (
    <div className="grid gap-6">
      <p className="text-sm text-gray-500">
        Every submission from the capture iPad <b>auto-generates</b> a 720p video — the portrait is registered automatically and the
        finished video is emailed to the guest. You only step in when something needs attention.
      </p>

      {errored.length > 0 && (
        <Section title={`Needs attention (${errored.length})`}>
          {errored.map((c) => (
            <Card key={c.id} className="flex items-center gap-3 border-red-500/40">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.photoUrl} alt="" className="w-16 h-16 object-cover rounded-lg shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="font-medium truncate">{c.name || 'Guest'}</div>
                <div className="text-xs text-gray-500 truncate">{c.email}</div>
                <div className="text-xs text-brand">{c.storyTitle || c.storyId}</div>
                <div className="text-xs text-tiktok-red mt-1">Failed after auto-retry: {c.error}</div>
              </div>
              <Btn onClick={() => generate(c)} disabled={busy[c.id]}>
                {busy[c.id] ? 'Starting…' : 'Retry'}
              </Btn>
            </Card>
          ))}
        </Section>
      )}

      <Section title={`Generating (${active.length})`}>
        {active.length === 0 && <Empty>Nothing generating right now.</Empty>}
        {active.map((c) => (
          <Card key={c.id} className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.photoUrl} alt="" className="w-16 h-16 object-cover rounded-lg shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="font-medium truncate">{c.name || 'Guest'}</div>
              <div className="text-xs text-gray-500 truncate">{c.email}</div>
              <div className="text-xs text-brand">{c.storyTitle || c.storyId}</div>
              {c.note && <div className="text-xs text-amber-600 mt-1">{c.note}</div>}
            </div>
            <div className="flex flex-col items-end gap-1 shrink-0">
              <StatusBadge status={c.status === 'pending' ? 'pending' : 'generating'} />
              {c.status === 'generating' && <TimerChip ms={now - (c.startedAt ?? c.ts)} live />}
            </div>
          </Card>
        ))}
      </Section>

      {done.length > 0 && (
        <Section title={`Done (${done.length})`}>
          {done.map((c) => (
            <Card key={c.id} className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.photoUrl} alt="" className="w-16 h-16 object-cover rounded-lg shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="font-medium truncate">{c.name || 'Guest'}</div>
                <div className="text-xs text-gray-500 truncate">{c.email}</div>
                <div className="text-xs text-brand">{c.storyTitle || c.storyId}</div>
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                {c.doneAt && (c.startedAt || c.ts) && <TimerChip ms={c.doneAt - (c.startedAt ?? c.ts)} />}
                {c.videoUrl && (
                  <a href={c.videoUrl} target="_blank" rel="noreferrer" className="text-xs text-brand hover:underline">
                    view
                  </a>
                )}
              </div>
            </Card>
          ))}
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="font-semibold mb-2">{title}</h2>
      <div className="grid gap-2">{children}</div>
    </div>
  );
}
function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-gray-500 text-sm">{children}</p>;
}

// ── Templates tab ────────────────────────────────────────────────────────────
function TemplatesTab({ event, flash }: { event: string; flash: (m: string) => void }) {
  const [stories, setStories] = useState<Story[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [editing, setEditing] = useState<Partial<Story> | null>(null);

  const load = useCallback(() => {
    fetch(`/api/booth-stories?event=${event}`).then((r) => r.json()).then((d) => setStories(Array.isArray(d) ? d : [])).catch(() => {});
    fetch('/api/assets/list').then((r) => r.json()).then((d) => setAssets(d.assets || [])).catch(() => {});
  }, [event]);
  useEffect(load, [load]);

  async function save() {
    if (!editing?.title) return flash('Title required');
    const res = await fetch(`/api/booth-stories?event=${event}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...editing, event }),
    });
    if (res.ok) {
      flash('Template saved');
      setEditing(null);
      load();
    } else {
      flash('Save failed');
    }
  }

  async function del(id: string) {
    await fetch(`/api/booth-stories?id=${id}`, { method: 'DELETE' });
    load();
  }

  return (
    <div className="grid gap-4">
      <Btn onClick={() => setEditing({ title: '', prompt: '', sceneAssetIds: [] })}>+ New template</Btn>

      {editing && (
        <Card>
          <input value={editing.title || ''} onChange={(e) => setEditing({ ...editing, title: e.target.value })} placeholder="Title" className="w-full bg-white rounded-lg px-3 py-2 border border-black/10 mb-2" />
          <input value={editing.synopsis || ''} onChange={(e) => setEditing({ ...editing, synopsis: e.target.value })} placeholder="One-line synopsis (shown to guests)" className="w-full bg-white rounded-lg px-3 py-2 border border-black/10 mb-2" />
          <textarea value={editing.prompt || ''} onChange={(e) => setEditing({ ...editing, prompt: e.target.value })} placeholder="Full 30s Seedance 2.5 prompt…" rows={8} className="w-full bg-white rounded-lg px-3 py-2 border border-black/10 mb-2 font-mono text-sm" />
          <div className="mb-2">
            <div className="text-sm text-gray-500 mb-1">Scene / background reference assets</div>
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-40 overflow-y-auto">
              {assets.map((a) => {
                const on = (editing.sceneAssetIds || []).includes(a.id);
                return (
                  <button
                    key={a.id}
                    onClick={() =>
                      setEditing({
                        ...editing,
                        sceneAssetIds: on ? (editing.sceneAssetIds || []).filter((x) => x !== a.id) : [...(editing.sceneAssetIds || []), a.id],
                      })
                    }
                    className={`aspect-square rounded-lg overflow-hidden border ${on ? 'border-brand ring-2 ring-brand' : 'border-black/10'}`}
                    title={a.name}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={a.url} alt="" className="w-full h-full object-cover" />
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex gap-2">
            <Btn onClick={save}>Save</Btn>
            <Btn variant="ghost" onClick={() => setEditing(null)}>Cancel</Btn>
          </div>
        </Card>
      )}

      {stories.map((s) => (
        <Card key={s.id}>
          <div className="flex justify-between items-start gap-3">
            <div className="min-w-0">
              <div className="font-medium">{s.title}</div>
              {s.synopsis && <div className="text-xs text-gray-500">{s.synopsis}</div>}
              <div className="text-xs text-gray-500 mt-1">{s.sceneAssetIds?.length || 0} scene ref(s)</div>
            </div>
            <div className="flex gap-2 shrink-0">
              <Btn variant="ghost" onClick={() => setEditing(s)}>Edit</Btn>
              <Btn variant="danger" onClick={() => del(s.id)}>Delete</Btn>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}

// ── Asset Library tab ────────────────────────────────────────────────────────
function AssetsTab({ flash }: { flash: (m: string) => void }) {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(() => {
    fetch('/api/assets/list').then((r) => r.json()).then((d) => setAssets(d.assets || [])).catch(() => {});
  }, []);
  useEffect(load, [load]);

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('name', file.name);
      const res = await fetch('/api/assets/upload', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'upload failed');
      flash(`Registered asset://${data.assetId}`);
      load();
    } catch (err) {
      flash(err instanceof Error ? err.message : 'upload failed');
    } finally {
      setUploading(false);
    }
  }

  async function del(id: string, name: string) {
    // This permanently removes the asset from the BytePlus Asset Library (the
    // same library that holds registered faces + scene refs). Deleting a scene
    // ref that a template uses will break that template, so confirm first.
    if (!window.confirm(`Permanently delete "${name || id}" from the Asset Library?\n\nThis cannot be undone. If a template uses it as a scene reference, that template will break.`)) return;
    await fetch(`/api/assets/delete?id=${id}`, { method: 'DELETE' });
    load();
  }

  return (
    <div className="grid gap-4">
      <Card>
        <p className="text-sm text-gray-500 mb-3">
          Assets registered here can be referenced as <code>asset://&lt;id&gt;</code> — the only way real faces clear Seedance&apos;s
          real-face filter. Upload scene backgrounds here, then attach them to templates. <b>Delete is permanent</b> — it removes the
          asset from the BytePlus Asset Library.
        </p>
        <label className="inline-block">
          <span className={`px-4 py-2 rounded-lg text-sm font-medium cursor-pointer ${uploading ? 'bg-white' : 'bg-brand hover:bg-brand-dark'} text-white`}>
            {uploading ? 'Uploading…' : '+ Upload image asset'}
          </span>
          <input type="file" accept="image/*" hidden onChange={upload} disabled={uploading} />
        </label>
      </Card>

      <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
        {assets.map((a) => (
          <Card key={a.id} className="p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={a.url} alt={a.name} className="w-full aspect-square object-cover rounded-lg mb-2" />
            <div className="text-xs truncate" title={a.name}>{a.name || '(unnamed)'}</div>
            <div className="text-[10px] text-gray-500 truncate">asset://{a.id}</div>
            <button onClick={() => del(a.id, a.name)} className="text-[11px] text-tiktok-red hover:underline mt-1">delete</button>
          </Card>
        ))}
        {assets.length === 0 && <p className="text-gray-500 text-sm col-span-full">No assets yet.</p>}
      </div>
    </div>
  );
}

// ── Generated Videos tab ─────────────────────────────────────────────────────
// The order here IS the big-screen play order. Operators reorder with the
// up/down/top controls and remove clips from the screen (reversibly).
function VideosTab({ event, flash }: { event: string; flash: (m: string) => void }) {
  const [records, setRecords] = useState<HistoryRecord[]>([]);

  const load = useCallback(() => {
    fetch(`/api/history?event=${event}`).then((r) => r.json()).then((d) => setRecords(d.records || [])).catch(() => {});
  }, [event]);
  useEffect(load, [load]);

  const post = useCallback(
    async (body: Record<string, unknown>) => {
      const res = await fetch('/api/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event, ...body }),
      });
      return res.ok;
    },
    [event],
  );

  // Persist the current on-screen order of the visible (non-hidden) clips.
  const saveOrder = useCallback(
    (next: HistoryRecord[]) => {
      const orderedIds = next.map((r) => r.id);
      void post({ action: 'reorder', orderedIds }).then((ok) => flash(ok ? 'Order updated' : 'Reorder failed'));
    },
    [post, flash],
  );

  const visible = records.filter((r) => !r.hidden);
  const hidden = records.filter((r) => r.hidden);

  function move(id: string, dir: 'up' | 'down' | 'top') {
    const idx = visible.findIndex((r) => r.id === id);
    if (idx < 0) return;
    const next = [...visible];
    const [item] = next.splice(idx, 1);
    const to = dir === 'top' ? 0 : dir === 'up' ? Math.max(0, idx - 1) : Math.min(next.length, idx + 1);
    next.splice(to, 0, item);
    // merge the reordered visible list back with the hidden ones for local state
    setRecords([...next, ...hidden]);
    saveOrder(next);
  }

  async function setHiddenFlag(r: HistoryRecord, hide: boolean) {
    const ok = await post({ action: hide ? 'hide' : 'show', id: r.id });
    if (ok) {
      setRecords((rs) => rs.map((x) => (x.id === r.id ? { ...x, hidden: hide } : x)));
      flash(hide ? 'Removed from screen' : 'Restored to screen');
    } else flash('Update failed');
  }

  async function remove(r: HistoryRecord) {
    if (!confirm(`Permanently delete this video?\n\n${r.title || 'Untitled'} — ${r.customerName || r.email || ''}\n\nThis cannot be undone. The guest's email record is removed too.`)) return;
    const ok = await post({ action: 'delete', id: r.id });
    if (ok) {
      setRecords((rs) => rs.filter((x) => x.id !== r.id));
      flash('Deleted');
    } else flash('Delete failed');
  }

  async function resend(r: HistoryRecord) {
    if (!r.email) return flash('No email on record');
    const res = await fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: r.id, email: r.email, videoUrl: r.videoUrl, event }),
    });
    flash(res.ok ? 'Email sent' : 'Send failed');
  }

  const iconBtn = 'w-8 h-8 grid place-items-center rounded-lg bg-gray-100 hover:bg-gray-200 text-ink disabled:opacity-30 text-sm';

  return (
    <div className="space-y-6">
      <p className="text-xs text-gray-500">
        This list is the big-screen play order (top plays first). Reorder with the arrows, or remove a clip from the screen.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {visible.map((r, i) => (
          <Card key={r.id}>
            <div className="flex items-center gap-2 mb-2">
              <span className="shrink-0 w-6 h-6 rounded-full bg-brand text-white text-xs font-semibold grid place-items-center">{i + 1}</span>
              <span className="text-sm font-medium truncate flex-1">{r.title || 'Untitled'}</span>
            </div>
            <video src={r.videoUrl} controls className="h-64 w-auto max-w-full mx-auto rounded-lg mb-2 bg-black" />
            <div className="text-xs text-gray-500">{r.customerName || ''} {r.email ? `· ${r.email}` : ''}</div>
            <div className="text-xs text-gray-500 mb-2">{new Date(r.ts).toLocaleString()}</div>

            <div className="flex items-center gap-1.5 mb-2">
              <button className={iconBtn} title="Move to top" disabled={i === 0} onClick={() => move(r.id, 'top')}>⤒</button>
              <button className={iconBtn} title="Move up" disabled={i === 0} onClick={() => move(r.id, 'up')}>↑</button>
              <button className={iconBtn} title="Move down" disabled={i === visible.length - 1} onClick={() => move(r.id, 'down')}>↓</button>
              <button className={`${iconBtn} ml-auto hover:bg-red-100 hover:text-tiktok-red`} title="Remove from screen" onClick={() => setHiddenFlag(r, true)}>✕</button>
            </div>

            {r.email && (
              <Btn variant="ghost" onClick={() => resend(r)}>
                {r.delivered ? 'Resend email' : 'Send email'}
              </Btn>
            )}
          </Card>
        ))}
        {visible.length === 0 && <p className="text-gray-500 text-sm">No videos on the screen for this event.</p>}
      </div>

      {hidden.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-gray-600 mb-2">Removed from screen ({hidden.length})</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {hidden.map((r) => (
              <Card key={r.id} className="opacity-70">
                <div className="text-sm font-medium truncate mb-2">{r.title || 'Untitled'}</div>
                <video src={r.videoUrl} controls className="h-48 w-auto max-w-full mx-auto rounded-lg mb-2 bg-black" />
                <div className="text-xs text-gray-500 mb-2">{r.customerName || ''} {r.email ? `· ${r.email}` : ''}</div>
                <div className="flex items-center gap-2">
                  <Btn variant="ghost" onClick={() => setHiddenFlag(r, false)}>Restore to screen</Btn>
                  <Btn variant="danger" onClick={() => remove(r)}>Delete</Btn>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
