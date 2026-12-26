# Third-Party Notices

This DeepSeek Harness plugin bundles the `organic-chem-review` skill and its
vendored mechanism validation/rendering subset:

1. **Vendored Mechanism Core (`skills/organic-chem-review/scripts/vendor/codex_organic_chem`)**
   - Derived from [Codex Organic Chemistry Assistant](https://github.com/LaoZhong-Mihari/codex-organic-chem)
   - License: MIT License (see `skills/organic-chem-review/scripts/vendor/LICENSE` and `provenance.json`).

2. **Optional Python Runtime Dependencies (installed separately into an isolated venv)**
   - **RDKit** (`rdkit`): BSD 3-Clause License
   - **Pillow** (`Pillow`): MIT-CMU License
   - **resvg-py** (`resvg-py`): MIT / MPL-2.0 (underlying `resvg`)
