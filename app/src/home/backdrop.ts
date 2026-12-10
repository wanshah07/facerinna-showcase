/* The aurora shader behind the page, and the switch between it and the plain backdrop.
   Moved as it was from the inline script of index.html (lines 3685-4265 of the page before the move) into the
   Vite + TypeScript build. Behaviour is unchanged; types are added file by file from here. */
// @ts-nocheck
/* Run by index.ts, in the page's order, once the editable sections are read (see index.ts). */
export default function run() {
/* ── AURORA BACKDROP ──────────────────────────────────────────────────
   Vanilla port of the 21st.dev Shader Builder "Mesh drift" component
   (kk.tsx). The GLSL and the uniform recipe are the component's, verbatim;
   only React's lifecycle is rewritten — a plain init plus setActive(), so
   the shader costs nothing at all while another backdrop is selected.

   Three guards keep it honest on booth hardware: the render loop is gated
   on visibility, on the canvas being in view, and on the backdrop being
   the one on screen; the drawing buffer is capped by megapixel rather than
   by device pixel ratio; and prefers-reduced-motion freezes time so the
   field is painted once and left alone. */
(function(){
  const host=document.getElementById('shaderBg');
  if(!host) return;

  const VERT='attribute vec2 a_position;\nvoid main() {\n  gl_Position = vec4(a_position, 0.0, 1.0);\n}';

  const FRAG=`#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec3 u_colors[8];
// Seven packed vectors + eight colour vectors = 15 fragment uniform vectors,
// one below WebGL1's guaranteed minimum. Macros preserve the public u_* API.
uniform vec4 u_scene;      // resolution.xy, time, colour count
uniform vec4 u_shape;      // scale, intensity, paramA, warp
uniform vec4 u_surface;    // detail, contrast, brightness, saturation
uniform vec4 u_finish;     // hue, vignette, blur, grain
uniform vec4 u_transform;  // seed, rotation, drift, OKLab toggle
uniform vec4 u_space;      // offset.xy, pointer.xy
uniform vec4 u_cursor;

#define u_resolution u_scene.xy
#define u_time u_scene.z
#define u_colorCount u_scene.w
#define u_scale u_shape.x
#define u_intensity u_shape.y
#define u_paramA u_shape.z
#define u_warp u_shape.w
#define u_detail u_surface.x
#define u_contrast u_surface.y
#define u_brightness u_surface.z
#define u_saturation u_surface.w
#define u_hue u_finish.x
#define u_vignette u_finish.y
#define u_blur u_finish.z
#define u_grain u_finish.w
#ifdef GL_FRAGMENT_PRECISION_HIGH
#define u_seed u_transform.x
#else
// Keep hash inputs inside mediump's guaranteed ±2^14 range.
#define u_seed mod(u_transform.x, 31.0)
#endif
#define u_rotate u_transform.y
#define u_drift u_transform.z
#define u_oklab u_transform.w
#define u_offset u_space.xy
#define u_mouse u_space.zw
#define u_cursorPresence u_cursor.x
#define u_cursorEffect u_cursor.y
#define u_cursorStrength u_cursor.z
#define u_cursorRadius u_cursor.w

float hash21(vec2 p) {
#ifndef GL_FRAGMENT_PRECISION_HIGH
  p = mod(p, 31.0);
#endif
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

// Even, un-structured white noise for film grain (Dave Hoskins hash12). The
// multiply hash above is fine for value noise but shows a faint axis-aligned
// mesh at integer fragment coords, which reads as a net over flat areas.
float grainHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
#ifndef GL_FRAGMENT_PRECISION_HIGH
  p = mod(p, 31.0);
#endif
  float n = sin(dot(p, vec2(41.0, 289.0)));
  return fract(vec2(15731.743, 7892.321) * n);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(17.0, 9.2);
    a *= 0.5;
  }
  return v;
}

// --- OKLab colour mixing (perceptual), gated by u_oklab -----------------------
vec3 srgbToLinear(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)),
    step(0.04045, c));
}
vec3 linearToSrgb(vec3 c) {
  // max() guards the sRGB branch: out-of-gamut OKLab interpolations can send a
  // channel negative, and pow(negative, …) is NaN which mix()/step() would
  // then propagate. The linear branch clips such channels to 0 downstream.
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055,
    step(0.0031308, c));
}
vec3 linToOklab(vec3 c) {
  float l = 0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b;
  float m = 0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b;
  float s = 0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b;
  l = pow(max(l, 0.0), 1.0 / 3.0);
  m = pow(max(m, 0.0), 1.0 / 3.0);
  s = pow(max(s, 0.0), 1.0 / 3.0);
  return vec3(
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s);
}
vec3 oklabToLin(vec3 c) {
  float l = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;
  float m = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;
  float s = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;
  l = l * l * l; m = m * m * m; s = s * s * s;
  return vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s);
}
vec3 mixColour(vec3 a, vec3 b, float t) {
  if (u_oklab > 0.5) {
    vec3 la = linToOklab(srgbToLinear(a));
    vec3 lb = linToOklab(srgbToLinear(b));
    return clamp(linearToSrgb(oklabToLin(mix(la, lb, t))), 0.0, 1.0);
  }
  return mix(a, b, t);
}

// Mix through the recipe colours; x is clamped to 0..1. WebGL1 forbids
// dynamic uniform indexing in fragment shaders, hence the constant loop.
vec3 palette(float x) {
  float n = max(u_colorCount - 1.0, 1.0);
  float f = clamp(x, 0.0, 1.0) * n;
  vec3 col = u_colors[0];
  for (int i = 0; i < 7; i++) {
    if (float(i) < n)
      col = mixColour(col, u_colors[i + 1],
        smoothstep(0.0, 1.0, clamp(f - float(i), 0.0, 1.0)));
  }
  return col;
}

vec3 hueRotate(vec3 col, float a) {
  const mat3 toYIQ = mat3(0.299, 0.596, 0.211,
                          0.587, -0.274, -0.523,
                          0.114, -0.322, 0.312);
  const mat3 toRGB = mat3(1.0, 1.0, 1.0,
                          0.956, -0.272, -1.106,
                          0.621, -0.647, 1.703);
  vec3 yiq = toYIQ * col;
  float ca = cos(a), sa = sin(a);
  yiq = vec3(yiq.x, yiq.y * ca - yiq.z * sa, yiq.y * sa + yiq.z * ca);
  return toRGB * yiq;
}

vec3 shade(vec2 uv, vec2 p, float t) {
  vec3 acc = u_colors[0] * 0.15;
  float total = 0.15;
  for (int i = 0; i < 8; i++) {
    if (float(i) >= u_colorCount) break;
    float fi = float(i);
    vec2 c = vec2(
      sin(t * (0.21 + fi * 0.071) + fi * 2.4 + u_seed),
      cos(t * (0.17 + fi * 0.093) + fi * 1.7)) * (0.45 + u_intensity * 0.35);
    float w = exp(-dot(p - c, p - c) * 6.0);
    acc += u_colors[i] * w;
    total += w;
  }
  return acc / total;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  vec2 screenUv = uv;
  vec2 p = (gl_FragCoord.xy - 0.5 * u_resolution.xy)
    / min(u_resolution.x, u_resolution.y);
  float cursorMask = 0.0;

  // Cursor modes 1–3 are local distortions. Push shifts the same screen-space
  // coordinates before field transforms, so Zoom/Rotate don't change its feel.
  if (u_cursorPresence > 0.001) {
    // u_mouse is normalized to -1..1 in canvas space. Convert it to the same
    // aspect-corrected screen space as p so effects stay under the cursor.
    vec2 cursor = (0.5 * u_mouse * u_resolution.xy)
      / min(u_resolution.x, u_resolution.y);
    vec2 cursorDelta = p - cursor;
    if (u_cursorEffect < 0.5) {
      p += cursor * u_cursorPresence * u_cursorStrength * 0.55;
    } else {
      float cursorDistance = length(cursorDelta);
      vec2 cursorDirection = cursorDelta / max(cursorDistance, 0.0001);
      cursorMask = u_cursorPresence
        * (1.0 - smoothstep(0.0, u_cursorRadius, cursorDistance));
      if (u_cursorEffect < 1.5) {
        p -= cursorDirection * cursorMask * u_cursorStrength * 0.24;
      } else if (u_cursorEffect < 2.5) {
        float cursorAngle = cursorMask * u_cursorStrength * 2.2;
        float cc = cos(cursorAngle), cs = sin(cursorAngle);
        p = cursor + mat2(cc, -cs, cs, cc) * cursorDelta;
      } else if (u_cursorEffect < 3.5) {
        float ripple = sin(
          cursorDistance / max(u_cursorRadius, 0.001) * 18.0 - u_time * 5.0);
        p -= cursorDirection * ripple * cursorMask * u_cursorStrength * 0.07;
      }
    }
  }

  // Keep presets that read uv (rather than p) in the same warped space.
  uv = p * min(u_resolution.x, u_resolution.y) / u_resolution.xy + 0.5;
  p *= u_scale;
  // Field transform: rotate, pan, pointer push, slow drift.
  if (abs(u_rotate) > 0.0001) {
    float cr = cos(u_rotate), sr = sin(u_rotate);
    p = mat2(cr, -sr, sr, cr) * p;
  }
  p += u_offset;
  if (u_drift > 0.0001)
    p += u_drift * vec2(sin(u_time * 0.31), cos(u_time * 0.23));
  // Organic domain warp.
  if (u_warp > 0.0) {
    p += u_warp * (vec2(
      fbm(p * u_detail + u_seed),
      fbm(p * u_detail + vec2(5.2, 1.3))) - 0.5);
  }
  // Shade, with an optional soft 5-tap blur.
  vec3 col;
  if (u_blur > 0.0) {
    float e = u_blur;
    float pe = e * u_scale;
    vec2 uvE = vec2(e) * min(u_resolution.x, u_resolution.y) / u_resolution.xy;
    col  = shade(uv, p, u_time) * 0.36;
    col += shade(uv + vec2(uvE.x, 0.0), p + vec2(pe, 0.0), u_time) * 0.16;
    col += shade(uv - vec2(uvE.x, 0.0), p - vec2(pe, 0.0), u_time) * 0.16;
    col += shade(uv + vec2(0.0, uvE.y), p + vec2(0.0, pe), u_time) * 0.16;
    col += shade(uv - vec2(0.0, uvE.y), p - vec2(0.0, pe), u_time) * 0.16;
  } else {
    col = shade(uv, p, u_time);
  }
  // Post: contrast, saturation, hue, brightness, vignette, grain.
  if (abs(u_contrast - 1.0) > 0.0001)
    col = (col - 0.5) * u_contrast + 0.5;
  if (abs(u_saturation - 1.0) > 0.0001) {
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(luma), col, u_saturation);
  }
  if (abs(u_hue) > 0.0001)
    col = hueRotate(col, u_hue);
  if (abs(u_brightness) > 0.0001)
    col += u_brightness;
  if (u_vignette > 0.0001) {
    float vd = length(screenUv - 0.5) * 1.41421356;
    col *= 1.0 - u_vignette * smoothstep(0.35, 1.0, vd);
  }
  if (u_cursorPresence > 0.001 && u_cursorEffect > 3.5)
    col += (vec3(0.18) + col * 0.12) * cursorMask * u_cursorStrength;
  if (u_grain > 0.0001)
    col += (grainHash(
      gl_FragCoord.xy + vec2(u_seed * 17.0, u_seed * 31.0)) - 0.5) * u_grain;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

  const UNIFORMS={
    colors:[[0.011764705882352941,0.10980392156862745,0.14901960784313725],[0.10588235294117647,0.4235294117647059,0.6588235294117647],[0.35294117647058826,0.8235294117647058,0.9568627450980393],[0.9176470588235294,0.9764705882352941,1],[0.9176470588235294,0.9764705882352941,1],[0.9176470588235294,0.9764705882352941,1],[0.9176470588235294,0.9764705882352941,1],[0.9176470588235294,0.9764705882352941,1]],
    colorCount:4, scale:1.300, intensity:0.560, paramA:0.670, warp:0.192,
    detail:2.016, contrast:1.167, brightness:0.000, saturation:1.000,
    hue:0.0000, vignette:0.150, blur:0.0072, grain:0.098,
    seed:5069.0, rotate:2.7227, offsetX:0.090, offsetY:0.150, drift:0.148,
    cursorEnabled:true, cursorEffect:2.0, cursorStrength:0.730,
    cursorRadius:0.365, oklab:0.0, timeScale:-1.373
  };

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Frozen time still paints the field, just without the drift.
  const timeScale = reduce ? 0 : UNIFORMS.timeScale;

  const canvas=document.createElement('canvas');
  canvas.setAttribute('aria-hidden','true');
  host.insertBefore(canvas, host.firstChild);

  let gl=null;
  try{ gl=canvas.getContext('webgl',{antialias:false,alpha:false,
        powerPreference:'high-performance',preserveDrawingBuffer:false}); }
  catch(e){}
  if(!gl){                       // no WebGL: the CSS gradient is the backdrop
    canvas.remove();
    window.__auroraBg={setActive:function(){}, ok:false};
    return;
  }

  function compile(type,src){
    const s=gl.createShader(type);
    gl.shaderSource(s,src); gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){
      console.warn('Aurora backdrop shader:',gl.getShaderInfoLog(s));
      gl.deleteShader(s); return null;
    }
    return s;
  }
  const vs=compile(gl.VERTEX_SHADER,VERT), fs=compile(gl.FRAGMENT_SHADER,FRAG);
  const program=(vs&&fs)?gl.createProgram():null;
  if(program){
    gl.attachShader(program,vs); gl.attachShader(program,fs);
    gl.linkProgram(program);
    gl.deleteShader(vs); gl.deleteShader(fs);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
      console.warn('Aurora backdrop link:',gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      canvas.remove();
      window.__auroraBg={setActive:function(){}, ok:false};
      return;
    }
  } else {
    canvas.remove();
    window.__auroraBg={setActive:function(){}, ok:false};
    return;
  }
  gl.useProgram(program);

  const buf=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buf);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1, 3,-1, -1,3]),gl.STATIC_DRAW);
  const loc=gl.getAttribLocation(program,'a_position');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);

  const uni={
    colors:gl.getUniformLocation(program,'u_colors'),
    scene:gl.getUniformLocation(program,'u_scene'),
    shape:gl.getUniformLocation(program,'u_shape'),
    surface:gl.getUniformLocation(program,'u_surface'),
    finish:gl.getUniformLocation(program,'u_finish'),
    transform:gl.getUniformLocation(program,'u_transform'),
    space:gl.getUniformLocation(program,'u_space'),
    cursor:gl.getUniformLocation(program,'u_cursor')
  };
  const flat=[]; UNIFORMS.colors.forEach(c=>{ flat.push(c[0],c[1],c[2]); });
  gl.uniform3fv(uni.colors,new Float32Array(flat));
  gl.uniform4f(uni.shape,UNIFORMS.scale,UNIFORMS.intensity,UNIFORMS.paramA,UNIFORMS.warp);
  gl.uniform4f(uni.surface,UNIFORMS.detail,UNIFORMS.contrast,UNIFORMS.brightness,UNIFORMS.saturation);
  gl.uniform4f(uni.finish,UNIFORMS.hue,UNIFORMS.vignette,UNIFORMS.blur,UNIFORMS.grain);
  gl.uniform4f(uni.transform,UNIFORMS.seed,UNIFORMS.rotate,UNIFORMS.drift,UNIFORMS.oklab);
  gl.uniform4f(uni.cursor,0,UNIFORMS.cursorEffect,UNIFORMS.cursorStrength,UNIFORMS.cursorRadius);

  let targetX=0,targetY=0,targetPresence=0;
  let mouseX=0,mouseY=0,cursorPresence=0;
  let pointerKnown=false,pointerClientX=0,pointerClientY=0;
  let bounds=canvas.getBoundingClientRect();
  let raf=0,lastNow=null;
  let visible=document.visibilityState==='visible';
  let inView=true, active=false;
  const start=performance.now();
  const timeAnimated=Math.abs(timeScale)>0.0001;

  /* The drawing buffer is capped by area, not by devicePixelRatio: the cost
     of this shader is per-fragment, so a 4K TV and a 3× phone both need a
     ceiling. Phones get a tighter one — they have the least fill rate and
     the smallest screen to hide the softening on.

     The fixed ceiling alone is a guess about hardware we don't get to see,
     and a booth machine that can't hit it would just stutter all day. So
     the ceiling is also governed by measured frame time: if the rolling
     average slips past ~24ms the buffer steps down and the field is drawn
     at lower resolution and scaled up. The field is a smooth gradient, so
     that costs a little softness and nothing else — far cheaper than a
     visible stutter behind the products. */
  let quality=1;              // multiplier on the pixel ceiling, 1 → 0.08
  let frameEma=0, warmup=0, gaveUp=false;
  const QUALITY_FLOOR=0.08, SLOW_MS=24, HOPELESS_MS=45;
  function maxPixels(){
    const base = matchMedia('(max-width:700px)').matches ? 1200000 : 2000000;
    return base*quality;
  }
  function resizeCanvas(){
    const dpr=Math.min(window.devicePixelRatio||1,2);
    const rawWidth=Math.max(1,Math.round(bounds.width*dpr));
    const rawHeight=Math.max(1,Math.round(bounds.height*dpr));
    const pixelScale=Math.min(1,Math.sqrt(maxPixels()/Math.max(1,rawWidth*rawHeight)));
    const width=Math.max(1,Math.round(rawWidth*pixelScale));
    const height=Math.max(1,Math.round(rawHeight*pixelScale));
    if(canvas.width!==width||canvas.height!==height){
      canvas.width=width; canvas.height=height;
      gl.viewport(0,0,width,height);
    }
  }
  function requestRender(){
    if(!gaveUp&&active&&visible&&inView&&raf===0) raf=requestAnimationFrame(render);
  }
  /* The safety net. #shaderBg carries the same palette as a CSS gradient, so
     dropping the canvas leaves a still version of the same sky rather than a
     hole — and the switch, the dark theme and the rest of the page carry on
     exactly as they were. */
  function giveUp(){
    if(gaveUp) return;
    gaveUp=true;
    if(raf!==0){ cancelAnimationFrame(raf); raf=0; }
    canvas.remove();
    document.body.classList.add('aurora-static');
    const lose=gl.getExtension('WEBGL_lose_context');
    if(lose) lose.loseContext();
  }
  function updatePointerTarget(){
    if(!pointerKnown) return;
    if(bounds.width===0||bounds.height===0) return;
    const inside = pointerClientX>=bounds.left && pointerClientX<=bounds.right &&
                   pointerClientY>=bounds.top  && pointerClientY<=bounds.bottom;
    if(!inside){ targetPresence=0; requestRender(); return; }
    const nextX=((pointerClientX-bounds.left)/bounds.width)*2-1;
    const nextY=-(((pointerClientY-bounds.top)/bounds.height)*2-1);
    if(targetPresence===0&&cursorPresence<0.01){ mouseX=nextX; mouseY=nextY; }
    targetX=nextX; targetY=nextY; targetPresence=1;
    requestRender();
  }
  function onPointerMove(event){
    if(!active) return;                   // don't even measure while hidden
    pointerKnown=true;
    pointerClientX=event.clientX; pointerClientY=event.clientY;
    bounds=canvas.getBoundingClientRect();
    updatePointerTarget();
  }
  function onPointerLeave(){ pointerKnown=false; targetPresence=0; requestRender(); }
  function updateLayout(){
    bounds=canvas.getBoundingClientRect();
    resizeCanvas(); updatePointerTarget(); requestRender();
  }
  addEventListener('resize',updateLayout);
  if(UNIFORMS.cursorEnabled){
    addEventListener('pointermove',onPointerMove,{passive:true});
    addEventListener('pointercancel',onPointerLeave);
    addEventListener('blur',onPointerLeave);
    document.documentElement.addEventListener('pointerleave',onPointerLeave);
    // (the component also re-measured on every scroll; this canvas is
    //  position:fixed, so its box never moves and that listener is dead cost)
  }
  if(typeof ResizeObserver!=='undefined') new ResizeObserver(updateLayout).observe(canvas);
  if(typeof IntersectionObserver!=='undefined'){
    new IntersectionObserver(function(entries){
      const e=entries[0];
      inView=e?e.isIntersecting:true;
      if(inView) requestRender();
      else if(raf!==0){ cancelAnimationFrame(raf); raf=0; lastNow=null; }
    }).observe(canvas);
  }
  document.addEventListener('visibilitychange',function(){
    visible=document.visibilityState==='visible';
    if(visible) requestRender();
    else if(raf!==0){ cancelAnimationFrame(raf); raf=0; lastNow=null; }
  });

  function render(now){
    raf=0;
    if(!active||!visible||!inView) return;
    const dt=lastNow===null?0:Math.min((now-lastNow)/1000,0.1);
    // Give the first frames away: shader link, first paint and the page's
    // own start-up all land in them and say nothing about steady state.
    if(lastNow!==null){
      if(warmup<20){ warmup++; }
      else {
        frameEma = frameEma===0 ? (now-lastNow) : frameEma*0.9+(now-lastNow)*0.1;
        if(frameEma>SLOW_MS && quality>QUALITY_FLOOR){
          quality=Math.max(QUALITY_FLOOR, quality*0.55);
          frameEma=0; warmup=0;          // re-measure at the new resolution
        } else if(frameEma>HOPELESS_MS && quality<=QUALITY_FLOOR){
          // Hardware that cannot draw this even at a quarter-scale buffer —
          // an old booth PC, a software renderer. A stuttering backdrop is
          // worse than none, so hand over to the CSS gradient for good.
          giveUp(); return;
        }
      }
    }
    lastNow=now;
    const follow=1-Math.exp(-12*dt);
    mouseX+=(targetX-mouseX)*follow;
    mouseY+=(targetY-mouseY)*follow;
    cursorPresence+=(targetPresence-cursorPresence)*follow;
    resizeCanvas();
    gl.uniform4f(uni.scene,canvas.width,canvas.height,
      ((now-start)/1000)*timeScale,UNIFORMS.colorCount);
    gl.uniform4f(uni.space,UNIFORMS.offsetX,UNIFORMS.offsetY,mouseX,mouseY);
    gl.uniform4f(uni.cursor,UNIFORMS.cursorEnabled?cursorPresence:0,
      UNIFORMS.cursorEffect,UNIFORMS.cursorStrength,UNIFORMS.cursorRadius);
    gl.drawArrays(gl.TRIANGLES,0,3);
    const pointerSettling =
      Math.abs(targetX-mouseX)>0.001 ||
      Math.abs(targetY-mouseY)>0.001 ||
      Math.abs(targetPresence-cursorPresence)>0.001;
    if(timeAnimated||pointerSettling) requestRender();
    else lastNow=null;
  }

  window.__auroraBg={
    ok:true,
    stats:function(){ return {quality:quality, frameMs:+frameEma.toFixed(2),
      w:canvas.width, h:canvas.height, active:active, gaveUp:gaveUp}; },
    setActive:function(on){
      on=!!on;
      if(on===active) return;
      active=on;
      if(on){ updateLayout(); }
      else if(raf!==0){ cancelAnimationFrame(raf); raf=0; lastNow=null; }
    }
  };
})();

/* ── BACKDROP SWITCH ──────────────────────────────────────────────────
   Which sky is up is a page-level decision, so it lives here rather than
   inside the Three.js shelf: the booth laptop that loses the CDN for a
   moment still gets its backdrop, its dark theme and a working switch.
   The shelf subscribes with onChange() for the parts that need a scene. */
(function(){
  const MODES={radial:{dark:false}, aurora:{dark:true}};
  const hooks=[];
  let current=null;

  function set(mode){
    if(!MODES[mode]) mode='radial';
    current=mode;
    const dark=MODES[mode].dark;
    // everything that has to invert for a dark sky keys off these two
    // classes, so a new mode only has to declare whether it is dark
    document.body.classList.toggle('space-theme', dark);
    document.body.classList.toggle('aurora-theme', mode==='aurora');
    document.body.classList.toggle('radial-theme', mode==='radial');
    document.documentElement.classList.toggle('aurora-bg', mode==='aurora');
    document.documentElement.classList.toggle('radial-bg', mode==='radial');
    // the shader is the one backdrop that burns GPU when nobody can see it
    if(window.__auroraBg) window.__auroraBg.setActive(mode==='aurora');
    const ctl=document.getElementById('shelfBg');
    if(ctl) ctl.querySelectorAll('button[data-bg]').forEach(b=>
      b.setAttribute('aria-pressed', String(b.dataset.bg===mode)));
    for(let i=0;i<hooks.length;i++){ try{ hooks[i](mode,dark); }catch(e){} }
    try{ localStorage.setItem('facerinna:bg', mode); }catch(e){}
  }

  const ctl=document.getElementById('shelfBg');
  if(ctl) ctl.addEventListener('click', function(e){
    const b=e.target.closest('button[data-bg]');
    if(b) set(b.dataset.bg);
  });

  window.__bgMode={
    set:set,
    get:function(){ return current; },
    onChange:function(fn){ hooks.push(fn); if(current) fn(current, MODES[current].dark); }
  };

  // a booth machine that picked Forest or Space last week no longer has
  // either to open on, and set() drops it back to the light ground
  let saved='radial';
  try{ saved=localStorage.getItem('facerinna:bg')||'radial'; }catch(e){}
  set(saved);
})();
}
