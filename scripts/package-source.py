"""Package only this repository's non-ignored source; never include local data."""
from pathlib import Path
import hashlib
import subprocess
import zipfile

root = Path(__file__).resolve().parent.parent
output = root / "artifacts" / "TIMOZA-source-1.0.0.zip"
output.parent.mkdir(exist_ok=True)
listing = subprocess.check_output(
    ["git", "ls-files", "--cached", "--others", "--exclude-standard", "-z"],
    cwd=root,
).decode("utf-8").split("\0")
count = 0
with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
    for relative in sorted(set(filter(None, listing))):
        source = (root / relative).resolve()
        if not source.is_relative_to(root) or not source.is_file():
            continue
        if source.name.startswith(".env") and source.name != ".env.example":
            continue
        archive.write(source, "TIMOZA/" + relative.replace("\\", "/"))
        count += 1

for target in [output, root / "release" / "TIMOZA-Setup-1.0.0.exe"]:
    if target.exists():
        digest = hashlib.file_digest(target.open("rb"), "sha256").hexdigest()
        target.with_suffix(target.suffix + ".sha256").write_text(
            f"{digest}  {target.name}\n", encoding="utf-8"
        )
print(f"Packaged {count} source files: {output}")
