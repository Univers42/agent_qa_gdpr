#!/bin/sh
# testssl.sh 3.2: protocols, ciphers, certificate chain, known TLS vulnerabilities, HSTS. Many handshakes: run it
# only on hosts you are allowed to scan.
#   OUT=out/tls tools/docker/testssl.sh example.org[:443]
set -u
. "$(dirname "$0")/_net.sh"
name=$(echo "$1" | tr ':/' '__')
docker run --rm --network "$NET" -v "$OUT":/out ghcr.io/testssl/testssl.sh:3.2 --quiet --color 0 --warnings off \
  --jsonfile "/out/testssl-$name.json" "$1" > "$OUT/testssl-$name.txt" 2>&1
python3 -I - "$OUT/testssl-$name.json" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
bad = [x for x in d if x.get('severity') in ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')]
print('testssl', sys.argv[1].split('/')[-1], 'findings LOW+', len(bad))
for x in bad: print(f"  {x['severity']:<8} {x['id']:<28} {x['finding'][:110]}")
for x in d:
    if x['id'] in ('overall_grade', 'TLS1', 'TLS1_1', 'TLS1_2', 'TLS1_3', 'cert_notAfter', 'HSTS'): print(f"  {x['id']:<14} {x['finding'][:100]}")
PY
