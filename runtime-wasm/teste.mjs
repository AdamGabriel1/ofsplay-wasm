// Testes do runtime wasm: compila cada caso com runtime.c (-O1 e -O2) e compara a saída.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const runtime = join(here, "runtime.c");
const out = mkdtempSync(join(tmpdir(), "ofs-wasm-"));

const casos = [
  {
    nome: "hello",
    fonte: join(here, "..", "viabilidade", "hello.ll"),
    esperado: "ola do wasm\n",
  },
  {
    nome: "aritmetica stone/crystal/concat",
    fonte: join(here, "casos", "arit.ll"),
    // echo_* já quebra linha (como o puts do magma); o echo_newline do IR soma outra.
    esperado: "43\n\n-3\n\n4.0\n\n1024.0\n\n-9223372036854775808\n\nola stone\n\n",
  },
  {
    nome: "biblioteca runtime",
    fonte: join(here, "casos", "runtime-basico.c"),
    esperado:
      "ABC-XYZ09\nabc-xyz09\n\n-123\n9223372036854775807\n0\n" +
      "3.5\n-2000.0\n0.0\nabnulltruefalse\n16\n8\n8\ntrue\nmemoria ok\n",
  },
];

function compilar(caso, otimizacao) {
  const wasm = join(out, `${caso.nome.split(" ")[0]}-${otimizacao}.wasm`);
  execFileSync(
    "clang",
    [
      "--target=wasm32-unknown-unknown", "-nostdlib", "-fno-builtin", otimizacao,
      "-Wl,--no-entry", "-Wl,--export=main", "-Wl,--export-memory", "-Wl,--allow-undefined",
      caso.fonte, runtime, "-o", wasm,
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  return wasm;
}

async function executar(wasmPath) {
  const stdout = [];
  const stderr = [];
  let mem;
  const { instance } = await WebAssembly.instantiate(readFileSync(wasmPath), {
    env: {
      js_write: (p, n) => stdout.push(Buffer.from(mem.buffer, p, n).toString("utf8")),
      js_write_err: (p, n) => stderr.push(Buffer.from(mem.buffer, p, n).toString("utf8")),
    },
  });
  mem = instance.exports.memory;
  instance.exports.main();
  return { out: stdout.join(""), err: stderr.join("") };
}

let falhas = 0;
for (const caso of casos) {
  for (const opt of ["-O1", "-O2"]) {
    const nome = `${caso.nome} ${opt}`;
    try {
      const { out: saida, err } = await executar(compilar(caso, opt));
      assert.equal(saida, caso.esperado);
      assert.equal(err, "");
      console.log(`ok   ${nome}`);
    } catch (e) {
      falhas++;
      console.log(`FALHOU ${nome}: ${e.message.split("\n").slice(0, 6).join(" | ")}`);
    }
  }
}

if (falhas) process.exit(1);
console.log("todos os testes passaram");
