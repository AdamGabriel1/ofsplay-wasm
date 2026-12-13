#version 450
// Vertice de malha 3D (gpu3d_vulkan): pos, normal e uv (32 bytes por vertice).
// Constantes de empurrao (128 bytes): mvp (ja com a correcao de Vulkan: y para
// baixo, profundidade 0..1); nc0..nc2 = colunas da matriz normal (xyz) e a cor
// (rgb) em w; luz = direcao PARA a luz vezes a difusa (xyz) e a ambiente (w).
layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec3 a_nrm;
layout(location = 2) in vec2 a_uv;
layout(location = 0) out vec3 v_nrm;
layout(location = 1) out vec2 v_uv;
layout(push_constant) uniform Push {
    mat4 mvp;
    vec4 nc0;
    vec4 nc1;
    vec4 nc2;
    vec4 luz;
} pc;
void main() {
    gl_Position = pc.mvp * vec4(a_pos, 1.0);
    v_nrm = mat3(pc.nc0.xyz, pc.nc1.xyz, pc.nc2.xyz) * a_nrm;
    v_uv = a_uv;
}
