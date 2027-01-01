/**
 * The geometry of the record player. Lengths are in record radii from the spindle, angles in
 * degrees the arm has turned from its rest (straight down) towards the record.
 */
const PIVOT = { x: 0.96, y: -0.77 }
const ARM = 1.5
const OUTER = 0.93 // where a side starts
const INNER = 0.52 // where it ends, just outside the label

const REACH = Math.hypot(PIVOT.x, PIVOT.y)
const TO_SPINDLE = (Math.atan2(PIVOT.x, -PIVOT.y) * 180) / Math.PI

/** Arm angle that puts the needle this far from the spindle. */
const angleFor = (radius: number) => TO_SPINDLE - (Math.acos((REACH ** 2 + ARM ** 2 - radius ** 2) / (2 * REACH * ARM)) * 180) / Math.PI
const radiusFor = (angle: number) => Math.sqrt(REACH ** 2 + ARM ** 2 - 2 * REACH * ARM * Math.cos(((TO_SPINDLE - angle) * Math.PI) / 180))

export const FIRST_GROOVE = angleFor(OUTER)
export const LAST_GROOVE = angleFor(INNER)

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** Where the arm is when `progress` (0–1) of the song has played. */
export const armAngle = (progress: number) => angleFor(OUTER + (INNER - OUTER) * clamp(progress || 0, 0, 1))
/** And back: how far into the song the needle is. */
export const armProgress = (angle: number) => (OUTER - radiusFor(clamp(angle, FIRST_GROOVE, LAST_GROOVE))) / (OUTER - INNER)

/** Direction of a point seen from another, in degrees, clockwise from straight up. */
export const bearing = (from: { x: number; y: number }, to: { x: number; y: number }) => (Math.atan2(to.x - from.x, from.y - to.y) * 180) / Math.PI
/** The short way round from one direction to another, −180…180. */
export const turned = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180
