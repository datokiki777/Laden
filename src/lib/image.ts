/** Downscale a photo to max `size` px (JPEG) before upload, so phones load item pictures fast. */
export async function shrinkImage(file: File, size = 600): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, size / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('image'))), 'image/jpeg', 0.85))
}
