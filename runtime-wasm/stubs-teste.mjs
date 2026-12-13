// Testa os stubs: uma função C que chama dlopen deve gerar a mensagem de "nao suportado".
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const out = mkdtempSync(join(tmpdir(), "ofs-stubs-"));

const caso = join(out, "caso.c");
writeFileSync(caso, `
#include <stddef.h>
void *dlopen(const char *arq, int modo);
char *getenv(const char *nome);
int testa_dlopen(void) { return dlopen("libx.so", 1) == 0; }
int testa_getenv(void) { return getenv("QUALQUER")[0] == 0; }
`);

const wasm = join(out, "caso.wasm");
execFileSync(
  "clang",
  ["--target=wasm32-unknown-unknown", "-nostdlib", "-fno-builtin", "-O1",
   "-Wl,--no-entry", "-Wl,--export=testa_dlopen", "-Wl,--export=testa_getenv", "-Wl,--export-memory",
   caso, join(here, "runtime.c"), join(here, "stubs.c"), "-o", wasm],
  { stdio: ["ignore", "ignore", "pipe"] },
);

const stdout = [];
const stderr = [];
let mem;
const { instance } = await WebAssembly.instantiate(readFileSync(wasm), {
  env: {
    js_write: (p, n) => stdout.push(Buffer.from(mem.buffer, p, n).toString("utf8")),
    js_write_err: (p, n) => stderr.push(Buffer.from(mem.buffer, p, n).toString("utf8")),
    js_exit: (c) => { throw new Error(`exit ${c}`); },
    agora: () => 1000.5,
  },
});
mem = instance.exports.memory;

assert.equal(instance.exports.testa_dlopen(), 1);
assert.equal(stderr.join(""), "nao suportado no playground: dlopen\n");
assert.equal(instance.exports.testa_getenv(), 1);
console.log("ok   dlopen retorna erro e avisa");
console.log("ok   getenv retorna vazio");
console.log("todos os testes passaram");
