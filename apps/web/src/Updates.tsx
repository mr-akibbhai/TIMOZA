import { useEffect, useState } from 'react';
import type { DesktopUpdateState } from '@timoza/types';
import { Button } from '@timoza/ui';
import { PRODUCT_VERSION_LABEL } from '@timoza/utils';
export function Updates() {
  const [state, setState] = useState<DesktopUpdateState | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => { if (window.timoza) void window.timoza.update('status').then(setState).catch(() => setError('Update service is unavailable.')); }, []);
  if (!window.timoza) return null;
  const act = async (action: 'check' | 'download' | 'install') => {
    setBusy(true); setError('');
    try { setState(await window.timoza!.update(action)); } catch (e) { setError(e instanceof Error ? e.message : 'Update failed'); }
    finally { setBusy(false); }
  };
  return <section className="panel"><h2>TIMOZA {PRODUCT_VERSION_LABEL}</h2><p>Timoza Desktop updates · Technical build: {state?.currentVersion ?? 'Loading…'}</p>
    {state?.version && <p>Available stable version: {state.version}</p>}
    <p role="status">{state?.message}</p>{state?.notes && <pre style={{ whiteSpace: 'pre-wrap' }}>{state.notes}</pre>}
    {error && <p role="alert">{error}</p>}
    <div className="row wrap"><Button variant="secondary" disabled={busy} onClick={() => void act('check')}>Check for updates</Button>
      {state?.status === 'available' && <Button disabled={busy} onClick={() => void act('download')}>Download verified update</Button>}
      {state?.status === 'downloaded' && <Button disabled={busy} onClick={() => void act('install')}>Install update…</Button>}
    </div><p className="muted">Updates never install silently. If an update fails, keep your data and reinstall a verified installer; recovery steps are in the update guide.</p>
  </section>;
}
