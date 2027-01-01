'use strict';

// Match the Blender horizontal sensor. Screen y increases from the bottom.
const SENSOR_WIDTH_MM = 36;
const EPSILON = 1e-12;

const isVec = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);

function basisFromQuaternion(q) {
  if (!isVec(q, 4)) return null;
  const len = Math.hypot(q[0], q[1], q[2], q[3]);
  if (!(len > EPSILON) || !Number.isFinite(len)) return null;
  const w = q[0] / len, x = q[1] / len, y = q[2] / len, z = q[3] / len;
  return {
    right: [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
    up: [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
    forward: [-2 * (x * z + w * y), -2 * (y * z - w * x), 2 * (x * x + y * y) - 1],
  };
}

function basisFromTarget(position, target, rollDeg) {
  if (!isVec(target, 3)) return null;
  if (rollDeg !== undefined && !Number.isFinite(rollDeg)) return null;
  const fx = target[0] - position[0];
  const fy = target[1] - position[1];
  const fz = target[2] - position[2];
  const len = Math.hypot(fx, fy, fz);
  if (!(len > EPSILON) || !Number.isFinite(len)) return null;
  const forward = [fx / len, fy / len, fz / len];
  const horiz = Math.hypot(forward[0], forward[1]);
  const r = horiz > EPSILON ? [forward[1] / horiz, -forward[0] / horiz, 0] : [1, 0, 0];
  const u = [
    r[1] * forward[2],
    -r[0] * forward[2],
    r[0] * forward[1] - r[1] * forward[0],
  ];
  if (!rollDeg) return { right: r, up: u, forward };
  const rad = (rollDeg * Math.PI) / 180;
  const c = Math.cos(rad), s = Math.sin(rad);
  return {
    right: [r[0] * c + u[0] * s, r[1] * c + u[1] * s, r[2] * c + u[2] * s],
    up: [u[0] * c - r[0] * s, u[1] * c - r[1] * s, u[2] * c - r[2] * s],
    forward,
  };
}

function project(camera, point, aspect) {
  if (!camera || typeof camera !== 'object' || Array.isArray(camera)) return null;
  if (!isVec(camera.position, 3) || !isVec(point, 3)) return null;
  if (!Number.isFinite(camera.lensMm) || camera.lensMm <= 0) return null;
  if (!Number.isFinite(aspect) || aspect <= 0) return null;

  let basis = null;
  if (camera.rotationQuaternion !== undefined) {
    if (camera.rollDeg !== undefined && !Number.isFinite(camera.rollDeg)) return null;
    basis = basisFromQuaternion(camera.rotationQuaternion);
  } else if (camera.target !== undefined) {
    basis = basisFromTarget(camera.position, camera.target, camera.rollDeg);
  }
  if (!basis) return null;

  const dx = point[0] - camera.position[0];
  const dy = point[1] - camera.position[1];
  const dz = point[2] - camera.position[2];
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(dz)) return null;

  const camX = dx * basis.right[0] + dy * basis.right[1] + dz * basis.right[2];
  const camY = dx * basis.up[0] + dy * basis.up[1] + dz * basis.up[2];
  const depth = dx * basis.forward[0] + dy * basis.forward[1] + dz * basis.forward[2];
  if (!Number.isFinite(camX) || !Number.isFinite(camY) || !Number.isFinite(depth)) return null;

  let x = 0.5;
  let y = 0.5;
  if (Math.abs(depth) > EPSILON) {
    const scale = camera.lensMm / (SENSOR_WIDTH_MM * depth);
    const px = 0.5 + camX * scale;
    const py = 0.5 + camY * scale * aspect;
    if (!Number.isFinite(px) || !Number.isFinite(py)) return null;
    x = px;
    y = py;
  }

  const inFrame = depth > EPSILON && x >= 0 && x <= 1 && y >= 0 && y <= 1;
  return { xy: [x, y], depth, inFrame };
}


// Thin lens estimate for a 36 mm horizontal gate, 0.03 mm circle of confusion.
// The far limit is open at hyperfocal distance. This is never a pixel reading.
function optics(camera,settings) {
  const f=camera?.lensMm, n=settings?.fStop, s=settings?.focusDistanceM*1000;
  if (!(f>0 && n>0 && s>f) || ![f,n,s].every(Number.isFinite)) return;
  const h=f*f/(n*.03);
  const round=x=>Math.round(x)/1000;
  return {nearM:round(h*s/(h+s-f)),farM:h>s-f ? round(h*s/(h-s+f)) : null,
    hyperfocalM:round(h+f),circleMm:.03};
}

function tilt(camera) {
  if (!isVec(camera?.position,3)) return;
  const basis = camera.rotationQuaternion ? basisFromQuaternion(camera.rotationQuaternion) :
    basisFromTarget(camera.position,camera.target,camera.rollDeg);
  if (basis) return Math.round(Math.asin(Math.min(1,Math.max(-1,-basis.forward[2])))*1800/Math.PI)/10;
}

// A positive and negative signed distance describe opposite camera banks.
// Sort the actor IDs first so a reply doesn't itself reverse the line.
function bank(camera,a,b) {
  if (![camera?.position,a,b].every(v=>isVec(v,3))) return;
  const x=b[0]-a[0],y=b[1]-a[1],length=Math.hypot(x,y);
  if (length<.001) return;
  const distance=(x*(camera.position[1]-a[1])-y*(camera.position[0]-a[0]))/length;
  return Math.abs(distance)<.04 ? 0 : Math.sign(distance);
}
module.exports={project,optics,tilt,bank,basisFromQuaternion,basisFromTarget};
