"""Compatibility entry point for the approved TiQ icon exports."""

from pathlib import Path
import subprocess


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    subprocess.run(["node", "scripts/build-app-icons.mjs"], cwd=root, check=True)
