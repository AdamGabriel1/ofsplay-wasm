#!/usr/bin/env bash
# Gera a saida de referencia (.out stdout, .code exit code) com o ofs nativo.
# Uso: gerar-esperado.sh [arquivo.ofs ...]   (sem args: exemplos puros, classe A)
set -u
EXEMPLOS=${OFSPLAY_EXEMPLOS:-../../ofsplay/exemplos}
DIR="$(cd "$(dirname "$0")" && pwd)/esperados"
CLASSE_A="baremetal_minimal calculator collections factorial fizzbuzz hello monolith_advanced pointers recursion small_ints structs type_cast variables while_loop"

if [ $# -eq 0 ]; then
  set -- $(for n in $CLASSE_A; do echo "$EXEMPLOS/$n.ofs"; done)
fi

mkdir -p "$DIR"
falhas=0
for arq in "$@"; do
  nome="$(basename "$arq" .ofs)"
  # roda de dentro de exemplos/ para que attach/extern relativos resolvam
  out="$(cd "$EXEMPLOS" && timeout 20 ofs run "$arq" 2>/dev/null)"
  code=$?
  printf '%s' "$out" > "$DIR/$nome.out"
  printf '%s\n' "$code" > "$DIR/$nome.code"
  if [ "$code" -ne 0 ]; then
    echo "AVISO $nome: codigo $code" >&2
    falhas=$((falhas + 1))
  else
    echo "ok $nome"
  fi
done
echo "total: $# | com erro: $falhas"
