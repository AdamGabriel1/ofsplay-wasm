/* Caso de teste do runtime: exercita as funções novas e a política de memória.
 * Compilado junto com runtime.c pelo teste.mjs. */
#include <stdint.h>

typedef int64_t i64;

void echo_obsidian(const char *s);
void echo_obsidian_nn(const char *s);
void echo_newline(void);
void echo_part_obsidian(const char *s);
void echo_part_bool(int32_t v);
void echo_stone_nn(i64 v);
void echo_crystal_nn(double v);
char *ofs_str_upper(const char *s);
char *ofs_str_lower(const char *s);
char *ofs_str_concat(const char *a, const char *b);
void ofs_str_release(const char *s, i64 own);
i64 ofs_obsidian_to_stone(const char *s);
double ofs_obsidian_to_crystal(const char *s);
void *ofs_array_new(i64 cap, i64 esz);
void ofs_array_push(void *a, const void *e);
i64 ofs_array_cap(void *a);
i64 ofs_array_elem_size(void *a);
void *ofs_array_data(void *a);
void ofs_array_free(void *a);
void ofs_free(void *p);

int main(void) {
    echo_obsidian(ofs_str_upper("abc-xyz09"));
    echo_obsidian(ofs_str_lower("ABC-xyz09"));
    echo_obsidian(ofs_str_upper(0));

    echo_stone_nn(ofs_obsidian_to_stone("  -123x")); echo_newline();
    echo_stone_nn(ofs_obsidian_to_stone("9223372036854775808999")); echo_newline();
    echo_stone_nn(ofs_obsidian_to_stone(0)); echo_newline();

    echo_crystal_nn(ofs_obsidian_to_crystal("3.5")); echo_newline();
    echo_crystal_nn(ofs_obsidian_to_crystal("-2e3")); echo_newline();
    echo_crystal_nn(ofs_obsidian_to_crystal("abc")); echo_newline();

    echo_part_obsidian("ab");
    echo_part_obsidian(0);
    echo_part_bool(1);
    echo_part_bool(0);
    echo_obsidian_nn(0);
    echo_newline();

    void *a = ofs_array_new(0, 8);
    for (i64 i = 0; i < 10; i++) ofs_array_push(a, &i);
    echo_stone_nn(ofs_array_cap(a)); echo_newline();
    echo_stone_nn(ofs_array_elem_size(a)); echo_newline();
    echo_stone_nn(((i64 *)ofs_array_data(a))[8]); echo_newline();
    echo_part_bool(ofs_array_data(a) != 0); echo_newline();
    ofs_array_free(a);

    /* Memória: concatenações liberadas e arrays descartados devem reusar blocos. */
    for (int i = 0; i < 200000; i++) {
        char *s = ofs_str_concat("ab", "cd");
        ofs_str_release(s, 1);
    }
    for (int i = 0; i < 300; i++) {
        void *arr = ofs_array_new(0, 8);
        for (i64 j = 0; j < 1000; j++) ofs_array_push(arr, &j);
        ofs_array_free(arr);
    }
    ofs_free(0);
    ofs_str_release(0, 1);
    echo_obsidian(__builtin_wasm_memory_size(0) <= 8 ? "memoria ok" : "memoria cresceu");
    return 0;
}
