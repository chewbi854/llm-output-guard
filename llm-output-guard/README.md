# llm-output-guard

Outil Python léger et 100 % hors ligne pour valider et auditer des réponses JSON générées par un LLM avant intégration.

Il contrôle la syntaxe JSON stricte, le schéma attendu, les types exacts, les bornes numériques et des règles de cohérence métier, puis génère un rapport Markdown lisible en local ou en CI.

## Caractéristiques

- **Zéro dépendance runtime** : bibliothèque standard Python 3.11+ uniquement (`pytest` en développement).
- **100 % hors ligne par défaut** : fonctionne immédiatement sur `fixtures/samples.json`, sans clé API ni appel réseau.
- **Validation à 4 niveaux** :
  1. Parsing JSON strict (détection des sorties tronquées, vides ou contenant `NaN`/`Infinity`).
  2. Schéma et types exacts (champs requis, champs inconnus, exclusion du piège `bool` sous-classe de `int`).
  3. Bornes, longueurs, expressions régulières et valeurs d'énumération.
  4. Règles métier inter-champs (`BR-01` à `BR-07`).
- **Score de fiabilité sur 100** et **mode `--strict`** (code de sortie `1` si erreur critique) pour bloquer une régression en CI.

## Architecture

```text
llm-output-guard/
├── .github/workflows/test.yml   # CI GitHub Actions (pytest + rapport Markdown)
├── fixtures/samples.json        # 8 réponses LLM fictives prêtes à auditer
├── guard/
│   ├── __init__.py              # API publique du paquet
│   ├── validator.py             # Schéma, types, bornes et règles métier
│   ├── report.py                # Score de fiabilité et rendu Markdown
│   └── cli.py                   # Interface en ligne de commande
├── tests/test_validator.py      # Tests unitaires et cas limites
├── BENCHMARK.md                 # Comparaison avant/après règles sur les fixtures
├── pyproject.toml               # Métadonnées Python 3.11+ et config pytest
└── README.md
```

## Démarrage rapide

```bash
# Prérequis : Python 3.11+
python -m pip install pytest

# Lancer les tests unitaires
pytest -v

# Générer un rapport d'audit complet sur les fixtures
python -m guard.cli --input fixtures/samples.json --output report.md

# Comparer avec la référence syntaxique seule (baseline)
python -m guard.cli --input fixtures/samples.json --output report-baseline.md --mode baseline

# Mode bloquant pour la CI (code de sortie 1 si erreur critique)
python -m guard.cli --input fixtures/samples.json --output report.md --strict
```

## Aperçu du benchmark

Sur `fixtures/samples.json` (8 cas, dont 6 invalides attendus), un simple `json.loads` (`baseline`) ne détecte que **1/6 (16,7 %)** des réponses défectueuses. Avec `llm-output-guard` en mode `full`, **6/6 (100,0 %)** sont détectées avec **0 faux négatif**. Voir [`BENCHMARK.md`](BENCHMARK.md).

## Limites connues

- Le schéma par défaut (`DEFAULT_SCHEMA`) cible la qualification de tickets support ; les schémas JSON Schema externes (Draft 2020-12) ne sont pas encore chargés dynamiquement depuis un fichier séparé.
- L'audit vérifie la structure et la cohérence formelle, mais pas la véracité sémantique du champ `summary` par rapport au texte source d'entrée.
- Les objets imbriqués profonds et les tableaux polymorphes sortent volontairement du périmètre minimal de la v0.1.
