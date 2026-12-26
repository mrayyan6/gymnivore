import { readCode } from './barcode'

type Picture = HTMLVideoElement | ImageBitmap
/** Finds a barcode in one picture. null when there is none. */
export type Reader = (picture: Picture) => Promise<string | null>
interface Detector { detect: (from: CanvasImageSource) => Promise<{ rawValue: string }[]> }
interface DetectorClass { new (o: { formats: string[] }): Detector; getSupportedFormats: () => Promise<string[]> }

const FORMATS = ['ean_13', 'ean_8', 'upc_a']
/** Android can read barcodes by itself. iPhones cannot, so there a small reader is loaded when it is needed. */
export async function createReader(): Promise<Reader> {
  const Native = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector
  const known = Native ? await Native.getSupportedFormats().catch(() => []) : []
  if (Native && known.includes('ean_13')) {
    const detector = new Native({ formats: FORMATS.filter((f) => known.includes(f)) })
    return async (picture) => { for (const { rawValue } of await detector.detect(picture)) { const code = readCode(rawValue); if (code) return code } return null }
  }
  const { readLines } = await import('./lines')
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d', { willReadFrequently: true })!
  return async (picture) => {
    const [w, h] = picture instanceof HTMLVideoElement ? [picture.videoWidth, picture.videoHeight] : [picture.width, picture.height]
    if (!w || !h) return null
    const scale = Math.min(1, 1000 / Math.max(w, h))
    // Upright first, then on its side.
    for (const turned of [false, true]) {
      const [cw, ch] = [Math.round(w * scale), Math.round(h * scale)]
      canvas.width = turned ? ch : cw; canvas.height = turned ? cw : ch
      if (turned) { pen.translate(ch, 0); pen.rotate(Math.PI / 2) }
      pen.drawImage(picture, 0, 0, cw, ch)
      const found = readLines(pen.getImageData(0, 0, canvas.width, canvas.height)), code = found && readCode(found)
      if (code) return code
    }
    return null
  }
}

export type CameraProblem = 'refused' | 'none'
/** Starts the camera at the back. Gives back a way to stop it, which has to be called. */
export async function startCamera(video: HTMLVideoElement): Promise<{ stop: () => void } | CameraProblem> {
  if (!navigator.mediaDevices?.getUserMedia) return 'none'
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } })
    // Only its own picture: a camera that started later may already use the same video.
    const stop = () => { stream.getTracks().forEach((t) => t.stop()); if (video.srcObject === stream) video.srcObject = null }
    video.srcObject = stream
    await video.play().catch(() => {})
    return { stop }
  } catch (e) { return e instanceof DOMException && e.name === 'NotAllowedError' ? 'refused' : 'none' }
}
