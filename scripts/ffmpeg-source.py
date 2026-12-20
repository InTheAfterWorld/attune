"""Release-only FFmpeg source archive. Requires Python 3.11+ and internet access."""

import gzip
import io
import json
import tarfile
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen

ELECTRON = "45.8.2"
# Electron DEPS -> Chromium 156.0.8078.159 DEPS -> ffmpeg_revision.
REVISION = "9db86ce5b5b454dfc96c435f9f0723012980c37f"
BASE = f"https://raw.githubusercontent.com/electron/electron/v{ELECTRON}"
SOURCE = f"https://chromium.googlesource.com/chromium/third_party/ffmpeg/+archive/{REVISION}.tar.gz"
PATCH_LIST = "patches/ffmpeg/.patches"
ROOT = Path(__file__).resolve().parents[1]
NAME = f"ffmpeg-source-electron-{ELECTRON}"

README = f"""FFmpeg source for Electron {ELECTRON}

The ffmpeg/ directory is Chromium's FFmpeg fork at {REVISION}.
See ffmpeg/README.chromium, LICENSE.md, CREDITS.chromium and COPYING.LGPLv2.1.
This snapshot includes the GN build files and generated platform configurations.
Electron's patches are supplied separately in their upstream order and form part
of the source. Attune ships Electron's shared library without further changes.

To build in a matching Chromium tree, follow electron/docs/development/build-instructions-gn.md
using Electron v{ELECTRON} and its pinned dependencies (Chromium 156.0.8078.159).
See the full guide, including linked documents, at
https://github.com/electron/electron/tree/v{ELECTRON}/docs/development
A normal Electron sync applies the patches automatically. To substitute these
sources, use ffmpeg/ as src/third_party/ffmpeg and apply each file named in
electron/patches/ffmpeg/.patches with git apply from that directory, in order.
Do not apply them twice. Generate the release configuration as in the build
guide using electron/build/args/release.gn, then build the ffmpeg target with
  autoninja -C out/Release ffmpeg
Keep the target architecture and library ABI compatible with the host executable.

Upstream references
{SOURCE}
{BASE}/DEPS
https://chromium.googlesource.com/chromium/src/+/156.0.8078.159/DEPS
https://github.com/electron/electron/tree/v{ELECTRON}/patches/ffmpeg
"""


def download(url):
    with urlopen(url, timeout=120) as stream:
        return stream.read()


def assemble():
    if json.loads((ROOT / "package.json").read_text())["devDependencies"]["electron"] != ELECTRON:
        raise ValueError("Review the FFmpeg pin, patches and build instructions for this Electron version")
    patches = download(f"{BASE}/{PATCH_LIST}")
    if sha256(patches).hexdigest() != "5e517e581431416ce9758bc3cead896ffd2e455c92661c0bbda1b1e759babead":
        raise ValueError("Unexpected Electron FFmpeg patch list")
    paths = ["LICENSE", "DEPS", "build/args/all.gn", "build/args/release.gn"]
    paths.extend(f"docs/development/build-instructions-{guide}.md" for guide in ("gn", "windows", "linux"))
    paths.extend(f"patches/ffmpeg/{name}" for name in patches.decode().splitlines())
    files = {f"electron/{PATCH_LIST}": (0o644, patches)}
    with ThreadPoolExecutor(max_workers=4) as pool:
        source = pool.submit(download, SOURCE)
        for path, data in zip(paths, pool.map(download, [f"{BASE}/{p}" for p in paths])):
            files[f"electron/{path}"] = (0o644, data)
        with tarfile.open(fileobj=io.BytesIO(source.result()), mode="r:gz") as archive:
            for entry in archive:
                if entry.isfile():
                    files[f"ffmpeg/{entry.name}"] = (entry.mode & 0o777, archive.extractfile(entry).read())

    # Gitiles changes archive timestamps on every request. Pin paths, modes and file contents.
    manifest = "".join(f"{sha256(data).hexdigest()} {mode:o} {name}\n"
                       for name, (mode, data) in sorted(files.items()))
    digest = sha256(manifest.encode()).hexdigest()
    if digest != "fd5e1dca617fc84f6fcbcf6d8085b52d9bd24d84c77434b3946c3766a8b684bc":
        raise ValueError(f"Unexpected source manifest {digest}")

    files["README.txt"] = (0o644, README.encode())
    output = ROOT / "release" / f"{NAME}.tar.gz"
    output.parent.mkdir(exist_ok=True)
    with output.open("wb") as stream, gzip.GzipFile(filename="", fileobj=stream, mode="wb", mtime=0) as compressed:
        with tarfile.open(fileobj=compressed, mode="w") as archive:
            for name, (mode, data) in sorted(files.items()):
                entry = tarfile.TarInfo(f"{NAME}/{name}")
                entry.mode, entry.size = mode, len(data)
                archive.addfile(entry, io.BytesIO(data))
    print(f"Verified FFmpeg source and wrote {output.name}")


if __name__ == "__main__":
    assemble()
