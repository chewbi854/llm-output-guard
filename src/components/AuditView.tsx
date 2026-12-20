import { useMemo, useState } from 'react';
import { Plus, RotateCcw, Search } from 'lucide-react';
import type { AuditSummary, RawSample, SampleValidationResult, ValidationMode } from '@/src/lib/guardEngine';

type StatusFilter = 'all' | 'valid' | 'invalid' | 'warning';

interface AuditViewProps {
  mode: ValidationMode;
  onModeChange: (mode: ValidationMode) => void;
  samples: RawSample[];
  results: SampleValidationResult[];
  summary: AuditSummary;
  selectedId: string;
  onSelectId: (id: string) => void;
  onUpdateSampleOutput: (id: string, rawOutput: string) => void;
  onResetSample: (id: string) => void;
  onAddCustomSample: (sample: RawSample) => void;
  isModified: (id: string) => boolean;
}

function getStatusText(result: SampleValidationResult): { label: string; className: string } {
  if (!result.valid) {
    return { label: 'Rejeté', className: 'text-red-700 font-medium' };
  }
  if (result.warningCount > 0) {
    return { label: 'Valide (avert.)', className: 'text-amber-700 font-medium' };
  }
  return { label: 'Valide', className: 'text-emerald-700 font-medium' };
}

export function AuditView({
  mode,
  onModeChange,
  samples,
  results,
  summary,
  selectedId,
  onSelectId,
  onUpdateSampleOutput,
  onResetSample,
  onAddCustomSample,
  isModified,
}: AuditViewProps) {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newId, setNewId] = useState('custom_case');
  const [newDesc, setNewDesc] = useState('Réponse LLM personnalisée à vérifier');
  const [newPayload, setNewPayload] = useState(
    '{"ticket_id": "TKT-9001", "category": "facturation", "priority": "critique", "confidence": 0.92, "estimated_minutes": 40, "needs_escalation": false, "assigned_team": "finance", "summary": "Double prélèvement détecté sur un abonnement annuel actif.", "sla_breached": true, "tags": ["facturation"]}',
  );

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return results.filter((item) => {
      if (filter === 'valid' && !item.valid) return false;
      if (filter === 'invalid' && item.valid) return false;
      if (filter === 'warning' && item.warningCount === 0) return false;
      if (!query) return true;
      return (
        item.sampleId.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query) ||
        item.issues.some((i) => i.code.toLowerCase().includes(query) || i.field.toLowerCase().includes(query))
      );
    });
  }, [results, filter, search]);

  const selectedSample = samples.find((s) => s.id === selectedId) ?? samples[0];
  const selectedResult = results.find((r) => r.sampleId === selectedSample?.id);

  function handleCreateSample(event: React.FormEvent) {
    event.preventDefault();
    const cleanedId = newId.trim().replace(/\s+/g, '_') || `custom_${samples.length + 1}`;
    const uniqueId = samples.some((s) => s.id === cleanedId) ? `${cleanedId}_${samples.length + 1}` : cleanedId;
    onAddCustomSample({
      id: uniqueId,
      description: newDesc.trim() || 'Échantillon ajouté manuellement',
      expected_status: null,
      raw_output: newPayload,
    });
    onSelectId(uniqueId);
    setShowAddForm(false);
    setNewId(`custom_${samples.length + 2}`);
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl [text-wrap:balance]">
            Audit hors ligne des réponses JSON
          </h1>
          <p className="text-sm leading-relaxed text-slate-600">
            Testez en direct le moteur de validation sur les 8 fixtures ou modifiez un payload pour observer les erreurs critiques, les avertissements et le score de fiabilité.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 shrink-0" role="group" aria-label="Mode de validation">
          <button
            type="button"
            onClick={() => onModeChange('baseline')}
            className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              mode === 'baseline' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Baseline (JSON seul)
          </button>
          <button
            type="button"
            onClick={() => onModeChange('full')}
            className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              mode === 'full' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Complet (règles actives)
          </button>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-8 gap-y-4 border-b border-slate-200 pb-6 md:grid-cols-4">
        <div>
          <dt className="text-xs font-medium text-slate-500">Score de fiabilité</dt>
          <dd className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {summary.reliabilityScore.toFixed(1)}
            <span className="text-sm font-normal text-slate-500"> / 100</span>
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-slate-500">Invalides détectés</dt>
          <dd className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {summary.detectedInvalidRate === null ? '—' : `${summary.detectedInvalidRate.toFixed(1)} %`}
            <span className="ml-2 text-xs font-sans font-normal text-slate-500">
              {summary.falseNegatives} faux négatif{summary.falseNegatives > 1 ? 's' : ''}
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-slate-500">Erreurs critiques</dt>
          <dd className="mt-1 font-mono text-2xl font-semibold tabular-nums text-red-700">{summary.criticalErrors}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-slate-500">Avertissements</dt>
          <dd className="mt-1 font-mono text-2xl font-semibold tabular-nums text-amber-700">{summary.warnings}</dd>
        </div>
      </dl>

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {([
            ['all', `Tous (${results.length})`],
            ['valid', `Valides (${summary.validSamples})`],
            ['invalid', `Rejetés (${summary.invalidSamples})`],
            ['warning', `Avertissements (${summary.warningSamples})`],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                filter === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex-1 md:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrer par ID, code ou champ…"
              aria-label="Filtrer les échantillons"
              className="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/15"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Ajouter un cas
          </button>
        </div>
      </div>

      {showAddForm && (
        <form onSubmit={handleCreateSample} className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Identifiant</span>
              <input
                type="text"
                value={newId}
                onChange={(e) => setNewId(e.target.value)}
                required
                className="w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Description</span>
              <input
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                required
                className="w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
              />
            </label>
          </div>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700">Sortie brute du LLM (JSON ou texte tronqué)</span>
            <textarea
              value={newPayload}
              onChange={(e) => setNewPayload(e.target.value)}
              rows={3}
              required
              className="w-full rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
            />
          </label>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="whitespace-nowrap rounded-md px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="whitespace-nowrap rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
            >
              Ajouter et auditer
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] items-start">
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                <th className="px-4 py-3 font-medium">Échantillon</th>
                <th className="px-4 py-3 font-medium">Statut</th>
                <th className="px-4 py-3 text-right font-medium">Score</th>
                <th className="px-4 py-3 text-right font-medium">Err.</th>
                <th className="px-4 py-3 text-right font-medium">Avert.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                    Aucun échantillon ne correspond au filtre actuel.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const status = getStatusText(row);
                  const active = row.sampleId === selectedSample?.id;
                  return (
                    <tr
                      key={row.sampleId}
                      onClick={() => onSelectId(row.sampleId)}
                      className={`cursor-pointer transition-colors ${
                        active ? 'bg-slate-100/90' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-4 py-3 align-top">
                        <div className="font-mono font-medium text-slate-900">
                          {row.sampleId}
                          {isModified(row.sampleId) && (
                            <span className="ml-2 font-sans text-[11px] font-normal text-slate-500">modifié</span>
                          )}
                        </div>
                        <p className="mt-0.5 line-clamp-1 text-slate-500">{row.description}</p>
                      </td>
                      <td className={`whitespace-nowrap px-4 py-3 align-top ${status.className}`}>{status.label}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right align-top font-mono tabular-nums text-slate-900">
                        {row.score}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right align-top font-mono tabular-nums text-slate-700">
                        {row.errorCount}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right align-top font-mono tabular-nums text-slate-700">
                        {row.warningCount}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {selectedSample && selectedResult && (
          <section className="space-y-5 rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="min-w-0">
                <h2 className="truncate font-mono text-sm font-semibold text-slate-900">{selectedSample.id}</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{selectedSample.description}</p>
                <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                  <span className={getStatusText(selectedResult).className}>{getStatusText(selectedResult).label}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">Score {selectedResult.score}/100</span>
                  {selectedSample.expected_status && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Attendu : {selectedSample.expected_status === 'valid' ? 'valide' : 'invalide'}</span>
                    </>
                  )}
                </div>
              </div>

              {isModified(selectedSample.id) && (
                <button
                  type="button"
                  onClick={() => onResetSample(selectedSample.id)}
                  className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Réinitialiser
                </button>
              )}
            </div>

            <div className="space-y-2">
              <label htmlFor="payload-editor" className="block text-xs font-medium text-slate-700">
                Payload JSON brut (édition en direct)
              </label>
              <textarea
                id="payload-editor"
                value={selectedSample.raw_output}
                onChange={(e) => onUpdateSampleOutput(selectedSample.id, e.target.value)}
                rows={7}
                spellCheck={false}
                className="w-full rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/10"
              />
            </div>

            <div className="space-y-3 border-t border-slate-100 pt-4">
              <h3 className="text-xs font-semibold text-slate-900">
                Anomalies détectées ({selectedResult.issues.length})
              </h3>
              {selectedResult.issues.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {mode === 'baseline'
                    ? 'Syntaxe JSON valide. Passez en mode « Complet » pour vérifier le schéma, les bornes et la cohérence métier.'
                    : 'Aucune erreur ni avertissement détecté sur cet échantillon.'}
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {selectedResult.issues.map((issue, idx) => (
                    <li key={`${issue.code}-${issue.field}-${idx}`} className="py-2.5 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={issue.severity === 'error' ? 'font-medium text-red-700' : 'font-medium text-amber-700'}>
                          {issue.severity === 'error' ? 'Erreur' : 'Avertissement'}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <code className="font-mono text-slate-900">{issue.code}</code>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <code className="font-mono text-slate-600">{issue.field}</code>
                      </div>
                      <p className="mt-1 leading-relaxed text-slate-600">{issue.message}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
