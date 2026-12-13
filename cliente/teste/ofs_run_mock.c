/* Mock de interpretador OFS para testar o worker: ecoa o programa,
 * e se começar com "!" simula erro de compilação via ofs_erro(). */
extern void js_write(const char *p, unsigned long n);
extern void js_write_err(const char *p, unsigned long n);

static char heap[65536];
static unsigned long topo;
static char *erro;

void *ofs_alloc(unsigned long n) {
    void *p = heap + topo;
    topo += (n + 7) & ~7UL;
    return p;
}

const char *ofs_erro(void) { return erro; }

static void grava_erro(void) {
    static const char msg[] = "linha 1: erro de sintaxe\n";
    char *d = ofs_alloc(sizeof msg);
    for (unsigned long i = 0; i < sizeof msg; i++) d[i] = msg[i];
    erro = d;
}

int ofs_run(const char *p, unsigned long n) {
    if (n > 0 && p[0] == '!') { grava_erro(); return -1; }
    js_write(p, n);
    return 0;
}
