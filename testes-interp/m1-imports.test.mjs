// M1: o .wasm existe, compila e so importa o que e permitido.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHAMADAS_PROIBIDAS, IMPORTS_PERMITIDOS, executar, lerWasm } from './ambiente.mjs';

const modulo = () => new WebAssembly.Module(lerWasm());

test('build: o .wasm existe e compila', () => {
  assert.ok(modulo());
});

test('imports: apenas os permitidos', () => {
  const extras = WebAssembly.Module.imports(modulo())
    .map(({ module, name }) => `${module}.${name}`)
    .filter((k) => !IMPORTS_PERMITIDOS.includes(k));
  assert.deepEqual(extras, []);
});

test('imports: nenhuma chamada de sistema (dlopen, dlsym, system, fork)', () => {
  const proibidos = WebAssembly.Module.imports(modulo()).filter(({ name }) => CHAMADAS_PROIBIDAS.test(name));
  assert.deepEqual(proibidos.map((i) => i.name), []);
});

test('exports: memory, ofs_alloc e ofs_run', () => {
  const nomes = WebAssembly.Module.exports(modulo()).map((e) => e.name);
  for (const n of ['memory', 'ofs_alloc', 'ofs_run']) assert.ok(nomes.includes(n), `export ${n} ausente`);
});

test('instancia com os imports permitidos e roda um programa vazio', async () => {
  const r = await executar(lerWasm(), 'core main() {\n}\n');
  assert.equal(r.codigo, 0);
  assert.equal(r.stdout, '');
});
