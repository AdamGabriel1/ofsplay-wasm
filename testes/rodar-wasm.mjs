// Compara a saida do runtime WASM com esperados/<nome>.out e .code.
// Uso: node rodar-wasm.mjs <runtime.wasm> <programa.ofs>
// Sem o .wasm (ou com caminho inexistente) reporta "wasm ausente" e sai com 0.
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [wasmPath, ofsPath] = process.argv.slice(2);
if (!wasmPath || !ofsPath) {
  console.error('uso: node rodar-wasm.mjs <runtime.wasm> <programa.ofs>');
  process.exit(2);
}
if (!existsSync(wasmPath)) {
  console.log(`wasm ausente: ${wasmPath} (teste nao executado)`);
  process.exit(0);
}

const esperados = join(dirname(fileURLToPath(import.meta.url)), 'esperados');
const nome = basename(ofsPath, '.ofs');
const outEsperado = readFileSync(join(esperados, `${nome}.out`), 'utf8');
const codeEsperado = Number(readFileSync(join(esperados, `${nome}.code`), 'utf8').trim());

// Contrato: o .wasm exporta memory e main (i32, usado como codigo de saida).
// Imports env.js_write / env.js_write_err recebem (ptr, len) na memoria linear.
// Trap (RuntimeError) vira codigo 1. Imports ausentes falham so se chamados.
async function executar(wasmBytes, _fonte) {
  const stdout = [];
  let mem;
  const env = new Proxy({
    js_write: (p, n) => stdout.push(Buffer.from(mem.buffer, p, n).toString('utf8')),
    js_write_err: () => {},
  }, {
    get: (t, k) => (k in t ? t[k] : () => { throw new Error(`import ausente: ${String(k)}`); }),
  });
  const { instance } = await WebAssembly.instantiate(wasmBytes, { env });
  mem = instance.exports.memory;
  let code;
  try {
    code = instance.exports.main();
  } catch (e) {
    if (!(e instanceof WebAssembly.RuntimeError)) throw e;
    code = 1;
  }
  return { stdout: stdout.join(''), code };
}

try {
  const { stdout, code } = await executar(readFileSync(wasmPath), readFileSync(ofsPath, 'utf8'));
  const ok = stdout.replace(/\n+$/, "") === outEsperado.replace(/\n+$/, "") && code === codeEsperado;
  console.log(`${ok ? 'PASSOU' : 'FALHOU'} ${nome} (codigo ${code}, esperado ${codeEsperado})`);
  process.exit(ok ? 0 : 1);
} catch (e) {
  console.error(`ERRO ${nome}: ${e.message}`);
  process.exit(1);
}
