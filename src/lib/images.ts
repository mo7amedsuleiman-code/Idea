// صور المكتبة: بتتخزن JPEG مضغوط في D1 (حل مؤقت لحد R2).
//
// الصورة بتتصغّر في المتصفح قبل الرفع: أقصى ضلع ١٦٠٠ بكسل، جودة ٠.٨، وأي صورة
// تعدّي ٤٠٠ ك.ب بتترفض برسالة واضحة — من غير فشل صامت.

import { apiCall } from './api'

export type LibraryImage = {
  id: string
  title: string
  shape: string
  mime: string
  width: number
  height: number
  bytes: number
  createdAt: string
}

export const IMAGE_MAX_EDGE = 1600
export const IMAGE_QUALITY = 0.8
export const IMAGE_MAX_BYTES = 400 * 1024

export const listImages = (token: string | null | undefined, workspaceId: string) =>
  apiCall<{ images?: LibraryImage[]; capBytes?: number }>('/api/images/list', { workspaceId }, { token: token ?? undefined, timeoutMs: 30000 })

export const getImage = (token: string | null | undefined, workspaceId: string, id: string) =>
  apiCall<{ image?: LibraryImage & { data: string } }>('/api/images/get', { workspaceId, id }, { token: token ?? undefined, timeoutMs: 30000 })

export const saveImage = (
  token: string | null | undefined,
  workspaceId: string,
  input: { data: string; title: string; shape: string; width: number; height: number },
) => apiCall<{ ok?: boolean; id?: string; bytes?: number }>('/api/images/save', { workspaceId, ...input }, { token: token ?? undefined, timeoutMs: 60000 })

export const deleteImage = (token: string | null | undefined, workspaceId: string, id: string) =>
  apiCall<{ ok?: boolean }>('/api/images/delete', { workspaceId, id }, { token: token ?? undefined, timeoutMs: 20000 })

const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image()
  img.onload = () => resolve(img)
  img.onerror = () => reject(new Error('الصورة مش مقروءة'))
  img.src = src
})

/** ضغط للرفع: أقصى ضلع ١٦٠٠، جودة ٠.٨، ورفض لو لسه فوق ٤٠٠ ك.ب. */
export async function compressForLibrary(dataUrl: string): Promise<{ data: string; width: number; height: number; bytes: number }> {
  const img = await loadImage(dataUrl)
  const scale = Math.min(1, IMAGE_MAX_EDGE / Math.max(img.width, img.height))
  const width = Math.max(1, Math.round(img.width * scale))
  const height = Math.max(1, Math.round(img.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('الكانفس مش متاح')
  ctx.drawImage(img, 0, 0, width, height)
  let quality = IMAGE_QUALITY
  let out = canvas.toDataURL('image/jpeg', quality)
  let bytes = Math.floor((out.length - out.indexOf(',') - 1) * 3 / 4)
  // لو لسه كبير: ننزّل الجودة درجات قبل ما نرفض.
  while (bytes > IMAGE_MAX_BYTES && quality > 0.5) {
    quality -= 0.1
    out = canvas.toDataURL('image/jpeg', quality)
    bytes = Math.floor((out.length - out.indexOf(',') - 1) * 3 / 4)
  }
  if (bytes > IMAGE_MAX_BYTES) {
    throw new Error(`الصورة ${Math.round(bytes / 1024)} ك.ب بعد الضغط، والحد ٤٠٠ ك.ب. جرّب مقاس أصغر.`)
  }
  return { data: out, width, height, bytes }
}
