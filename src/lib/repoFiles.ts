import initPy from '@/llm-output-guard/guard/__init__.py?raw';
import validatorPy from '@/llm-output-guard/guard/validator.py?raw';
import reportPy from '@/llm-output-guard/guard/report.py?raw';
import cliPy from '@/llm-output-guard/guard/cli.py?raw';
import samplesJson from '@/llm-output-guard/fixtures/samples.json?raw';
import testValidatorPy from '@/llm-output-guard/tests/test_validator.py?raw';
import workflowYml from '@/llm-output-guard/.github/workflows/test.yml?raw';
import pyprojectToml from '@/llm-output-guard/pyproject.toml?raw';
import gitignoreTxt from '@/llm-output-guard/.gitignore?raw';
import readmeMd from '@/llm-output-guard/README.md?raw';
import benchmarkMd from '@/llm-output-guard/BENCHMARK.md?raw';

export interface RepoFile {
  path: string;
  role: string;
  language: 'python' | 'json' | 'yaml' | 'toml' | 'markdown' | 'text';
  content: string;
}

export const REPO_FILES: RepoFile[] = [
  {
    path: 'guard/__init__.py',
    role: 'API publique du paquet Python',
    language: 'python',
    content: initPy,
  },
  {
    path: 'guard/validator.py',
    role: 'Validation stricte : syntaxe, schéma, bornes et règles métier',
    language: 'python',
    content: validatorPy,
  },
  {
    path: 'guard/report.py',
    role: 'Calcul du score de fiabilité et rendu Markdown',
    language: 'python',
    content: reportPy,
  },
  {
    path: 'guard/cli.py',
    role: 'Interface en ligne de commande (--input, --output, --mode, --strict)',
    language: 'python',
    content: cliPy,
  },
  {
    path: 'fixtures/samples.json',
    role: '8 réponses LLM fictives prêtes à auditer hors ligne',
    language: 'json',
    content: samplesJson,
  },
  {
    path: 'tests/test_validator.py',
    role: 'Suite de 11 tests unitaires pytest',
    language: 'python',
    content: testValidatorPy,
  },
  {
    path: '.github/workflows/test.yml',
    role: 'Workflow CI GitHub Actions (pytest + rapport Markdown)',
    language: 'yaml',
    content: workflowYml,
  },
  {
    path: 'pyproject.toml',
    role: 'Métadonnées Python 3.11+ et configuration pytest',
    language: 'toml',
    content: pyprojectToml,
  },
  {
    path: '.gitignore',
    role: 'Exclusions Git (caches, environnements, rapports générés)',
    language: 'text',
    content: gitignoreTxt,
  },
  {
    path: 'README.md',
    role: 'Documentation concise, architecture et limites connues',
    language: 'markdown',
    content: readmeMd,
  },
  {
    path: 'BENCHMARK.md',
    role: 'Tableau comparatif avant / après règles sur les fixtures',
    language: 'markdown',
    content: benchmarkMd,
  },
];

export const RAW_SAMPLES_JSON = samplesJson;

export function buildSetupShellScript(): string {
  const lines: string[] = [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    '',
    'ROOT="llm-output-guard"',
    'echo "Création de $ROOT/..."',
    '',
  ];

  for (const file of REPO_FILES) {
    const fullPath = `${'${ROOT}'}/${file.path}`;
    const dir = file.path.includes('/')
      ? `${'${ROOT}'}/${file.path.slice(0, file.path.lastIndexOf('/'))}`
      : '${ROOT}';
    lines.push(`mkdir -p "${dir}"`);
    lines.push(`cat <<'EOF_LLM_GUARD' > "${fullPath}"`);
    lines.push(file.content.replace(/\n$/, ''));
    lines.push('EOF_LLM_GUARD');
    lines.push('');
  }

  lines.push('echo "Dépôt prêt dans ./$ROOT"');
  lines.push('echo "Exécutez : cd $ROOT && pytest -v"');
  return lines.join('\n') + '\n';
}

export function triggerFileDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
