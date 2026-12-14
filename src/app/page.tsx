'use client';

/**
 * DevGame Engine — app shell.
 * Two tabs: the live engine workbench (editor + test play) and the API docs.
 */

import { useState } from 'react';
import WorkbenchView from '@/components/Workbench';
import DocsPanel from '@/components/DocsPanel';
import { ENGINE_NAME, ENGINE_VERSION, ENGINE_API } from '@/engine';

type Tab = 'workbench' | 'docs';

export default function Home() {
  const [tab, setTab] = useState<Tab>('workbench');

  return (
    <main className="flex flex-col flex-1 min-h-screen">
      <header className="dg-panel !border-b-2 flex items-center gap-4 px-4 py-2.5 flex-wrap">
        <h1 className="text-sm tracking-[0.22em] text-[var(--gold)] whitespace-nowrap">
          {ENGINE_NAME.toUpperCase()}
        </h1>
        <p className="text-[10px] text-[var(--text-dim)] tracking-widest hidden sm:block">
          {ENGINE_API} · 2D PLATFORMER CORE · V{ENGINE_VERSION}
        </p>
        <nav className="ml-auto flex gap-1.5">
          <button className={`dg-btn ${tab === 'workbench' ? 'is-active' : ''}`} onClick={() => setTab('workbench')}>
            EDITOR
          </button>
          <button className={`dg-btn ${tab === 'docs' ? 'is-active' : ''}`} onClick={() => setTab('docs')}>
            DOCS
          </button>
        </nav>
      </header>

      {tab === 'workbench' ? <WorkbenchView /> : <DocsPanel />}
    </main>
  );
}
