import {
  CORNERS,
  SIDES,
  cornerPoint,
  handlePoint,
  rectCorner,
  rotationHandlePoint,
  topMiddlePoint,
  objectFilter,
} from './image-editor-model'

export const CROP_CORNER_SIZE = 10

// Smoothed like fabric's pencil brush: quadratic curves through the midpoints.
export function drawStroke(ctx, points, color, width) {
  if (!points.length) return
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  const [first] = points
  if (points.every((p) => p.x === first.x && p.y === first.y)) {
    ctx.arc(first.x, first.y, width / 2, 0, 2 * Math.PI)
    ctx.fill()
    return
  }
  ctx.moveTo(first.x, first.y)
  for (let i = 1; i < points.length; i += 1) {
    const p = points[i - 1]
    const q = points[i]
    ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2)
  }
  const last = points[points.length - 1]
  ctx.lineTo(last.x, last.y)
  ctx.stroke()
}

function drawObject(ctx, obj) {
  ctx.save()
  ctx.globalAlpha = obj.opacity == null ? 1 : obj.opacity
  ctx.translate(obj.left, obj.top)
  ctx.rotate(((obj.angle || 0) * Math.PI) / 180)
  ctx.scale(obj.scaleX || 1, obj.scaleY || 1)
  if (obj.type === 'path') {
    drawStroke(ctx, obj.points, obj.color, obj.strokeWidth)
  } else if (obj.img) {
    ctx.filter = objectFilter(obj)
    // As fabric: width/height frame the picture at its own size, a larger frame does not stretch it.
    const sw = Math.min(obj.width, obj.img.naturalWidth || obj.img.width)
    const sh = Math.min(obj.height, obj.img.naturalHeight || obj.img.height)
    if (sw > 0 && sh > 0) {
      ctx.drawImage(
        obj.img,
        0,
        0,
        sw,
        sh,
        -obj.width / 2,
        -obj.height / 2,
        sw,
        sh
      )
    }
  }
  ctx.restore()
}

export function drawScene(ctx, scene) {
  const {width, height} = scene.size
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, width, height)
  if (scene.background) {
    ctx.drawImage(scene.background.img, 0, 0, width, height)
  }
  scene.objects.forEach((obj) => drawObject(ctx, obj))
}

export function sceneCanvas(scene) {
  const canvas = document.createElement('canvas')
  canvas.width = scene.size.width
  canvas.height = scene.size.height
  drawScene(canvas.getContext('2d'), scene)
  return canvas
}

function drawHandle(ctx, point, size, fill, stroke, lineWidth) {
  ctx.fillStyle = fill
  ctx.strokeStyle = stroke
  ctx.lineWidth = lineWidth
  ctx.fillRect(point.x - size / 2, point.y - size / 2, size, size)
  ctx.strokeRect(point.x - size / 2, point.y - size / 2, size, size)
}

// `unit` = canvas units per screen pixel, so handles keep their screen size.
export function drawSelection(ctx, obj, style, unit, sides) {
  const corners = CORNERS.map((corner) => cornerPoint(obj, corner))
  const middles = sides ? SIDES.map((side) => handlePoint(obj, side)) : []
  const lineWidth = Number(style.lineWidth) * unit
  const handle = rotationHandlePoint(obj, style.rotatingPointOffset * unit)
  const top = topMiddlePoint(obj)

  ctx.save()
  ctx.strokeStyle = style.borderColor
  ctx.lineWidth = lineWidth
  ctx.beginPath()
  corners.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
  ctx.closePath()
  ctx.moveTo(top.x, top.y)
  ctx.lineTo(handle.x, handle.y)
  ctx.stroke()
  ;[...corners, ...middles, handle].forEach((p) =>
    drawHandle(
      ctx,
      p,
      style.cornerSize * unit,
      style.cornerColor,
      style.cornerStrokeColor,
      lineWidth
    )
  )
  ctx.restore()
}

export function drawCropZone(ctx, size, rect, unit) {
  ctx.save()
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)'
  ctx.beginPath()
  ctx.rect(0, 0, size.width, size.height)
  if (!rect || rect.width <= 0 || rect.height <= 0) {
    ctx.fill()
    ctx.restore()
    return
  }
  ctx.rect(rect.left, rect.top, rect.width, rect.height)
  ctx.fill('evenodd')

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)'
  ctx.lineWidth = unit
  ctx.beginPath()
  for (let i = 1; i < 3; i += 1) {
    const x = rect.left + (rect.width * i) / 3
    const y = rect.top + (rect.height * i) / 3
    ctx.moveTo(x, rect.top)
    ctx.lineTo(x, rect.top + rect.height)
    ctx.moveTo(rect.left, y)
    ctx.lineTo(rect.left + rect.width, y)
  }
  ctx.stroke()

  ctx.strokeStyle = '#fff'
  ctx.strokeRect(rect.left, rect.top, rect.width, rect.height)
  CORNERS.forEach((corner) =>
    drawHandle(
      ctx,
      rectCorner(rect, corner),
      CROP_CORNER_SIZE * unit,
      '#fff',
      'rgba(0, 0, 0, 0.4)',
      unit
    )
  )
  ctx.restore()
}
