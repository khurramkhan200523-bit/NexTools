import { useState } from 'react'
import { ArrowDownToLine, Check, FilePlus2, LoaderCircle, LockKeyhole, X } from 'lucide-react'

export type PdfToolId = 'pdf-merge' | 'pdf-split' | 'pdf-rotate' | 'pdf-overlay' | 'pdf-compress' | 'pdf-text-rebuild' | 'pdf-editor'
type CompressionMode = 'lossless' | 'high' | 'medium' | 'low'
type EditablePage = { width: number; height: number; text: string }

type Props = {
  tool: { id: PdfToolId; title: string; category: string; description: string }
  onClose: () => void
}

const MAX_FILE_BYTES = 25 * 1024 * 1024
const MAX_TOTAL_BYTES = 75 * 1024 * 1024

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function filenameStem(filename: string) {
  return filename.replace(/\.pdf$/i, '').replace(/[<>:"/\\|?*]/g, '-').trim() || 'document'
}

function parsePageRanges(value: string, pageCount: number) {
  const ranges = value.split(',').map((part) => part.trim()).filter(Boolean)
  if (!ranges.length) throw new Error('Enter one or more page numbers or ranges, such as 1-3, 5.')

  const selectedPages = new Set<number>()
  return ranges.map((range) => {
    const match = range.match(/^(\d+)(?:\s*-\s*(\d+))?$/)
    if (!match) throw new Error(`“${range}” is not a valid page number or range.`)
    const start = Number(match[1])
    const end = Number(match[2] || match[1])
    if (start > end) throw new Error(`Page range ${range} must start with the smaller page number.`)
    if (start < 1 || end > pageCount) throw new Error(`Page range ${range} is outside this PDF. It has ${pageCount} pages.`)
    const pages = Array.from({ length: end - start + 1 }, (_, index) => start + index)
    for (const page of pages) {
      if (selectedPages.has(page)) throw new Error(`Page ${page} appears more than once in the ranges.`)
      selectedPages.add(page)
    }
    return { label: start === end ? `${start}` : `${start}-${end}`, pages }
  })
}

function asPdfBuffer(bytes: Uint8Array) {
  const buffer = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(buffer).set(bytes)
  return buffer
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} bytes`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('Your browser could not encode a page image.'))
    }, 'image/jpeg', quality)
  })
}

function wrapText(text: string, maxWidth: number, font: { widthOfTextAtSize: (text: string, size: number) => number }, size: number) {
  const lines: string[] = []
  for (const paragraph of text.split(/\r?\n/)) {
    if (!paragraph.trim()) {
      lines.push('')
      continue
    }
    let line = ''
    for (const word of paragraph.split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word
      if (line && font.widthOfTextAtSize(candidate, size) > maxWidth) {
        lines.push(line)
        line = word
      } else {
        line = candidate
      }
    }
    if (line) lines.push(line)
  }
  return lines
}

function PdfWorkspace({ tool, onClose }: Props) {
  const [files, setFiles] = useState<File[]>([])
  const [pageCount, setPageCount] = useState(0)
  const [editablePages, setEditablePages] = useState<EditablePage[]>([])
  const [pageRanges, setPageRanges] = useState('')
  const [rotation, setRotation] = useState(90)
  const [overlayText, setOverlayText] = useState('')
  const [overlayPage, setOverlayPage] = useState('1')
  const [fontSize, setFontSize] = useState('16')
  const [overlayColor, setOverlayColor] = useState('#6353c9')
  const [compressionMode, setCompressionMode] = useState<CompressionMode>('lossless')
  const [rasterizationConfirmed, setRasterizationConfirmed] = useState(false)
  const [rebuildConfirmed, setRebuildConfirmed] = useState(false)
  const [progress, setProgress] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const chooseFiles = async (selected: FileList | null) => {
    if (!selected) return
    const next = Array.from(selected)
    setError('')
    setMessage('')
    setPageCount(0)
    setEditablePages([])
    setRasterizationConfirmed(false)
    setRebuildConfirmed(false)
    if (!next.length) {
      setFiles([])
      return
    }
    if (next.some((file) => !file.name.toLowerCase().endsWith('.pdf') || (file.type && file.type !== 'application/pdf'))) {
      setFiles([])
      setError('Choose PDF files only.')
      return
    }
    if (next.some((file) => file.size > MAX_FILE_BYTES)) {
      setFiles([])
      setError('Each PDF must be smaller than 25 MB.')
      return
    }
    if (next.reduce((total, file) => total + file.size, 0) > MAX_TOTAL_BYTES) {
      setFiles([])
      setError('The selected PDFs must total 75 MB or less.')
      return
    }
    setFiles(next)
    if (tool.id !== 'pdf-split' && tool.id !== 'pdf-overlay' && tool.id !== 'pdf-text-rebuild') return

    setBusy(true)
    try {
      if (tool.id === 'pdf-text-rebuild') {
        const { getDocument } = await import('./pdfRenderer')
        const loadingTask = getDocument({ data: await next[0].arrayBuffer() })
        const source = await loadingTask.promise
        const pages: EditablePage[] = []
        try {
          for (let pageNumber = 1; pageNumber <= source.numPages; pageNumber++) {
            const page = await source.getPage(pageNumber)
            const viewport = page.getViewport({ scale: 1 })
            const content = await page.getTextContent()
            let text = content.items
              .map((item) => 'str' in item ? `${item.str}${item.hasEOL ? '\n' : ' '}` : '')
              .join('')
              .replace(/[ \t]+\n/g, '\n')
              .trim()
            if (!text) {
              setProgress(`Running OCR on page ${pageNumber}/${source.numPages}…`)
              const ocrViewport = page.getViewport({ scale: 1.5 })
              const canvas = document.createElement('canvas')
              canvas.width = Math.ceil(ocrViewport.width)
              canvas.height = Math.ceil(ocrViewport.height)
              const context = canvas.getContext('2d')
              if (context) {
                await page.render({ canvas, canvasContext: context, viewport: ocrViewport, background: '#ffffff' }).promise
                const { recognizeCanvas } = await import('./ocr')
                text = await recognizeCanvas(canvas, (progress) => setProgress(`OCR page ${pageNumber}/${source.numPages}: ${progress}%`))
              }
              canvas.width = 0
              canvas.height = 0
            }
            pages.push({ width: viewport.width, height: viewport.height, text })
            page.cleanup()
          }
        } finally {
          await loadingTask.destroy()
        }
        if (!pages.some((page) => page.text)) throw new Error('No selectable text was found. Scanned PDFs need OCR, which is not available in this tool.')
        setEditablePages(pages)
        setPageCount(pages.length)
      } else {
        const { PDFDocument } = await import('pdf-lib')
        const document = await PDFDocument.load(await next[0].arrayBuffer())
        setPageCount(document.getPageCount())
      }
    } catch (reason) {
      setFiles([])
      setError(reason instanceof Error ? `Could not read this PDF: ${reason.message}` : 'Could not read this PDF.')
    } finally {
      setBusy(false)
    }
  }

  const run = async () => {
    setBusy(true)
    setError('')
    setMessage('')
    setProgress('')
    try {
      if (!files.length) throw new Error('Choose a PDF to continue.')
      if (tool.id === 'pdf-compress' && compressionMode !== 'lossless' && !rasterizationConfirmed) throw new Error('Confirm the rasterization and quality trade-off before continuing.')
      if (tool.id === 'pdf-text-rebuild' && !rebuildConfirmed) throw new Error('Confirm that you want to rebuild a text-first PDF before continuing.')
      const { PDFDocument, StandardFonts, rgb, degrees } = await import('pdf-lib')

      if (tool.id === 'pdf-merge') {
        if (files.length < 2) throw new Error('Choose at least two PDFs to merge.')
        const merged = await PDFDocument.create()
        for (const file of files) {
          const source = await PDFDocument.load(await file.arrayBuffer())
          const pages = await merged.copyPages(source, source.getPageIndices())
          pages.forEach((page) => merged.addPage(page))
        }
        saveBlob(new Blob([asPdfBuffer(await merged.save())], { type: 'application/pdf' }), 'merged.pdf')
        setMessage(`Merged ${files.length} PDFs into one ${merged.getPageCount()}-page document.`)
      } else if (tool.id === 'pdf-split') {
        const { default: JSZip } = await import('jszip')
        const source = await PDFDocument.load(await files[0].arrayBuffer())
        const ranges = parsePageRanges(pageRanges, source.getPageCount())
        const zip = new JSZip()
        const stem = filenameStem(files[0].name)
        for (const range of ranges) {
          const part = await PDFDocument.create()
          const pages = await part.copyPages(source, range.pages.map((page) => page - 1))
          pages.forEach((page) => part.addPage(page))
          zip.file(`${stem}-pages-${range.label}.pdf`, asPdfBuffer(await part.save()))
        }
        saveBlob(await zip.generateAsync({ type: 'blob' }), `${stem}-split.zip`)
        setMessage(`Created ${ranges.length} PDF part${ranges.length === 1 ? '' : 's'} in a ZIP archive.`)
      } else if (tool.id === 'pdf-rotate') {
        const document = await PDFDocument.load(await files[0].arrayBuffer())
        document.getPages().forEach((page) => {
          const angle = (page.getRotation().angle + rotation) % 360
          page.setRotation(degrees(angle))
        })
        saveBlob(new Blob([asPdfBuffer(await document.save())], { type: 'application/pdf' }), `${filenameStem(files[0].name)}-rotated.pdf`)
        setMessage(`Rotated all ${document.getPageCount()} pages by ${rotation}° clockwise.`)
      } else if (tool.id === 'pdf-overlay') {
        const document = await PDFDocument.load(await files[0].arrayBuffer())
        const pageNumber = Number(overlayPage)
        const size = Number(fontSize)
        if (!overlayText.trim()) throw new Error('Enter the text you want to add as an overlay.')
        if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > document.getPageCount()) throw new Error(`Enter a page number from 1 to ${document.getPageCount()}.`)
        if (!Number.isInteger(size) || size < 6 || size > 96) throw new Error('Font size must be between 6 and 96 points.')
        const page = document.getPage(pageNumber - 1)
        const font = await document.embedFont(StandardFonts.Helvetica)
        const color = overlayColor === '#202033' ? rgb(0.125, 0.125, 0.2) : overlayColor === '#2873a8' ? rgb(0.157, 0.451, 0.659) : rgb(0.388, 0.325, 0.788)
        page.drawText(overlayText.trim(), { x: 48, y: 48, size, font, color, maxWidth: page.getWidth() - 96 })
        saveBlob(new Blob([asPdfBuffer(await document.save())], { type: 'application/pdf' }), `${filenameStem(files[0].name)}-with-overlay.pdf`)
        setMessage(`Added a text overlay to page ${pageNumber}. The original PDF text was not edited.`)
      } else if (tool.id === 'pdf-compress') {
        if (compressionMode === 'lossless') {
          const document = await PDFDocument.load(await files[0].arrayBuffer())
          const output = asPdfBuffer(await document.save({ useObjectStreams: true, objectsPerTick: 50 }))
          const difference = files[0].size - output.byteLength
          const percent = files[0].size ? Math.abs((difference / files[0].size) * 100).toFixed(1) : '0.0'
          saveBlob(new Blob([output], { type: 'application/pdf' }), `${filenameStem(files[0].name)}-optimized.pdf`)
          setMessage(difference > 0
            ? `Lossless structure optimization reduced the file by ${percent}% (${formatBytes(files[0].size)} → ${formatBytes(output.byteLength)}).`
            : difference < 0
              ? `No lossless size reduction: output is ${percent}% larger (${formatBytes(output.byteLength)} vs ${formatBytes(files[0].size)}). It was downloaded for comparison; keep the original if it is smaller.`
              : `No lossless size reduction: output is unchanged at ${formatBytes(output.byteLength)}.`)
        } else {
          const presets: Record<Exclude<CompressionMode, 'lossless'>, { dpi: number; quality: number; label: string }> = {
            high: { dpi: 96, quality: 0.52, label: 'High compression' },
            medium: { dpi: 144, quality: 0.68, label: 'Medium compression' },
            low: { dpi: 180, quality: 0.82, label: 'Low compression' },
          }
          const preset = presets[compressionMode]
          const { getDocument } = await import('./pdfRenderer')
          const loadingTask = getDocument({ data: await files[0].arrayBuffer() })
          const source = await loadingTask.promise
          if (source.numPages > 100) {
            await loadingTask.destroy()
            throw new Error('This browser-based compressor supports up to 100 pages per PDF.')
          }
          const compressed = await PDFDocument.create()
          try {
            for (let pageNumber = 1; pageNumber <= source.numPages; pageNumber++) {
              setProgress(`Rendering page ${pageNumber} of ${source.numPages}…`)
              const sourcePage = await source.getPage(pageNumber)
              const originalViewport = sourcePage.getViewport({ scale: 1 })
              const viewport = sourcePage.getViewport({ scale: preset.dpi / 72 })
              const canvas = document.createElement('canvas')
              canvas.width = Math.ceil(viewport.width)
              canvas.height = Math.ceil(viewport.height)
              if (canvas.width * canvas.height > 18000000) {
                throw new Error(`Page ${pageNumber} is too large to safely rasterize at this quality. Try a higher-compression setting or a smaller PDF.`)
              }
              const context = canvas.getContext('2d')
              if (!context) throw new Error('Your browser could not start PDF page rendering.')
              await sourcePage.render({ canvas, canvasContext: context, viewport, background: '#ffffff' }).promise
              const image = await compressed.embedJpg(await (await canvasToJpeg(canvas, preset.quality)).arrayBuffer())
              const page = compressed.addPage([originalViewport.width, originalViewport.height])
              page.drawImage(image, { x: 0, y: 0, width: originalViewport.width, height: originalViewport.height })
              canvas.width = 0
              canvas.height = 0
              sourcePage.cleanup()
            }
          } finally {
            await loadingTask.destroy()
          }
          const output = asPdfBuffer(await compressed.save())
          const difference = files[0].size - output.byteLength
          const percent = files[0].size ? Math.abs((difference / files[0].size) * 100).toFixed(1) : '0.0'
          saveBlob(new Blob([output], { type: 'application/pdf' }), `${filenameStem(files[0].name)}-rasterized.pdf`)
          setMessage(difference > 0
            ? `${preset.label}: ${formatBytes(files[0].size)} → ${formatBytes(output.byteLength)} (${percent}% smaller). All pages were rasterized; text and vector elements are no longer selectable.`
            : difference < 0
              ? `No compression achieved: the rasterized output is ${percent}% larger (${formatBytes(output.byteLength)} vs ${formatBytes(files[0].size)}). It was downloaded for comparison; keep the original if it is smaller.`
              : `The rasterized output is the same size as the original (${formatBytes(output.byteLength)}). No size reduction was achieved.`)
        }
      } else if (tool.id === 'pdf-text-rebuild') {
        const rebuilt = await PDFDocument.create()
        const font = await rebuilt.embedFont(StandardFonts.Helvetica)
        const fontSize = 11
        const color = rgb(0.13, 0.13, 0.18)
        for (const sourcePage of editablePages) {
          const margin = Math.min(42, Math.max(12, sourcePage.width * 0.08))
          const pageWidth = Math.max(180, sourcePage.width)
          const pageHeight = Math.max(180, sourcePage.height)
          const lines = wrapText(sourcePage.text, pageWidth - margin * 2, font, fontSize)
          let outputPage = rebuilt.addPage([pageWidth, pageHeight])
          let y = pageHeight - margin - fontSize
          for (const line of lines) {
            if (y < margin) {
              outputPage = rebuilt.addPage([pageWidth, pageHeight])
              y = pageHeight - margin - fontSize
            }
            if (line) outputPage.drawText(line, { x: margin, y, size: fontSize, font, color, maxWidth: pageWidth - margin * 2 })
            y -= fontSize * 1.4
          }
        }
        saveBlob(new Blob([asPdfBuffer(await rebuilt.save())], { type: 'application/pdf' }), `${filenameStem(files[0].name)}-text-rebuilt.pdf`)
        setMessage('Created a new text-first PDF from your edited page text. Original layout, graphics, and embedded text objects were not preserved.')
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Something went wrong while processing this PDF.')
    } finally {
      setBusy(false)
      setProgress('')
    }
  }

  const multiFile = tool.id === 'pdf-merge'
  const inputRefLabel = multiFile ? 'Select two or more PDF files' : 'Select a PDF from your device'

  return (
    <div className="workspace-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="workspace-dialog" role="dialog" aria-modal="true" aria-labelledby="pdf-workspace-title">
        <header className="workspace-header">
          <div><span className="workspace-category">{tool.category}</span><h2 id="pdf-workspace-title">{tool.title}</h2><p>{tool.description}</p></div>
          <button className="workspace-close" onClick={onClose} aria-label="Close tool"><X size={19} /></button>
        </header>
        <div className="workspace-content">
          <label className="upload-box">
            <input type="file" accept=".pdf,application/pdf" multiple={multiFile} onChange={(event) => { void chooseFiles(event.target.files) }} />
            <span className="upload-mark"><FilePlus2 size={21} /></span>
            <strong>{files.length ? `${files.length} PDF${files.length === 1 ? '' : 's'} selected` : inputRefLabel}</strong>
            <span>PDF files · up to 25 MB each, 75 MB total</span>
            <span className="upload-browse">Browse files</span>
          </label>
          {files.length > 0 && <div className="selected-files">{files.map((file, index) => <div key={`${file.name}-${index}`}><span>{file.name}</span><small>{(file.size / (1024 * 1024)).toFixed(2)} MB</small></div>)}</div>}
          {(tool.id === 'pdf-split' || tool.id === 'pdf-overlay') && pageCount > 0 && <p className="pdf-page-count">This PDF has {pageCount} pages.</p>}
          {tool.id === 'pdf-split' && <label className="field-label">Page ranges to extract<input value={pageRanges} onChange={(event) => setPageRanges(event.target.value)} placeholder="e.g. 1-3, 5" /><small>Each comma-separated range becomes a separate PDF in a ZIP.</small></label>}
          {tool.id === 'pdf-rotate' && <label className="field-label">Rotate pages<select value={rotation} onChange={(event) => setRotation(Number(event.target.value))}><option value={90}>90° clockwise</option><option value={180}>180°</option><option value={270}>270° clockwise</option></select><small>Applies the selected rotation to every page.</small></label>}
          {tool.id === 'pdf-overlay' && (
            <div className="pdf-overlay-fields">
              <label className="field-label">Overlay text<input value={overlayText} onChange={(event) => setOverlayText(event.target.value)} placeholder="Enter text to place on the PDF" /></label>
              <div className="resize-options">
                <label className="field-label">Page number<input type="number" min="1" max={pageCount || undefined} value={overlayPage} onChange={(event) => setOverlayPage(event.target.value)} /></label>
                <label className="field-label">Font size (pt)<input type="number" min="6" max="96" value={fontSize} onChange={(event) => setFontSize(event.target.value)} /></label>
              </div>
              <label className="field-label">Text color<select value={overlayColor} onChange={(event) => setOverlayColor(event.target.value)}><option value="#6353c9">Indigo</option><option value="#202033">Charcoal</option><option value="#2873a8">Blue</option></select></label>
              <p className="pdf-disclosure">Adds a new text layer at the bottom-left of the page using a standard font. Use basic Latin characters; existing PDF text is not edited.</p>
            </div>
          )}
          {tool.id === 'pdf-compress' && (
            <div className="pdf-compression-options">
              <label className="field-label">Compression method<select value={compressionMode} onChange={(event) => { setCompressionMode(event.target.value as CompressionMode); setRasterizationConfirmed(false) }}><option value="lossless">Lossless structure optimization</option><option value="high">High compression — 96 DPI, smaller text and images</option><option value="medium">Medium compression — 144 DPI</option><option value="low">Low compression — 180 DPI, higher image quality</option></select></label>
              {compressionMode === 'lossless'
                ? <p className="pdf-disclosure">Rewrites PDF structure while preserving page content. It may produce little or no size reduction; actual sizes are measured.</p>
                : <><p className="pdf-disclosure">This rebuilds each page as a JPEG image. Text search, selection, links, forms, annotations, and vector sharpness will be lost. Output may be larger; actual sizes are compared after processing.</p><label className="check-label"><input type="checkbox" checked={rasterizationConfirmed} onChange={(event) => setRasterizationConfirmed(event.target.checked)} /> I understand this rasterizes every page and can reduce quality.</label></>}
            </div>
          )}
          {tool.id === 'pdf-text-rebuild' && editablePages.length > 0 && (
            <div className="pdf-text-editor">
              <p className="pdf-disclosure">Edit extracted selectable text, then rebuild a new text-first PDF. This does not change the original PDF’s embedded text, layout, images, or formatting.</p>
              {editablePages.map((page, index) => <label className="field-label" key={index}>Page {index + 1}<textarea rows={7} value={page.text} onChange={(event) => setEditablePages((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, text: event.target.value } : item))} /></label>)}
              <label className="check-label"><input type="checkbox" checked={rebuildConfirmed} onChange={(event) => setRebuildConfirmed(event.target.checked)} /> I understand this creates a new text-first PDF, not an in-place edit.</label>
            </div>
          )}
          {progress && <p className="pdf-progress" role="status">{progress}</p>}
          <button className="workspace-primary" onClick={() => { void run() }} disabled={busy || files.length === 0 || (tool.id === 'pdf-merge' && files.length < 2) || (tool.id === 'pdf-compress' && compressionMode !== 'lossless' && !rasterizationConfirmed) || (tool.id === 'pdf-text-rebuild' && !rebuildConfirmed)}>
            {busy ? <LoaderCircle className="spin" size={15} /> : <ArrowDownToLine size={15} />}
            {busy ? 'Working on your PDF…' : tool.id === 'pdf-merge' ? 'Merge & download PDF' : tool.id === 'pdf-split' ? 'Split & download ZIP' : tool.id === 'pdf-rotate' ? 'Rotate & download PDF' : tool.id === 'pdf-overlay' ? 'Add overlay & download' : tool.id === 'pdf-compress' ? 'Compress & compare sizes' : 'Create edited text-first PDF'}
          </button>
          {message && <div className="workspace-message"><Check size={15} />{message}</div>}
          {error && <div className="workspace-error" role="alert">{error}</div>}
          <p className="local-note"><LockKeyhole size={12} /> PDFs are processed in this browser and are not uploaded to NexTools.</p>
        </div>
      </section>
    </div>
  )
}

export default PdfWorkspace
