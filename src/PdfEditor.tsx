import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { ArrowDownToLine, ArrowDown, ArrowUp, Check, FilePlus2, ImagePlus, LoaderCircle, LockKeyhole, Pencil, RotateCcw, RotateCw, Trash2, X } from 'lucide-react'

type Props = {
  tool: { title: string; category: string; description: string }
  onClose: () => void
}

type Point = { x: number; y: number }
type Stroke = Point[]
type PagePreview = { pageNumber: number; dataUrl: string }

const MAX_FILE_BYTES = 25 * 1024 * 1024
const MAX_PAGES = 40
const MAX_HISTORY = 5

function asPdfBuffer(bytes: Uint8Array) {
  const buffer = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(buffer).set(bytes)
  return buffer
}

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

function PdfEditor({ tool, onClose }: Props) {
  const [fileName, setFileName] = useState('')
  const [documentBytes, setDocumentBytes] = useState<Uint8Array | null>(null)
  const [pagePreviews, setPagePreviews] = useState<PagePreview[]>([])
  const [selectedPage, setSelectedPage] = useState(0)
  const [undoStack, setUndoStack] = useState<Uint8Array[]>([])
  const [redoStack, setRedoStack] = useState<Uint8Array[]>([])
  const [drawMode, setDrawMode] = useState(false)
  const [draftStrokes, setDraftStrokes] = useState<Stroke[]>([])
  const [activeStroke, setActiveStroke] = useState<Stroke | null>(null)
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imageWidth, setImageWidth] = useState('160')
  const [imageX, setImageX] = useState('48')
  const [imageY, setImageY] = useState('48')
  const [textContent, setTextContent] = useState('')
  const [textSize, setTextSize] = useState('16')
  const [textX, setTextX] = useState('48')
  const [textY, setTextY] = useState('48')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const previewImageRef = useRef<HTMLImageElement>(null)
  const drawingCanvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!documentBytes) return

    let cancelled = false
    const renderPreviews = async () => {
      const { getDocument } = await import('./pdfRenderer')
      const task = getDocument({ data: new Uint8Array(documentBytes) })
      try {
        const pdf = await task.promise
        if (pdf.numPages > MAX_PAGES) throw new Error(`The editor supports up to ${MAX_PAGES} pages to keep previews responsive.`)
        const previews: PagePreview[] = []
        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
          if (cancelled) return
          setProgress(`Preparing page previews ${pageNumber}/${pdf.numPages}…`)
          const page = await pdf.getPage(pageNumber)
          const viewport = page.getViewport({ scale: 0.48 })
          const canvas = document.createElement('canvas')
          canvas.width = Math.ceil(viewport.width)
          canvas.height = Math.ceil(viewport.height)
          const context = canvas.getContext('2d')
          if (!context) throw new Error('Your browser could not render a PDF page.')
          await page.render({ canvas, canvasContext: context, viewport, background: '#ffffff' }).promise
          previews.push({ pageNumber, dataUrl: canvas.toDataURL('image/jpeg', 0.78) })
          canvas.width = 0
          canvas.height = 0
          page.cleanup()
        }
        if (!cancelled) {
          setPagePreviews(previews)
          setSelectedPage((current) => Math.min(current, previews.length - 1))
          setProgress('')
          setError('')
        }
      } catch (reason) {
        if (!cancelled) {
          setProgress('')
          setError(reason instanceof Error ? reason.message : 'Could not render these PDF pages.')
        }
      } finally {
        await task.destroy()
      }
    }
    void renderPreviews()
    return () => { cancelled = true }
  }, [documentBytes])

  useEffect(() => {
    const canvas = drawingCanvasRef.current
    const image = previewImageRef.current
    if (!canvas || !image || !image.complete) return
    const bounds = image.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    const scale = window.devicePixelRatio || 1
    canvas.width = Math.round(bounds.width * scale)
    canvas.height = Math.round(bounds.height * scale)
    canvas.style.width = `${bounds.width}px`
    canvas.style.height = `${bounds.height}px`
    const context = canvas.getContext('2d')
    if (!context) return
    context.scale(scale, scale)
    context.strokeStyle = '#6958c6'
    context.lineWidth = 3
    context.lineCap = 'round'
    context.lineJoin = 'round'
    for (const stroke of [...draftStrokes, ...(activeStroke ? [activeStroke] : [])]) {
      if (stroke.length < 2) continue
      context.beginPath()
      context.moveTo(stroke[0].x * bounds.width, stroke[0].y * bounds.height)
      for (const point of stroke.slice(1)) context.lineTo(point.x * bounds.width, point.y * bounds.height)
      context.stroke()
    }
  }, [activeStroke, draftStrokes, pagePreviews, selectedPage])

  const chooseFile = async (selected: FileList | null) => {
    const file = selected?.[0]
    if (!file) return
    setError('')
    setMessage('')
    setProgress('')
    setPagePreviews([])
    setUndoStack([])
    setRedoStack([])
    setDraftStrokes([])
    setActiveStroke(null)
    setDocumentBytes(null)
    setFileName('')
    if (!file.name.toLowerCase().endsWith('.pdf') || (file.type && file.type !== 'application/pdf')) {
      setError('Choose a PDF file.')
      return
    }
    if (file.size > MAX_FILE_BYTES) {
      setError('The PDF must be smaller than 25 MB.')
      return
    }
    setBusy(true)
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const { PDFDocument } = await import('pdf-lib')
      const document = await PDFDocument.load(new Uint8Array(bytes))
      if (document.getPageCount() > MAX_PAGES) throw new Error(`The editor supports up to ${MAX_PAGES} pages to keep previews responsive.`)
      setFileName(file.name)
      setDocumentBytes(bytes)
      setSelectedPage(0)
    } catch (reason) {
      setDocumentBytes(null)
      setError(reason instanceof Error ? reason.message : 'Could not open this PDF.')
    } finally {
      setBusy(false)
    }
  }

  const applyEdit = async (edit: (source: import('pdf-lib').PDFDocument) => Promise<import('pdf-lib').PDFDocument | void> | import('pdf-lib').PDFDocument | void) => {
    if (!documentBytes || busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const { PDFDocument } = await import('pdf-lib')
      const source = await PDFDocument.load(new Uint8Array(documentBytes))
      const replacement = await edit(source)
      const output = new Uint8Array(await (replacement || source).save())
      setUndoStack((past) => [...past, documentBytes].slice(-MAX_HISTORY))
      setRedoStack([])
      setDocumentBytes(output)
      setDraftStrokes([])
      setActiveStroke(null)
      setMessage('Change applied. Use undo if you want to restore the previous version.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not apply this PDF edit.')
    } finally {
      setBusy(false)
    }
  }

  const undo = () => {
    if (!documentBytes || !undoStack.length || busy) return
    const previous = undoStack[undoStack.length - 1]
    setUndoStack((past) => past.slice(0, -1))
    setRedoStack((future) => [...future, documentBytes].slice(-MAX_HISTORY))
    setDocumentBytes(previous)
    setDraftStrokes([])
    setActiveStroke(null)
    setMessage('Last PDF edit undone.')
  }

  const redo = () => {
    if (!documentBytes || !redoStack.length || busy) return
    const next = redoStack[redoStack.length - 1]
    setRedoStack((future) => future.slice(0, -1))
    setUndoStack((past) => [...past, documentBytes].slice(-MAX_HISTORY))
    setDocumentBytes(next)
    setDraftStrokes([])
    setActiveStroke(null)
    setMessage('PDF edit restored.')
  }

  const movePage = (offset: -1 | 1) => applyEdit(async (source) => {
    const target = selectedPage + offset
    if (target < 0 || target >= source.getPageCount()) return
    const order = source.getPageIndices()
    ;[order[selectedPage], order[target]] = [order[target], order[selectedPage]]
    const reordered = await (await import('pdf-lib')).PDFDocument.create()
    const pages = await reordered.copyPages(source, order)
    pages.forEach((page) => reordered.addPage(page))
    setSelectedPage(target)
    return reordered
  })

  const applyDrawing = () => applyEdit(async (source) => {
    if (!draftStrokes.length) throw new Error('Draw on the page preview before applying the drawing.')
    const page = source.getPage(selectedPage)
    const { rgb } = await import('pdf-lib')
    for (const stroke of draftStrokes) {
      for (let index = 1; index < stroke.length; index++) {
        const start = stroke[index - 1]
        const end = stroke[index]
        page.drawLine({
          start: { x: start.x * page.getWidth(), y: (1 - start.y) * page.getHeight() },
          end: { x: end.x * page.getWidth(), y: (1 - end.y) * page.getHeight() },
          thickness: 2,
          color: rgb(0.41, 0.35, 0.78),
        })
      }
    }
  })

  const addImage = () => applyEdit(async (source) => {
    if (!imageFile) throw new Error('Choose a PNG or JPEG image to insert.')
    if (!['image/png', 'image/jpeg'].includes(imageFile.type)) throw new Error('Choose a PNG or JPEG image.')
    if (imageFile.size > MAX_FILE_BYTES) throw new Error('The image must be smaller than 25 MB.')
    const width = Number(imageWidth)
    const x = Number(imageX)
    const y = Number(imageY)
    if (![width, x, y].every(Number.isFinite) || width < 8 || width > 1000 || x < 0 || y < 0) {
      throw new Error('Enter a width from 8 to 1,000 points and non-negative X/Y positions.')
    }
    const page = source.getPage(selectedPage)
    const bitmap = await createImageBitmap(imageFile)
    if (bitmap.width * bitmap.height > 8_000_000) {
      bitmap.close()
      throw new Error('Images up to 8 megapixels are supported.')
    }
    const height = width * bitmap.height / bitmap.width
    bitmap.close()
    if (x + width > page.getWidth() || y + height > page.getHeight()) throw new Error('The image would extend beyond the page. Adjust its position or width.')
    const bytes = await imageFile.arrayBuffer()
    const embedded = imageFile.type === 'image/png'
      ? await source.embedPng(bytes)
      : await source.embedJpg(bytes)
    page.drawImage(embedded, { x, y, width, height })
  })

  const addText = () => applyEdit(async (source) => {
    if (!textContent.trim()) throw new Error('Enter text to add to the selected page.')
    const size = Number(textSize)
    const x = Number(textX)
    const y = Number(textY)
    if (![size, x, y].every(Number.isFinite) || size < 6 || size > 96 || x < 0 || y < 0) {
      throw new Error('Enter a text size from 6 to 96 points and non-negative coordinates.')
    }
    const page = source.getPage(selectedPage)
    if (x > page.getWidth() || y > page.getHeight()) throw new Error('The text position is outside the page.')
    const { StandardFonts, rgb } = await import('pdf-lib')
    const font = await source.embedFont(StandardFonts.Helvetica)
    page.drawText(textContent.trim(), { x, y, size, font, color: rgb(0.13, 0.13, 0.18), maxWidth: page.getWidth() - x })
  })

  const rotateSelectedPage = (angle: 90 | 180 | 270) => applyEdit(async (source) => {
    const page = source.getPage(selectedPage)
    const { degrees } = await import('pdf-lib')
    page.setRotation(degrees((page.getRotation().angle + angle) % 360))
  })

  const selectedPreview = pagePreviews[selectedPage]

  const getPointerPoint = (event: PointerEvent<HTMLCanvasElement>): Point => {
    const bounds = event.currentTarget.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)),
      y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)),
    }
  }

  return (
    <div className="workspace-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="workspace-dialog pdf-editor-dialog" role="dialog" aria-modal="true" aria-labelledby="pdf-editor-title">
        <header className="workspace-header">
          <div><span className="workspace-category">{tool.category}</span><h2 id="pdf-editor-title">{tool.title}</h2><p>{tool.description}</p></div>
          <button className="workspace-close" onClick={onClose} aria-label="Close tool"><X size={19} /></button>
        </header>
        <div className="workspace-content">
          <label className="upload-box">
            <input type="file" accept=".pdf,application/pdf" onChange={(event) => { void chooseFile(event.target.files) }} />
            <span className="upload-mark"><FilePlus2 size={21} /></span>
            <strong>{fileName || 'Choose a PDF to edit'}</strong>
            <span>PDF · up to 25 MB · up to {MAX_PAGES} pages</span>
            <span className="upload-browse">Browse files</span>
          </label>

          {documentBytes && (
            <>
              <div className="pdf-editor-history">
                <button type="button" onClick={undo} disabled={!undoStack.length || busy}><RotateCcw size={14} /> Undo</button>
                <button type="button" onClick={redo} disabled={!redoStack.length || busy}><RotateCw size={14} /> Redo</button>
                <span>{pagePreviews.length} page{pagePreviews.length === 1 ? '' : 's'} · Page {selectedPage + 1}</span>
              </div>
              <div className="pdf-editor-pages" aria-label="PDF page previews">
                {pagePreviews.map((preview, index) => (
                  <div className={`pdf-editor-page ${selectedPage === index ? 'selected' : ''}`} key={index}>
                    <button type="button" className="pdf-editor-page-select" onClick={() => { setSelectedPage(index); setDraftStrokes([]) }} aria-label={`Select page ${index + 1}`} disabled={busy}>
                      <img src={preview.dataUrl} alt="" />
                      <span>Page {index + 1}</span>
                    </button>
                    <div className="pdf-editor-page-actions">
                      <button type="button" onClick={() => { setSelectedPage(index); void applyEdit(async (source) => {
                        if (index === 0) throw new Error('This page is already first.')
                        const order = source.getPageIndices()
                        order.splice(index, 1)
                        order.unshift(index)
                        const reordered = await (await import('pdf-lib')).PDFDocument.create()
                        const pages = await reordered.copyPages(source, order)
                        pages.forEach((page) => reordered.addPage(page))
                        setSelectedPage(0)
                        return reordered
                      }) }} disabled={busy || index === 0} aria-label={`Move page ${index + 1} to first`}><ArrowUp size={12} /></button>
                      <button type="button" onClick={() => { setSelectedPage(index); void applyEdit(async (source) => {
                        if (index === source.getPageCount() - 1) throw new Error('This page is already last.')
                        const order = source.getPageIndices()
                        order.splice(index, 1)
                        order.push(index)
                        const reordered = await (await import('pdf-lib')).PDFDocument.create()
                        const pages = await reordered.copyPages(source, order)
                        pages.forEach((page) => reordered.addPage(page))
                        setSelectedPage(source.getPageCount() - 1)
                        return reordered
                      }) }} disabled={busy || index === pagePreviews.length - 1} aria-label={`Move page ${index + 1} to last`}><ArrowDown size={12} /></button>
                      <button type="button" onClick={() => { setSelectedPage(index); void applyEdit((source) => {
                        if (source.getPageCount() <= 1) throw new Error('A PDF must keep at least one page.')
                        source.removePage(index)
                        setSelectedPage((current) => Math.min(current, source.getPageCount() - 1))
                      }) }} disabled={busy || pagePreviews.length <= 1} aria-label={`Delete page ${index + 1}`}><Trash2 size={12} /></button>
                    </div>
                  </div>
                ))}
              </div>
              {selectedPreview && (
                <div className="pdf-editor-preview-wrap">
                  <div className="docx-preview-heading"><strong>Page {selectedPage + 1} preview</strong><span>Drag to draw when drawing mode is on</span></div>
                  <div className={`pdf-editor-preview ${drawMode ? 'drawing' : ''}`}>
                    <img ref={previewImageRef} src={selectedPreview.dataUrl} alt={`Large preview of page ${selectedPage + 1}`} onLoad={() => setDraftStrokes((strokes) => [...strokes])} />
                    <canvas
                      ref={drawingCanvasRef}
                      aria-label="Drawing overlay"
                      onPointerDown={(event) => {
                        if (!drawMode) return
                        event.currentTarget.setPointerCapture(event.pointerId)
                        setActiveStroke([getPointerPoint(event)])
                      }}
                      onPointerMove={(event) => { if (drawMode && activeStroke) setActiveStroke((stroke) => stroke ? [...stroke, getPointerPoint(event)] : stroke) }}
                      onPointerUp={(event) => {
                        if (!drawMode || !activeStroke) return
                        setDraftStrokes((strokes) => [...strokes, [...activeStroke, getPointerPoint(event)]])
                        setActiveStroke(null)
                      }}
                      onPointerCancel={() => setActiveStroke(null)}
                    />
                  </div>
                </div>
              )}
              <div className="pdf-editor-controls">
                <div className="pdf-editor-control">
                  <div><strong>Draw on page</strong><span>Added as a new vector ink layer.</span></div>
                  <button type="button" className={drawMode ? 'active' : ''} onClick={() => setDrawMode((enabled) => !enabled)}><Pencil size={14} /> {drawMode ? 'Drawing on' : 'Draw'}</button>
                  {draftStrokes.length > 0 && <button type="button" onClick={() => { setDraftStrokes([]); setActiveStroke(null) }}>Clear draft</button>}
                  {draftStrokes.length > 0 && <button type="button" onClick={() => { void applyDrawing() }} disabled={busy}>Apply drawing</button>}
                </div>
                <div className="pdf-editor-control">
                  <div><strong>Insert image</strong><span>Place a PNG or JPEG using PDF point coordinates.</span></div>
                  <label className="editor-image-picker"><ImagePlus size={14} />{imageFile ? imageFile.name : 'Choose image'}<input type="file" accept="image/png,image/jpeg" onChange={(event) => setImageFile(event.target.files?.[0] || null)} /></label>
                  <label>Width<input type="number" min="8" max="1000" value={imageWidth} onChange={(event) => setImageWidth(event.target.value)} /></label>
                  <label>X<input type="number" min="0" value={imageX} onChange={(event) => setImageX(event.target.value)} /></label>
                  <label>Y<input type="number" min="0" value={imageY} onChange={(event) => setImageY(event.target.value)} /></label>
                  <button type="button" onClick={() => { void addImage() }} disabled={busy || !imageFile}><ImagePlus size={14} /> Insert</button>
                </div>
                <div className="pdf-editor-control">
                  <div><strong>Add text layer</strong><span>Insert a new standard Helvetica text object.</span></div>
                  <label>Text<input value={textContent} onChange={(event) => setTextContent(event.target.value)} placeholder="Text to add" /></label>
                  <label>Size<input type="number" min="6" max="96" value={textSize} onChange={(event) => setTextSize(event.target.value)} /></label>
                  <label>X<input type="number" min="0" value={textX} onChange={(event) => setTextX(event.target.value)} /></label>
                  <label>Y<input type="number" min="0" value={textY} onChange={(event) => setTextY(event.target.value)} /></label>
                  <button type="button" onClick={() => { void addText() }} disabled={busy || !textContent.trim()}><Pencil size={14} /> Add text</button>
                </div>
              </div>
              <div className="pdf-editor-controls">
                <div className="pdf-editor-control page-movement">
                  <div><strong>Reorder selected page</strong><span>Moves the selected page without rasterizing its visible content.</span></div>
                  <button type="button" onClick={() => { void movePage(-1) }} disabled={busy || selectedPage === 0}><ArrowUp size={14} /> Move up</button>
                  <button type="button" onClick={() => { void movePage(1) }} disabled={busy || selectedPage === pagePreviews.length - 1}><ArrowDown size={14} /> Move down</button>
                </div>
                <div className="pdf-editor-control">
                  <div><strong>Rotate selected page</strong><span>Changes only the selected page.</span></div>
                  <button type="button" onClick={() => { void rotateSelectedPage(90) }} disabled={busy}><RotateCw size={14} /> 90°</button>
                  <button type="button" onClick={() => { void rotateSelectedPage(180) }} disabled={busy}>180°</button>
                  <button type="button" onClick={() => { void rotateSelectedPage(270) }} disabled={busy}><RotateCcw size={14} /> 270°</button>
                </div>
              </div>
              <button className="workspace-primary" type="button" onClick={() => saveBlob(new Blob([asPdfBuffer(documentBytes)], { type: 'application/pdf' }), `${fileName.replace(/\.pdf$/i, '')}-edited.pdf`)} disabled={busy || !pagePreviews.length}>{busy ? <LoaderCircle className="spin" size={15} /> : <ArrowDownToLine size={15} />} {busy ? 'Applying changes…' : 'Download edited PDF'}</button>
            </>
          )}
          {progress && <p className="pdf-progress" role="status">{progress}</p>}
          {message && <div className="workspace-message"><Check size={15} />{message}</div>}
          {error && <div className="workspace-error" role="alert">{error}</div>}
          <p className="pdf-disclosure">Page moves, deletion, drawing, image placement, and undo/redo are supported locally. Reordering rebuilds the page tree and can discard document-level metadata or interactive form behavior. This tool does not edit existing embedded text in place; it adds new content layers.</p>
          <p className="local-note"><LockKeyhole size={12} /> Your PDF is processed in this browser and is not uploaded to NexTools.</p>
        </div>
      </section>
    </div>
  )
}

export default PdfEditor
