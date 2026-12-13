// M3: programas so-core (lista em programas.txt) com saida e codigo iguais ao ofs nativo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { RAIZ, esperadoDe, executar, lerWasm } from './ambiente.mjs';

const programas = readFileSync(join(RAIZ, 'programas.txt'), 'utf8')
  .split('\n')
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'))
  .map((l) => resolve(RAIZ, l));

test('lista: entre 20 e 30 programas', () => {
  assert.ok(programas.length >= 20 && programas.length <= 30, `lista tem ${programas.length}`);
});

for (const arq of programas) {
  const nome = basename(arq, '.ofs');
  test(`nucleo ${nome}: igual ao ofs nativo`, async () => {
    const exp = esperadoDe(nome);
    const fonte = readFileSync(arq, 'utf8');
    const r = await executar(lerWasm(), fonte);
    assert.equal(r.stdout.replace(/\n+$/, ''), exp.out);
    assert.equal(r.codigo, exp.code);
  });
}
