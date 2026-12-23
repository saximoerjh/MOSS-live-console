import { PublicRTCCall } from '/sdk/public-rtc.js'
import { monitor } from './wave.js'

const $ = id => document.getElementById(id)
const form = document.querySelector('form')
const tabs = document.querySelectorAll('.tabs [aria-controls]')
let feed = $('chat')
let current

function icon(id, name) {
  $(id).querySelector('use').setAttribute('href', '/icons.svg#' + name)
}

$('theme').onclick = () => icon('theme', document.documentElement.classList.toggle('dark') ? 'sun' : 'moon')

function refresh() {
  $('empty').hidden = !!feed.childElementCount
  $('empty').lastElementChild.textContent = feed === $('chat') ? '开始通话后，这里将显示实时对话' : '会话事件将在这里显示'
}
for (const tab of tabs) tab.onclick = () => {
  feed.hidden = true
  feed = $(tab.getAttribute('aria-controls'))
  for (const button of tabs) button.setAttribute('aria-pressed', button === tab)
  feed.hidden = false
  refresh()
}
$('clear').onclick = () => {
  feed.replaceChildren()
  refresh()
}

function append(parent, node) {
  parent.append(node)
  if (parent.childElementCount > 200) parent.firstChild.remove()
  parent.scrollTop = parent.scrollHeight
  refresh()
}

function event({ action, data }) {
  // Playback and transport notifications have a kind but no action.
  if (typeof action !== 'string' || !action || action === 'response.audio.context') return
  data ??= {}
  const row = document.createElement('details')
  const title = document.createElement('summary')
  title.textContent = new Date().toLocaleTimeString('zh-CN', { hour12: false }) + '  ' + action
  const pre = document.createElement('pre')
  pre.textContent = JSON.stringify(data, (key, value) =>
    /credential|password|token|sdp|secret|authorization|iceServers/i.test(key) ? undefined : value, 2)
  row.append(title, pre)
  append($('log'), row)

  if (action === 'error') hint('会话错误 · ' + (data.error?.code || '请查看事件日志'), true)
  if (action === 'input.speech.started') hint('MOSS 已听到语音')
  if (action === 'input.speech.stopped') hint('正在等待回答…')
  if (action === 'response.audio.started') hint('MOSS 正在说话，可随时打断')
  if (action === 'response.ended') hint('正在聆听，请直接说话')
  const input = action.startsWith('input.transcript.')
  const interrupted = action === 'response.interrupted'
  if (!input && !interrupted && !action.startsWith('output.transcript.')) return
  const key = input ? 'user-' + data.turn : 'ai-' + data.run_id
  let line = document.getElementById(key)
  if (!line) {
    line = document.createElement('p')
    line.id = key
    const name = document.createElement('b')
    name.textContent = input ? '我' : 'MOSS'
    line.append(name, document.createElement('span'))
    append($('chat'), line)
  }
  const text = line.lastElementChild
  text.textContent = interrupted ? (data.text ?? text.textContent) + '（已打断）' : data.text
  $('chat').scrollTop = $('chat').scrollHeight
}

function hint(message, error = false) {
  $('hint').textContent = message
  $('hint').classList.toggle('error', error)
}

function state(label, active = false) {
  $('state').textContent = label
  $('state').classList.toggle('live', active)
  $('mic').disabled = $('stop').disabled = !active
  $('call').classList.toggle('end', !!current)
  $('call').lastElementChild.textContent = current?.testing ? '停止检测' :
    current ? (current.call ? '结束通话' : '取消连接') : '开始通话'
  icon('call', current ? 'end' : 'phone')
  form.querySelector('fieldset').disabled = form.querySelector('button').disabled = !!current
}

function mute(muted) {
  if (current?.stream) current.stream.getAudioTracks()[0].enabled = !muted
  $('mic').setAttribute('aria-pressed', muted)
  $('mic').title = $('mic').ariaLabel = muted ? '取消静音' : '静音'
  icon('mic', muted ? 'mute' : 'mic')
}
$('mic').onclick = () => mute(current.stream.getAudioTracks()[0].enabled)
$('stop').onclick = () => {
  if (current.call.sendEvent({ action: 'response.cancel' })) event({ action: 'response.cancel' })
  else hint('暂时无法打断，请检查连接')
}

function clean(run) {
  run.stream?.getTracks().forEach(track => track.stop())
  if (run.audio.state !== 'closed') void run.audio.close()
  if (run !== current) return
  current = null
  clearTimeout(run.checkTimer)
  $('level').value = 0
  monitor()
  clearInterval(run.clock)
  mute(false)
  $('call').disabled = false
  state('未连接')
}

async function end(run, disconnected = false) {
  if (run.ending) return
  run.ending = true
  $('call').disabled = true
  state('结束中')
  if (!run.call) run.abort.abort()
  else {
    mute(true)
    try {
      await run.call.hangup()
    } catch {
      run.stream.getTracks().forEach(track => track.stop())
      state('待确认')
      hint('麦克风已关闭，平台未确认挂断。请恢复网络后再次结束通话', true)
      $('call').disabled = run.ending = false
      return
    }
  }
  clean(run)
  if (run.testing) hint(run.heard ? '麦克风正常，可以开始通话' : '未检测到声音，请切换麦克风或检查系统静音', !run.heard)
  else if (disconnected) hint('连接已断开，请重新开始通话', true)
  else hint(run.call ? '通话已结束' : '已取消连接')
}

const failures = {
  503: '请在项目 .env 中配置 MOSS_API_KEY 后重试',
  401: '密钥无效，请检查 MOSS_API_KEY',
  403: '授权失败，请检查页面来源和模型权限',
  402: '账户余额不足，请检查 MOSS 控制台',
  429: '请求过于频繁，请稍后重试',
  502: '无法连接 MOSS 授权服务，请检查网络',
  NotAllowedError: '请允许浏览器访问麦克风后重试',
  NotFoundError: '未找到麦克风，请检查输入设备',
  NotReadableError: '麦克风不可用，请检查系统权限和设备占用',
  OverconstrainedError: '所选麦克风不可用，请重新选择',
  relay_unavailable: '无法连接音频中继，请检查网络是否允许 TURN',
  rtc_connect_timeout: 'WebRTC 连接超时，请检查网络后重试',
}

async function listMicrophones() {
  const inputs = (await navigator.mediaDevices.enumerateDevices())
    .filter(d => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default')
  const select = $('device')
  const selected = select.value
  select.length = 1
  inputs.forEach((d, i) => select.add(new Option(d.label || '麦克风 ' + (i + 1), d.deviceId)))
  if (inputs.some(d => d.deviceId === selected)) select.value = selected
}
if (navigator.mediaDevices) {
  const update = () => listMicrophones().catch(() => {})
  navigator.mediaDevices.addEventListener('devicechange', update)
  update()
}

async function start(testing = false) {
  if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext || !window.RTCPeerConnection) {
    return hint('请使用桌面 Chrome 或 Safari 在 localhost 打开', true)
  }
  const run = current = { testing, audio: new AudioContext(), abort: new AbortController() }
  const deviceId = $('device').value
  const { signal } = run.abort
  state(testing ? '本地检测' : '连接中')
  hint('请允许访问麦克风')
  try {
    await run.audio.resume()
    signal.throwIfAborted()
    run.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        echoCancellation: $('echo').checked, noiseSuppression: $('noise').checked,
      },
    })
    signal.throwIfAborted()
    void listMicrophones().catch(() => {})
    monitor(run.audio, run.stream, level => {
      $('level').value = level
      if (level > 0.04 && !run.heard) {
        run.heard = true
        if (testing) hint('已检测到麦克风声音，检测结束后可开始通话')
      }
    })
    if (testing) {
      hint('请说句话，5 秒内检测输入，仅在本机处理')
      run.checkTimer = setTimeout(() => end(run), 5000)
      return
    }
    hint('正在申请临时凭证…')
    const response = await fetch('/api/grant', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', signal,
    })
    if (!response.ok) throw { code: response.status }
    const grant = await response.json()
    signal.throwIfAborted()
    hint('正在建立 WebRTC 连接…')
    $('chat').replaceChildren()
    $('log').replaceChildren()
    refresh()
    $('timer').textContent = '00:00'
    run.call = await PublicRTCCall.connect('https://api.mosi.cn', grant, {
      stream: run.stream, audioContext: run.audio, signal,
      session: {
        instructions: $('prompt').value, reply_language: $('language').value,
        scenario: { preset: form.elements.preset.value },
      },
      onEvent: e => { if (current === run) event(e) },
      onState: (status, reason) => {
        // connect() also emits ended before rejecting. Let catch report that error.
        if (current !== run || run.ending || !run.call) return
        if (status === 'active') {
          state('通话中', true)
          hint('正在聆听，可随时开口打断 AI')
        } else if (status === 'recovering') {
          state('网络波动')
          hint('等待连接恢复…')
        } else if (status === 'ended') {
          clean(run)
          hint(reason?.code || '通话已结束')
        } else if (status === 'disconnected') {
          void end(run, true)
        }
      },
    })
    if (current !== run) return await run.call.hangup()
    state('通话中', true)
    hint('正在聆听，可随时开口打断 AI')
    run.call.sendEvent({ action: 'response.create', response: { instructions: '请简短问好，然后等用户说话。' } })
    const startTime = Date.now()
    run.clock = setInterval(() => {
      const seconds = Math.floor((Date.now() - startTime) / 1000)
      $('timer').textContent = [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':')
    }, 500)
  } catch (error) {
    if (current === run) {
      const code = error.code || error.name
      hint(failures[error.name] || failures[code] || failures[error.message] || '连接失败，请检查网络和账户额度 · ' + code, true)
    }
    clean(run)
  }
}

$('call').onclick = () => current ? end(current) : start()
$('check').onclick = () => start(true)
window.addEventListener('pagehide', () => { if (current) void end(current) })
