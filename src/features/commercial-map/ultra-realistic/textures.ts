import { LinearMipmapLinearFilter, NoColorSpace, SRGBColorSpace, Texture, type WebGLRenderer } from 'three';

export type Surfaces = { albedo: Texture; diffuse: Texture; surface: Texture; mural: Texture; canopy: Texture };
export const estimateBytes = (width: number, height: number) => Math.ceil(width * height * 4 * 4 / 3);

export function upload(gl: WebGLRenderer, image: ImageBitmap, color: boolean, anisotropy = 4, texture = new Texture()) {
  texture.image = image;
  texture.flipY = false;
  texture.colorSpace = color ? SRGBColorSpace : NoColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = Math.min(anisotropy, gl.capabilities.getMaxAnisotropy());
  texture.needsUpdate = true;
  try {
    gl.initTexture(texture);
    return texture;
  } catch (error) {
    texture.dispose();
    throw error;
  } finally {
    // Context loss cancels the entire request. A retry revalidates its source.
    image.close();
  }
}


// getError immediately after every upload drains the Metal command queue,
// including unrelated work from the first frame. Poll only across frames.
// No busy waiting or additional render loop when the queue is empty.
export function transferFence(renderer: WebGLRenderer) {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const token = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!token) throw new RangeError('Fila de envio da GPU indisponível');
  let live = true;
  gl.flush();
  return {
    ready() {
      if (!live) return true;
      const status = gl.clientWaitSync(token, 0, 0);
      if (status === gl.WAIT_FAILED) throw new RangeError('Falha de sincronização da GPU');
      return status !== gl.TIMEOUT_EXPIRED;
    },
    dispose() {
      if (live) gl.deleteSync(token);
      live = false;
    },
  };
}

export function checkDevice(renderer: WebGLRenderer) {
  const context = renderer.getContext();
  if (context.isContextLost()) throw new Error('Contexto perdido');
  if (context.getError() === context.OUT_OF_MEMORY) throw new RangeError('Limite da GPU');
}
