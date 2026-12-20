import { useState } from 'react';
import { Check, Copy, Download, FileCode2 } from 'lucide-react';
import { REPO_FILES, triggerFileDownload } from '@/src/lib/repoFiles';

export function RepoView() {
  const [activePath, setActivePath] = useState(REPO_FILES[1].path);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const activeFile = REPO_FILES.find((file) => file.path === activePath) ?? REPO_FILES[0];

  async function handleCopyFile() {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedPath(activeFile.path);
      window.setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      setCopiedPath(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="max-w-2xl space-y-2 border-b border-slate-200 pb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl [text-wrap:balance]">
          Code source du dépôt Python
        </h1>
        <p className="text-sm leading-relaxed text-slate-600">
          Les 11 fichiers de <code className="font-mono text-xs text-slate-900">llm-output-guard/</code> prêts à être enregistrés et poussés sur GitHub. Python 3.11+ uniquement, zéro dépendance runtime.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)] items-start">
        <nav aria-label="Arborescence du dépôt" className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-2.5 font-mono text-xs font-medium text-slate-700">
            llm-output-guard/
          </div>
          <ul className="divide-y divide-slate-100">
            {REPO_FILES.map((file) => {
              const selected = file.path === activeFile.path;
              return (
                <li key={file.path}>
                  <button
                    type="button"
                    onClick={() => setActivePath(file.path)}
                    className={`flex w-full items-start gap-2.5 px-4 py-2.5 text-left transition-colors cursor-pointer ${
                      selected ? 'bg-slate-100 text-slate-900' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <FileCode2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <div className="truncate font-mono text-xs font-medium">{file.path}</div>
                      <div className="mt-0.5 truncate text-[11px] text-slate-500">{file.role}</div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
            <div className="min-w-0">
              <div className="truncate font-mono text-xs font-semibold text-slate-900">
                llm-output-guard/{activeFile.path}
              </div>
              <div className="text-[11px] text-slate-500">{activeFile.role}</div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyFile}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                {copiedPath === activeFile.path ? (
                  <Check className="h-3.5 w-3.5 text-emerald-700" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedPath === activeFile.path ? 'Copié' : 'Copier'}
              </button>
              <button
                type="button"
                onClick={() => triggerFileDownload(activeFile.path.split('/').pop() ?? 'file.txt', activeFile.content)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Télécharger
              </button>
            </div>
          </div>
          <div className="overflow-x-auto bg-slate-950 p-5">
            <pre className="font-mono text-xs leading-relaxed text-slate-100">{activeFile.content}</pre>
          </div>
        </section>
      </div>
    </div>
  );
}
