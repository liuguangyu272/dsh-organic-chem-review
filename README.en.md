# DSH Organic Chem Review

An organic chemistry tutoring and diagram-generation plugin for **DeepSeek Harness (DSH)**. It adds an in-chat **Chem Figures (`有机配图`)** toggle button directly in the composer toolbar: when turned **ON**, the assistant proactively generates verified 2D skeletal structures, dual-view electron-pushing reaction mechanisms, and two-row retrosynthesis/forward synthesis routes inline in chat to explain every organic chemistry answer; when **OFF**, zero prompt tokens are injected so coding and general conversations remain untouched.

[中文文档](README.md) · [Issues](https://github.com/liuguangyu272/dsh-organic-chem-review/issues)

## Features

- **In-Chat Composer Toggle (`conversation.input.left` + `/chem` command)**:
  - Toggle **ON / OFF** per chat session at any time without restarting DSH.
  - Optional `/chem default on` or `/chem default off` sets the default for new sessions.
- **Native Inline Chemical Figure Card (`organic_chem_draw` + `tool.call.toolview`)**:
  - High-contrast white figure canvas legible across both Light and Dark DSH themes, segmented view tabs (`Step-by-step` / `Full scheme`), and click-to-zoom lightbox preview.
  - Four drawing modes: `structures` (RDKit 2D molecules & highlighted comparisons), `mechanism` (`MechanismSpec 2.1` electron-bookkeeping checked curved-arrow dual views), `route` (two-row retrosynthesis + forward synthesis or stacked step-by-step equations with leaving byproducts), and `example` (11 built-in verified reaction figures).

## Installation

```sh
# Install from a release tarball
dsh plugin --profile desktop add ./dsh-organic-chem-review-0.1.0.tgz

# Or install directly from GitHub
dsh plugin --profile desktop add github:liuguangyu272/dsh-organic-chem-review
```

Set up the isolated Python virtual environment (`rdkit`, `Pillow`, `resvg-py`):

```sh
python scripts/setup_python.py
```

## Testing

```sh
npm test
npm pack --dry-run
```

## License

[MIT](LICENSE). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for vendored component attributions.
