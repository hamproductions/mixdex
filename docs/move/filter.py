import re, sys
sys.path.insert(0, "..")
import importlib.machinery, importlib.util
l = importlib.machinery.SourceFileLoader("git_filter_repo", "../git-filter-repo"); s = importlib.util.spec_from_loader("git_filter_repo", l); fr = importlib.util.module_from_spec(s); sys.modules["git_filter_repo"] = fr; l.exec_module(fr)
last = {line.split("\t")[1]: line.split()[2] for line in open("../voices.txt").read().splitlines()}
OUT = re.compile(rb"mixdex/(conductor/|dogfood-output/|screenshots/|assets/|AGENTS\.md|app/metadata\.json)")
BUILT = {b"mixdex/" + n for n in (b"index.html", b"sw.js", b"icon.svg", b"og.png", b"apple-touch-icon.png", b"manifest.webmanifest", b"README.md")}
app = False
def commit(c, _):
    global app
    starts = not app and any(f.filename.startswith(b"mixdex/app/") for f in c.file_changes)
    app = app or starts
    kept = []
    for f in c.file_changes:
        p = f.filename
        if not p.startswith(b"mixdex/") or OUT.match(p): continue
        if p in BUILT and app:
            if not starts: continue
            if p in (b"mixdex/index.html", b"mixdex/README.md"): continue
            if p == b"mixdex/icon.svg" and f.type != b"D": continue
            f = fr.FileChange(b"D", p); 
        if p.startswith(b"mixdex/voices/"):
            if f.type == b"D" or last.get(p.decode()) != (f.blob_id.decode() if isinstance(f.blob_id, bytes) else f.blob_id): continue
        f.filename = re.sub(rb"^mixdex/(app/|(?=voices/))?", lambda m: b"public/" if p.startswith(b"mixdex/voices/") else b"", p)
        kept.append(f)
    c.file_changes = kept
    c.message = re.sub(rb"(?mi)^(Co-Authored-By|Claude-Session):.*\n?", b"", c.message).rstrip() + b"\n"
    if c.message.startswith(b"Merge pull request #22"): c.message = b"Merge the MIXDEX branch\n"

args = fr.FilteringOptions.parse_args(["--force", "--refs", "refs/heads/main", "--prune-empty", "always", "--preserve-commit-hashes"])
fr.RepoFilter(args, commit_callback=commit).run()
