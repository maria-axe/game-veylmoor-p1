import * as THREE from 'three';

/** The spots of her way that are kept: where she is now, and six left behind at even steps of time. */
const SPOTS = 7;
/** Seconds between two of them, and after which her passing is forgotten. */
const STEP = 0.35;
const LIFE = 2.1;
/** Boughs remember her way by the metres walked, so that standing still forgets nothing. */
const TRAIL = 14;
const STRIDE = 0.33;
/** Slower than this she is standing. */
const STILL = 0.15;
/** From the middle of her body, which is her position, down to her feet. */
export const FEET = 0.75;
/** How far her body reaches out from her axis. */
export const PASS_RADIUS = 0.28;
/** Further than this in one frame she was put there, and did not walk. */
const JUMP = 1.5;

/** Where she goes among the foliage, for it to give way to her body. Fed once a frame. */
class Passage {
  /** x, y and z of her feet, and in w the seconds since she was there. */
  private path = Array.from({ length: SPOTS }, () => new THREE.Vector4(0, 0, 0, LIFE));
  /** x and y: her velocity along x and z. z: how far her body is there, 0 to 1. w: how far the path reaches from her. */
  private now = new THREE.Vector4(0, 0, 0, -1e4);
  /** The same as path, but a spot every STRIDE walked, and where she stopped and set off. */
  private trail = Array.from({ length: TRAIL }, () => new THREE.Vector4(0, 0, 0, 60));
  private trailFar = { value: 0 };
  private walked = 0;
  private isMoving = false;
  readonly uniforms = { passPath: { value: this.path }, passNow: { value: this.now }, passTrail: { value: this.trail }, passTrailFar: this.trailFar };
  private since = 0;
  private last = new THREE.Vector3(Infinity, 0, 0);
  private feet = new THREE.Vector3();

  /** at: the position of Carol. isSeated: in the car, where the body is not hers to push with. */
  update(dt: number, at: THREE.Vector3, isSeated: boolean) {
    if (dt <= 0) return;
    const { path, now, feet } = this;
    feet.set(at.x, at.y - FEET, at.z);
    // seated, her way ends where she was last on her feet, and fades from there
    if (!isSeated) {
      if (this.last.distanceTo(feet) > JUMP) {
        for (const spot of path) spot.set(feet.x, feet.y, feet.z, LIFE);
        for (const spot of this.trail) spot.set(feet.x, feet.y, feet.z, 60);
        this.walked = 0;
        this.isMoving = false;
        this.last.copy(feet);
        this.since = 0;
        now.set(0, 0, 0, 0);
      }
      const ease = 1 - Math.exp(-12 * dt);
      now.x += ((feet.x - this.last.x) / dt - now.x) * ease;
      now.y += ((feet.z - this.last.z) / dt - now.y) * ease;
    } else now.x = now.y = 0;
    now.z += ((isSeated ? 0 : 1) - now.z) * (1 - Math.exp(-10 * dt));
    for (let i = 1; i < SPOTS; i++) path[i].w = Math.min(LIFE, path[i].w + dt);
    this.since += dt;
    if (isSeated) path[0].w = Math.min(LIFE, path[0].w + dt);
    while (this.since >= STEP) {
      this.since -= STEP;
      if (isSeated) continue;
      for (let i = SPOTS - 1; i > 1; i--) path[i].copy(path[i - 1]);
      // where she was at that very moment, whatever the frame rate
      const share = Math.max(0, 1 - this.since / dt);
      const { x, y, z } = this.last;
      path[1].set(x + (feet.x - x) * share, y + (feet.y - y) * share, z + (feet.z - z) * share, this.since);
    }
    this.record(dt, isSeated);
    if (!isSeated) {
      path[0].set(feet.x, feet.y, feet.z, 0);
      this.last.copy(feet);
    }
    now.w = Math.max(...path.map((spot) => Math.hypot(spot.x - path[0].x, spot.z - path[0].z)));
    this.trailFar.value = Math.max(...this.trail.map((spot) => Math.hypot(spot.x - this.trail[0].x, spot.z - this.trail[0].z)));
  }

  /** Call before last is moved on. */
  private record(dt: number, isSeated: boolean) {
    const { trail, feet, last } = this;
    for (const spot of trail) spot.w = Math.min(60, spot.w + dt);
    if (isSeated) return;
    const step = Math.hypot(feet.x - last.x, feet.z - last.z);
    const isMoving = step > STILL * dt;
    const drop = (from: THREE.Vector3, share: number, age: number) => {
      for (let i = TRAIL - 1; i > 1; i--) trail[i].copy(trail[i - 1]);
      trail[1].set(from.x + (feet.x - from.x) * share, from.y + (feet.y - from.y) * share, from.z + (feet.z - from.z) * share, age);
    };
    // where she stopped, and where she set off again: between the two only time went by
    if (isMoving !== this.isMoving) drop(last, 0, dt);
    this.isMoving = isMoving;
    if (isMoving) this.walked += step;
    while (this.walked >= STRIDE) {
      this.walked -= STRIDE;
      const share = Math.max(0, 1 - this.walked / step);
      drop(last, share, dt * (1 - share));
    }
    trail[0].set(feet.x, feet.y, feet.z, 0);
  }
}

export const passage = new Passage();

/**
 * Her body to the graphics card: an upright capsule, and the way it has come. A bough is taken as
 * a line from where it is held to its tip and bent as one; what she has left swings back.
 */
export const PASSAGE = /* glsl */ `
uniform highp vec4 passPath[${SPOTS}];
uniform highp vec4 passNow;
uniform highp vec4 passTrail[${TRAIL}];
uniform highp float passTrailFar;
const float PASS_RADIUS = ${PASS_RADIUS};
const float PASS_TALL = 1.7;
// how far before touching things begin to give
const float PASS_SOFT = 0.2;

// true when she is, or lately was, within reach of what grows at root
bool passNear(vec3 root, float reach) {
  float far = passNow.w + reach + 0.8;
  vec2 to = root.xz - passPath[0].xz;
  return far > 0.0 && dot(to, to) < far * far;
}

// from her axis, her feet being there, to a point
vec3 passFrom(vec3 at, vec3 feet) {
  return at - vec3(feet.x, clamp(at.y, feet.y + PASS_RADIUS, feet.y + PASS_TALL - PASS_RADIUS), feet.z);
}

// which way and how far a thing has to give to stay clear: ahead of her the way she goes, and up over her
vec3 passPush(vec3 off, vec2 way, float clear) {
  float far = length(off);
  if (far >= clear + PASS_SOFT) return vec3(0.0);
  // how far out from her axis it ends up
  float into = clear - far;
  float reached = into >= PASS_SOFT ? clear : far + (into + PASS_SOFT) * (into + PASS_SOFT) / (4.0 * PASS_SOFT);
  vec2 lead = way * 1.6 * clear / max(length(way), 1.0);
  vec3 to = off + vec3(lead.x, 0.25 * clear, lead.y);
  return (to * reached / max(length(to), 0.0001) - off) * smoothstep(clear + PASS_SOFT, clear * 0.1, far);
}

// how far along a bough, 0 at its hold and 1 at the tip, it is nearest to her
float passAlong(vec3 from, vec3 line, vec3 feet) {
  float height = clamp(from.y + 0.5 * line.y, feet.y + PASS_RADIUS, feet.y + PASS_TALL - PASS_RADIUS);
  float span = dot(line, line);
  return span < 0.0001 ? 1.0 : clamp(dot(vec3(feet.x, height, feet.z) - from, line) / span, 0.45, 1.0);
}

// how far the tip of a bough, or a leaf where line is nothing, is out of its place because of her
vec3 passGive(vec3 from, vec3 line, float clear) {
  float share = passAlong(from, line, passPath[0].xyz);
  vec3 off = passFrom(from + line * share, passPath[0].xyz);
  vec3 held = passPush(off, passNow.xy, clear) / pow(share, 1.3);
  float touching = (1.0 - smoothstep(clear, clear + PASS_SOFT, length(off))) * passNow.z;

  // what she has left behind springs back, past its place and back again
  vec3 sum = vec3(0.0);
  float all = 0.0;
  for (int i = 1; i < ${SPOTS}; i++) {
    vec4 late = passPath[i - 1], early = passPath[i];
    vec2 step = late.xz - early.xz;
    float run = dot(step, step);
    if (run < 0.000001 || late.w >= ${LIFE.toFixed(1)}) continue;
    // the nearest she came to it on this stretch
    float t = passAlong(from, line, mix(early.xyz, late.xyz, 0.5));
    float s = clamp(dot(from.xz + line.xz * t - early.xz, step) / run, 0.0, 1.0);
    vec3 feet = mix(early.xyz, late.xyz, s);
    t = passAlong(from, line, feet);
    vec2 way = step / max(early.w - late.w, 0.001);
    vec3 away = passFrom(from + line * t, feet);
    vec3 bend = passPush(away, way, clear) / pow(t, 1.3);
    // the closer the stretch came, the more its word counts
    float nearness = max(0.0, 1.0 - length(away) / (clear + PASS_SOFT));
    float age = mix(early.w, late.w, s);
    // let go once she is past: sooner the faster she went
    float free = max(0.0, age - 0.5 / max(length(way), 0.6));
    float spring = exp(-3.2 * free) * cos(11.0 * free) * (1.0 - smoothstep(1.6, ${LIFE.toFixed(1)}, age));
    float weigh = nearness * nearness * nearness * nearness * min(sqrt(run) / 0.3, 1.0);
    sum += bend * spring * weigh;
    all += weigh;
  }
  vec3 give = mix(sum / max(all, 0.002), held, touching);
  // a short bough has less to give
  float most = clamp(0.45 * length(line), 0.3, 0.6);
  return give * min(1.0, most / max(length(give), 0.0001));
}

// which way, and how flat from 0 to 1, she has trodden the grass at a point: it comes up slowly
vec2 passTread(vec3 at, float ground) {
  vec2 sum = vec2(0.0);
  float all = 0.0;
  for (int i = 1; i < ${SPOTS}; i++) {
    vec4 late = passPath[i - 1], early = passPath[i];
    vec2 step = late.xz - early.xz;
    float run = dot(step, step);
    float s = run < 0.000001 ? 1.0 : clamp(dot(at.xz - early.xz, step) / run, 0.0, 1.0);
    vec4 feet = mix(early, late, s);
    vec2 off = at.xz - feet.xz;
    float trodden = (1.0 - smoothstep(0.15, 0.6, length(off))) * (1.0 - smoothstep(0.2, 1.9, feet.w))
      * (1.0 - smoothstep(0.4, 0.8, abs(feet.y - ground)));
    vec2 way = off + step * 0.6 / max(sqrt(run), 0.3);
    // a stretch she did not move along counts only where there is no other
    float weigh = trodden * trodden * (min(sqrt(run) / 0.3, 1.0) + 0.001);
    sum += way / max(length(way), 0.0001) * trodden * weigh;
    all += weigh;
  }
  return sum / max(all, 0.0000001);
}

/*
 * A bough turns about the trunk ahead of her, the side she came from never changing, until its tip
 * slips off; then it swings back, drawn in, between the trunk and her. Its way past is played over
 * from her trail for every vertex, so that nothing is kept per plant.
 */
bool passTrailNear(vec3 root, float reach) {
  float far = passTrailFar + reach + 1.2;
  vec2 to = root.xz - passTrail[0].xz;
  return passNow.w > -1.0 && dot(to, to) < far * far;
}

// how far a vertex at 'at' of the bough held at 'hold', its tip 'line' away, is moved by her
vec3 passBough(vec3 hold, vec3 line, vec3 at) {
  float span = length(line.xz);
  if (span < 0.05) return vec3(0.0);
  vec2 ahead = line.xz / span, side = vec2(-ahead.y, ahead.x);
  float clear = PASS_RADIUS + 0.07;

  // turned: by how much she holds it now; swung: since it was let go
  float turned = 0.0, before = 0.0, most = 1.15, peak = 0.0;
  float swing = 0.0, since = 60.0, slipped = 0.0, gone = 0.0;
  float bearing = 0.0, takes = 0.0, reaches = 0.0, far = 0.0, last = 0.0;
  for (int i = ${TRAIL - 1}; i >= 0; i--) {
    vec4 spot = passTrail[i];
    vec2 to = spot.xz - hold.xz;
    far = length(to);
    // the way from the bough to her, round the trunk, and how much of the circle she takes
    bearing = atan(dot(to, side), dot(to, ahead) + 0.0001);
    takes = min(0.7, asin(min(1.0, clear / max(far, 0.001))));
    float height = hold.y + line.y * clamp(far / span, 0.0, 1.0) - spot.y;
    // whether this bough is in her way at all: not past its end, over her head or behind the trunk
    reaches = far < 1.12 * span + clear && height < 2.1 && abs(bearing) < 2.0 ? 1.0 : 0.0;
    if (i < ${TRAIL - 1}) {
      // the side is the one she is on; at the oldest spot remembered, which may be half way past
      // the bough, it is told by the way she is going round it
      float way = turned != 0.0 ? sign(turned) : (before <= 0.0 ? 1.0 : -1.0);
      float across = far * sin(bearing) - last * sin(before);
      if (i == ${TRAIL - 2} && abs(across) > 0.12) way = sign(across);
      float need = max(0.0, way * bearing + takes);
      float limit = max(1.15, 2.0 * takes + 0.05);
      float age = passTrail[min(i + 1, ${TRAIL - 1})].w;
      if (turned != 0.0 && (need > limit || reaches == 0.0)) {
        // the tip slips off her, or she goes past its end: whichever she came to first
        float share = 1.0;
        if (need > limit) share = clamp((limit - abs(turned)) / max(need - abs(turned), 0.001), 0.0, 1.0);
        if (reaches == 0.0) share = min(share, clamp((1.12 * span + clear - last) / max(far - last, 0.001), 0.0, 1.0));
        swing = mix(turned, way * min(need, limit), share), since = mix(age, spot.w, share), slipped = 1.0, most = limit, gone = far;
        turned = 0.0, peak = 0.0;
      } else if (need > limit || reaches == 0.0) {
        // already past: nothing to hold
      } else {
        // she went back out of it: it follows her, and swings free
        if (turned != 0.0 && need == 0.0) swing = -0.3 * way * peak, since = spot.w, slipped = 0.0;
        turned = way * need;
        peak = turned == 0.0 ? 0.0 : max(peak, need);
        if (turned != 0.0) most = limit;
      }
    }
    before = bearing;
    last = far;
  }
  // and now for this vertex: each is taken round as far as it needs to stay ahead of her, so
  // that the width of the bough folds in and no part of a card is left across her
  vec3 arm = at - hold;
  float length0 = length(arm), out0 = length(arm.xz);
  float own = atan(dot(arm.xz, side), dot(arm.xz, ahead) + 0.0001);
  float inside = max(0.1, far - clear);
  float way = turned != 0.0 ? sign(turned) : (bearing <= 0.0 ? 1.0 : -1.0);
  // the twigs at the trunk itself only give to what is beside them
  float outward = smoothstep(0.1, 0.35, dot(arm.xz, ahead) / span);
  float abreast = max(outward, smoothstep(inside - 0.35, inside, out0));
  float need = clamp(way * (bearing - own) + takes, 0.0, 2.6) * abreast;
  // whether she is abreast of it, but not all at once: past its end it takes hold bit by bit
  float end = 1.12 * span + clear + (slipped > 0.5 ? -0.6 : 0.0);
  need *= (1.0 - smoothstep(end, end + 0.6, far)) * (1.0 - smoothstep(1.7, 2.3, abs(bearing)))
    * (1.0 - smoothstep(1.9, 2.35, hold.y + line.y * clamp(far / span, 0.0, 1.0) - passTrail[0].y));
  // the side she has just left takes hold again only as the swing dies
  if (slipped > 0.5) need *= smoothstep(0.1, 0.5, since);
  float pushed = way * max(abs(turned), need);
  float held = smoothstep(0.0, 0.3, abs(pushed));
  if (slipped > 0.5) swing += sign(swing) * max(0.0, -sign(swing) * own) * max(outward, smoothstep(gone - clear - 0.35, gone - clear, out0));
  float wave = slipped > 0.5 ? cos(7.0 * since) : sin(7.0 * since);
  float angle = (pushed + swing * wave * exp(-2.6 * since) * (1.0 - smoothstep(0.9, 1.2, since)) * (1.0 - held)) * passNow.z;
  // drawn in as it nears slipping off, and until it has gone by
  float passing = slipped * (1.0 - smoothstep(0.2, 0.55, since)) * (1.0 - held);
  float curl = max(smoothstep(0.55 * most, most, abs(turned)), passing) * passNow.z;

  // stiff at the trunk, and all the way round from where she can touch it
  float bend = smoothstep(0.0, clamp(inside - 0.35, 0.15, 0.6), out0);
  float turn = angle * bend;
  arm.xz = cos(turn) * arm.xz + sin(turn) * vec2(-arm.z, arm.x);
  // a high one rides up over her shoulder, a low one is borne down
  arm.y += min(abs(turn), 1.2) * out0 * mix(-0.15, 0.3, smoothstep(0.9, 1.5, hold.y + arm.y - passTrail[0].y));
  arm *= length0 / max(length(arm), 0.0001);
  float outer = length(arm.xz);
  if (outer > inside) arm.xz *= mix(1.0, inside / outer, curl);
  return hold + arm - at;
}

// the last word: what is still inside her slides round, on the side of the trunk
vec3 passClear(vec3 at, vec3 hold) {
  vec3 off = passFrom(at, passTrail[0].xyz);
  float bearing = PASS_RADIUS + 0.02;
  if (length(off) >= bearing) return vec3(0.0);
  float wide = sqrt(max(0.0, bearing * bearing - off.y * off.y));
  vec2 back = hold.xz - at.xz;
  vec2 to = off.xz + back / max(length(back), 0.0001) * (wide - length(off.xz));
  vec2 moved = to * wide / max(length(to), 0.0001) - off.xz;
  return vec3(moved.x, 0.0, moved.y) * passNow.z;
}
`;
