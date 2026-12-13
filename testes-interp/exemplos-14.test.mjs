// Os 14 exemplos puros do playground, rodados pelo interpretador WASM.
// Esperado: testes/esperados/<nome>.out e .code (gerados pelo ofs nativo).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RAIZ, executar, lerWasm } from './ambiente.mjs';

const exemplos = ['baremetal_minimal', 'calculator', 'collections', 'factorial', 'fizzbuzz', 'hello',
  'monolith_advanced', 'pointers', 'recursion', 'small_ints', 'structs', 'type_cast', 'variables', 'while_loop'];
const esperados = join(RAIZ, '..', 'testes', 'esperados');
const fontes = join(RAIZ, '..', '..', 'ofsplay', 'exemplos');

for (const nome of exemplos) {
  test(`exemplo ${nome}: igual ao ofs nativo`, async () => {
    const f = join(fontes, `${nome}.ofs`);
    assert.ok(existsSync(f), `fonte ausente: ${f}`);
    const r = await executar(lerWasm(), readFileSync(f, 'utf8'));
    assert.equal(r.stdout.trimEnd(), readFileSync(join(esperados, `${nome}.out`), 'utf8').trimEnd());
    assert.equal(r.codigo, Number(readFileSync(join(esperados, `${nome}.code`), 'utf8').trim()));
  });
}
