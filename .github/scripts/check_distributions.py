"""Verify the release version and the Studio assets in the candidate wheel."""

import os
from pathlib import Path
from runpy import run_path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[2]
VERSION = run_path(str(ROOT / "axonx/_version.py"))["__version__"]


def main():
    if os.getenv("GITHUB_EVENT_NAME") == "release" and os.environ["GITHUB_REF_NAME"] != f"v{VERSION}":
        raise SystemExit(f"Expected the release tag v{VERSION}")
    dist = ROOT / "dist"
    wheel = dist / f"axonx-{VERSION}-py3-none-any.whl"
    if set(dist.iterdir()) != {wheel, dist / f"axonx-{VERSION}.tar.gz"}:
        raise SystemExit("Expected exactly one AxonX wheel and source archive matching the source version")

    static = ROOT / "axonx/static"
    if not (static / "index.html").is_file() or not any(static.glob("assets/*.js")):
        raise SystemExit("Build Studio before packaging AxonX")
    files = {p.relative_to(ROOT).as_posix(): p for p in static.rglob("*") if p.is_file()}
    with ZipFile(wheel) as archive:
        assets = {p for p in archive.namelist() if p.startswith("axonx/static/")}
        if assets != files.keys() or any(archive.read(p) != files[p].read_bytes() for p in assets):
            raise SystemExit("Packaged Studio files differ from the current build")


if __name__ == "__main__":
    main()
