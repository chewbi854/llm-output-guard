import { RAW_SAMPLES_JSON } from './repoFiles';

export type Severity = 'error' | 'warning';
export type ValidationMode = 'baseline' | 'full';

export interface Issue {
  code: string;
  severity: Severity;
  field: string;
  message: string;
}

export interface RawSample {
  id: string;
  description: string;
  expected_status: 'valid' | 'invalid' | null;
  raw_output: string;
}

export interface SchemaField {
  name: string;
  expectedType: 'str' | 'int' | 'float' | 'bool' | 'list_str';
  required?: boolean;
  nullable?: boolean;
  enumValues?: readonly string[];
  minValue?: number;
  maxValue?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: RegExp;
}

export interface SampleValidationResult {
  sampleId: string;
  description: string;
  expectedStatus: 'valid' | 'invalid' | null;
  mode: ValidationMode;
  valid: boolean;
  score: number;
  issues: Issue[];
  errorCount: number;
  warningCount: number;
}

export interface AuditSummary {
  mode: ValidationMode;
  totalSamples: number;
  validSamples: number;
  invalidSamples: number;
  warningSamples: number;
  criticalErrors: number;
  warnings: number;
  reliabilityScore: number;
  detectedInvalidRate: number | null;
  falseNegatives: number;
}

export const DEFAULT_SCHEMA: readonly SchemaField[] = [
  { name: 'ticket_id', expectedType: 'str', required: true, minLength: 8, maxLength: 20, pattern: /^TKT-\d{4,}$/ },
  { name: 'category', expectedType: 'str', required: true, enumValues: ['facturation', 'technique', 'acces', 'autre'] },
  { name: 'priority', expectedType: 'str', required: true, enumValues: ['basse', 'moyenne', 'haute', 'critique'] },
  { name: 'confidence', expectedType: 'float', required: true, minValue: 0.0, maxValue: 1.0 },
  { name: 'estimated_minutes', expectedType: 'int', required: true, minValue: 1, maxValue: 10080 },
  { name: 'needs_escalation', expectedType: 'bool', required: true },
  {
    name: 'assigned_team',
    expectedType: 'str',
    required: false,
    nullable: true,
    enumValues: ['support_l1', 'support_l2', 'finance', 'securite'],
  },
  { name: 'summary', expectedType: 'str', required: true, minLength: 10, maxLength: 280 },
  { name: 'sla_breached', expectedType: 'bool', required: false },
  { name: 'tags', expectedType: 'list_str', required: true, minLength: 1, maxLength: 8 },
];

export function loadInitialSamples(): RawSample[] {
  const parsed = JSON.parse(RAW_SAMPLES_JSON) as { samples: Array<Record<string, unknown>> };
  return parsed.samples.map((entry, idx) => ({
    id: String(entry.id ?? `sample_${String(idx + 1).padStart(2, '0')}`),
    description: String(entry.description ?? ''),
    expected_status:
      entry.expected_status === 'valid' || entry.expected_status === 'invalid'
        ? entry.expected_status
        : null,
    raw_output: typeof entry.raw_output === 'string' ? entry.raw_output : JSON.stringify(entry.raw_output),
  }));
}

function pyTypeName(value: unknown): string {
  if (value === null) return 'NoneType';
  if (Array.isArray(value)) return 'list';
  if (typeof value === 'boolean') return 'bool';
  if (typeof value === 'number') return Number.isInteger(value) ? 'int' : 'float';
  if (typeof value === 'string') return 'str';
  return typeof value;
}

function isValidInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && Number.isFinite(value);
}

function isValidFloat(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Miroir exact du parseur Python strict : rejette NaN/Infinity, chaînes vides,
 * JSON tronqués et racines non-objet.
 */
function parseRawJson(rawOutput: string): { data: Record<string, unknown> | null; issues: Issue[] } {
  const stripped = rawOutput.trim();
  if (!stripped) {
    return {
      data: null,
      issues: [
        {
          code: 'JSON_EMPTY',
          severity: 'error',
          field: '$',
          message: 'La réponse brute du LLM est vide.',
        },
      ],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(stripped);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return {
      data: null,
      issues: [
        {
          code: 'JSON_PARSE_ERROR',
          severity: 'error',
          field: '$',
          message: `JSON invalide ou tronqué : ${reason}.`,
        },
      ],
    };
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      data: null,
      issues: [
        {
          code: 'ROOT_TYPE_ERROR',
          severity: 'error',
          field: '$',
          message: `L'objet racine doit être un dictionnaire JSON, reçu : ${pyTypeName(parsed)}.`,
        },
      ],
    };
  }

  return { data: parsed as Record<string, unknown>, issues: [] };
}

function validateField(spec: SchemaField, value: unknown): Issue[] {
  const issues: Issue[] = [];

  if (value === null) {
    if (!spec.nullable) {
      issues.push({
        code: 'TYPE_NULL',
        severity: 'error',
        field: spec.name,
        message: `Le champ '${spec.name}' ne peut pas être null.`,
      });
    }
    return issues;
  }

  if (spec.expectedType === 'str') {
    if (typeof value !== 'string') {
      return [
        {
          code: 'TYPE_MISMATCH',
          severity: 'error',
          field: spec.name,
          message: `Type attendu : str, reçu : ${pyTypeName(value)}.`,
        },
      ];
    }
    const len = value.trim().length;
    if (spec.minLength !== undefined && len < spec.minLength) {
      issues.push({
        code: 'LENGTH_MIN',
        severity: 'error',
        field: spec.name,
        message: `Longueur minimale attendue : ${spec.minLength}, reçue : ${len}.`,
      });
    }
    if (spec.maxLength !== undefined && len > spec.maxLength) {
      issues.push({
        code: 'LENGTH_MAX',
        severity: 'error',
        field: spec.name,
        message: `Longueur maximale autorisée : ${spec.maxLength}, reçue : ${len}.`,
      });
    }
    if (spec.pattern && !spec.pattern.test(value)) {
      issues.push({
        code: 'PATTERN_MISMATCH',
        severity: 'error',
        field: spec.name,
        message: `La valeur '${value}' ne respecte pas le motif '${spec.pattern.source}'.`,
      });
    }
    if (spec.enumValues && !spec.enumValues.includes(value)) {
      issues.push({
        code: 'ENUM_INVALID',
        severity: 'error',
        field: spec.name,
        message: `Valeur '${value}' non autorisée (attendu : ${spec.enumValues.join(', ')}).`,
      });
    }
  } else if (spec.expectedType === 'int') {
    if (!isValidInt(value)) {
      return [
        {
          code: 'TYPE_MISMATCH',
          severity: 'error',
          field: spec.name,
          message: `Type attendu : int (hors bool), reçu : ${pyTypeName(value)}.`,
        },
      ];
    }
    if (spec.minValue !== undefined && value < spec.minValue) {
      issues.push({
        code: 'RANGE_MIN',
        severity: 'error',
        field: spec.name,
        message: `Valeur ${value} inférieure au minimum autorisé (${spec.minValue}).`,
      });
    }
    if (spec.maxValue !== undefined && value > spec.maxValue) {
      issues.push({
        code: 'RANGE_MAX',
        severity: 'error',
        field: spec.name,
        message: `Valeur ${value} supérieure au maximum autorisé (${spec.maxValue}).`,
      });
    }
  } else if (spec.expectedType === 'float') {
    if (!isValidFloat(value)) {
      return [
        {
          code: 'TYPE_MISMATCH',
          severity: 'error',
          field: spec.name,
          message: `Type attendu : float/number fini (hors bool), reçu : ${pyTypeName(value)}.`,
        },
      ];
    }
    if (spec.minValue !== undefined && value < spec.minValue) {
      issues.push({
        code: 'RANGE_MIN',
        severity: 'error',
        field: spec.name,
        message: `Valeur ${value} inférieure au minimum autorisé (${spec.minValue}).`,
      });
    }
    if (spec.maxValue !== undefined && value > spec.maxValue) {
      issues.push({
        code: 'RANGE_MAX',
        severity: 'error',
        field: spec.name,
        message: `Valeur ${value} supérieure au maximum autorisé (${spec.maxValue}).`,
      });
    }
  } else if (spec.expectedType === 'bool') {
    if (typeof value !== 'boolean') {
      return [
        {
          code: 'TYPE_MISMATCH',
          severity: 'error',
          field: spec.name,
          message: `Type attendu : bool, reçu : ${pyTypeName(value)}.`,
        },
      ];
    }
  } else if (spec.expectedType === 'list_str') {
    if (!Array.isArray(value)) {
      return [
        {
          code: 'TYPE_MISMATCH',
          severity: 'error',
          field: spec.name,
          message: `Type attendu : list[str], reçu : ${pyTypeName(value)}.`,
        },
      ];
    }
    if (spec.minLength !== undefined && value.length < spec.minLength) {
      issues.push({
        code: 'LIST_MIN',
        severity: 'error',
        field: spec.name,
        message: `Nombre minimal d'éléments : ${spec.minLength}, reçu : ${value.length}.`,
      });
    }
    if (spec.maxLength !== undefined && value.length > spec.maxLength) {
      issues.push({
        code: 'LIST_MAX',
        severity: 'error',
        field: spec.name,
        message: `Nombre maximal d'éléments : ${spec.maxLength}, reçu : ${value.length}.`,
      });
    }
    value.forEach((item, index) => {
      if (typeof item !== 'string' || !item.trim()) {
        issues.push({
          code: 'LIST_ITEM_INVALID',
          severity: 'error',
          field: `${spec.name}[${index}]`,
          message: 'Chaque tag doit être une chaîne non vide.',
        });
      }
    });
  }

  return issues;
}

function validateBusinessRules(data: Record<string, unknown>): Issue[] {
  const issues: Issue[] = [];

  const priority = data.priority;
  const category = data.category;
  const needsEscalation = data.needs_escalation;
  const assignedTeam = data.assigned_team;
  const confidence = data.confidence;
  const estimatedMinutes = data.estimated_minutes;
  const slaBreached = data.sla_breached ?? false;
  const tags = data.tags;

  if (priority === 'critique' && needsEscalation === false) {
    issues.push({
      code: 'BR01_CRITICAL_NO_ESCALATION',
      severity: 'error',
      field: 'needs_escalation',
      message: "Un ticket 'critique' doit obligatoirement avoir needs_escalation=true.",
    });
  }

  if (needsEscalation === true && (assignedTeam === null || assignedTeam === undefined || assignedTeam === 'support_l1')) {
    issues.push({
      code: 'BR02_ESCALATION_TEAM_INVALID',
      severity: 'error',
      field: 'assigned_team',
      message: 'Un ticket escaladé doit être assigné à une équipe supérieure (hors null et support_l1).',
    });
  }

  if (category === 'facturation' && typeof assignedTeam === 'string' && assignedTeam !== 'finance' && assignedTeam !== 'support_l2') {
    issues.push({
      code: 'BR03_BILLING_TEAM_MISMATCH',
      severity: 'warning',
      field: 'assigned_team',
      message: `Routage inhabituel : un ticket 'facturation' est assigné à '${assignedTeam}'.`,
    });
  }

  if (isValidFloat(confidence) && confidence >= 0 && confidence < 0.6 && needsEscalation === false) {
    issues.push({
      code: 'BR04_LOW_CONFIDENCE_NO_REVIEW',
      severity: 'warning',
      field: 'confidence',
      message: `Confiance faible (${confidence.toFixed(2)}) sans escalade : revue humaine recommandée.`,
    });
  }

  if (slaBreached === true && priority === 'basse') {
    issues.push({
      code: 'BR05_SLA_LOW_PRIORITY',
      severity: 'error',
      field: 'priority',
      message: "Contradiction métier : un ticket avec sla_breached=true ne peut pas être de priorité 'basse'.",
    });
  }

  if (priority === 'critique' && isValidInt(estimatedMinutes) && estimatedMinutes > 240) {
    issues.push({
      code: 'BR06_CRITICAL_HIGH_ETA',
      severity: 'warning',
      field: 'estimated_minutes',
      message: `Délai estimé élevé (${estimatedMinutes} min) pour un ticket de priorité 'critique'.`,
    });
  }

  if (Array.isArray(tags)) {
    const seen = new Set<string>();
    const duplicates: string[] = [];
    for (const item of tags) {
      if (typeof item === 'string') {
        const normalized = item.trim().toLowerCase();
        if (!normalized) continue;
        if (seen.has(normalized) && !duplicates.includes(normalized)) {
          duplicates.push(normalized);
        }
        seen.add(normalized);
      }
    }
    if (duplicates.length > 0) {
      issues.push({
        code: 'BR07_DUPLICATE_TAGS',
        severity: 'warning',
        field: 'tags',
        message: `Tags dupliqués détectés : ${duplicates.join(', ')}.`,
      });
    }
  }

  return issues;
}

function roundHalfToEven(value: number, decimals = 1): number {
  const factor = 10 ** decimals;
  const scaled = value * factor;
  const floored = Math.floor(scaled);
  const diff = scaled - floored;
  if (Math.abs(diff - 0.5) < 1e-9) {
    return (floored % 2 === 0 ? floored : floored + 1) / factor;
  }
  return Math.round(scaled) / factor;
}

export function validateSample(sample: RawSample, mode: ValidationMode): SampleValidationResult {
  const { data, issues: parseIssues } = parseRawJson(sample.raw_output);
  if (!data) {
    return {
      sampleId: sample.id,
      description: sample.description,
      expectedStatus: sample.expected_status,
      mode,
      valid: false,
      score: 0,
      issues: parseIssues,
      errorCount: parseIssues.length,
      warningCount: 0,
    };
  }

  if (mode === 'baseline') {
    return {
      sampleId: sample.id,
      description: sample.description,
      expectedStatus: sample.expected_status,
      mode,
      valid: true,
      score: 100,
      issues: [],
      errorCount: 0,
      warningCount: 0,
    };
  }

  const issues: Issue[] = [];
  const knownFields = new Set(DEFAULT_SCHEMA.map((field) => field.name));

  for (const spec of DEFAULT_SCHEMA) {
    if (!(spec.name in data)) {
      if (spec.required !== false) {
        issues.push({
          code: 'MISSING_FIELD',
          severity: 'error',
          field: spec.name,
          message: `Champ requis manquant : '${spec.name}'.`,
        });
      }
      continue;
    }
    issues.push(...validateField(spec, data[spec.name]));
  }

  const extraKeys = Object.keys(data)
    .filter((key) => !knownFields.has(key))
    .sort();
  for (const extraKey of extraKeys) {
    issues.push({
      code: 'UNKNOWN_FIELD',
      severity: 'warning',
      field: extraKey,
      message: `Champ inattendu non déclaré dans le schéma : '${extraKey}'.`,
    });
  }

  issues.push(...validateBusinessRules(data));

  const errorCount = issues.filter((issue) => issue.severity === 'error').length;
  const warningCount = issues.filter((issue) => issue.severity === 'warning').length;
  const score = Math.max(0, 100 - errorCount * 30 - warningCount * 10);

  return {
    sampleId: sample.id,
    description: sample.description,
    expectedStatus: sample.expected_status,
    mode,
    valid: errorCount === 0,
    score,
    issues,
    errorCount,
    warningCount,
  };
}

export function buildSummary(results: SampleValidationResult[], mode: ValidationMode): AuditSummary {
  const total = results.length;
  const validSamples = results.filter((item) => item.valid).length;
  const invalidSamples = total - validSamples;
  const warningSamples = results.filter((item) => item.warningCount > 0).length;
  const criticalErrors = results.reduce((sum, item) => sum + item.errorCount, 0);
  const warnings = results.reduce((sum, item) => sum + item.warningCount, 0);
  const reliabilityScore =
    total === 0 ? 0.0 : roundHalfToEven(results.reduce((sum, item) => sum + item.score, 0) / total, 1);

  const expectedInvalid = results.filter((item) => item.expectedStatus === 'invalid');
  const falseNegatives = expectedInvalid.filter((item) => item.valid).length;
  const detectedInvalidRate =
    expectedInvalid.length === 0
      ? null
      : roundHalfToEven(((expectedInvalid.length - falseNegatives) / expectedInvalid.length) * 100, 1);

  return {
    mode,
    totalSamples: total,
    validSamples,
    invalidSamples,
    warningSamples,
    criticalErrors,
    warnings,
    reliabilityScore,
    detectedInvalidRate,
    falseNegatives,
  };
}

function escapeCell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

function statusLabel(result: SampleValidationResult): string {
  if (!result.valid) return 'Rejeté';
  if (result.warningCount > 0) return 'Valide (avert.)';
  return 'Valide';
}

export function renderMarkdownReport(
  results: SampleValidationResult[],
  mode: ValidationMode,
  sourcePath = 'fixtures/samples.json',
): string {
  const summary = buildSummary(results, mode);
  const lines: string[] = [
    "# Rapport d'audit llm-output-guard",
    '',
    `- **Source** : \`${sourcePath}\``,
    `- **Mode de validation** : \`${summary.mode}\``,
    `- **Score de fiabilité global** : **${summary.reliabilityScore.toFixed(1)} / 100**`,
    '',
    '## Synthèse',
    '',
    '| Indicateur | Valeur |',
    '| --- | ---: |',
    `| Échantillons analysés | ${summary.totalSamples} |`,
    `| Valides | ${summary.validSamples} |`,
    `| Rejetés (erreurs critiques) | ${summary.invalidSamples} |`,
    `| Échantillons avec avertissements | ${summary.warningSamples} |`,
    `| Total erreurs critiques | ${summary.criticalErrors} |`,
    `| Total avertissements | ${summary.warnings} |`,
  ];

  if (summary.detectedInvalidRate !== null) {
    lines.push(`| Cas invalides détectés (sur attendus) | ${summary.detectedInvalidRate.toFixed(1)} % |`);
    lines.push(`| Faux négatifs (invalides passés) | ${summary.falseNegatives} |`);
  }

  lines.push(
    '',
    '## Détail par échantillon',
    '',
    '| ID | Statut | Score | Erreurs | Avert. | Description |',
    '| --- | --- | ---: | ---: | ---: | --- |',
  );

  if (results.length === 0) {
    lines.push('| — | Aucun échantillon | 0 | 0 | 0 | Le jeu de données est vide. |');
  } else {
    for (const item of results) {
      lines.push(
        `| \`${escapeCell(item.sampleId)}\` | ${statusLabel(item)} | ${item.score}/100 | ${item.errorCount} | ${item.warningCount} | ${escapeCell(item.description)} |`,
      );
    }
  }

  const criticalEntries = results.flatMap((item) =>
    item.issues.filter((i) => i.severity === 'error').map((issue) => ({ sampleId: item.sampleId, issue })),
  );
  const warningEntries = results.flatMap((item) =>
    item.issues.filter((i) => i.severity === 'warning').map((issue) => ({ sampleId: item.sampleId, issue })),
  );

  lines.push('', '## Erreurs critiques', '');
  if (criticalEntries.length === 0) {
    lines.push('Aucune erreur critique détectée.');
  } else {
    for (const { sampleId, issue } of criticalEntries) {
      lines.push(`- **\`${sampleId}\`** · \`${issue.code}\` sur \`${issue.field}\` : ${issue.message}`);
    }
  }

  lines.push('', '## Avertissements', '');
  if (warningEntries.length === 0) {
    lines.push('Aucun avertissement détecté.');
  } else {
    for (const { sampleId, issue } of warningEntries) {
      lines.push(`- **\`${sampleId}\`** · \`${issue.code}\` sur \`${issue.field}\` : ${issue.message}`);
    }
  }

  lines.push('');
  return lines.join('\n');
}
