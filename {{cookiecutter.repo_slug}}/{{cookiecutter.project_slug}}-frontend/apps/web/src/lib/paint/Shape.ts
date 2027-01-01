import { within } from '@/lib/paint/counting'

export type Point = readonly [x: number, y: number]
/** A point on a limb, and how wide the limb is there. */
export type Joint = readonly [x: number, y: number, width: number]
export type Box = readonly [left: number, top: number, right: number, bottom: number]

/** The box around some points, `room` wider on every side. */
export function boxAround(points: readonly (Point | Joint)[], room: number): Box {
  const across = points.map(([x]) => x)
  const down = points.map(([, y]) => y)
  return [Math.min(...across) - room, Math.min(...down) - room, Math.max(...across) + room, Math.max(...down) + room]
}

/** What a wash covers, worked out without a canvas: a seed then gives the same picture in every browser. */
export class Shape {
  readonly on: Float32Array

  constructor(
    private readonly left: number,
    private readonly top: number,
    readonly width: number,
    readonly height: number
  ) {
    this.on = new Float32Array(width * height)
  }

  /** `value` 0 cuts a hole. */
  ellipse(x: number, y: number, across: number, down: number, turn = 0, value = 1) {
    const cx = x - this.left
    const cy = y - this.top
    const reach = Math.max(across, down)
    const cos = Math.cos(turn)
    const sin = Math.sin(turn)
    for (const row of within(cy - reach, cy + reach, this.height)) {
      for (const column of within(cx - reach, cx + reach, this.width)) {
        const u = ((column - cx) * cos + (row - cy) * sin) / across
        const v = ((row - cy) * cos - (column - cx) * sin) / down
        if (u * u + v * v <= 1) this.on[row * this.width + column] = value
      }
    }
  }

  polygon(points: readonly Point[]) {
    const corners = points.map(([x, y]) => [x - this.left, y - this.top] as const)
    const down = corners.map(([, y]) => y)
    for (const row of within(Math.min(...down), Math.max(...down), this.height)) {
      const crossings = corners
        .flatMap(([ax, ay], i) => {
          const [bx, by] = corners[(i + 1) % corners.length]
          return ay <= row !== by <= row ? [ax + ((row - ay) / (by - ay)) * (bx - ax)] : []
        })
        .sort((a, b) => a - b)
      // In at one crossing, and out at the next.
      crossings.forEach((from, i) => {
        if (i % 2 === 1) return
        for (const column of within(from, crossings[i + 1], this.width)) this.on[row * this.width + column] = 1
      })
    }
  }

  /** A branch, a blade of grass or a bristle's track: round at each joint after the first. */
  limb(joints: readonly Joint[]) {
    joints.slice(1).forEach(([x, y, width], i) => {
      const [fromX, fromY, fromWidth] = joints[i]
      const far = Math.hypot(x - fromX, y - fromY)
      const nx = (y - fromY) / far / 2
      const ny = (fromX - x) / far / 2
      this.ellipse(x, y, width / 2, width / 2)
      this.polygon([
        [fromX + nx * fromWidth, fromY + ny * fromWidth],
        [x + nx * width, y + ny * width],
        [x - nx * width, y - ny * width],
        [fromX - nx * fromWidth, fromY - ny * fromWidth],
      ])
    })
  }
}
