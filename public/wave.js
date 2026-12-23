const canvas = document.querySelector('canvas')
const ctx = canvas.getContext('2d')
let analyser, frame, onLevel, level = 0
const samples = new Float32Array(512)

function draw(t = 0) {
  cancelAnimationFrame(frame)
  const w = canvas.width, h = canvas.height
  ctx.clearRect(0, 0, w, h)
  if (analyser) {
    analyser.getFloatTimeDomainData(samples)
    const rms = Math.sqrt(samples.reduce((sum, x) => sum + x*x, 0) / samples.length)
    level = level * 0.8 + Math.min(1, rms * 8) * 0.2
    onLevel(level)
    frame = requestAnimationFrame(draw)
  }
  const phase = analyser ? t / 650 : 0
  ctx.lineWidth = devicePixelRatio * 0.85
  for (let line = 0; line < 56; line++) {
    const f = line / 55
    ctx.strokeStyle = 'hsla(' + (154 + f * 29) + ', 86%, 44%, ' + (0.17 + f * 0.2) + ')'
    ctx.beginPath()
    for (let px = 0; px <= w; px += 2) {
      const x = px / w
      const envelope = Math.sin(Math.PI*x) ** 1.8
      const y = Math.sin(15*x - 1.6 + f*3.3 + phase) * Math.cos(5*x - f*2 + 1)
        + 0.44*Math.sin(23*x + f*4.5 - phase)
      ctx.lineTo(px, h * (0.5 + envelope * y * (0.215 + level * 0.11)))
    }
    ctx.stroke()
  }
}
new ResizeObserver(() => {
  canvas.width = canvas.clientWidth * devicePixelRatio
  canvas.height = canvas.clientHeight * devicePixelRatio
  draw()
}).observe(canvas)

export function monitor(context, stream, report) {
  onLevel = report
  analyser = context?.createAnalyser()
  if (analyser) context.createMediaStreamSource(stream).connect(analyser)
  level = 0
  draw()
}
