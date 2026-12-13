"""Pos-processa o IR do ofscc (wasm32) para o LLVM 23 e para o driver wasm.

1. Remove 'nocapture' (dica de otimizacao; o verificador do LLVM 23 rejeita um caso).
   shortcut: sem a dica o llc gera codigo um pouco menos otimizado; upgrade: corrigir o ofscc.
2. Corrige o tamanho declarado das constantes de string para o numero real de bytes UTF-8.
   shortcut: o ofscc declara tamanho errado em alguns literais; upgrade: corrigir a emissao no llvmgen.
3. Chama __ofs_init_globals no inicio de ofs_run (o driver nao passa pelo main gerado).
   shortcut: init a cada chamada; como cada execucao usa instancia nova, nao ha efeito colateral.
"""
import re, sys

entrada, saida = sys.argv[1], sys.argv[2]
s = open(entrada, encoding='utf-8', errors='surrogateescape').read()
s = s.replace(' nocapture', '')

pat = re.compile(r'(constant \[)(\d+)( x i8\] c")((?:[^"\\]|\\[0-9A-Fa-f]{2}|\\\\|\\")*)(")')
def contar(t):
    n = 0; i = 0
    while i < len(t):
        if t[i] == '\\':
            i += 3 if re.match(r'[0-9A-Fa-f]{2}', t[i+1:i+3]) else 2
            n += 1
        else:
            n += len(t[i].encode('utf-8')); i += 1
    return n
linhas = []
for linha in s.split('\n'):
    m = pat.search(linha)
    if m:
        real = contar(m.group(4))
        if int(m.group(2)) != real:
            linha = linha[:m.start(2)] + str(real) + linha[m.end(2):]
    linhas.append(linha)
s = '\n'.join(linhas)

marca = 'define i64 @ofs_run(ptr %texto) {\nentry:\n'
assert s.count(marca) == 1, 'ofs_run nao encontrado'
s = s.replace(marca, marca + '  call void @__ofs_init_globals()\n', 1)
# o export ofs_run passa a ser o wrapper em C (stubs.c); a versao do IR vira ofs_run_ir
s = s.replace('define i64 @ofs_run(ptr %texto)', 'define i64 @ofs_run_ir(ptr %texto)', 1)
open(saida, 'w', encoding='utf-8', errors='surrogateescape').write(s)
print('pos-processado:', saida)
