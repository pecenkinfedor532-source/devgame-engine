'use client';

/**
 * Workbench view — mounts the engine canvas and drives the Workbench shell.
 * React renders the chrome (rails, inspector, status bar); all pixels on
 * canvas come from the engine itself.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Workbench, type WorkbenchStatus, type EditorTool } from '@/lib/workbench';
import { TileType } from '@/engine/tilemap';
import { ENGINE_VERSION } from '@/engine';

const TOOLS: { id: EditorTool; label: string; hint: string }[] = [
  { id: 'pen', label: 'PEN', hint: 'Paint tiles — hold and drag' },
  { id: 'erase', label: 'ERASE', hint: 'Erase tiles — hold and drag (also right-drag)' },
  { id: 'rect', label: 'RECT', hint: 'Stamp a rectangle of tiles — drag, release' },
  { id: 'fill', label: 'FILL', hint: 'Flood-fill a matching tile region' },
  { id: 'pick', label: 'PICK', hint: 'Pick the tile under the cursor as brush' },
  { id: 'spawn', label: 'SPAWN', hint: 'Place the player spawn tile' },
];

const TILES: { type: TileType; label: string; desc: string }[] = [
  { type: TileType.TILE_EMPTY, label: 'EMPTY', desc: 'Air — no collision' },
  { type: TileType.TILE_SOLID, label: 'SOLID', desc: 'Full collision on all sides' },
  { type: TileType.TILE_ONEWAY, label: 'ONE-WAY', desc: 'Collide from above; Down+Jump drops through' },
  { type: TileType.TILE_ICE, label: 'ICE', desc: 'Solid + slippery character friction' },
];

function TileSwatch({ type }: { type: TileType }) {
  return (
    <span
      aria-hidden
      className="inline-block w-[18px] h-[18px] shrink-0 border border-[#3A3155] overflow-hidden relative"
      style={{ background: '#0E0C14' }}
    >
      {type === TileType.TILE_SOLID && (
        <span className="absolute inset-0" style={{ background: '#443C5C' }} />
      )}
      {type === TileType.TILE_SOLID && (
        <span className="absolute inset-x-0 top-0 h-[3px]" style={{ background: '#6A637F' }} />
      )}
      {type === TileType.TILE_ONEWAY && (
        <span className="absolute inset-x-0 top-[2px] h-[4px]" style={{ background: '#6FAE4C' }} />
      )}
      {type === TileType.TILE_ONEWAY && (
        <span className="absolute inset-x-0 top-[6px] h-[2px]" style={{ background: '#3E6B35' }} />
      )}
      {type === TileType.TILE_ICE && (
        <span className="absolute inset-0" style={{ background: '#3B6EA5' }} />
      )}
      {type === TileType.TILE_ICE && (
        <span className="absolute left-[3px] top-[3px] w-[5px] h-[2px]" style={{ background: '#B8E6F0' }} />
      )}
    </span>
  );
}

export default function WorkbenchView() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wbRef = useRef<Workbench | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [status, setStatus] = useState<WorkbenchStatus | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const wb = new Workbench();
    wbRef.current = wb;
    wb.onStatus = (s) => setStatus(s);
    if (canvasRef.current) {
      wb.attach(canvasRef.current);
    }
    if (wb.hasLocalLevel()) wb.loadLocal();
    return () => {
      wb.detach();
      wbRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const wb = () => wbRef.current;

  const onExport = useCallback(() => {
    const engine = wb();
    if (!engine) return;
    const blob = new Blob([engine.exportJSON()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${engine.level.name || 'level'}.devgame.json`;
    a.click();
    URL.revokeObjectURL(url);
    setToast('LEVEL EXPORTED AS JSON');
  }, []);

  const onImportFile = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const engine = wb();
    const file = e.target.files?.[0];
    if (!engine || !file) return;
    const text = await file.text();
    const ok = engine.importJSON(text);
    setToast(ok ? `IMPORTED: ${file.name}` : 'IMPORT FAILED — INVALID LEVEL JSON');
    e.target.value = '';
  }, []);

  const onCopyJSON = useCallback(async () => {
    const engine = wb();
    if (!engine) return;
    try {
      await navigator.clipboard.writeText(engine.exportJSON());
      setToast('LEVEL JSON COPIED TO CLIPBOARD');
    } catch {
      setToast('CLIPBOARD BLOCKED — USE EXPORT INSTEAD');
    }
  }, []);

  const commitLevelField = useCallback(
    (field: 'cols' | 'rows' | 'gravity', raw: string) => {
      const engine = wb();
      if (!engine) return;
      const value = field === 'gravity' ? Number(raw) : parseInt(raw, 10);
      if (!Number.isFinite(value)) return;
      engine.setLevelField(field, value);
    },
    [],
  );

  const playing = status?.mode === 'play';

  return (
    <div className="flex flex-col lg:flex-row gap-3 p-3 flex-1 min-h-0">
      {/* ------------------------------ tool rail ------------------------------ */}
      <aside className="dg-panel p-2 flex lg:flex-col flex-wrap gap-1.5 lg:w-[132px] shrink-0 self-start">
        <p className="hidden lg:block text-[10px] text-[var(--text-dim)] tracking-widest mb-1">TOOLS</p>
        {TOOLS.map((tool) => (
          <button
            key={tool.id}
            title={tool.hint}
            className={`dg-btn ${status?.tool === tool.id ? 'is-active' : ''}`}
            onClick={() => wb()?.setTool(tool.id)}
          >
            {tool.label}
          </button>
        ))}
        <div className="hidden lg:block border-t-2 border-[var(--line)] my-1.5 w-full" />
        <button
          className={`dg-btn lg:w-full ${playing ? 'is-active is-danger' : ''}`}
          style={playing ? { background: 'var(--rose)', borderColor: 'var(--rose)', color: '#fff' } : undefined}
          onClick={() => (playing ? wb()?.stopPlay() : wb()?.startPlay())}
        >
          {playing ? 'STOP' : 'PLAY'}
        </button>
        <p className="hidden lg:block text-[10px] text-[var(--text-dim)] leading-4 mt-1">
          TEST-RUN THE LEVEL<br />
          ESC RETURNS TO EDIT
        </p>
      </aside>

      {/* ------------------------------ stage ------------------------------ */}
      <div className="flex-1 min-w-0 flex flex-col gap-3">
        <div className="dg-stage">
          <canvas ref={canvasRef} className="dg-canvas" />
          <div className="dg-scanlines" />
          <div className="absolute top-2 left-2 px-1.5 py-0.5 text-[10px] tracking-widest pointer-events-none"
            style={{
              background: playing ? 'var(--rose)' : 'var(--gold)',
              color: '#14111F',
              fontWeight: 700,
            }}>
            {playing ? 'TEST PLAY' : 'EDIT MODE'}
          </div>
        </div>

        {/* status bar */}
        <div className="dg-panel px-3 py-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--text-dim)]">
          <span>MODE <b className="text-[var(--text)]">{playing ? 'PLAY' : 'EDIT'}</b></span>
          <span>
            CURSOR{' '}
            <b className="text-[var(--text)]">
              {status?.cursorCol != null ? `${status.cursorCol},${status.cursorRow}` : '—'}
            </b>
          </span>
          <span>
            CAM <b className="text-[var(--text)]">{status ? `${Math.round(status.cameraX)},${Math.round(status.cameraY)}` : '—'}</b>
          </span>
          <span>FPS <b className="text-[var(--text)]">{status ? Math.round(status.fps) : '—'}</b></span>
          <span>
            DEBUG <b className={status?.debug ? 'text-[var(--gold)]' : 'text-[var(--text)]"}>{status?.debug ? 'ON' : 'OFF'}</b>
          </span>
          <span className="ml-auto">F1 DEBUG · SPACE/MIDDLE-DRAG PAN · {ENGINE_VERSION}</span>
        </div>
      </div>

      {/* ------------------------------ inspector ------------------------------ */}
      <aside className="dg-panel p-3 lg:w-[292px] shrink-0 flex flex-col gap-4 self-start w-full">
        <section>
          <p className="text-[10px] text-[var(--text-dim)] tracking-widest mb-2">LEVEL</p>
          <label className="block mb-2">
            <span className="block mb-1 text-[11px]">NAME</span>
            <input
              key={status?.levelName ?? 'level'}
              className="dg-input"
              defaultValue={status?.levelName ?? ''}
              onBlur={(e) => wb()?.setLevelField('name', e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            />
          </label>
          <div className="grid grid-cols-2 gap-2 mb-2">
            <label>
              <span className="block mb-1 text-[11px]">COLS</span>
              <input
                key={`cols-${status?.cols ?? 0}`}
                className="dg-input"
                type="number"
                min={8}
                max={200}
                defaultValue={status?.cols ?? 40}
                onBlur={(e) => commitLevelField('cols', e.target.value)}
              />
            </label>
            <label>
              <span className="block mb-1 text-[11px]">ROWS</span>
              <input
                key={`rows-${status?.rows ?? 0}`}
                className="dg-input"
                type="number"
                min={8}
                max={120}
                defaultValue={status?.rows ?? 23}
                onBlur={(e) => commitLevelField('rows', e.target.value)}
              />
            </label>
          </div>
          <label className="block">
            <span className="block mb-1 text-[11px]">
              GRAVITY <b className="text-[var(--gold)]">{status?.gravity ?? 1400}</b> px/s²
            </span>
            <input
              key={`grav-${status?.gravity ?? 1400}`}
              className="dg-input"
              type="number"
              min={0}
              max={5000}
              step={100}
              defaultValue={status?.gravity ?? 1400}
              onBlur={(e) => commitLevelField('gravity', e.target.value)}
            />
          </label>
        </section>

        <section className="border-t-2 border-[var(--line)] pt-3">
          <p className="text-[10px] text-[var(--text-dim)] tracking-widest mb-2">BRUSH / TILE TYPE</p>
          <div className="grid gap-1.5">
            {TILES.map((tile) => (
              <button
                key={tile.type}
                title={tile.desc}
                className={`dg-btn w-full !justify-start ${status?.brush === tile.type ? 'is-active' : ''}`}
                onClick={() => wb()?.setBrush(tile.type)}
              >
                <TileSwatch type={tile.type} />
                <span>{tile.label}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="border-t-2 border-[var(--line)] pt-3">
          <p className="text-[10px] text-[var(--text-dim)] tracking-widest mb-2">FILE</p>
          <div className="grid grid-cols-2 gap-1.5">
            <button className="dg-btn" onClick={() => wb()?.saveLocal()}>SAVE</button>
            <button className="dg-btn" onClick={() => { const ok = wb()?.loadLocal(); setToast(ok ? 'LOADED SAVED LEVEL' : 'NO SAVED LEVEL'); }}>LOAD</button>
            <button className="dg-btn" onClick={onExport}>EXPORT</button>
            <button className="dg-btn" onClick={() => fileInputRef.current?.click()}>IMPORT</button>
            <button className="dg-btn" onClick={onCopyJSON}>COPY JSON</button>
            <button className="dg-btn is-danger" onClick={() => { wb()?.newLevel(); setToast('NEW LEVEL CREATED'); }}>NEW</button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={onImportFile}
          />
          <p className="text-[10px] text-[var(--text-dim)] leading-4 mt-2">
            Autosaves to this browser 2 s after your last edit.
          </p>
        </section>

        <section className="border-t-2 border-[var(--line)] pt-3">
          <p className="text-[10px] text-[var(--text-dim)] tracking-widest mb-2">CONTROLS</p>
          <ul className="text-[11px] leading-5 text-[var(--text)]">
            <li>MOVE — A/D or ARROWS</li>
            <li>JUMP — SPACE or W</li>
            <li>VAR. HEIGHT — release early</li>
            <li>DROP-THROUGH — DOWN (+JUMP)</li>
            <li>EXIT TEST — ESC</li>
          </ul>
        </section>
      </aside>

      {/* toast */}
      {toast && (
        <div
          className="fixed bottom-4 left-1/2 -translate-x-1/2 dg-panel px-4 py-2 text-[11px] tracking-widest z-50"
          style={{ borderColor: 'var(--gold)', color: 'var(--gold)' }}
          role="status"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
