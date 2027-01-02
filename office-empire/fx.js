// HDR pipeline: multisampled scene -> bloom -> ACES, grade and vignette.
import * as T from "../vendor/three-r170.module.min.js";
import { FullScreenQuad, UnrealBloomPass } from "../vendor/three-r170-addons.min.js";

export function makeFX(renderer) {
  const rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 });
  const bloom = new UnrealBloomPass(new T.Vector2(256, 256), 0.32, 0.55, 1.05);
  const quad = new FullScreenQuad(new T.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { map: { value: rt.texture }, warm: { value: 0 } },
    vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `uniform sampler2D map; uniform float warm; varying vec2 v;
      void main(){ vec3 c = texture2D(map, v).rgb; vec2 q = v - 0.5; c *= 1.0 - dot(q, q) * 0.42;
        c = mix(c, c * vec3(1.07, 0.99, 0.9), warm); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(mix(vec3(l), c, 1.1), 0.0);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const size = new T.Vector2();
  return {
    bloom: true, warm: quad.material.uniforms.warm,
    resize() { renderer.getDrawingBufferSize(size); rt.setSize(size.x, size.y); bloom.setSize(size.x / 2, size.y / 2); },
    render(scene, camera) {
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera);
      if (this.bloom) { const a = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; bloom.render(renderer, null, rt, 0, false); renderer.shadowMap.autoUpdate = a; }
      renderer.setRenderTarget(null); quad.render(renderer);
    },
  };
}
