/** Redraws a photo as a small JPEG. This also removes location and camera details before it leaves the phone. */
export async function shrinkPhoto(file: Blob, longest = 1024): Promise<{ blob: Blob; base64: string }> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('That file is not a photo the app can read.') })
  const scale = Math.min(1, longest / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale))
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  const blob = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('That photo could not be prepared.'))), 'image/jpeg', 0.8))
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return { blob, base64: btoa(text) }
}
