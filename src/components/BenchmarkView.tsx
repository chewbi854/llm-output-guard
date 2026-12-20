import type { AuditSummary, SampleValidationResult } from '@/src/lib/guardEngine';

interface BenchmarkViewProps {
  baselineResults: SampleValidationResult[];
  fullResults: SampleValidationResult[];
  baselineSummary: AuditSummary;
  fullSummary: AuditSummary;
}

export function BenchmarkView({
  baselineResults,
  fullResults,
  baselineSummary,
  fullSummary,
}: BenchmarkViewProps) {
  const bRate = baselineSummary.detectedInvalidRate ?? 0;
  const fRate = fullSummary.detectedInvalidRate ?? 0;

  const rows = [
    {
      label: 'Échantillons analysés',
      before: String(baselineSummary.totalSamples),
      after: String(fullSummary.totalSamples),
      delta: '0',
    },
    {
      label: 'Échantillons acceptés',
      before: String(baselineSummary.validSamples),
      after: String(fullSummary.validSamples),
      delta: `${fullSummary.validSamples - baselineSummary.validSamples >= 0 ? '+' : ''}${fullSummary.validSamples - baselineSummary.validSamples}`,
    },
    {
      label: 'Échantillons rejetés',
      before: String(baselineSummary.invalidSamples),
      after: String(fullSummary.invalidSamples),
      delta: `${fullSummary.invalidSamples - baselineSummary.invalidSamples >= 0 ? '+' : ''}${fullSummary.invalidSamples - baselineSummary.invalidSamples}`,
    },
    {
      label: 'Cas invalides détectés',
      before: baselineSummary.detectedInvalidRate === null ? '—' : `${baselineSummary.detectedInvalidRate.toFixed(1)} %`,
      after: fullSummary.detectedInvalidRate === null ? '—' : `${fullSummary.detectedInvalidRate.toFixed(1)} %`,
      delta: `${fRate - bRate >= 0 ? '+' : ''}${(fRate - bRate).toFixed(1)} pts`,
    },
    {
      label: 'Faux négatifs (laissés passer)',
      before: String(baselineSummary.falseNegatives),
      after: String(fullSummary.falseNegatives),
      delta: `${fullSummary.falseNegatives - baselineSummary.falseNegatives}`,
    },
    {
      label: 'Erreurs critiques signalées',
      before: String(baselineSummary.criticalErrors),
      after: String(fullSummary.criticalErrors),
      delta: `+${fullSummary.criticalErrors - baselineSummary.criticalErrors}`,
    },
    {
      label: 'Avertissements signalés',
      before: String(baselineSummary.warnings),
      after: String(fullSummary.warnings),
      delta: `+${fullSummary.warnings - baselineSummary.warnings}`,
    },
    {
      label: 'Score de fiabilité affiché',
      before: `${baselineSummary.reliabilityScore.toFixed(1)} / 100`,
      after: `${fullSummary.reliabilityScore.toFixed(1)} / 100`,
      delta: `${(fullSummary.reliabilityScore - baselineSummary.reliabilityScore).toFixed(1)} pts`,
    },
  ];

  return (
    <div className="space-y-8">
      <div className="max-w-2xl space-y-2 border-b border-slate-200 pb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl [text-wrap:balance]">
          Comparatif avant et après règles
        </h1>
        <p className="text-sm leading-relaxed text-slate-600">
          Calculé dynamiquement sur le jeu d&apos;échantillons courant. La baisse du score en mode complet traduit l&apos;élimination des faux négatifs que la simple validation syntaxique JSON laisse passer.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Taux de détection des cas invalides</h2>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">Avant règles (baseline : JSON seul)</span>
                <span className="font-mono font-medium tabular-nums text-slate-900">{bRate.toFixed(1)} %</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-sm bg-slate-100">
                <div className="h-full bg-slate-400 transition-transform origin-left duration-200" style={{ width: `${Math.min(100, bRate)}%` }} />
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-900">Après règles (full : schéma + bornes + métier)</span>
                <span className="font-mono font-semibold tabular-nums text-emerald-700">{fRate.toFixed(1)} %</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-sm bg-slate-100">
                <div className="h-full bg-slate-900 transition-transform origin-left duration-200" style={{ width: `${Math.min(100, fRate)}%` }} />
              </div>
            </div>
          </div>
        </section>

        <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Score apparent vs score audité</h2>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">Score baseline (illusion de fiabilité)</span>
                <span className="font-mono font-medium tabular-nums text-slate-900">
                  {baselineSummary.reliabilityScore.toFixed(1)} / 100
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-sm bg-slate-100">
                <div className="h-full bg-amber-500 transition-transform origin-left duration-200" style={{ width: `${baselineSummary.reliabilityScore}%` }} />
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-900">Score complet (défauts réels exposés)</span>
                <span className="font-mono font-semibold tabular-nums text-slate-900">
                  {fullSummary.reliabilityScore.toFixed(1)} / 100
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-sm bg-slate-100">
                <div className="h-full bg-slate-900 transition-transform origin-left duration-200" style={{ width: `${fullSummary.reliabilityScore}%` }} />
              </div>
            </div>
          </div>
        </section>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Synthèse chiffrée</h2>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                <th className="px-4 py-3 font-medium">Indicateur</th>
                <th className="px-4 py-3 text-right font-medium">Avant (baseline)</th>
                <th className="px-4 py-3 text-right font-medium">Après (full)</th>
                <th className="px-4 py-3 text-right font-medium">Écart</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => (
                <tr key={row.label} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 text-slate-800">{row.label}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{row.before}</td>
                  <td className="px-4 py-2.5 text-right font-mono font-medium tabular-nums text-slate-900">{row.after}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{row.delta}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Matrice détaillée par échantillon</h2>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                <th className="px-4 py-3 font-medium">ID</th>
                <th className="px-4 py-3 font-medium">Attendu</th>
                <th className="px-4 py-3 font-medium">Avant (baseline)</th>
                <th className="px-4 py-3 font-medium">Après (full)</th>
                <th className="px-4 py-3 font-medium">Codes détectés</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fullResults.map((fullItem, idx) => {
                const baseItem = baselineResults[idx];
                const missed = fullItem.expectedStatus === 'invalid' && baseItem?.valid;
                const uniqueCodes = Array.from(new Set(fullItem.issues.map((i) => i.code)));
                return (
                  <tr key={fullItem.sampleId} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono font-medium text-slate-900">{fullItem.sampleId}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-600">
                      {fullItem.expectedStatus === 'valid' ? 'Valide' : fullItem.expectedStatus === 'invalid' ? 'Invalide' : 'Libre'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <span className={missed ? 'font-medium text-red-700' : 'text-slate-600'}>
                        {baseItem?.valid ? 'Valide' : 'Rejeté'} ({baseItem?.score ?? 0})
                        {missed ? ' · manqué' : ''}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <span className={!fullItem.valid ? 'font-medium text-emerald-700' : fullItem.warningCount > 0 ? 'font-medium text-amber-700' : 'text-slate-700'}>
                        {!fullItem.valid ? 'Rejeté' : fullItem.warningCount > 0 ? 'Valide (avert.)' : 'Valide'} ({fullItem.score})
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">
                      {uniqueCodes.length === 0 ? '—' : uniqueCodes.join(', ')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
