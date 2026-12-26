#!/usr/bin/env python3
"""Create an isolated Python virtual environment for dsh-organic-chem-review.

Installs rdkit, Pillow, and resvg-py (for fast in-process Chinese SVG -> PNG
conversion without spawning a headless browser) into the DSH plugin storage
directory so global Python installations remain untouched.
"""

from __future__ import annotations

import argparse
import os
from pathlib import Path
import subprocess
import sys


def default_venv_dir() -> Path:
    dsh_home = Path(os.environ["DSH_HOME"]).expanduser() if os.environ.get("DSH_HOME") else Path.home() / ".dsh"
    return dsh_home / "storages" / "organic-chem-review" / "venv"


def venv_python(venv_dir: Path) -> Path:
    if os.name == "nt":
        return venv_dir / "Scripts" / "python.exe"
    return venv_dir / "bin" / "python"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--venv", type=Path, default=default_venv_dir(), help="Target virtual environment directory")
    args = parser.parse_args()

    venv_dir = args.venv.resolve()
    py_exe = venv_python(venv_dir)
    req_file = Path(__file__).resolve().parents[1] / "skills" / "organic-chem-review" / "scripts" / "requirements.txt"

    if not py_exe.exists():
        print(f"[1/3] Creating virtual environment at {venv_dir} ...")
        venv_dir.parent.mkdir(parents=True, exist_ok=True)
        subprocess.check_call([sys.executable, "-m", "venv", str(venv_dir)])
    else:
        print(f"[1/3] Using existing virtual environment at {venv_dir}")

    print("[2/3] Installing rdkit, Pillow, and resvg-py ...")
    cmd = [str(py_exe), "-m", "pip", "install", "--disable-pip-version-check", "-r", str(req_file), "resvg-py>=0.6.0"]
    if subprocess.call(cmd) != 0:
        print("Retrying core requirements (rdkit, Pillow) without resvg-py ...")
        subprocess.check_call([str(py_exe), "-m", "pip", "install", "--disable-pip-version-check", "-r", str(req_file)])

    print("[3/3] Verifying chemical rendering ...")
    probe_script = req_file.parent / "session_probe.py"
    probe_out = venv_dir.parent / "probe-check"
    subprocess.check_call([str(py_exe), "-X", "utf8", str(probe_script), "--output", str(probe_out)])
    print("Drawing dependencies verified and ready.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
