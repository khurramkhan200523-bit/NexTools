export type OcrProgress = (progress: number) => void

export async function recognizeCanvas(canvas: HTMLCanvasElement, onProgress?: OcrProgress) {
  const { recognize } = await import('tesseract.js')
  const result = await recognize(canvas, 'eng', {
    logger: (message) => {
      if (message.status === 'recognizing text' && typeof message.progress === 'number') {
        onProgress?.(Math.round(message.progress * 100))
      }
    },
  })
  return result.data.text.trim()
}
