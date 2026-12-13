#!/usr/bin/env bash
# Gera interp.wasm: ofscc (wasm32 IR) -> postprocess -> llc -> wasm-ld + runtime + stubs.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
INTERP="$(cd "$HERE/.." && pwd)"
RT="$(cd "$INTERP/../runtime-wasm" && pwd)"
OUT="${OUT:-$HERE/saida}"
mkdir -p "$OUT"
cd "$INTERP"
OFS_STDLIB_PATH="$INTERP/ofs/stdlib" OFSCC_TARGET=wasm32-unknown-none OFSCC_MODE=ir \
  OFSCC_INPUT=driver.ofs OFSCC_C_OUT="$OUT/raw.ll" /usr/lib/ofs/ofscc >"$OUT/ofscc.log" 2>&1
python3 "$HERE/postprocess.py" "$OUT/raw.ll" "$OUT/pos.ll"
llc -mtriple=wasm32-unknown-unknown -filetype=obj -O1 "$OUT/pos.ll" -o "$OUT/interp.o"
clang --target=wasm32-unknown-unknown -nostdlib -fno-builtin -O1 -c "$RT/runtime.c" -o "$OUT/runtime.o"
clang --target=wasm32-unknown-unknown -nostdlib -fno-builtin -O1 -c "$RT/stubs.c" -o "$OUT/stubs.o"
wasm-ld --no-entry --export=ofs_run --export=ofs_alloc --export=ofs_erro --export=ofs_modo --export-memory \
  --allow-undefined -o "$OUT/interp.wasm" "$OUT/interp.o" "$OUT/runtime.o" "$OUT/stubs.o" 2>"$OUT/link.log" || true
echo "interp.wasm: $OUT/interp.wasm ($(stat -c %s "$OUT/interp.wasm" 2>/dev/null || echo 0) bytes)"
