/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { AuditView } from '@/src/components/AuditView';
import { BenchmarkView } from '@/src/components/BenchmarkView';
import { ReportView } from '@/src/components/ReportView';
import { RepoView } from '@/src/components/RepoView';
import {
  buildSummary,
  loadInitialSamples,
  renderMarkdownReport,
  validateSample,
  type RawSample,
  type ValidationMode,
} from '@/src/lib/guardEngine';
import { buildSetupShellScript, triggerFileDownload } from '@/src/lib/repoFiles';

type TabKey = 'audit' | 'benchmark' | 'report' | 'repo';

const INITIAL_SAMPLES = loadInitialSamples();
const INITIAL_BY_ID = new Map(INITIAL_SAMPLES.map((item) => [item.id, item.raw_output]));

const NAV_ITEMS: ReadonlyArray<{ key: TabKey; label: string }> = [
  { key: 'audit', label: 'Audit' },
  { key: 'benchmark', label: 'Benchmark' },
  { key: 'report', label: 'Rapport' },
  { key: 'repo', label: 'Dépôt' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('audit');
  const [mode, setMode] = useState<ValidationMode>('full');
  const [samples, setSamples] = useState<RawSample[]>(() => INITIAL_SAMPLES);
  const [selectedId, setSelectedId] = useState<string>(() => INITIAL_SAMPLES[0]?.id ?? '');

  const baselineResults = useMemo(
    () => samples.map((sample) => validateSample(sample, 'baseline')),
    [samples],
  );
  const fullResults = useMemo(
    () => samples.map((sample) => validateSample(sample, 'full')),
    [samples],
  );

  const baselineSummary = useMemo(
    () => buildSummary(baselineResults, 'baseline'),
    [baselineResults],
  );
  const fullSummary = useMemo(
    () => buildSummary(fullResults, 'full'),
    [fullResults],
  );

  const activeResults = mode === 'baseline' ? baselineResults : fullResults;
  const activeSummary = mode === 'baseline' ? baselineSummary : fullSummary;
  const activeMarkdown = useMemo(
    () => renderMarkdownReport(activeResults, mode, 'fixtures/samples.json'),
    [activeResults, mode],
  );

  function handleUpdateSampleOutput(id: string, rawOutput: string) {
    setSamples((prev) =>
      prev.map((sample) => (sample.id === id ? { ...sample, raw_output: rawOutput } : sample)),
    );
  }

  function handleResetSample(id: string) {
    const original = INITIAL_BY_ID.get(id);
    if (original === undefined) return;
    handleUpdateSampleOutput(id, original);
  }

  function handleAddCustomSample(sample: RawSample) {
    setSamples((prev) => [...prev, sample]);
  }

  function isModified(id: string): boolean {
    const original = INITIAL_BY_ID.get(id);
    if (original === undefined) return false;
    const current = samples.find((s) => s.id === id);
    return current !== undefined && current.raw_output !== original;
  }

  function handleDownloadBundle() {
    triggerFileDownload('setup_llm_output_guard.sh', buildSetupShellScript(), 'text/x-shellscript;charset=utf-8');
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <a
            href="#audit"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('audit');
            }}
            className="whitespace-nowrap shrink-0 font-mono text-sm font-semibold tracking-tight text-slate-900"
          >
            llm-output-guard
          </a>

          <nav aria-label="Navigation principale" className="hidden items-center gap-6 md:flex">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`whitespace-nowrap shrink-0 border-b-2 py-1 text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? 'border-slate-900 text-slate-900'
                      : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={handleDownloadBundle}
            className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Exporter dépôt
          </button>
        </div>

        <nav
          aria-label="Navigation mobile"
          className="flex items-center gap-1 overflow-x-auto border-t border-slate-100 px-4 py-2 md:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        {activeTab === 'audit' && (
          <AuditView
            mode={mode}
            onModeChange={setMode}
            samples={samples}
            results={activeResults}
            summary={activeSummary}
            selectedId={selectedId}
            onSelectId={setSelectedId}
            onUpdateSampleOutput={handleUpdateSampleOutput}
            onResetSample={handleResetSample}
            onAddCustomSample={handleAddCustomSample}
            isModified={isModified}
          />
        )}

        {activeTab === 'benchmark' && (
          <BenchmarkView
            baselineResults={baselineResults}
            fullResults={fullResults}
            baselineSummary={baselineSummary}
            fullSummary={fullSummary}
          />
        )}

        {activeTab === 'report' && (
          <ReportView
            mode={mode}
            onModeChange={setMode}
            markdown={activeMarkdown}
          />
        )}

        {activeTab === 'repo' && <RepoView />}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>llm-output-guard · Validation JSON hors ligne pour Python 3.11+</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('repo')}
              className="whitespace-nowrap hover:text-slate-900 hover:underline cursor-pointer"
            >
              Parcourir les fichiers
            </button>
            <button
              type="button"
              onClick={handleDownloadBundle}
              className="whitespace-nowrap hover:text-slate-900 hover:underline cursor-pointer"
            >
              Script d&apos;extraction .sh
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
