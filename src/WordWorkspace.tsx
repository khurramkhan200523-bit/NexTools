import { useState } from 'react'
import { ArrowDownToLine, Check, FilePlus2, LoaderCircle, LockKeyhole, Printer, X } from 'lucide-react'

export type OfficeToolId = 'word-to-pdf' | 'pdf-to-word' | 'excel-to-pdf'

type Props = {
  tool: { id: OfficeToolId; title: string; category: string; description: string }
  onClose: () => void
}

type SheetPreview = { name: string; rows: string[][]; truncated: boolean }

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

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]!)
}

function sheetPrintHtml(sheets: SheetPreview[]) {
  return sheets.map((sheet) => `<section><h1>${escapeHtml(sheet.name)}</h1><table><tbody>${sheet.rows.map((row) => `<tr>${row.map((value) => `<td>${escapeHtml(value)}</td>`).join('')}</tr>`).join('')}</tbody></table>${sheet.truncated ? '<p>Preview limited to the first 2,000 rows.</p>' : ''}</section>`).join('')
}

function WordWorkspace({ tool, onClose }: Props) {
  const [file, setFile] = useState<File | null>(null)
  const [previewHtml, setPreviewHtml] = useState('')
  const [warnings, setWarnings] = useState<string[]>([])
  const [pdfPages, setPdfPages] = useState<string[]>([])
  const [excelSheets, setExcelSheets] = useState<SheetPreview[]>([])
  const [selectedSheets, setSelectedSheets] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const chooseFile = (selected: FileList | null) => {
    const next = selected?.[0]
    setError('')
    setMessage('')
    setPreviewHtml('')
    setWarnings([])
    setPdfPages([])
    setExcelSheets([])
    setSelectedSheets([])
    if (!next) {
      setFile(null)
      return
    }
    const extension = next.name.split('.').pop()?.toLowerCase()
    const valid = tool.id === 'word-to-pdf' ? extension === 'docx'
      : tool.id === 'pdf-to-word' ? extension === 'pdf'
        : extension === 'xlsx'
    if (!valid) {
      setFile(null)
      setError(tool.id === 'word-to-pdf' ? 'Choose a modern Word document (.docx). Legacy .doc files are not supported.'
        : tool.id === 'pdf-to-word' ? 'Choose a PDF file.'
          : 'Choose an .xlsx workbook. Legacy .xls files are not supported.')
      return
    }
    if (next.size > 25 * 1024 * 1024) {
      setFile(null)
      setError('The selected file must be smaller than 25 MB.')
      return
    }
    setFile(next)
  }

  const convert = async () => {
    if (!file) {
      setError('Choose a file to continue.')
      return
    }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      if (tool.id === 'word-to-pdf') {
        const [{ default: mammoth }, { default: DOMPurify }] = await Promise.all([
          import('mammoth'),
          import('dompurify'),
        ])
        const result = await mammoth.convertToHtml(
          { arrayBuffer: await file.arrayBuffer() },
          { includeEmbeddedStyleMap: true, externalFileAccess: false },
        )
        const html = DOMPurify.sanitize(result.value, {
          FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
          FORBID_ATTR: ['style'],
          ALLOWED_URI_REGEXP: /^data:image\/(?:png|jpeg|gif|webp);base64,/i,
        })
        if (!html.trim()) throw new Error('No readable document content was found.')
        setPreviewHtml(html)
        setWarnings(result.messages.map((item) => item.message))
        setMessage('DOCX content is ready to print. Layout may differ from Word, especially for complex tables and pagination.')
      } else if (tool.id === 'pdf-to-word') {
        const { getDocument } = await import('./pdfRenderer')
        const loadingTask = getDocument({ data: await file.arrayBuffer() })
        const source = await loadingTask.promise
        if (source.numPages > 100) {
          await loadingTask.destroy()
          throw new Error('PDF-to-Word conversion supports up to 100 pages in this browser.')
        }
        const pages: string[] = []
        try {
          for (let pageNumber = 1; pageNumber <= source.numPages; pageNumber++) {
            const page = await source.getPage(pageNumber)
            const content = await page.getTextContent()
            let text = content.items
              .map((item) => 'str' in item ? `${item.str}${item.hasEOL ? '\n' : ' '}` : '')
              .join('')
              .replace(/[ \t]+\n/g, '\n')
              .trim()
            if (!text) {
              setMessage(`Running OCR on page ${pageNumber}/${source.numPages}…`)
              const ocrViewport = page.getViewport({ scale: 1.5 })
              const canvas = document.createElement('canvas')
              canvas.width = Math.ceil(ocrViewport.width)
              canvas.height = Math.ceil(ocrViewport.height)
              const context = canvas.getContext('2d')
              if (context) {
                await page.render({ canvas, canvasContext: context, viewport: ocrViewport, background: '#ffffff' }).promise
                const { recognizeCanvas } = await import('./ocr')
                text = await recognizeCanvas(canvas)
              }
              canvas.width = 0
              canvas.height = 0
            }
            pages.push(text)
            page.cleanup()
          }
        } finally {
          await loadingTask.destroy()
        }
        if (!pages.some(Boolean)) throw new Error('No selectable text was found. Scanned PDFs require OCR, which is not available here.')
        setPdfPages(pages)
        setMessage(`Extracted selectable text from ${pages.length} pages. Complex layout, tables, and images will not be preserved.`)
      } else {
        const { default: ExcelJS } = await import('exceljs')
        const workbook = new ExcelJS.Workbook()
        await workbook.xlsx.load(await file.arrayBuffer())
        const sheets = workbook.worksheets.map((worksheet) => {
          const truncated = worksheet.rowCount > 2000
          const rowCount = Math.min(worksheet.rowCount, 2000)
          const columnCount = Math.min(worksheet.columnCount, 60)
          const rows = Array.from({ length: rowCount }, (_, rowIndex) =>
            Array.from({ length: columnCount }, (_, columnIndex) => worksheet.getRow(rowIndex + 1).getCell(columnIndex + 1).text || ''),
          )
          return { name: worksheet.name, rows, truncated }
        })
        if (!sheets.length) throw new Error('No worksheets were found in this workbook.')
        setExcelSheets(sheets)
        setSelectedSheets(sheets.map((sheet) => sheet.name))
        setMessage('Workbook data is ready to print. Cell values are shown; formulas, charts, and advanced Excel layout are not reproduced.')
      }
    } catch (reason) {
      setPreviewHtml('')
      setPdfPages([])
      setExcelSheets([])
      setError(reason instanceof Error ? reason.message : 'Could not convert this document.')
    } finally {
      setBusy(false)
    }
  }

  const downloadDocx = async () => {
    if (!file || !pdfPages.length) return
    setBusy(true)
    setError('')
    try {
      const { Document, PageBreak, Packer, Paragraph, TextRun } = await import('docx')
      const children = pdfPages.flatMap((page, index) => {
        const paragraphs = page.split(/\r?\n/).map((line) => new Paragraph({ children: [new TextRun(line)] }))
        return index === 0 ? paragraphs : [new Paragraph({ children: [new PageBreak()] }), ...paragraphs]
      })
      const doc = new Document({ sections: [{ children }] })
      saveBlob(await Packer.toBlob(doc), `${file.name.replace(/\.pdf$/i, '')}-converted.docx`)
      setMessage('Created a DOCX from extracted PDF text. The original layout and graphics are not preserved.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not create the Word document.')
    } finally {
      setBusy(false)
    }
  }

  const printAsPdf = () => {
    if (tool.id === 'word-to-pdf' && !previewHtml) return
    if (tool.id === 'excel-to-pdf' && !selectedSheets.length) {
      setError('Select at least one worksheet to print.')
      return
    }
    const printWindow = window.open('', '_blank')
    if (!printWindow) {
      setError('Allow pop-ups for this page to open the print-ready document.')
      return
    }
    const body = tool.id === 'word-to-pdf' ? previewHtml
      : sheetPrintHtml(excelSheets.filter((sheet) => selectedSheets.includes(sheet.name)))
    printWindow.document.open()
    printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>NexTools print preview</title><style>
      @page{size:A4;margin:18mm}*{box-sizing:border-box}body{font:11pt/1.5 Arial,sans-serif;color:#202124}
      img{max-width:100%;height:auto}table{width:100%;border-collapse:collapse;page-break-inside:auto}tr{page-break-inside:avoid}
      td,th{border:1px solid #bbb;padding:5px;text-align:left;vertical-align:top}h1{font-size:16pt;page-break-after:avoid}
    </style></head><body>${body}</body></html>`)
    printWindow.document.close()
    printWindow.focus()
    window.setTimeout(() => printWindow.print(), 250)
  }

  const isReady = tool.id === 'word-to-pdf' ? Boolean(previewHtml)
    : tool.id === 'pdf-to-word' ? Boolean(pdfPages.length)
      : Boolean(excelSheets.length)

  return (
    <div className="workspace-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="workspace-dialog" role="dialog" aria-modal="true" aria-labelledby="office-workspace-title">
        <header className="workspace-header">
          <div><span className="workspace-category">{tool.category}</span><h2 id="office-workspace-title">{tool.title}</h2><p>{tool.description}</p></div>
          <button className="workspace-close" onClick={onClose} aria-label="Close tool"><X size={19} /></button>
        </header>
        <div className="workspace-content">
          <label className="upload-box">
            <input type="file" accept={tool.id === 'word-to-pdf' ? '.docx' : tool.id === 'pdf-to-word' ? '.pdf,application/pdf' : '.xlsx'} onChange={(event) => chooseFile(event.target.files)} />
            <span className="upload-mark"><FilePlus2 size={21} /></span>
            <strong>{file ? file.name : tool.id === 'word-to-pdf' ? 'Choose a Word document' : tool.id === 'pdf-to-word' ? 'Choose a PDF file' : 'Choose an Excel workbook'}</strong>
            <span>{tool.id === 'word-to-pdf' ? 'DOCX · up to 25 MB' : tool.id === 'pdf-to-word' ? 'PDF · up to 25 MB' : 'XLSX only · up to 25 MB'}</span>
            <span className="upload-browse">Browse files</span>
          </label>
          <button className="workspace-primary" onClick={() => { void convert() }} disabled={busy || !file}>
            {busy ? <LoaderCircle className="spin" size={15} /> : <Check size={15} />}
            {busy ? 'Converting locally…' : tool.id === 'word-to-pdf' ? 'Prepare print-ready PDF' : tool.id === 'pdf-to-word' ? 'Extract text from PDF' : 'Prepare worksheet preview'}
          </button>
          {message && <div className="workspace-message"><Check size={15} />{message}</div>}
          {warnings.length > 0 && <details className="conversion-warnings"><summary>{warnings.length} conversion note{warnings.length === 1 ? '' : 's'}</summary><ul>{warnings.map((warning, index) => <li key={`${index}-${warning}`}>{warning}</li>)}</ul></details>}
          {previewHtml && <div className="docx-preview-wrap"><div className="docx-preview-heading"><strong>Document preview</strong><span>Review before printing</span></div><div className="docx-preview" dangerouslySetInnerHTML={{ __html: previewHtml }} /></div>}
          {pdfPages.length > 0 && (
            <div className="pdf-text-preview">
              <strong>Extracted text preview</strong>
              {pdfPages.map((page, index) => <section key={index}><span>Page {index + 1}</span><pre>{page || '(No text on this page)'}</pre></section>)}
            </div>
          )}
          {excelSheets.length > 0 && (
            <>
              <fieldset className="sheet-selection"><legend>Worksheets to include</legend>{excelSheets.map((sheet) => <label key={sheet.name}><input type="checkbox" checked={selectedSheets.includes(sheet.name)} onChange={(event) => setSelectedSheets((current) => event.target.checked ? [...current, sheet.name] : current.filter((name) => name !== sheet.name))} />{sheet.name}</label>)}</fieldset>
              <div className="docx-preview-wrap"><div className="docx-preview-heading"><strong>Worksheet preview</strong><span>{selectedSheets.length} selected</span></div><div className="docx-preview spreadsheet-preview">{excelSheets.filter((sheet) => selectedSheets.includes(sheet.name)).map((sheet) => <section key={sheet.name}><h3>{sheet.name}</h3><table><tbody>{sheet.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>)}</tbody></table>{sheet.truncated && <p>Showing the first 2,000 rows.</p>}</section>)}</div></div>
            </>
          )}
          {tool.id === 'pdf-to-word' && isReady && <button className="workspace-primary" onClick={() => { void downloadDocx() }} disabled={busy}><ArrowDownToLine size={15} /> Download extracted text as DOCX</button>}
          {(tool.id === 'word-to-pdf' || tool.id === 'excel-to-pdf') && isReady && <button className="workspace-primary" onClick={printAsPdf} disabled={busy || (tool.id === 'excel-to-pdf' && !selectedSheets.length)}><Printer size={15} /> Open print dialog · Save as PDF</button>}
          {error && <div className="workspace-error" role="alert">{error}</div>}
          <p className="local-note"><LockKeyhole size={12} /> Conversion is performed in this browser. Your file is not uploaded to NexTools.</p>
        </div>
      </section>
    </div>
  )
}

export default WordWorkspace
