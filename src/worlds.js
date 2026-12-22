// CineDeck worlds — parametric scenes the Gemini-written storyboard can stage.
// Each world is a pure function of the engine's beat state `s` (see cinematic-webgl-ppt SKILL.md):
// no accumulated state, so reverse, deep links and overview thumbnails keep working.
(function () {
  const MOODS = {
    //        sun dir (x,y,z)          sun colour            sky low               sky high              ink
    dawn:  { sun: [-0.4, 0.10, -1.0], sunC: [1.6, 0.95, 0.62], lo: [0.95, 0.62, 0.48], hi: [0.22, 0.28, 0.42] },
    noon:  { sun: [0.2, 0.55, -1.0],  sunC: [1.5, 1.38, 1.18], lo: [0.72, 0.80, 0.86], hi: [0.20, 0.36, 0.58] },
    dusk:  { sun: [0.3, 0.06, -1.0],  sunC: [1.9, 0.82, 0.38], lo: [1.05, 0.52, 0.30], hi: [0.12, 0.13, 0.24] },
    night: { sun: [0.1, 0.30, -1.0],  sunC: [0.55, 0.62, 0.80], lo: [0.07, 0.09, 0.14], hi: [0.01, 0.015, 0.035] },
    storm: { sun: [-0.2, 0.20, -1.0], sunC: [0.9, 0.92, 0.95], lo: [0.36, 0.38, 0.40], hi: [0.10, 0.11, 0.13] }
  };
  const moodOf = (spec, dflt) => MOODS[spec.mood] || MOODS[dflt];
  const v3 = (THREE, a) => new THREE.Vector3(a[0], a[1], a[2]);

  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  // ---- Shared typography layer: one headline per beat, living in the scene's light ----
  function textLayer(ctx, spec, { ink = "ink-light", layout } = {}) {
    const { dom, Ease } = ctx;
    const lay = spec.layout || layout || "bl";
    const pos = {
      tl: "left:118px;top:112px",
      bl: "left:118px;bottom:150px",
      center: "left:50%;top:50%;transform:translateX(-50%);text-align:center"
    }[lay];
    const baseY = lay === "center" ? "-50%" : "0px";
    const wrap = document.createElement("div");
    wrap.className = `cd-text ${ink} cd-${lay}`;
    wrap.setAttribute("style", `position:absolute;${pos};max-width:1300px`);
    wrap.innerHTML = spec.beats.map((b, i) => `
      <div class="cd-beat" data-i="${i}">
        ${b.num ? `<p class="cd-num">${esc(b.num)}</p>` : ""}
        <h1 class="cd-h">${esc(b.h)}</h1>
        ${b.sub ? `<p class="cd-sub">${esc(b.sub)}</p>` : ""}
      </div>`).join("");
    dom.appendChild(wrap);
    const els = [...wrap.querySelectorAll(".cd-beat")];
    return {
      el: wrap,
      update(s) {
        els.forEach((el, i) => {
          const k = i === s.beat ? s.k(i, 0.15, 1.25, Ease.out3 || Ease.smooth) : 0;
          el.style.opacity = k.toFixed(3);
          el.style.transform = `translateY(calc(${baseY} + ${((1 - k) * 26).toFixed(1)}px))`;
          el.style.filter = k < 0.999 ? `blur(${((1 - k) * 8).toFixed(1)}px)` : "none";
          el.style.visibility = k > 0.001 ? "visible" : "hidden";
        });
      }
    };
  }

  // Overall progress through a scene's beats, 0..1, pure in `s`.
  function arc(s, n, per = 2.4) {
    if (n <= 1) return s.k(0, 0, per * 1.6);
    let sum = 0;
    for (let i = 0; i < n; i++) sum += s.k(i, 0, per, (x) => x);
    return sum / n;
  }

  function fullscreenShader(THREE, fragmentShader, uniforms) {
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader,
      depthWrite: false, depthTest: false
    });
    scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
    return { scene, camera, mat };
  }

  const GLSL_COMMON = `
    precision highp float;
    varying vec2 vUv;
    float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
    float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y); }
    float fbm(vec2 q){ float s=0.,a=.5; mat2 m=mat2(.8,.6,-.6,.8); for(int i=0;i<5;i++){ s+=a*vnoise(q); q=m*q*2.03; a*=.5; } return s; }
    vec3 agx(vec3 x){ x *= 0.86; x = max(vec3(0.0), x - 0.004); return (x*(6.2*x+0.5))/(x*(6.2*x+1.7)+0.06); }
    float grain(vec2 uv, float t){ return hash12(uv*vec2(1920.,1080.) + fract(t)*97.) - 0.5; }
  `;

  const WORLDS = {};

  // ---------------- paper: the austere opener ----------------
  WORLDS.paper = function (ctx, spec) {
    const { THREE } = ctx;
    const u = { uTime: { value: 0 }, uAspect: { value: 16 / 9 }, uRule: { value: 0 }, uLight: { value: 0 } };
    const { scene, camera, mat } = fullscreenShader(THREE, GLSL_COMMON + `
      uniform float uTime, uAspect, uRule, uLight;
      void main(){
        vec2 uv = vUv; vec2 p = (uv - 0.5) * vec2(uAspect, 1.0);
        vec3 paper = vec3(0.953, 0.929, 0.886);
        float fib = fbm(uv * vec2(380., 60.)) * 0.5 + fbm(uv * vec2(60., 420.)) * 0.5;
        paper *= 0.975 + 0.035 * fib;
        // a slow window-light sweep crossing the sheet
        float sweep = smoothstep(0.55, 0.0, abs(p.x + p.y * 0.35 - mix(-1.4, 1.4, uLight)));
        paper *= 0.93 + 0.09 * sweep;
        paper *= 1.0 - 0.32 * pow(length(p * vec2(0.62, 0.95)), 2.4);
        // vermilion rule drawing in under the headline
        float rx = (uv.x - 0.0615) / 0.36;
        float rule = step(0.0, rx) * step(rx, uRule) * smoothstep(0.0022, 0.0, abs(uv.y - 0.255));
        vec3 col = mix(paper, vec3(0.84, 0.23, 0.16), rule);
        col += grain(uv, uTime) * 0.018;
        gl_FragColor = vec4(col, 1.0);
      }`, u);
    const text = textLayer(ctx, spec, { ink: "ink-dark", layout: "bl" });
    return {
      scene, camera,
      update(s) {
        u.uTime.value = s.t; u.uAspect.value = ctx.aspect;
        u.uRule.value = s.k(0, 0.4, 2.2, ctx.Ease.io3);
        u.uLight.value = (s.t * 0.035) % 1;
        text.update(s);
      }
    };
  };

  // ---------------- ocean: the engine's own raymarched starter scene ----------------
  WORLDS.ocean = function (ctx, spec) {
    const base = window.__CWGL_OCEAN.create(ctx);
    ctx.dom.innerHTML = ""; // drop the template's hard-coded headline
    const mat = base.scene.children[0].material;
    const text = textLayer(ctx, spec, { layout: "tl" });
    const n = spec.beats.length;
    return {
      scene: base.scene, camera: base.camera,
      update(s) {
        const fake = Object.assign({}, s, { k: () => 0 });
        base.update(fake);
        const k = arc(s, n);
        mat.uniforms.uOpen.value = ctx.lerp(0.14, 0.9, k);
        mat.uniforms.uChop.value = ctx.lerp(0.62, 1.15, k);
        text.update(s);
      }
    };
  };

  // ---------------- dunes: golden-hour sand ridges, low glide ----------------
  WORLDS.dunes = function (ctx, spec) {
    const { THREE } = ctx;
    const m = moodOf(spec, "dusk");
    const u = {
      uTime: { value: 0 }, uAspect: { value: 16 / 9 }, uFly: { value: 0 }, uLift: { value: 0 },
      uSun: { value: v3(THREE, m.sun).normalize() }, uSunC: { value: v3(THREE, m.sunC) }, uLo: { value: v3(THREE, m.lo) }, uHi: { value: v3(THREE, m.hi) }
    };
    const { scene, camera } = fullscreenShader(THREE, GLSL_COMMON + `
      uniform float uTime, uAspect, uFly, uLift; uniform vec3 uSun, uSunC, uLo, uHi;
      float fbm3(vec2 q){ float s=0.,a=.5; mat2 m=mat2(.8,.6,-.6,.8); for(int i=0;i<3;i++){ s+=a*vnoise(q); q=m*q*2.03; a*=.5; } return s; }
      float duneBase(vec2 p, out float w){
        vec2 q = p * 0.11;
        w = fbm3(q * 0.6) * 6.0;
        float r = 1.0 - abs(sin(q.x * 1.3 + q.y * 0.45 + w));
        return pow(r, 1.6) * 2.6 + fbm3(q * 0.35) * 3.4;
      }
      float duneH(vec2 p){ float w; return duneBase(p, w); }               // marching / shadows
      float duneHD(vec2 p){ float w; float h = duneBase(p, w);             // shading: + wind ripples
        return h + (vnoise(p * vec2(2.2, 0.7) + w) - 0.5) * 0.035; }
      vec3 sky(vec3 rd){
        float y = max(rd.y, 0.0); float s = max(dot(rd, uSun), 0.0);
        vec3 c = mix(uLo, uHi, pow(y, 0.5));
        c += uSunC * (pow(s, 8.0) * 0.35 + pow(s, 400.0) * 6.0);
        return c;
      }
      void main(){
        vec2 uv = (vUv - 0.5) * vec2(uAspect, 1.0);
        vec3 ro = vec3(0.0, 3.4 + uLift * 3.0, -uFly);
        ro.y = max(ro.y, duneH(ro.xz) + 1.2);
        vec3 ta = ro + vec3(0.25, -0.32 - uLift * 0.15, -1.0);
        vec3 fw = normalize(ta - ro), rt = normalize(cross(fw, vec3(0,1,0))), up = cross(rt, fw);
        vec3 rd = normalize(fw * 1.45 + uv.x * rt + uv.y * up);
        vec3 col = sky(rd);
        float t = 0.2; bool hit = false;
        for (int i = 0; i < 80; i++){
          vec3 p = ro + rd * t; float d = p.y - duneH(p.xz);
          if (d < 0.002 * t){ hit = true; break; }
          t += max(0.05, d * 0.6 + t * 0.004); if (t > 260.0) break;
        }
        if (hit){
          vec3 p = ro + rd * t; float e = 0.02 + t * 0.002;
          vec3 n = normalize(vec3(duneHD(p.xz - vec2(e,0)) - duneHD(p.xz + vec2(e,0)), 2.0*e, duneHD(p.xz - vec2(0,e)) - duneHD(p.xz + vec2(0,e))));
          float dif = max(dot(n, uSun), 0.0);
          // soft self-shadow along the sun ray
          float sh = 1.0; float st = 0.3;
          for (int k = 0; k < 10; k++){ vec3 q = p + uSun * st; float hh = q.y - duneH(q.xz); sh = min(sh, 7.0 * hh / st); st += 0.8 + st * 0.35; }
          sh = clamp(sh, 0.0, 1.0);
          vec3 sand = vec3(0.78, 0.52, 0.32);
          vec3 c = sand * (uSunC * dif * sh * 0.95 + uHi * 0.55 * (0.5 + 0.5 * n.y) + uLo * 0.12);
          c += uSunC * pow(max(dot(reflect(rd, n), uSun), 0.0), 40.0) * 0.08 * sh;
          float fog = 1.0 - exp(-t * 0.0105);
          col = mix(c, sky(vec3(rd.x, 0.02, rd.z)) * 0.95, fog);
        }
        float vig = 1.0 - 0.38 * pow(length(uv * vec2(0.75, 1.1)), 2.2);
        col *= vig;
        col = agx(col * 1.08) + grain(vUv, uTime) * 0.016;
        gl_FragColor = vec4(col, 1.0);
      }`, u);
    const text = textLayer(ctx, spec, { layout: "tl" });
    const n = spec.beats.length;
    return {
      scene, camera,
      update(s) {
        u.uTime.value = s.t; u.uAspect.value = ctx.aspect;
        u.uFly.value = s.t * 1.6 + arc(s, n) * 24.0;
        u.uLift.value = ctx.Ease.io3(arc(s, n));
        text.update(s);
      }
    };
  };

  // ---------------- aurora: curtains over a frozen lake ----------------
  WORLDS.aurora = function (ctx, spec) {
    const { THREE } = ctx;
    const u = { uTime: { value: 0 }, uAspect: { value: 16 / 9 }, uGlow: { value: 0 }, uMouse: { value: new THREE.Vector2() } };
    const { scene, camera } = fullscreenShader(THREE, GLSL_COMMON + `
      uniform float uTime, uAspect, uGlow; uniform vec2 uMouse;
      vec3 auroraCol(vec3 rd){
        vec3 acc = vec3(0.0);
        if (rd.y <= 0.0) return acc;
        for (int i = 0; i < 16; i++){
          float fi = float(i);
          float h = 0.9 + fi * 0.115;                     // layer height
          vec2 q = rd.xz / (rd.y + 0.02) * h * 0.5;
          float band = q.y * 0.55 + sin(q.x * 0.45 + uTime * 0.07 + fbm(q * 0.35 + uTime * 0.02) * 3.0) * 0.8;
          float curtain = exp(-pow((fract(band * 0.22) - 0.5) * 6.0, 2.0));
          float rays = 0.55 + 0.45 * vnoise(vec2(q.x * 7.0 + band * 3.0, uTime * 0.25));
          float a = curtain * rays * smoothstep(0.0, 4.0, fi) * (1.0 - fi / 16.0);
          vec3 c = mix(vec3(0.20, 1.0, 0.55), vec3(0.95, 0.32, 0.42), smoothstep(6.0, 15.0, fi));
          acc += c * a * 0.1;
        }
        return acc * smoothstep(0.0, 0.25, rd.y);
      }
      vec3 nightSky(vec3 rd){
        vec3 c = mix(vec3(0.020, 0.032, 0.055), vec3(0.004, 0.006, 0.016), pow(max(rd.y, 0.0), 0.6));
        vec2 sp = rd.xy / max(0.2, rd.z * -1.0 + 1.2) * 260.0;
        float st = hash12(floor(sp)); float tw = 0.6 + 0.4 * sin(uTime * 2.0 + st * 60.0);
        c += vec3(0.9, 0.92, 1.0) * step(0.9965, st) * tw * smoothstep(0.0, 0.2, rd.y) * 1.6;
        c += auroraCol(rd) * (0.25 + 1.35 * uGlow);
        return c;
      }
      void main(){
        vec2 uv = (vUv - 0.5) * vec2(uAspect, 1.0);
        vec3 ro = vec3(uMouse.x * 0.2, 1.2, 0.0);
        vec3 fw = normalize(vec3(0.0, 0.22 + uGlow * 0.08, -1.0)), rt = normalize(cross(fw, vec3(0,1,0))), up = cross(rt, fw);
        vec3 rd = normalize(fw * 1.2 + uv.x * rt + uv.y * up);
        vec3 col;
        // far ridge silhouette
        float ridge = 0.035 + 0.05 * fbm(vec2(rd.x / max(-rd.z, 0.2) * 2.5, 1.0)) ;
        if (rd.y > ridge) col = nightSky(rd);
        else if (rd.y > 0.0) {
          col = vec3(0.012, 0.018, 0.03) + auroraCol(vec3(rd.x, ridge + 0.02, rd.z)) * 0.08 * uGlow;
          float snow = smoothstep(ridge - 0.01, ridge, rd.y) * 0.0;
          col += snow;
        } else {
          // frozen lake: rippled mirror with ice cracks
          float t = -ro.y / rd.y; vec3 p = ro + rd * t;
          vec2 n2 = vec2(vnoise(p.xz * 3.0 + uTime * 0.05), vnoise(p.xz * 3.0 + 17.0)) - 0.5;
          vec3 rr = normalize(vec3(rd.x + n2.x * 0.01, -rd.y, rd.z + n2.y * 0.01));
          float fres = 0.18 + 0.82 * pow(1.0 - abs(rd.y), 5.0);
          float crack = smoothstep(0.035, 0.0, abs(fbm(p.xz * 0.9) - 0.5)) * exp(-t * 0.08);
          col = nightSky(rr) * fres * 0.9 + vec3(0.03, 0.05, 0.07) * crack;
          col = mix(col, vec3(0.012, 0.018, 0.03), smoothstep(10.0, 80.0, t));
        }
        col *= 1.0 - 0.35 * pow(length(uv * vec2(0.7, 1.1)), 2.0);
        col = agx(col * 1.25) + grain(vUv, uTime) * 0.014;
        gl_FragColor = vec4(col, 1.0);
      }`, u);
    const text = textLayer(ctx, spec, { layout: "bl" });
    const n = spec.beats.length;
    return {
      scene, camera,
      update(s) {
        u.uTime.value = s.t + 40.0; u.uAspect.value = ctx.aspect;
        u.uGlow.value = 0.15 + 0.85 * ctx.Ease.io3(arc(s, n));
        u.uMouse.value.set(s.mouse.x, s.mouse.y);
        text.update(s);
      }
    };
  };

  // ---------------- monolith: obsidian slab, fog, sweeping beam ----------------
  WORLDS.monolith = function (ctx, spec) {
    const { THREE } = ctx;
    const m = moodOf(spec, "storm");
    const u = {
      uTime: { value: 0 }, uAspect: { value: 16 / 9 }, uDolly: { value: 0 }, uBeam: { value: 0 }, uMouse: { value: new THREE.Vector2() },
      uLo: { value: v3(THREE, m.lo) }, uHi: { value: v3(THREE, m.hi) }, uSunC: { value: v3(THREE, m.sunC) }
    };
    const { scene, camera } = fullscreenShader(THREE, GLSL_COMMON + `
      uniform float uTime, uAspect, uDolly, uBeam; uniform vec2 uMouse; uniform vec3 uLo, uHi, uSunC;
      float sdBox(vec3 p, vec3 b){ vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - 0.015; }
      float map(vec3 p){ return sdBox(p - vec3(0.0, 1.6, 0.0), vec3(0.42, 1.6, 0.09)); }
      vec3 nrm(vec3 p){ vec2 e = vec2(0.002, 0.0); return normalize(vec3(map(p+e.xyy)-map(p-e.xyy), map(p+e.yxy)-map(p-e.yxy), map(p+e.yyx)-map(p-e.yyx))); }
      vec3 bg(vec3 rd){
        vec3 c = mix(uLo * 0.35, uHi * 0.6, smoothstep(-0.1, 0.5, rd.y));
        c += uSunC * 0.25 * pow(max(dot(rd, normalize(vec3(-0.6, 0.18, -1.0))), 0.0), 6.0);
        return c;
      }
      vec3 beamDir(){ float a = mix(-1.1, 0.55, uBeam); return normalize(vec3(sin(a), -0.28, -cos(a))); }
      vec3 shade(vec3 ro, vec3 rd, out float tHit){
        float t = 0.0; tHit = -1.0;
        for (int i = 0; i < 96; i++){ float d = map(ro + rd * t); if (d < 0.0008) { tHit = t; break; } t += d; if (t > 40.0) break; }
        vec3 L = -beamDir();
        if (tHit > 0.0){
          vec3 p = ro + rd * tHit, n = nrm(p);
          float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, -rd), 0.0), 5.0);
          vec3 refl = bg(reflect(rd, n));
          float spec = pow(max(dot(reflect(rd, n), L), 0.0), 90.0) * 5.0;
          float sheen = vnoise(p.xy * vec2(3.0, 40.0)) * 0.03;
          return vec3(0.008, 0.009, 0.012) + sheen + refl * fres * 0.9 + uSunC * spec * (0.35 + 0.65 * uBeam);
        }
        return bg(rd);
      }
      void main(){
        vec2 uv = (vUv - 0.5) * vec2(uAspect, 1.0);
        float dist = mix(9.5, 4.6, uDolly);
        vec3 ro = vec3(sin(uTime * 0.05) * 1.2 + uMouse.x * 0.4, 1.25 + uMouse.y * 0.15, dist);
        vec3 ta = vec3(0.0, 1.55, 0.0);
        vec3 fw = normalize(ta - ro), rt = normalize(cross(fw, vec3(0,1,0))), up = cross(rt, fw);
        vec3 rd = normalize(fw * mix(1.6, 1.9, uDolly) + uv.x * rt + uv.y * up);
        float th; vec3 col;
        if (rd.y < 0.0){
          // wet ground mirror
          float tg = -ro.y / rd.y; vec3 p = ro + rd * tg;
          float wet = 0.55 + 0.45 * fbm(p.xz * 0.6);
          vec2 jit = (vec2(vnoise(p.xz * 6.0), vnoise(p.xz * 6.0 + 9.0)) - 0.5) * 0.04 * (1.0 - wet);
          vec3 rr = normalize(reflect(rd, normalize(vec3(jit.x, 1.0, jit.y))));
          float tObj = 1e9; float d0 = map(ro + rd * 0.0);
          // object in front of the ground?
          float t = 0.0; for (int i = 0; i < 64; i++){ float d = map(ro + rd * t); if (d < 0.001) { tObj = t; break; } t += d; if (t > tg) break; }
          if (tObj < tg) col = shade(ro, rd, th);
          else {
            vec3 r = shade(p + vec3(0.0, 0.001, 0.0), rr, th);
            float fres = 0.08 + 0.9 * pow(1.0 - abs(rd.y), 4.0);
            col = mix(vec3(0.012, 0.012, 0.015), r, fres * wet);
            col = mix(col, bg(vec3(rd.x, 0.0, rd.z)), smoothstep(8.0, 34.0, tg));
          }
        } else col = shade(ro, rd, th);
        // volumetric beam + drifting fog
        vec3 L = beamDir();
        float fogAcc = 0.0;
        for (int i = 0; i < 24; i++){
          float tt = 0.4 + float(i) * 0.55; vec3 p = ro + rd * tt;
          vec3 src = vec3(-L.x, 0.0, -L.z) * 14.0 + vec3(0.0, 4.5, 0.0);
          vec3 toP = normalize(p - src);
          float cone = smoothstep(0.985, 0.998, dot(toP, L));
          float den = fbm(p.xz * 0.4 + vec2(uTime * 0.05, 0.0)) * smoothstep(3.5, 0.0, p.y);
          fogAcc += (cone * 0.6 + 0.04) * den;
        }
        col += uSunC * fogAcc * 0.05 * (0.4 + 0.6 * uBeam);
        col *= 1.0 - 0.4 * pow(length(uv * vec2(0.7, 1.1)), 2.2);
        col = agx(col * 1.3) + grain(vUv, uTime) * 0.02;
        gl_FragColor = vec4(col, 1.0);
      }`, u);
    const text = textLayer(ctx, spec, { layout: "bl" });
    const n = spec.beats.length;
    return {
      scene, camera,
      update(s) {
        const k = arc(s, n);
        u.uTime.value = s.t; u.uAspect.value = ctx.aspect;
        u.uDolly.value = ctx.Ease.io3(k);
        u.uBeam.value = ctx.clamp(k * 1.15, 0, 1);
        u.uMouse.value.set(s.mouse.x, s.mouse.y);
        text.update(s);
      }
    };
  };

  // ---------------- city: blocks rising at dusk, camera pulls back ----------------
  WORLDS.city = function (ctx, spec) {
    const { THREE } = ctx;
    const m = moodOf(spec, "dusk");
    const scene = new THREE.Scene();
    const skyLo = new THREE.Color().setRGB(m.lo[0] * 0.55, m.lo[1] * 0.55, m.lo[2] * 0.55);
    scene.background = skyLo;
    scene.fog = new THREE.FogExp2(skyLo, 0.012);
    const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.5, 600);
    scene.add(new THREE.HemisphereLight(new THREE.Color().setRGB(m.hi[0] * 2, m.hi[1] * 2, m.hi[2] * 2), 0x0b0b10, 0.9));
    const sun = new THREE.DirectionalLight(new THREE.Color().setRGB(m.sunC[0] / 1.9, m.sunC[1] / 1.9, m.sunC[2] / 1.9), 2.6);
    sun.position.set(m.sun[0] * 80, Math.max(m.sun[1], 0.08) * 120, m.sun[2] * 80);
    scene.add(sun);

    const N = 56, COUNT = N * N;
    const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0x2a2c33, roughness: 0.62, metalness: 0.25 });
    // lit windows: emissive bands computed in the shader from world height
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uWin = { value: 0 };
      mat.userData.sh = sh;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP; varying vec3 vLP;")
        .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWP = (modelMatrix * instanceMatrix * vec4(transformed,1.0)).xyz; vLP = transformed;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP; varying vec3 vLP; uniform float uWin;\nfloat h21(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }")
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          vec2 cell = floor(vec2(vWP.y * 2.2, (vWP.x + vWP.z) * 1.6));
          float side = step(0.02, abs(vLP.x - 0.0) ) ;
          float lit = step(0.62, h21(cell + floor(vWP.xz))) * step(fract(vWP.y * 2.2), 0.55) * step(0.3, fract((vWP.x + vWP.z) * 1.6));
          float notRoof = step(vLP.y, 0.985);
          totalEmissiveRadiance += vec3(1.0, 0.72, 0.42) * lit * notRoof * uWin * 1.6;`);
    };
    const mesh = new THREE.InstancedMesh(geo, mat, COUNT);
    const target = new Float32Array(COUNT), delay = new Float32Array(COUNT), px = new Float32Array(COUNT), pz = new Float32Array(COUNT), fw = new Float32Array(COUNT);
    let r = 1337; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < COUNT; i++) {
      const gx = (i % N) - N / 2, gz = Math.floor(i / N) - N / 2;
      const street = (gx % 7 === 0) || (gz % 6 === 0);
      const d = Math.hypot(gx, gz);
      px[i] = gx * 2.1; pz[i] = gz * 2.1;
      target[i] = street ? 0 : (0.6 + Math.pow(rnd(), 3.2) * 18) * Math.exp(-d / 22) + rnd() * 1.2;
      delay[i] = Math.min(0.85, d / 40 + rnd() * 0.12);
      fw[i] = 1.2 + rnd() * 0.6;
    }
    scene.add(mesh);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.MeshStandardMaterial({ color: 0x15161b, roughness: 0.35, metalness: 0.4 }));
    ground.rotation.x = -Math.PI / 2; scene.add(ground);
    const dummy = new THREE.Object3D();
    const text = textLayer(ctx, spec, { layout: "tl" });
    const n = spec.beats.length;
    return {
      scene, camera,
      update(s) {
        const k = arc(s, n);
        const grow = ctx.clamp(k * 1.25 + 0.08, 0, 1);
        for (let i = 0; i < COUNT; i++) {
          const g = ctx.Ease.io3(ctx.clamp((grow - delay[i] * 0.8) / 0.35, 0, 1));
          const h = Math.max(0.02, target[i] * g);
          dummy.position.set(px[i], 0, pz[i]);
          dummy.scale.set(fw[i], h, fw[i]);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        if (mat.userData.sh) mat.userData.sh.uniforms.uWin.value = ctx.clamp(k * 1.6, 0, 1);
        const dist = ctx.logLerp(14, 95, ctx.Ease.io3(k));
        const a = 0.7 + s.t * 0.035 + s.mouse.x * 0.1;
        camera.position.set(Math.cos(a) * dist, dist * 0.42 + 2.5, Math.sin(a) * dist);
        camera.lookAt(0, 2 + dist * 0.04, 0);
        camera.near = Math.max(0.1, dist * 0.01); camera.far = dist * 14; camera.updateProjectionMatrix();
        text.update(s);
      }
    };
  };

  // ---------------- swarm: grid -> sphere -> spiral ----------------
  WORLDS.swarm = function (ctx, spec) {
    const { THREE } = ctx;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07090d);
    const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 200);
    const COUNT = 12000;
    const geo = new THREE.BufferGeometry();
    const idx = new Float32Array(COUNT), rnd = new Float32Array(COUNT * 3);
    let r = 7; const R = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < COUNT; i++) { idx[i] = i; rnd[i * 3] = R(); rnd[i * 3 + 1] = R(); rnd[i * 3 + 2] = R(); }
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
    geo.setAttribute("aIdx", new THREE.BufferAttribute(idx, 1));
    geo.setAttribute("aRnd", new THREE.BufferAttribute(rnd, 3));
    const u = { uTime: { value: 0 }, uA: { value: 0 }, uB: { value: 0 }, uPx: { value: 1 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aIdx; attribute vec3 aRnd; uniform float uTime, uA, uB, uPx; varying float vA; varying vec3 vC;
        const float N = ${COUNT}.0;
        vec3 gridP(){ float side = 110.0; float x = mod(aIdx, side), y = floor(aIdx / side); return vec3((x - side*0.5) * 0.11, (y - N/side*0.5) * 0.11, 0.0); }
        vec3 sphereP(){ float phi = acos(1.0 - 2.0 * (aIdx + 0.5) / N); float th = 3.14159265 * (1.0 + sqrt(5.0)) * aIdx; float rr = 3.6 + (aRnd.x - 0.5) * 0.25; return rr * vec3(cos(th) * sin(phi), cos(phi), sin(th) * sin(phi)); }
        vec3 spiralP(){ float arm = floor(aRnd.y * 3.0); float d = pow(aRnd.x, 0.6) * 9.0; float a = d * 0.55 + arm * 2.094 + uTime * 0.06 * (1.0 - d / 12.0); vec3 p = vec3(cos(a) * d, (aRnd.z - 0.5) * 0.6 * exp(-d * 0.15), sin(a) * d); p.xz += (aRnd.yz - 0.5) * (0.4 + d * 0.08); return p; }
        void main(){
          vec3 p = mix(gridP(), sphereP(), uA);
          p = mix(p, spiralP(), uB);
          p += 0.04 * vec3(sin(uTime * 0.8 + aRnd.x * 40.0), cos(uTime * 0.7 + aRnd.y * 40.0), sin(uTime * 0.6 + aRnd.z * 40.0));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float sz = (0.6 + aRnd.z * 1.6) * uPx;
          gl_PointSize = sz * (22.0 / -mv.z);
          vA = 0.55 + 0.45 * sin(uTime * 1.3 + aRnd.x * 60.0);
          vC = mix(vec3(1.0, 0.74, 0.38), vec3(1.0, 0.92, 0.80), aRnd.y);
          if (aRnd.x > 0.985) vC = vec3(0.84, 0.23, 0.16) * 1.6;
        }`,
      fragmentShader: `
        varying float vA; varying vec3 vC;
        void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); float a = smoothstep(0.5, 0.0, r); a *= a; gl_FragColor = vec4(vC * a * vA * 0.9, a); }`
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    const text = textLayer(ctx, spec, { layout: "bl" });
    const n = spec.beats.length;
    return {
      scene, camera,
      update(s) {
        const k = arc(s, n);
        u.uTime.value = s.t;
        u.uA.value = ctx.Ease.io3(ctx.clamp(k * 2.0, 0, 1));
        u.uB.value = ctx.Ease.io3(ctx.clamp(k * 2.0 - 1.0, 0, 1));
        u.uPx.value = ctx.renderer.getPixelRatio();
        const dist = ctx.lerp(9.0, 15.5, ctx.Ease.io3(k));
        const a = s.t * 0.08 + s.mouse.x * 0.3;
        camera.position.set(Math.sin(a) * dist, 1.0 + u.uB.value * 5.5 + s.mouse.y * 0.8, Math.cos(a) * dist);
        camera.lookAt(0, 0, 0);
        text.update(s);
      }
    };
  };

  // ---------------- bars: every number gets a machine ----------------
  WORLDS.bars = function (ctx, spec) {
    const { THREE, dom } = ctx;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c0d10);
    scene.fog = new THREE.Fog(0x0c0d10, 18, 46);
    const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 200);
    scene.add(new THREE.HemisphereLight(0xc8d2e0, 0x101014, 0.55));
    const key = new THREE.DirectionalLight(0xffe2b8, 2.4); key.position.set(-6, 12, 8); scene.add(key);
    const rim = new THREE.DirectionalLight(0x9fb4ff, 0.9); rim.position.set(8, 5, -10); scene.add(rim);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x111216, roughness: 0.18, metalness: 0.6 }));
    floor.rotation.x = -Math.PI / 2; scene.add(floor);

    const data = spec.data, max = Math.max(...data.map((d) => d.value), 1e-9);
    const gap = 2.2, x0 = -((data.length - 1) * gap) / 2, H = 6.5;
    const peak = data.findIndex((d) => d.value === max);
    const bars = data.map((d, i) => {
      const accent = i === peak;
      const m = new THREE.MeshStandardMaterial({ color: accent ? 0xd63b29 : 0xe9e3d6, roughness: accent ? 0.35 : 0.55, metalness: 0.05, emissive: accent ? 0x2a0703 : 0x000000 });
      const g = new THREE.BoxGeometry(1.25, 1, 1.25); g.translate(0, 0.5, 0);
      const mesh = new THREE.Mesh(g, m); mesh.position.x = x0 + i * gap; scene.add(mesh);
      const pin = document.createElement("div");
      pin.className = "st-pin ink-light cd-pin";
      dom.appendChild(pin);
      return { mesh, pin, h: (d.value / max) * H, d };
    });
    const fmt = (v) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString() : (Math.round(v * 10) / 10).toString());
    const text = textLayer(ctx, spec, { layout: "tl" });
    const n = spec.beats.length;
    const tmp = new THREE.Vector3();
    return {
      scene, camera,
      update(s) {
        const k = arc(s, n, 2.0);
        bars.forEach((b, i) => {
          const g = ctx.Ease.io3(ctx.clamp(k * 1.6 - i * 0.08, 0, 1));
          const h = Math.max(0.02, b.h * g);
          b.mesh.scale.y = h;
          tmp.set(b.mesh.position.x, h + 0.35, 0);
          ctx.pin3D(b.pin, tmp, camera);
          b.pin.style.opacity = g > 0.05 ? "1" : "0";
          b.pin.innerHTML = `${esc(b.d.label)}<br><b>${fmt(b.d.value * g)}${esc(spec.unit || "")}</b>`;
        });
        const a = -0.35 + Math.sin(s.t * 0.06) * 0.12 + s.mouse.x * 0.08;
        const dist = ctx.lerp(19, 15, ctx.Ease.io3(k));
        camera.position.set(Math.sin(a) * dist, 4.2 + s.mouse.y * 0.5, Math.cos(a) * dist);
        camera.lookAt(0, 2.6, 0);
        text.update(s);
      }
    };
  };

  // ---------------- deck -> engine scene definitions ----------------
  function toScenes(deck) {
    return deck.scenes.map((spec, i) => ({
      id: `s${i + 1}-${spec.world}`,
      // The engine puts titles into the overview grid with innerHTML; headlines come from the share link.
      title: { zh: esc(spec.beats[0].h), en: esc(spec.beats[0].h) },
      enterWith: i === 0 ? "fade" : spec.enterWith,
      hud: spec.world === "paper" ? "#241d16" : "#ffffff",
      beats: spec.beats.map((b, j) => ({
        dur: 3.0, hold: 3.6 + Math.min(4, b.h.length / 22), page: `${i + 1}·${j + 1}`,
        notes: { zh: b.notes || b.h, en: b.notes || b.h }
      })),
      create(ctx) {
        const world = WORLDS[spec.world] || WORLDS.monolith;
        const inst = world(ctx, spec, deck);
        if (i === 0 && deck.meta && deck.meta.source === "gemini" && deck.meta.model) {
          const cred = document.createElement("p");
          cred.className = `st-source ${spec.world === "paper" ? "ink-dark" : "ink-light"}`;
          cred.style.cssText = "left:118px;bottom:64px";
          cred.textContent = `Storyboard written by ${deck.meta.model}`;
          ctx.dom.appendChild(cred);
        }
        return inst;
      }
    }));
  }

  window.CineDeckWorlds = { WORLDS, toScenes };
})();
