#!/bin/sh
# Code-side checks on a repository, all in Docker, nothing installed:
#  - gitleaks 8.28: secrets in the working tree and the whole git history (redacted in the report);
#  - osv-scanner 2.2: dependencies with known vulnerabilities (needs network to query osv.dev);
#  - semgrep 1.140 with rules/semgrep-gdpr.yml: personal data in logs, URLs and browser storage, unguarded
#    third-party scripts and trackers, weak password hashing, insecure randomness for tokens, plain-HTTP endpoints;
#  - Bearer CLI privacy report: data types the code handles and the third parties it sends them to (input for the
#    art. 30 record of processing).
#   OUT=out/code tools/docker/code-scan.sh /path/to/repo
set -u
. "$(dirname "$0")/_net.sh"
SRC=$(cd "$1" && pwd); RULES=$(cd "$(dirname "$0")/../../rules" && pwd)
echo "== gitleaks"; docker run --rm -v "$SRC":/repo:ro -v "$OUT":/out ghcr.io/gitleaks/gitleaks:v8.28.0 git /repo --redact --no-banner --report-format json --report-path /out/gitleaks.json --exit-code 0 2>&1 | tail -2
echo "== osv-scanner"; docker run --rm -v "$SRC":/src:ro ghcr.io/google/osv-scanner:v2.2.2 scan source -r /src --format json > "$OUT/osv.json" 2> "$OUT/osv.log"; tail -1 "$OUT/osv.log"
echo "== semgrep"; docker run --rm -v "$SRC":/src:ro -v "$RULES":/rules:ro -v "$OUT":/out semgrep/semgrep:1.140.0 semgrep scan --config /rules/semgrep-gdpr.yml --metrics off --json --output /out/semgrep.json --quiet /src 2>&1 | tail -2
# Bearer reads the tree through git and fails on network file systems ("stale file handle"): scan a copy of HEAD.
echo "== bearer"; COPY="$OUT/src-copy"; rm -rf "$COPY"; mkdir -p "$COPY"; git -C "$SRC" archive --format=tar HEAD | tar -x -C "$COPY"
docker run --rm -v "$COPY":/tmp/scan:ro -v "$OUT":/out bearer/bearer:latest-amd64 scan /tmp/scan --report privacy --format json --output /out/bearer-privacy.json --quiet --disable-version-check 2>&1 | tail -2
docker run --rm -v "$COPY":/tmp/scan:ro -v "$OUT":/out bearer/bearer:latest-amd64 scan /tmp/scan --report dataflow --format json --output /out/bearer-dataflow.json --quiet --disable-version-check >/dev/null 2>&1
rm -rf "$COPY"
python3 -I - "$OUT" <<'PY'
import json, sys, os, collections
o = sys.argv[1]
def load(n):
    try: return json.load(open(os.path.join(o, n)))
    except Exception as e: return None
g = load('gitleaks.json') or []
print('gitleaks: secrets found', len(g)); [print(f"  {x.get('RuleID')}: {x.get('File')}:{x.get('StartLine')} commit {x.get('Commit','')[:8]}") for x in g[:20]]
v = load('osv.json') or {}
pk = [(p['package']['name'], p['package'].get('version'), len(p.get('vulnerabilities', []))) for r in v.get('results', []) for p in r.get('packages', [])]
print('osv: vulnerable packages', len(pk)); [print(f"  {n} {ver}: {k} advisories") for n, ver, k in pk[:25]]
s = load('semgrep.json') or {}
c = collections.Counter(r['check_id'].split('.')[-1] for r in s.get('results', []))
print('semgrep gdpr rules:', dict(c) or 0)
b = load('bearer-privacy.json') or {}
print('bearer data types:', [f"{x['subject_name']}/{x['name']} x{x['detection_count']}" for x in b.get('subjects', [])])
print('bearer third parties:', [t.get('third_party') for t in b.get('third_party', [])] or 'none detected')
df = load('bearer-dataflow.json') or {}
for t in df.get('data_types', []):
    locs = sorted({l.get('filename') for d in t.get('detectors', []) for l in d.get('locations', [])})
    print(f"  {t['name']}: {', '.join(locs[:6])}{' ...' if len(locs) > 6 else ''}")
PY
