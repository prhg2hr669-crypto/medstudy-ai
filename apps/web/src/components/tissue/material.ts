import * as THREE from 'three';
import { SLOPE, tissueDetail } from './detail';

/**
 * How living tissue looks: a moist surface whose colour, shadow in the folds
 * and kind of relief come from the vertices, and whose fine detail comes from
 * the volumes of detail.ts, fixed to the tissue and not to the screen.
 *
 * Geometry attributes, bytes from 0 to 1:
 *   tint  colour (square root of the linear value) and, last, the light that reaches the place
 *   kind  from vessel wall (0) to muscle with visible fibres (1); the light without the fat that covers
 *         the place; how much light comes through the wall; and what touches the place: fat (0), nothing
 *         (0.5), or (1) the blood of a cavity, and for a thin vessel the tissue it runs in
 *   wave  when an impulse that runs through the tissue reaches the place (optional)
 */

export interface TissueFibres {
  /** The fibres turn around this axis while they go along it. */
  origin: THREE.Vector3;
  axis: THREE.Vector3;
  /** Radians per centimetre. */
  twist: number;
}

const DECLARE = /* glsl */ `
varying vec3 vRest;
varying vec3 vRestNormal;
varying vec4 vTint;
varying vec4 vKind;
varying float vWave;
`;

const VERTEX_HEAD = /* glsl */ `
attribute vec4 tint;
attribute vec4 kind;
attribute float wave;
${DECLARE}
#ifdef SLICED
uniform vec2 uInside;
uniform float uFat;
uniform float uThread;
#endif
`;

/** How deep fat and thin vessels sink into the walls they lie on, cm. */
const SUNK = 0.08;

const PLACED = /* glsl */ `
#include <project_vertex>
#ifdef SLICED
// The far side of a wall, seen from within through the cut, is drawn a little nearer: it covers what sinks into it from outside.
if (uInside.y > .5 && uFat + uThread < .5) {
  vec3 sight = normalize(mvPosition.xyz);
  float away = dot(normalize(transformedNormal), sight);
  float nearer = ${SUNK.toFixed(2)} * length(modelViewMatrix[0].xyz) * smoothstep(0., .1, away) / max(.25, away);
  gl_Position = projectionMatrix * vec4(mvPosition.xyz - nearer * sight, 1.);
}
#endif
`;

const HEAD = /* glsl */ `
${DECLARE}
uniform mat4 modelViewMatrix;
uniform highp sampler3D uSoft;
uniform highp sampler3D uCells;
uniform vec3 uAxisOrigin;
uniform vec3 uAxis;
uniform float uTwist;
uniform vec4 uPaint;
uniform vec4 uGlow;
uniform float uRelief;
uniform float uFat;
uniform float uBare;
uniform float uLit;
uniform float uGhost;
uniform float uThread;
uniform vec3 uSpark;
uniform vec2 uNow;
#ifdef SLICED
uniform vec3 uSlice;
uniform vec2 uInside;
uniform vec3 uFlesh;
uniform vec3 uFleshInFront;
uniform vec4 uCover;
uniform vec4 uBed;
bool inFlesh;
#endif

// Height in x, slope per centimetre in yzw, of a pattern repeated every 1/f centimetres.
vec4 relief(highp sampler3D volume, vec3 p, float f) {
  vec4 t = texture(volume, p * f) * 2. - 1.;
  return vec4(t.x, t.yzw * f * ${SLOPE.toFixed(1)});
}
vec3 turned(vec3 v, float angle) {
  float c = cos(angle);
  return v * c + cross(uAxis, v) * sin(angle) + uAxis * dot(uAxis, v) * (1. - c);
}
// The same along fibres that wind around the axis: narrow across them, long along them.
vec4 fibres(vec3 p, float across, float along) {
  vec3 q = p - uAxisOrigin;
  float h = dot(q, uAxis);
  float angle = uTwist * h;
  vec3 r = turned(q, angle);
  vec4 t = texture(uSoft, r * across + uAxis * h * (along - across)) * 2. - 1.;
  vec3 g = t.yzw * ${SLOPE.toFixed(1)};
  vec3 slope = across * (turned(g, -angle) + uAxis * uTwist * dot(cross(uAxis, r), g)) + (along - across) * uAxis * dot(uAxis, g);
  return vec4(t.x, slope);
}
// How much of a lamp reaches a place that sees the sky in a cone around its normal, the wider the more light gets there.
float reaches(vec3 lamp, vec3 n, float light) {
  float edge = sqrt(1. - clamp(light, 0., 1.));
  return smoothstep(edge - .35, edge, dot(lamp, n));
}
`;

const COLOUR = /* glsl */ `
vec3 tissueSlope = vec3(0.);
float lining = max(0., 2. * vKind.w - 1.) * (1. - uThread);
float lit = uLit;
#ifdef SLICED
// Light comes into a cavity that is cut open.
lit = max(lit, lining);
#endif
float tissueLight = mix(mix(vTint.a, vKind.y, uBare), 1. - .5 * lining, lit);
#ifdef SLICED
// The walls are solid: where one sees a side of them from within, there is the face of the cut.
inFlesh = (gl_FrontFacing ? uInside.x : uInside.y) > .5;
vec3 flesh = gl_FrontFacing ? uFleshInFront : uFlesh;
// What lies under the fat, or deep in the muscle, can be seen only where these are cut.
if (gl_FrontFacing && !inFlesh) {
  vec4 around = vKind.w < .25 ? uCover : vKind.w > .75 ? uThread * uBed : vec4(0.);
  if (around.a > .5) {
    inFlesh = true;
    flesh = around.rgb;
  }
}
if (inFlesh) tissueLight = 1.;
#endif
float tissueRough = 0.;
vec3 tissueColour = vTint.rgb * vTint.rgb;
#ifdef DETAIL
{
  vec4 large = relief(uSoft, vRest, .115);
  vec4 middle = relief(uSoft, vRest + 3.7, .52);
  vec4 small = relief(uSoft, vRest + 1.3, 1.9);
  float family = (2. * vKind.x - 1.) * (1. - uFat);
  float muscle = max(0., family), vessel = max(0., -family), fat = uFat;
  vec4 fibre = fibres(vRest, 1.15, .13);
  vec4 thread = fibres(vRest + 5.1, 2.9, .3);
  vec4 lobule = relief(uCells, vRest + .07 * middle.xzw / 8., .40);
  vec4 grain = relief(uCells, vRest + 2.9, .93);
  // Fibres show in some places more than in others.
  float seen = .3 + .7 * smoothstep(-.5, .7, middle.x + .6 * large.x);
  float muscleHeight = seen * (.5 * fibre.x + .24 * thread.x) + .3 * middle.x;
  vec3 muscleSlope = seen * (.5 * fibre.yzw + .24 * thread.yzw) + .3 * middle.yzw;
  float fatHeight = .62 * lobule.x + .22 * grain.x + .3 * middle.x;
  vec3 fatSlope = .62 * lobule.yzw + .22 * grain.yzw + .3 * middle.yzw;
  float wallHeight = .35 * middle.x + .2 * small.x;
  vec3 wallSlope = .35 * middle.yzw + .2 * small.yzw;
  float other = max(0., 1. - muscle - fat - vessel);
  tissueSlope = .020 * muscle * muscleSlope + .026 * fat * fatSlope + .010 * vessel * wallSlope + .022 * other * (wallSlope + .4 * middle.yzw);
  float height = muscle * muscleHeight + fat * fatHeight + (vessel + other) * wallHeight;
  tissueColour *= 1. + .30 * large.x + .20 * height;
  // Redder where there is more blood, paler where the outer sheet is thicker.
  tissueColour = mix(tissueColour, tissueColour * vec3(1.22, .92, .86), smoothstep(-.1, .8, large.x + .6 * middle.x) * (1. - fat));
  tissueColour = mix(tissueColour, vec3(.60, .33, .27), (.10 * muscle + .05 * other) * smoothstep(-.1, 1., middle.x - large.x));
  tissueColour = mix(tissueColour, tissueColour * vec3(.80, .52, .34), fat * (.42 * (1. - smoothstep(-.95, .2, lobule.x)) + .35 * smoothstep(.0, .9, large.x - .4 * middle.x)));
  tissueColour = max(tissueColour, 0.);
  tissueRough = .05 * height - .04 * fat;
}
#endif
tissueColour = mix(tissueColour, uPaint.rgb * (.82 + .9 * dot(tissueColour, vec3(.3, .5, .2))), uPaint.a);
// A light along the edges would drown a thin vessel: it takes the colour instead.
tissueColour = mix(tissueColour, uGlow.rgb, uThread * min(1., 1.7 * uGlow.a));
#ifdef SLICED
if (inFlesh) tissueColour = flesh * (.92 + .5 * dot(tissueColour, vec3(.3, .5, .2)));
#endif
diffuseColor.rgb = tissueColour;
`;

const NORMAL = /* glsl */ `
#ifdef DETAIL
{
  vec3 n = normalize(vRestNormal);
  vec3 slope = uRelief * (tissueSlope - n * dot(n, tissueSlope));
  // The organ can be shown at any size: slopes stay the same.
  normal = normalize(normal - (modelViewMatrix * vec4(slope, 0.)).xyz / length(modelViewMatrix[0].xyz) * faceDirection);
}
#endif
#ifdef SLICED
if (inFlesh) normal = -normalize((viewMatrix * vec4(uSlice, 0.)).xyz);
#endif
`;

/** The face of a cut lies in front of what is drawn there: no shadow of the walls falls on it. */
const LIGHTS = `
#ifdef SLICED
bool shaded = receiveShadow && !inFlesh;
#else
bool shaded = receiveShadow;
#endif
${THREE.ShaderChunk.lights_fragment_begin
  .replaceAll('receiveShadow', 'shaded')
  .replaceAll('RE_Direct( directLight', 'directLight.color *= reaches(directLight.direction, geometryNormal, tissueLight);\nRE_Direct( directLight')}
`;

/** Shells lie over each other five or six deep: in a light scene the soft boxes give them only this much light, the same all around. */
const REFLECTIONS = /* glsl */ `
#if defined(SHELL) && !defined(DETAIL)
iblIrradiance += vec3(.55, .57, .6);
#else
#include <lights_fragment_maps>
#endif
`;

const LIGHT = /* glsl */ `
{
  float open = smoothstep(0., .95, tissueLight);
  reflectedLight.indirectDiffuse *= mix(vec3(open), sqrt(vec3(open)), diffuseColor.rgb);
  reflectedLight.indirectSpecular *= open * open;
  #ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect *= open * open;
  #endif
}
`;

const LAST = /* glsl */ `
{
  float edge = 1. - abs(dot(normal, normalize(vViewPosition)));
  // Light that comes through thin walls, and through the edge of a soft body.
  outgoingLight += tissueColour * vec3(1., .42, .34) * (.16 * edge * edge * edge + .1 * vKind.z) * tissueLight;
  outgoingLight += uGlow.rgb * uGlow.a * (1. - .75 * uThread) * (.14 + 1.5 * edge * edge);
  // The impulse lights each place as it passes, and the place fades after it.
  float since = uNow.x - vWave;
  outgoingLight += uSpark * uNow.y * smoothstep(0., 5., since) * exp(-max(0., since - 5.) / 16.) * (.55 + .6 * edge);
  outgoingLight += uGhost * edge * edge * edge * diffuseColor.rgb * 1.4;
  diffuseColor.a *= mix(1., mix(.07, .85, pow(edge, 1.8)), uGhost);
}
#include <opaque_fragment>
`;

/** What can change while a tissue is on screen. */
export class TissueUniforms {
  /** Colour that replaces that of the tissue, and how much of it. */
  readonly uPaint = { value: new THREE.Vector4(0, 0, 0, 0) };
  /** Light that comes from the tissue itself, for what is pointed at or selected; its strength last. */
  readonly uGlow = { value: new THREE.Vector4(0, 0, 0, 0) };
  readonly uRelief = { value: 1 };
  /** Fat instead of muscle or vessel wall. */
  readonly uFat = { value: 0 };
  /** The fat that covers the tissue is away. */
  readonly uBare = { value: 0 };
  /** Lights up the shadows, for a part shown without what was around it. */
  readonly uLit = { value: 0 };
  /** From a solid body to a shell one can see through. */
  readonly uGhost = { value: 0 };
  /** Light of an impulse that runs through the tissue. */
  readonly uSpark = { value: new THREE.Color(1, 0.62, 0.14) };
  /** Where the impulse is now, in the unit of `wave`, and its strength. */
  readonly uNow = { value: new THREE.Vector2(0, 0) };
  /** Where the organ is cut open: the side that stays, as a direction in the world. */
  readonly uSlice = { value: new THREE.Vector3(0, 0, 1) };
  /** Whether what one sees there from the front of the faces, and from their back, is the inside of the tissue: neither, for a thin sheet. */
  readonly uInside = { value: new THREE.Vector2(0, 1) };
  /** Colour of the tissue behind the faces, and in front of them if there is another. */
  readonly uFlesh = { value: new THREE.Color(0.42, 0.085, 0.065) };
  readonly uFleshInFront = { value: new THREE.Color(0.42, 0.085, 0.065) };
  /** Colour of the fat that covers the tissue, and of the tissue a thin vessel runs in; the last number is 1 where these are drawn. */
  readonly uCover = { value: new THREE.Vector4(0, 0, 0, 0) };
  readonly uBed = { value: new THREE.Vector4(0, 0, 0, 0) };
  /** 1 for a thin vessel or bundle, that runs in other tissues. */
  readonly uThread = { value: 0 };
}

export class TissueMaterial extends THREE.MeshPhysicalMaterial {
  readonly tissue = new TissueUniforms();
  private uncut: THREE.Side;

  constructor(
    private readonly fibres: TissueFibres,
    parameters: THREE.MeshPhysicalMaterialParameters = {},
  ) {
    super({
      roughness: 0.44,
      clearcoat: 0.3,
      clearcoatRoughness: 0.27,
      ior: 1.4,
      specularIntensity: 0.6,
      ...parameters,
    });
    this.uncut = this.side;
    this.fine = true;
  }

  /** The relief of the tissue: without it drawing is much lighter. */
  set fine(on: boolean) {
    if (on === this.fine) return;
    if (on) this.defines = { ...this.defines, DETAIL: '' };
    else delete this.defines!.DETAIL;
    this.needsUpdate = true;
  }
  get fine() {
    return this.defines?.DETAIL !== undefined;
  }

  /** A shell one can see through, or a solid body; `uGhost` says how thin the shell is. */
  set shell(on: boolean) {
    if (on === this.transparent) return;
    this.transparent = on;
    this.depthWrite = !on;
    if (on) this.defines = { ...this.defines, SHELL: '' };
    else delete this.defines!.SHELL;
    this.needsUpdate = true;
  }

  /** Side of the faces that is drawn while the organ is whole; where it is cut one sees both. */
  set outside(side: THREE.Side) {
    this.uncut = side;
    this.face(this.sliced ? THREE.DoubleSide : side);
  }

  get sliced() {
    return this.defines?.SLICED !== undefined;
  }

  /**
   * Cuts the organ along a plane of the world, that keeps the half it looks
   * into; null makes it whole again. The plane is read at every frame.
   */
  slice(plane: THREE.Plane | null) {
    this.clippingPlanes = plane && [plane];
    this.clipShadows = !!plane;
    if (plane) this.tissue.uSlice.value = plane.normal;
    if (this.sliced === !!plane) return;
    if (plane) this.defines = { ...this.defines, SLICED: '' };
    else delete this.defines!.SLICED;
    this.needsUpdate = true;
    this.face(plane ? THREE.DoubleSide : this.uncut);
  }

  private face(side: THREE.Side) {
    if (side === this.side) return;
    this.side = side;
    this.needsUpdate = true;
  }

  override onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, this.tissue, {
      uAxisOrigin: { value: this.fibres.origin },
      uAxis: { value: this.fibres.axis },
      uTwist: { value: this.fibres.twist },
    });
    if (this.fine) {
      const { soft, cells } = tissueDetail();
      Object.assign(shader.uniforms, { uSoft: { value: soft }, uCells: { value: cells } });
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;\nvRestNormal = normal;\nvTint = tint;\nvKind = kind;\nvWave = wave;')
      .replace('#include <project_vertex>', PLACED);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOUR}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness + tissueRough, .08, 1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${NORMAL}`)
      .replace('#include <lights_fragment_begin>', LIGHTS)
      .replace('#include <lights_fragment_maps>', REFLECTIONS)
      .replace('#include <aomap_fragment>', LIGHT)
      .replace('#include <opaque_fragment>', LAST);
  };

  override customProgramCacheKey = () => 'tissue';
}
