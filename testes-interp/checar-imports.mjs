// Verifica um .wasm do interpretador: nomes E assinaturas de imports e exports, e tamanho.
// Uso: node checar-imports.mjs <arquivo.wasm>
// Le as secoes type/import/export do binario (a API JS nao expoe os tipos).
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const TAMANHO_MAX = 8 * 1024 * 1024;
const TIPO = { 0x7f: 'i32', 0x7e: 'i64', 0x7d: 'f32', 0x7c: 'f64' };

// Assinaturas esperadas (contrato com runtime-wasm/stubs.c e com o driver).
const IMPORTS_OK = {
  'env.memory': 'memoria',
  'env.js_write': 'i32,i32->',
  'env.js_write_err': 'i32,i32->',
  'env.js_exit': 'i32->',
  'env.agora': '->f64',
  'env.aleatorio': '->f64',
};
const EXPORTS_OK = {
  memory: 'memoria',
  ofs_run: 'i32->i64',
  ofs_alloc: 'i64->i32',
  ofs_erro: '->i32',
  ofs_modo: 'i32,i64->',
};

function lerBinario(b) {
  let p = 0;
  const u32 = () => {
    let r = 0, s = 0, byte;
    do { byte = b[p++]; r += (byte & 0x7f) * 2 ** s; s += 7; } while (byte & 0x80);
    return r;
  };
  const nome = () => { const n = u32(); const t = b.subarray(p, p + n).toString('utf8'); p += n; return t; };
  const limites = () => { const f = b[p++]; u32(); if (f & 1) u32(); };
  const tipos = [];
  const imports = [];
  const exports = [];
  const funcoes = []; // tipo de cada funcao definida (secao 3)
  if (b.subarray(0, 4).toString('hex') !== '0061736d') throw new Error('nao e um .wasm');
  p = 8;
  while (p < b.length) {
    const id = b[p++];
    const tamanho = u32();
    const fim = p + tamanho;
    if (id === 1) {
      for (let n = u32(); n > 0; n--) {
        p++; // 0x60
        const params = []; for (let k = u32(); k > 0; k--) params.push(TIPO[b[p++]]);
        const res = []; for (let k = u32(); k > 0; k--) res.push(TIPO[b[p++]]);
        tipos.push(`${params.join(',')}->${res.join(',')}`);
      }
    } else if (id === 2) {
      for (let n = u32(); n > 0; n--) {
        const mod = nome(); const nm = nome(); const kind = b[p++];
        let sig;
        if (kind === 0) sig = tipos[u32()];
        else if (kind === 1) { p++; limites(); sig = 'tabela'; }
        else if (kind === 2) { limites(); sig = 'memoria'; }
        else if (kind === 3) { p += 2; sig = 'global'; }
        imports.push({ nome: `${mod}.${nm}`, sig });
      }
    } else if (id === 3) {
      for (let n = u32(); n > 0; n--) funcoes.push(tipos[u32()]);
    } else if (id === 7) {
      for (let n = u32(); n > 0; n--) {
        const nm = nome(); const kind = b[p++]; const idx = u32();
        exports.push({ nome: nm, kind, idx });
      }
    }
    p = fim;
  }
  // indice de funcao: primeiro os imports de funcao, depois as definidas
  const funcImp = imports.filter((i) => i.sig !== undefined && i.sig.includes('->'));
  for (const e of exports) {
    if (e.kind !== 0) continue;
    e.sig = e.idx < funcImp.length ? funcImp[e.idx].sig : funcoes[e.idx - funcImp.length];
  }
  return { imports, exports, tipos };
}

function checar(arquivo) {
  const bytes = readFileSync(arquivo);
  const erros = [];
  if (bytes.length > TAMANHO_MAX) erros.push(`tamanho ${bytes.length} bytes passa de ${TAMANHO_MAX}`);
  const { imports, exports } = lerBinario(bytes);
  for (const { nome, sig } of imports) {
    if (!(nome in IMPORTS_OK)) erros.push(`import proibido: ${nome}`);
    else if (IMPORTS_OK[nome] !== sig) erros.push(`import ${nome}: assinatura ${sig}, esperado ${IMPORTS_OK[nome]}`);
  }
  for (const { nome, kind, idx } of exports) {
    if (!(nome in EXPORTS_OK)) { erros.push(`export proibido: ${nome}`); continue; }
    if (kind === 2) continue; // memoria: conferida pelo nome
    const sig = exports.find((e) => e.nome === nome).sig;
    if (sig !== EXPORTS_OK[nome]) erros.push(`export ${nome}: assinatura ${sig}, esperado ${EXPORTS_OK[nome]}`);
  }
  return { bytes, erros };
}

const arquivo = process.argv[2];
if (!arquivo) {
  console.error('uso: node checar-imports.mjs <arquivo.wasm>');
  process.exit(2);
}
const { bytes, erros } = checar(arquivo);
const sha = createHash('sha256').update(bytes).digest('hex');
console.log(`${arquivo}\n  sha256: ${sha}\n  tamanho: ${bytes.length} bytes`);
if (erros.length) {
  for (const e of erros) console.error(`  REJEITADO: ${e}`);
  process.exit(1);
}
console.log('  OK');
