import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import type { ValidationMode } from '@/src/lib/guardEngine';
import { triggerFileDownload } from '@/src/lib/repoFiles';

interface ReportViewProps {
  mode: ValidationMode;
  onModeChange: (mode: ValidationMode) => void;
  markdown: string;
}

export function ReportView({ mode, onModeChange, markdown }: ReportViewProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl [text-wrap:balance]">
            Rapport Markdown généré
          </h1>
          <p className="text-sm leading-relaxed text-slate-600">
            Rendu exact produit par <code className="font-mono text-xs text-slate-900">guard/report.py</code> et la commande CLI{' '}
            <code className="font-mono text-xs text-slate-900">python -m guard.cli --input fixtures/samples.json --output report.md</code>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => onModeChange('baseline')}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                mode === 'baseline' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Baseline
            </button>
            <button
              type="button"
              onClick={() => onModeChange('full')}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                mode === 'full' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Complet
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copié' : 'Copier'}
          </button>

          <button
            type="button"
            onClick={() =>
              triggerFileDownload(
                mode === 'baseline' ? 'report-baseline.md' : 'report.md',
                markdown,
                'text/markdown;charset=utf-8',
              )
            }
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Télécharger .md
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <pre className="p-6 font-mono text-xs leading-relaxed text-slate-800 whitespace-pre-wrap">{markdown}</pre>
      </div>
    </div>
  );
}
