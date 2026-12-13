// M2: hello roda e a saida e igual a do ofs nativo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RAIZ, esperadoDe, executar, lerWasm } from './ambiente.mjs';

test('hello inline: duas linhas exatas', async () => {
  const r = await executar(lerWasm(), 'core main() {\n    echo("Hello, World!");\n    echo("Hello, dinosaur!");\n}\n');
  assert.equal(r.codigo, 0);
  assert.equal(r.stdout, 'Hello, World!\nHello, dinosaur!\n');
});

test('hello.ofs do exemplo: igual ao ofs nativo', async () => {
  const exp = esperadoDe('hello');
  const fonte = readFileSync(join(RAIZ, '..', '..', 'ofsplay', 'exemplos', 'hello.ofs'), 'utf8');
  const r = await executar(lerWasm(), fonte);
  assert.equal(r.stdout.replace(/\n+$/, ''), exp.out);
  assert.equal(r.codigo, exp.code);
});
