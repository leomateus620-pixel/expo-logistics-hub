import type { BufferGeometry, Material, Mesh, Scene, ShaderMaterial, Texture, WebGLRenderer } from 'three';

/** Static park primitives are shared across visits. Each Three.js upload
 * adds renderer-specific disposal listeners to these primitives. Release those
 * GPU bindings while the departing public scene is still attached. The CPU
 * geometry and texture sources are reusable by the next pavilion or exterior. */
export function releasePublicParkRenderer(scene: Scene, renderer: WebGLRenderer) {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  function texture(value: unknown) {
    if ((value as Texture | null)?.isTexture) textures.add(value as Texture);
  }
  texture(scene.environment);
  texture(scene.background);
  scene.traverse((object) => {
    const mesh = object as Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    if (mesh.material) {
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(m);
    }
  });
  for (const material of materials) {
    Object.values(material).forEach(texture);
    const uniforms = (material as ShaderMaterial).uniforms;
    if (uniforms) Object.values(uniforms).forEach((u) => texture(u.value));
    const compiled = renderer.properties.get(material) as { uniforms?: ShaderMaterial['uniforms'] };
    if (compiled.uniforms) Object.values(compiled.uniforms).forEach((u) => texture(u.value));
    material.dispose();
  }
  textures.forEach((t) => t.dispose());
  geometries.forEach((g) => g.dispose());
  renderer.dispose();
}
