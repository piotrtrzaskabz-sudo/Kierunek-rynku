#!/bin/sh
# Testy silnika (bez przeglądarki i bez sieci): node tests/run.sh albo sh tests/run.sh
set -e
cd "$(dirname "$0")"
for t in silnik zabezpieczenia sito ai; do echo "== $t"; node $t.js; done
echo "Wszystkie testy przeszły"
