# Diretorio TLS do executavel Windows sem C runtime (roadmap secao 6, L6). O tlssup.o do mingw
# (inicio em .tls$, antes dos dados .tls$ do programa: este objeto vai PRIMEIRO na linha de link;
# o fim em .tls$ZZZ, depois deles; o lld-link e o ld usam essa mesma ordem)
# faz isto quando ha CRT; sem ele, o programa com variaveis thread_local (reservoir, frame) nao
# carrega, porque o loader nao acha _tls_index nem _tls_used. Aqui: o modelo do mingw
# (.tls$ e .tls$ZZZ marcam o template; o linker junta os .tls$ do codigo entre eles).
# Montado por clang --target=x86_64-pc-windows-gnu -c, junto do runtime (magma_windows_nocrt.o).
	.section .tls$,"dw"
	.globl _tls_start
_tls_start:
	.section .tls$ZZZ,"dw"
	.globl _tls_end
_tls_end:
	.section .data
	.globl _tls_index
	.align 4
_tls_index:
	.long 0
	.section .rdata,"dr"
	.globl _tls_used
	.align 8
_tls_used:
	.quad _tls_start
	.quad _tls_end
	.quad _tls_index
	.quad 0
	.long 0
	.long 0
