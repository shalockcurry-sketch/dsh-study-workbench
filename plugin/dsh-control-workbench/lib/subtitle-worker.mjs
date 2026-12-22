// 本地字幕识别 worker：读取 16 kHz 单声道 WAV，按能量切段，用 SenseVoice 本地识别，
// 输出带起止时间的字幕片段。只在本机运行，不联网、不调用外部模型 API。
import { parentPort, workerData } from 'node:worker_threads'
import { pathToFileURL } from 'node:url'

const post = (message) => {
  try { parentPort?.postMessage(message) } catch { /* 主线程已退出 */ }
}

function cleanText(value) {
  return String(value || '')
    .replace(/<\|[^|]*\|>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function percentile(sorted, ratio) {
  if (!sorted.length) return 0
  const index = Math.max(0, Math.min(sorted.length - 1, Math.round((sorted.length - 1) * ratio)))
  return sorted[index]
}

export function buildSubtitleSegments(samples, sampleRate, maxSeconds = 9) {
  const frame = Math.max(1, Math.round(sampleRate * 0.03))
  const frames = []
  for (let offset = 0; offset + frame <= samples.length; offset += frame) {
    let sum = 0
    for (let i = 0; i < frame; i += 1) {
      const value = samples[offset + i] || 0
      sum += value * value
    }
    frames.push({ start: offset / sampleRate, rms: Math.sqrt(sum / frame) })
  }
  if (!frames.length) return []
  const sorted = frames.map((item) => item.rms).sort((a, b) => a - b)
  const noise = percentile(sorted, 0.2)
  const peak = percentile(sorted, 0.9)
  const threshold = Math.max(0.0045, Math.min(0.035, Math.max(noise * 2.4, peak * 0.07)))
  const active = frames.map((item) => item.rms >= threshold)
  const runs = []
  let start = -1
  let lastActive = -1
  const maxGapFrames = Math.round(0.32 / 0.03)
  for (let i = 0; i < active.length; i += 1) {
    if (!active[i]) continue
    if (start < 0) {
      start = i
    } else if (i - lastActive > maxGapFrames) {
      runs.push({ startFrame: start, endFrame: lastActive + 1 })
      start = i
    }
    lastActive = i
  }
  if (start >= 0) runs.push({ startFrame: start, endFrame: lastActive + 1 })

  const segments = []
  const minDuration = 0.35
  const mergeGap = 0.25
  for (const run of runs) {
    const startSec = run.startFrame * 0.03
    const endSec = Math.min(samples.length / sampleRate, run.endFrame * 0.03)
    if (endSec - startSec < minDuration) continue
    const prev = segments[segments.length - 1]
    if (prev && startSec - prev.end <= mergeGap) {
      prev.end = endSec
    } else {
      segments.push({ start: startSec, end: endSec })
    }
  }
  if (!segments.length) {
    const total = samples.length / sampleRate
    const count = Math.max(1, Math.ceil(total / maxSeconds))
    for (let i = 0; i < count; i += 1) {
      const start = (total * i) / count
      const end = (total * (i + 1)) / count
      if (end - start >= 0.2) segments.push({ start, end })
    }
  }

  const chunks = []
  const limit = Math.max(3, Number(maxSeconds) || 9)
  for (const segment of segments) {
    const duration = segment.end - segment.start
    const count = Math.max(1, Math.ceil(duration / limit))
    for (let i = 0; i < count; i += 1) {
      const start = segment.start + (duration * i) / count
      const end = segment.start + (duration * (i + 1)) / count
      if (end - start >= 0.25) chunks.push({ start, end })
    }
  }
  return chunks
}

async function main() {
  if (!workerData?.wavPath) throw new Error('缺少音频文件')
  if (!workerData?.sherpaModule) throw new Error('缺少本地语音识别运行时')
  if (!workerData?.modelDir) throw new Error('缺少 SenseVoice 模型目录')

  let sherpa
  try {
    const loaded = await import(pathToFileURL(workerData.sherpaModule).href)
    sherpa = loaded?.default && typeof loaded.default.readWave === 'function' ? loaded.default : loaded
  } catch (error) {
    throw new Error(`加载 sherpa-onnx 失败：${error && error.message ? error.message : error}`)
  }
  if (typeof sherpa.readWave !== 'function') throw new Error('sherpa-onnx 缺少 readWave 接口')
  const wav = sherpa.readWave(workerData.wavPath)
  const sampleRate = Number(wav.sampleRate) || 16000
  const samples = wav.samples
  if (!samples || !samples.length) throw new Error('音频为空，无法生成字幕')
  const duration = samples.length / sampleRate
  post({ type: 'stage', stage: 'segmenting', duration })

  const chunks = buildSubtitleSegments(samples, sampleRate, Number(workerData.maxSeconds) || 9)
  post({ type: 'stage', stage: 'transcribing', total: chunks.length, duration })
  if (!chunks.length) throw new Error('没有检测到可识别的语音片段')

  const Recognizer = sherpa.OfflineRecognizer
  if (typeof Recognizer !== 'function') throw new Error('sherpa-onnx 缺少 OfflineRecognizer 接口')
  const recognizer = new Recognizer({
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: {
      senseVoice: {
        model: `${workerData.modelDir}/model.int8.onnx`,
        language: workerData.language || 'zh',
        useInverseTextNormalization: 1,
      },
      tokens: `${workerData.modelDir}/tokens.txt`,
      provider: 'cpu',
      debug: 0,
    },
  })

  const cues = []
  const startedAt = Date.now()
  for (let index = 0; index < chunks.length; index += 1) {
    const chunk = chunks[index]
    const from = Math.max(0, Math.floor((chunk.start - 0.04) * sampleRate))
    const to = Math.min(samples.length, Math.ceil((chunk.end + 0.04) * sampleRate))
    const slice = samples.slice(from, to)
    const stream = recognizer.createStream()
    let text = ''
    try {
      stream.acceptWaveform({ sampleRate: 16000, samples: slice })
      recognizer.decode(stream)
      text = cleanText(recognizer.getResult(stream).text)
    } finally {
      try { stream.free() } catch { /* ignore */ }
    }
    if (text && /[\u3400-\u9fffA-Za-z0-9]/.test(text)) {
      const previous = cues[cues.length - 1]
      if (previous && previous.text === text && chunk.start - previous.end < 1.5) {
        previous.end = chunk.end
      } else {
        cues.push({
          start: Math.round(chunk.start * 1000) / 1000,
          end: Math.round(chunk.end * 1000) / 1000,
          text,
        })
      }
    }
    post({
      type: 'progress',
      done: index + 1,
      total: chunks.length,
      percent: chunks.length ? (index + 1) / chunks.length : 1,
      elapsed_ms: Date.now() - startedAt,
    })
  }
  if (!cues.length) throw new Error('没有识别到有效语音，请确认视频包含清晰人声')
  post({
    type: 'done',
    cues,
    duration,
    sample_rate: sampleRate,
    chars: cues.reduce((sum, item) => sum + item.text.length, 0),
  })
}

main().catch((error) => {
  post({ type: 'error', error: error && error.message ? error.message : String(error) })
})