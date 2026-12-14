'use client';

/**
 * Docs panel — renders the engine API reference with copyable snippets.
 * Content lives in src/lib/docsData.ts and mirrors the real engine API.
 */

import { useState } from 'react';
import { DOC_SECTIONS } from '@/lib/docsData';

function CodeBlock({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked — user can still select the text */
    }
  };

  return (
    <div className="relative group">
      <pre className="dg-code"><code>{code}</code></pre>
      <button
        onClick={copy}
        className="dg-btn absolute top-2 right-2 opacity-0 group-hover:opacity-100 focus:opacity-100"
        style={{ fontSize: 10, padding: '3px 8px' }}
      >
        {copied ? 'COPIED' : 'COPY'}
      </button>
    </div>
  );
}

export default function DocsPanel() {
  return (
    <div className="p-3 flex-1 min-h-0 overflow-y-auto dg-scroll">
      <div className="max-w-[860px] mx-auto flex flex-col gap-8 pb-8">
        <header className="dg-panel p-4">
          <h2 className="text-[var(--gold)] tracking-[0.2em] text-sm mb-2">ENGINE API REFERENCE</h2>
          <p className="text-[12px] leading-5 text-[var(--text)]">
            DevGame is an SDL3-style 2D platformer core written in TypeScript:
            a flat event API (<code>SDL_PollEvent</code>, scancodes), a palette
            renderer with a built-in bitmap font, AABB physics against a tile
            map with one-way platforms and ice, a character controller with
            coyote time and jump buffering, and an F1 debug overlay. Levels are
            plain JSON.
          </p>
        </header>

        {DOC_SECTIONS.map((section, i) => (
          <section key={section.id} className="flex flex-col gap-2">
            <h3 className="text-[13px] tracking-wider">
              <span className="text-[var(--text-dim)] mr-2">{String(i + 1).padStart(2, '0')}</span>
              {section.title}
            </h3>
            <p className="text-[12px] leading-5 text-[var(--text-dim)]">{section.blurb}</p>
            <CodeBlock code={section.code} />
            {section.table && (
              <table className="dg-panel text-[11px] text-left w-full border-collapse">
                <thead>
                  <tr>
                    {section.table.head.map((h) => (
                      <th
                        key={h}
                        className="px-3 py-2 border-b-2 border-[var(--line)] text-[var(--gold)] tracking-widest text-[10px]"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {section.table.rows.map((row) => (
                    <tr key={row.join('|')} className="odd:bg-[#191527]">
                      {row.map((cell) => (
                        <td key={cell} className="px-3 py-1.5 border-b border-[var(--line)] text-[var(--text)]">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
