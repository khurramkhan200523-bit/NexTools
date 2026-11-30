import { lazy, Suspense, useEffect, useRef, useState, type PointerEvent } from 'react'
import { ArrowDownToLine, ArrowUpRight, Check, FilePlus2, Image, LoaderCircle, LockKeyhole, X } from 'lucide-react'

const ResumeStudio = lazy(() => import('./ResumeStudio'))

export type ToolId = 'zip' | 'image-compressor' | 'image-resizer' | 'image-editor' | 'images-to-pdf' | 'resume' | 'jobs' | 'word-to-pdf' | 'pdf-to-word' | 'excel-to-pdf' | 'pdf-merge' | 'pdf-split' | 'pdf-rotate' | 'pdf-overlay' | 'pdf-compress' | 'pdf-text-rebuild' | 'pdf-editor'

export type ResumeProfile = {
  name: string
  role: string
  location: string
  skills: string[]
  education: string
  experience: string
  projects: string
  certifications: string
  languages: string
  objective: string
}

type Props = {
  tool: { id: ToolId; title: string; category: string; description: string }
  onClose: () => void
  onFindJobs?: (profile: ResumeProfile) => void
  initialResumeProfile?: ResumeProfile | null
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} bytes`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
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

function getImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new window.Image()
    image.onload = () => { URL.revokeObjectURL(url); resolve(image) }
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This image could not be opened. Try a JPG, PNG, or WebP file.')) }
    image.src = url
  })
}

function canvasBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('Your browser could not create this image. Try another format.'))
    }, type, quality)
  })
}

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]!)
}

function ImageEditor() {
  const [file, setFile] = useState<File | null>(null)
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  const [mask, setMask] = useState<HTMLCanvasElement | null>(null)
  const [maskVersion, setMaskVersion] = useState(0)
  const [brightness, setBrightness] = useState(100)
  const [contrast, setContrast] = useState(100)
  const [saturation, setSaturation] = useState(100)
  const [blurRadius, setBlurRadius] = useState(10)
  const [brushSize, setBrushSize] = useState(42)
  const [brushMode, setBrushMode] = useState<'mark' | 'erase'>('mark')
  const [format, setFormat] = useState('image/webp')
  const [quality, setQuality] = useState(82)
  const [painting, setPainting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const previewRef = useRef<HTMLCanvasElement>(null)
  const lastPointRef = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    if (!image || !mask) return
    const canvas = previewRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    const previewScale = Math.min(1, 1100 / Math.max(image.naturalWidth, image.naturalHeight))
    canvas.width = Math.round(image.naturalWidth * previewScale)
    canvas.height = Math.round(image.naturalHeight * previewScale)
    context.clearRect(0, 0, canvas.width, canvas.height)
    context.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    context.filter = 'none'
    const overlay = document.createElement('canvas')
    overlay.width = canvas.width
    overlay.height = canvas.height
    const overlayContext = overlay.getContext('2d')
    if (!overlayContext) return
    overlayContext.fillStyle = 'rgba(177, 69, 92, 0.42)'
    overlayContext.fillRect(0, 0, overlay.width, overlay.height)
    overlayContext.globalCompositeOperation = 'destination-in'
    overlayContext.drawImage(mask, 0, 0, overlay.width, overlay.height)
    context.drawImage(overlay, 0, 0)
  }, [brightness, contrast, image, mask, maskVersion, saturation])

  const chooseImage = async (selected: FileList | null) => {
    const next = selected?.[0]
    setError('')
    setMessage('')
    setFile(null)
    setImage(null)
    setMask(null)
    if (!next) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(next.type)) {
      setError('Choose a JPG, PNG, or WebP image.')
      return
    }
    if (next.size > 25 * 1024 * 1024) {
      setError('The image must be smaller than 25 MB.')
      return
    }
    try {
      const decoded = await getImage(next)
      if (decoded.naturalWidth * decoded.naturalHeight > 8_000_000) {
        setError('This browser-based editor supports images up to 8 megapixels. Resize a larger image first.')
        return
      }
      const selection = document.createElement('canvas')
      selection.width = decoded.naturalWidth
      selection.height = decoded.naturalHeight
      setFile(next)
      setImage(decoded)
      setMask(selection)
      setMaskVersion((version) => version + 1)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not open this image.')
    }
  }

  const paint = (event: PointerEvent<HTMLCanvasElement>, start: boolean) => {
    if (!mask) return
    const canvas = event.currentTarget
    const bounds = canvas.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    const point = {
      x: (event.clientX - bounds.left) * mask.width / bounds.width,
      y: (event.clientY - bounds.top) * mask.height / bounds.height,
    }
    const context = mask.getContext('2d')
    if (!context) return
    context.globalCompositeOperation = brushMode === 'erase' ? 'destination-out' : 'source-over'
    context.strokeStyle = '#fff'
    context.fillStyle = '#fff'
    context.lineWidth = brushSize * mask.width / bounds.width
    context.lineCap = 'round'
    context.lineJoin = 'round'
    if (start || !lastPointRef.current) {
      context.beginPath()
      context.arc(point.x, point.y, context.lineWidth / 2, 0, Math.PI * 2)
      context.fill()
    } else {
      context.beginPath()
      context.moveTo(lastPointRef.current.x, lastPointRef.current.y)
      context.lineTo(point.x, point.y)
      context.stroke()
    }
    lastPointRef.current = point
    setMaskVersion((version) => version + 1)
  }

  const exportImage = async () => {
    if (!image || !mask || !file) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const base = document.createElement('canvas')
      base.width = image.naturalWidth
      base.height = image.naturalHeight
      const baseContext = base.getContext('2d')
      if (!baseContext) throw new Error('Your browser could not start image processing.')
      baseContext.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`
      baseContext.drawImage(image, 0, 0)
      baseContext.filter = 'none'
      if (blurRadius > 0) {
        const blurred = document.createElement('canvas')
        blurred.width = image.naturalWidth
        blurred.height = image.naturalHeight
        const blurredContext = blurred.getContext('2d')
        if (!blurredContext) throw new Error('Your browser could not apply the blur.')
        blurredContext.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%) blur(${blurRadius}px)`
        blurredContext.drawImage(image, 0, 0)
        blurredContext.filter = 'none'
        blurredContext.globalCompositeOperation = 'destination-in'
        blurredContext.drawImage(mask, 0, 0)
        baseContext.drawImage(blurred, 0, 0)
      }
      if (format === 'image/jpeg') {
        const whiteBackground = document.createElement('canvas')
        whiteBackground.width = base.width
        whiteBackground.height = base.height
        const whiteContext = whiteBackground.getContext('2d')
        if (!whiteContext) throw new Error('Your browser could not prepare the JPEG background.')
        whiteContext.fillStyle = '#fff'
        whiteContext.fillRect(0, 0, base.width, base.height)
        whiteContext.drawImage(base, 0, 0)
        const blob = await canvasBlob(whiteBackground, format, quality / 100)
        saveBlob(blob, `${file.name.replace(/\.[^.]+$/, '')}-enhanced.jpg`)
        setMessage(`Downloaded enhanced image (${formatBytes(blob.size)}). Only the areas painted red were blurred.`)
      } else {
        const blob = await canvasBlob(base, format, quality / 100)
        const extension = format.split('/')[1]
        saveBlob(blob, `${file.name.replace(/\.[^.]+$/, '')}-enhanced.${extension}`)
        setMessage(`Downloaded enhanced image (${formatBytes(blob.size)}). Only the areas painted red were blurred.`)
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not export the enhanced image.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="image-editor-workspace">
      <label className="upload-box">
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { void chooseImage(event.target.files) }} />
        <span className="upload-mark"><Image size={21} /></span>
        <strong>{file ? file.name : 'Choose an image to enhance'}</strong>
        <span>JPG, PNG, or WebP · up to 25 MB and 8 megapixels</span>
        <span className="upload-browse">Browse files</span>
      </label>
      {image && mask && (
        <>
          <div className="image-editor-preview-wrap">
            <div className="docx-preview-heading"><strong>Image preview</strong><span>Paint the background area red to blur it</span></div>
            <div className="image-editor-preview">
              <canvas ref={previewRef} onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); setPainting(true); paint(event, true) }} onPointerMove={(event) => { if (painting) paint(event, false) }} onPointerUp={() => { setPainting(false); lastPointRef.current = null }} onPointerCancel={() => { setPainting(false); lastPointRef.current = null }} />
            </div>
          </div>
          <div className="image-editor-controls">
            <div className="image-editor-mask-tools">
              <span>Brush</span>
              <button type="button" className={brushMode === 'mark' ? 'active' : ''} onClick={() => setBrushMode('mark')}>Mark background</button>
              <button type="button" className={brushMode === 'erase' ? 'active' : ''} onClick={() => setBrushMode('erase')}>Erase mask</button>
              <button type="button" onClick={() => { mask.getContext('2d')?.clearRect(0, 0, mask.width, mask.height); setMaskVersion((version) => version + 1) }}>Clear mask</button>
            </div>
            <label className="field-label">Brush size <span>{brushSize}px</span><input type="range" min="8" max="120" step="4" value={brushSize} onChange={(event) => setBrushSize(Number(event.target.value))} /></label>
            <label className="field-label">Background blur <span>{blurRadius}px</span><input type="range" min="0" max="24" step="1" value={blurRadius} onChange={(event) => setBlurRadius(Number(event.target.value))} /><small>Only the painted mask is blurred; this manual mask does not detect people or objects automatically.</small></label>
            <label className="field-label">Brightness <span>{brightness}%</span><input type="range" min="50" max="150" step="5" value={brightness} onChange={(event) => setBrightness(Number(event.target.value))} /></label>
            <label className="field-label">Contrast <span>{contrast}%</span><input type="range" min="50" max="150" step="5" value={contrast} onChange={(event) => setContrast(Number(event.target.value))} /></label>
            <label className="field-label">Saturation <span>{saturation}%</span><input type="range" min="0" max="200" step="5" value={saturation} onChange={(event) => setSaturation(Number(event.target.value))} /></label>
            <label className="field-label">Output format<select value={format} onChange={(event) => setFormat(event.target.value)}><option value="image/webp">WebP</option><option value="image/jpeg">JPEG</option><option value="image/png">PNG</option></select></label>
            {format !== 'image/png' && <label className="field-label">Output quality <span>{quality}%</span><input type="range" min="30" max="95" step="5" value={quality} onChange={(event) => setQuality(Number(event.target.value))} /></label>}
          </div>
          <button className="workspace-primary" type="button" disabled={busy} onClick={() => { void exportImage() }}>{busy ? <LoaderCircle className="spin" size={15} /> : <ArrowDownToLine size={15} />}{busy ? 'Processing image…' : 'Enhance & download'}</button>
        </>
      )}
      {message && <div className="workspace-message" role="status"><Check size={15} />{message}</div>}
      {error && <div className="workspace-error" role="alert">{error}</div>}
      <p className="local-note"><LockKeyhole size={12} /> Image processing is local. No automatic subject detection or external image service is used.</p>
    </div>
  )
}

export function ResumeBuilder({ onFindJobs }: { onFindJobs: (resume: ResumeProfile) => void }) {
  const [name, setName] = useState('')
  const [role, setRole] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [location, setLocation] = useState('')
  const [website, setWebsite] = useState('')
  const [summary, setSummary] = useState('')
  const [skills, setSkills] = useState('')
  const [education, setEducation] = useState('')
  const [experience, setExperience] = useState('')
  const [projects, setProjects] = useState('')
  const [certifications, setCertifications] = useState('')
  const [languages, setLanguages] = useState('')
  const [careerObjective, setCareerObjective] = useState('')
  const [template, setTemplate] = useState<'classic' | 'modern' | 'compact'>('classic')
  const [exportError, setExportError] = useState('')
  const [exportBusy, setExportBusy] = useState(false)
  const [exportMessage, setExportMessage] = useState('')


  const clearDraft = () => {
    setName('')
    setRole('')
    setEmail('')
    setPhone('')
    setLocation('')
    setWebsite('')
    setSummary('')
    setSkills('')
    setEducation('')
    setExperience('')
    setProjects('')
    setCertifications('')
    setLanguages('')
    setCareerObjective('')
    setTemplate('classic')
  }

  const printResume = () => {
    if (!name.trim()) return
    const safeName = escapeHtml(name.trim())
    const safeRole = escapeHtml(role.trim())
    const contact = [email, phone, location, website].map((item) => item.trim()).filter(Boolean).map(escapeHtml).join(' · ')
    const safeSummary = escapeHtml(summary.trim())
    const skillList = skills.split(',').map((skill) => skill.trim()).filter(Boolean)
    const safeEducation = escapeHtml(education.trim())
    const safeExperience = escapeHtml(experience.trim())
    const safeProjects = escapeHtml(projects.trim())
    const safeCertifications = escapeHtml(certifications.trim())
    const safeLanguages = escapeHtml(languages.trim())
    const accent = template === 'modern' ? '#287d77' : template === 'compact' ? '#4c596b' : '#6257a7'
    const spacing = template === 'compact' ? 'margin:18px auto;padding:0 24px;font-size:12px' : 'margin:48px auto;padding:0 40px;font-size:14px'
    const printWindow = window.open('', '_blank')
    if (!printWindow) {
      window.alert('Please allow pop-ups for this page to print your resume.')
      return
    }
    const skillMarkup = skillList.map((skill) => `<span>${escapeHtml(skill)}</span>`).join('')
    printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${safeName} — Resume</title><style>
      *{box-sizing:border-box}body{font:14px/1.55 Arial,sans-serif;color:#25243a;max-width:760px;${spacing}}
      h1{font-size:30px;margin:0;color:#29263d}h2{font-size:14px;text-transform:uppercase;letter-spacing:1px;color:${accent};border-bottom:1px solid #e8e5f2;padding-bottom:5px;margin:25px 0 8px}
      .role{font-size:16px;color:${accent};margin:3px 0}.contact{font-size:12px;color:#666;margin:7px 0 20px}.skills{display:flex;flex-wrap:wrap;gap:6px}
      .skills span{background:#f2f0fb;border-radius:20px;padding:4px 10px;font-size:12px}p{white-space:pre-wrap;margin:8px 0}
      @media print{body{margin:0 auto;padding:0 20px}@page{margin:18mm}}
    </style></head><body><h1>${safeName}</h1>${safeRole ? `<div class="role">${safeRole}</div>` : ''}
      ${contact ? `<div class="contact">${contact}</div>` : ''}
      ${safeSummary ? `<h2>Profile</h2><p>${safeSummary}</p>` : ''}
      ${safeExperience ? `<h2>Experience</h2><p>${safeExperience}</p>` : ''}
      ${safeProjects ? `<h2>Projects</h2><p>${safeProjects}</p>` : ''}
      ${safeEducation ? `<h2>Education</h2><p>${safeEducation}</p>` : ''}
      ${skillList.length ? `<h2>Skills</h2><div class="skills">${skillMarkup}</div>` : ''}
      ${safeCertifications ? `<h2>Certifications</h2><p>${safeCertifications}</p>` : ''}
      ${safeLanguages ? `<h2>Languages</h2><p>${safeLanguages}</p>` : ''}
      <script>window.onload=()=>window.print()</script></body></html>`)
    printWindow.document.close()
  }

  const formatAsBullets = () => {
    setExperience((current) => current.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
      .map((line) => line.startsWith('•') ? line : `• ${line}`).join('\n'))
  }

  const improveProfessionalWriting = (field: 'summary' | 'experience', current: string) => {
    const improved = current
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => line.replace(/\b(i am|my goal is|responsible for)\b/gi, (match) => match.toLowerCase() === 'i am' ? 'Experienced professional with' : match.toLowerCase() === 'my goal is' ? 'Seeking to' : 'Contributed by'))
      .join(field === 'experience' ? '\n' : ' ')
    if (field === 'summary') setSummary(improved)
    else setExperience(improved)
  }

  const exportDocx = async () => {
    if (!name.trim()) return
    setExportError('')
    setExportMessage('')
    setExportBusy(true)
    try {
      const { Document, HeadingLevel, Packer, Paragraph, TextRun } = await import('docx')
      const accent = template === 'modern' ? '287D77' : template === 'compact' ? '4C596B' : '6257A7'
      const contact = [email, phone, location, website].map((item) => item.trim()).filter(Boolean).join(' · ')
      const paragraphs = [
        new Paragraph({ children: [new TextRun({ text: name.trim(), bold: true, size: 34, color: accent })] }),
        ...(role.trim() ? [new Paragraph({ children: [new TextRun({ text: role.trim(), italics: true, size: 24, color: accent })] })] : []),
        ...(contact ? [new Paragraph(contact)] : []),
      ]
      const addSection = (heading: string, value: string, asBullets = false) => {
        const lines = value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
        if (!lines.length) return
        paragraphs.push(new Paragraph({ text: heading, heading: HeadingLevel.HEADING_1, thematicBreak: true }))
        lines.forEach((line) => paragraphs.push(asBullets
          ? new Paragraph({ text: line.replace(/^•\s*/, ''), bullet: { level: 0 } })
          : new Paragraph({ text: line })))
      }
      addSection('Profile', summary)
      addSection('Experience', experience, true)
      addSection('Projects', projects, true)
      addSection('Education', education)
      addSection('Skills', skills.split(',').map((skill) => skill.trim()).filter(Boolean).join(', '))
      addSection('Certifications', certifications)
      addSection('Languages', languages)
      const document = new Document({ sections: [{ properties: { page: { margin: { top: 720, right: 720, bottom: 720, left: 720 } } }, children: paragraphs }] })
      saveBlob(await Packer.toBlob(document), `${name.trim().replace(/[^a-z0-9-_ ]/gi, '').trim() || 'resume'}-resume.docx`)
      setExportMessage('Editable DOCX resume created and downloaded.')
    } catch (reason) {
      setExportError(reason instanceof Error ? reason.message : 'Could not create the DOCX resume.')
    } finally {
      setExportBusy(false)
    }
  }

  return (
    <div className="resume-workspace">
      <div className="resume-fields">
        <label>Template<select value={template} onChange={(event) => setTemplate(event.target.value as typeof template)}><option value="classic">Classic</option><option value="modern">Modern</option><option value="compact">Compact</option></select></label>
        <button type="button" className="resume-helper-button" onClick={clearDraft}>Clear Resume/Data</button>
        <label>Full name<input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Alex Morgan" /></label>
        <label>Target role<input value={role} onChange={(event) => setRole(event.target.value)} placeholder="e.g. Product design student" /></label>
        <label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="alex@email.com" /></label>
        <label>Phone<input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="Optional" /></label>
        <label>Location<input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="City, region" /></label>
        <label>Portfolio or LinkedIn<input value={website} onChange={(event) => setWebsite(event.target.value)} placeholder="Optional link" /></label>
        <label>Profile<textarea value={summary} onChange={(event) => setSummary(event.target.value)} placeholder="A short introduction based on your real experience." rows={3} /></label>
        <button type="button" className="resume-helper-button" onClick={() => improveProfessionalWriting('summary', summary)} disabled={!summary.trim()}>Improve summary locally</button>
        <label>Career objective<textarea value={careerObjective} onChange={(event) => setCareerObjective(event.target.value)} placeholder="The role or career direction you are seeking." rows={2} /></label>
        <label>Experience<textarea value={experience} onChange={(event) => setExperience(event.target.value)} placeholder="One fact or achievement per line. Include your role, organization, dates, and outcomes." rows={4} /></label>
        <button type="button" className="resume-helper-button" onClick={formatAsBullets} disabled={!experience.trim()}>Format experience notes as bullets</button>
        <p className="workspace-note">This only formats your own notes; it does not invent achievements, metrics, or qualifications.</p>
        <label>Projects<textarea value={projects} onChange={(event) => setProjects(event.target.value)} placeholder="Project name, your contribution, and results." rows={3} /></label>
        <label>Education<textarea value={education} onChange={(event) => setEducation(event.target.value)} placeholder="Degree, institution, and dates." rows={2} /></label>
        <label>Skills <span className="field-hint">(separate with commas)</span><input value={skills} onChange={(event) => setSkills(event.target.value)} placeholder="Research, Figma, communication" /></label>
        <label>Certifications<textarea value={certifications} onChange={(event) => setCertifications(event.target.value)} placeholder="Certification, issuer, and date." rows={2} /></label>
        <label>Languages<textarea value={languages} onChange={(event) => setLanguages(event.target.value)} placeholder="Language and proficiency, if relevant." rows={2} /></label>
        <button className="workspace-primary" type="button" disabled={!role.trim() && !careerObjective.trim() && !skills.trim()} onClick={() => onFindJobs({
          name: name.trim(),
          role: role.trim() || careerObjective.trim(),
          location: location.trim(),
          skills: skills.split(/[,;\n]/).map((skill) => skill.trim()).filter(Boolean),
          education: education.trim(),
          experience: experience.trim(),
          projects: projects.trim(),
          certifications: certifications.trim(),
          languages: languages.trim(),
          objective: careerObjective.trim(),
        })}>Find Jobs Based on My Resume <ArrowUpRight size={15} /></button>
        <button className="workspace-primary" disabled={!name.trim()} onClick={printResume}><ArrowUpRight size={15} /> Preview & print / save as PDF</button>
        <button className="workspace-secondary" disabled={!name.trim() || exportBusy} onClick={() => { void exportDocx() }}>{exportBusy ? <LoaderCircle className="spin" size={15} /> : <ArrowDownToLine size={15} />} {exportBusy ? 'Creating DOCX…' : 'Export editable DOCX'}</button>
        {exportMessage && <div className="workspace-message" role="status"><Check size={15} />{exportMessage}</div>}
        {exportError && <div className="workspace-error" role="alert">{exportError}</div>}
        <p className="workspace-note">Your details are kept only in temporary browser memory while this feature is open. Clear the form or close it to erase them. NexTools won’t invent experience or qualifications.</p>
      </div>
      <div className={`resume-preview template-${template}`}>
        <div className="preview-label">LIVE PREVIEW</div>
        <h3>{name || 'Your name'}</h3>
        {role && <div className="preview-role">{role}</div>}
        {[email, phone, location, website].filter(Boolean).length > 0 && <div className="preview-email">{[email, phone, location, website].filter(Boolean).join(' · ')}</div>}
        {(summary || experience || education || skills || projects || certifications || languages) ? (
          <>
            {summary && <section><strong>Profile</strong><p>{summary}</p></section>}
            {experience && <section><strong>Experience</strong><p>{experience}</p></section>}
            {projects && <section><strong>Projects</strong><p>{projects}</p></section>}
            {education && <section><strong>Education</strong><p>{education}</p></section>}
            {skills && <section><strong>Skills</strong><p>{skills}</p></section>}
            {certifications && <section><strong>Certifications</strong><p>{certifications}</p></section>}
            {languages && <section><strong>Languages</strong><p>{languages}</p></section>}
          </>
        ) : <p className="preview-empty">Add your own details to start shaping your resume.</p>}
      </div>
    </div>
  )
}

export default function ToolWorkspace({ tool, onClose, onFindJobs, initialResumeProfile }: Props) {
  const [files, setFiles] = useState<File[]>([])
  const [quality, setQuality] = useState(78)
  const [width, setWidth] = useState('')
  const [height, setHeight] = useState('')
  const [format, setFormat] = useState('image/webp')
  const [keepRatio, setKeepRatio] = useState(true)
  const [archiveName, setArchiveName] = useState('my-files')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [role, setRole] = useState(initialResumeProfile?.role || '')
  const [location, setLocation] = useState(initialResumeProfile?.location || '')
  const [jobSearchTerm, setJobSearchTerm] = useState('')
  const [jobType, setJobType] = useState('any')
  const [jobLevel, setJobLevel] = useState('any')
  const [jobRecency, setJobRecency] = useState('any')
  const [remoteOnly, setRemoteOnly] = useState(false)
  const [candidateSkills, setCandidateSkills] = useState(initialResumeProfile?.skills.join(', ') || '')
  const [jobRequirements, setJobRequirements] = useState('')
  const [matchMessage, setMatchMessage] = useState('')
  const [resumeProfile, setResumeProfile] = useState<ResumeProfile | null>(initialResumeProfile || null)
  const [resumeFile, setResumeFile] = useState<File | null>(null)
  const [resumeAnalysisBusy, setResumeAnalysisBusy] = useState(false)


  const acceptFiles = (selected: FileList | null, multiple = false) => {
    if (!selected) return
    const next = Array.from(selected)
    setError('')
    setMessage('')
    if (next.some((file) => file.size > 25 * 1024 * 1024)) {
      setError('Each file must be smaller than 25 MB.')
      return
    }
    setFiles(multiple ? [...files, ...next] : next.slice(0, 1))
  }

  const extractResumeProfile = (text: string, filename: string): ResumeProfile => {
    const normalized = text.replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').trim()
    const lines = normalized.split(/\n+/).map((line) => line.trim()).filter(Boolean)
    const skillVocabulary = [
      'javascript', 'typescript', 'react', 'node.js', 'python', 'java', 'c++', 'c#', 'sql',
      'html', 'css', 'git', 'docker', 'kubernetes', 'aws', 'azure', 'gcp', 'figma',
      'photoshop', 'excel', 'power bi', 'tableau', 'marketing', 'sales', 'communication',
      'project management', 'research', 'data analysis', 'machine learning', 'cybersecurity',
    ]
    const lower = normalized.toLowerCase()
    const skills = skillVocabulary.filter((skill) => lower.includes(skill))
    const educationMatch = normalized.match(/(b(?:achelor|sc|s)[^.\n]*(?:\b(?:computer science|engineering|business|arts|science)\b)?|m(?:aster|sc|s)[^.\n]+|phd[^.\n]+)/i)
    const roleMatch = lines.find((line) => /^(?:job title|role|target role|career objective)\s*[:-]/i.test(line))
      ?.replace(/^(?:job title|role|target role|career objective)\s*[:-]\s*/i, '')
    return {
      name: filename.replace(/\.(pdf|docx)$/i, ''),
      role: roleMatch || '',
      location: '',
      skills,
      education: educationMatch?.[0]?.trim() || '',
      experience: normalized,
      projects: '',
      certifications: '',
      languages: '',
      objective: '',
    }
  }

  const analyzeResumeUpload = async (file: File) => {
    setResumeAnalysisBusy(true)
    setError('')
    setMatchMessage('')
    try {
      if (file.size > 25 * 1024 * 1024) throw new Error('The resume must be smaller than 25 MB.')
      const extension = file.name.split('.').pop()?.toLowerCase()
      let text = ''
      if (extension === 'docx') {
        const { default: mammoth } = await import('mammoth')
        const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })
        text = result.value
      } else if (extension === 'pdf') {
        const { getDocument } = await import('./pdfRenderer')
        const loadingTask = getDocument({ data: await file.arrayBuffer() })
        const pdf = await loadingTask.promise
        try {
          for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
            const page = await pdf.getPage(pageNumber)
            const content = await page.getTextContent()
            let pageText = content.items.map((item) => 'str' in item ? item.str : '').join(' ')
            if (!pageText.trim()) {
              setResumeAnalysisBusy(true)
              const viewport = page.getViewport({ scale: 1.5 })
              const canvas = document.createElement('canvas')
              canvas.width = Math.ceil(viewport.width)
              canvas.height = Math.ceil(viewport.height)
              const context = canvas.getContext('2d')
              if (context) {
                await page.render({ canvas, canvasContext: context, viewport, background: '#ffffff' }).promise
                const { recognizeCanvas } = await import('./ocr')
                pageText = await recognizeCanvas(canvas)
              }
              canvas.width = 0
              canvas.height = 0
            }
            text += `${pageText}\n`
            page.cleanup()
          }
        } finally {
          await loadingTask.destroy()
        }
      } else {
        throw new Error('Upload a PDF or DOCX resume.')
      }
      if (!text.trim()) throw new Error('No readable resume text was found. For a scanned PDF, OCR is not available in this job-finder workflow.')
      setResumeProfile(extractResumeProfile(text, file.name))
      setResumeFile(file)
      setCandidateSkills(extractResumeProfile(text, file.name).skills.join(', '))
    } catch (reason) {
      setResumeFile(null)
      setResumeProfile(null)
      setError(reason instanceof Error ? reason.message : 'Could not analyze this resume.')
    } finally {
      setResumeAnalysisBusy(false)
    }
  }

  const run = async () => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      if (tool.id === 'zip') {
        if (!files.length) throw new Error('Choose at least one file to create your ZIP.')
        const { default: JSZip } = await import('jszip')
        const zip = new JSZip()
        const usedNames = new Set<string>()
        files.forEach((file) => {
          const dot = file.name.lastIndexOf('.')
          const stem = dot > 0 ? file.name.slice(0, dot) : file.name
          const extension = dot > 0 ? file.name.slice(dot) : ''
          let entryName = file.name
          let suffix = 2
          while (usedNames.has(entryName.toLowerCase())) entryName = `${stem} (${suffix++})${extension}`
          usedNames.add(entryName.toLowerCase())
          zip.file(entryName, file)
        })
        const blob = await zip.generateAsync({ type: 'blob' })
        saveBlob(blob, `${archiveName.trim() || 'my-files'}.zip`)
        setMessage(`ZIP created with ${files.length} ${files.length === 1 ? 'file' : 'files'}.`)
      } else if (tool.id === 'image-compressor' || tool.id === 'image-resizer') {
        const file = files[0]
        if (!file) throw new Error('Choose an image to continue.')
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Choose a JPG, PNG, or WebP image.')
        const image = await getImage(file)
        const canvas = document.createElement('canvas')
        let outputWidth = image.naturalWidth
        let outputHeight = image.naturalHeight
        if (tool.id === 'image-resizer') {
          const requestedWidth = Number(width)
          const requestedHeight = Number(height)
          if (!requestedWidth && !requestedHeight) throw new Error('Enter a new width or height in pixels.')
          if ((width && (!Number.isInteger(requestedWidth) || requestedWidth < 1 || requestedWidth > 10000))
            || (height && (!Number.isInteger(requestedHeight) || requestedHeight < 1 || requestedHeight > 10000))) {
            throw new Error('Enter dimensions between 1 and 10,000 whole pixels.')
          }
          if (keepRatio) {
            const ratio = image.naturalWidth / image.naturalHeight
            if (requestedWidth && requestedHeight) {
              const scale = Math.min(requestedWidth / image.naturalWidth, requestedHeight / image.naturalHeight)
              outputWidth = Math.round(image.naturalWidth * scale)
              outputHeight = Math.round(image.naturalHeight * scale)
            } else if (requestedWidth) {
              outputWidth = requestedWidth
              outputHeight = Math.round(requestedWidth / ratio)
            } else {
              outputHeight = requestedHeight
              outputWidth = Math.round(requestedHeight * ratio)
            }
          } else {
            outputWidth = requestedWidth || image.naturalWidth
            outputHeight = requestedHeight || image.naturalHeight
          }
        }
        canvas.width = outputWidth
        canvas.height = outputHeight
        const context = canvas.getContext('2d')
        if (!context) throw new Error('Your browser could not start image processing.')
        context.drawImage(image, 0, 0, outputWidth, outputHeight)
        const blob = await canvasBlob(canvas, format, quality / 100)
        const extension = format.split('/')[1].replace('jpeg', 'jpg')
        const outputName = `${file.name.replace(/\.[^.]+$/, '')}-${tool.id === 'image-compressor' ? 'compressed' : 'resized'}.${extension}`
        saveBlob(blob, outputName)
        setMessage(`Downloaded ${outputWidth} × ${outputHeight} image (${formatBytes(blob.size)}). Original: ${formatBytes(file.size)}.`)
      } else if (tool.id === 'images-to-pdf') {
        if (!files.length) throw new Error('Choose at least one image to create your PDF.')
        const { PDFDocument } = await import('pdf-lib')
        const pdf = await PDFDocument.create()
        for (const file of files) {
          const image = await getImage(file)
          const canvas = document.createElement('canvas')
          canvas.width = image.naturalWidth
          canvas.height = image.naturalHeight
          const context = canvas.getContext('2d')
          if (!context) throw new Error('Your browser could not start image processing.')
          context.drawImage(image, 0, 0)
          const pngBytes = await (await canvasBlob(canvas, 'image/png')).arrayBuffer()
          const embedded = await pdf.embedPng(pngBytes)
          const page = pdf.addPage([embedded.width, embedded.height])
          page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height })
        }
        const bytes = await pdf.save()
        const pdfBuffer = new ArrayBuffer(bytes.byteLength)
        new Uint8Array(pdfBuffer).set(bytes)
        saveBlob(new Blob([pdfBuffer], { type: 'application/pdf' }), 'images.pdf')
        setMessage(`Created a ${files.length}-page PDF from your images.`)
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Something went wrong while processing your files.')
    } finally {
      setBusy(false)
    }
  }

  const searchJobs = () => {
    if (!role.trim()) {
      setError('Enter a role or job title to search.')
      return
    }
    setError('')
    const qualifiers = [
      jobType === 'any' ? '' : jobType,
      jobLevel === 'any' ? '' : jobLevel,
      jobRecency === 'any' ? '' : `posted ${jobRecency}`,
      remoteOnly ? 'remote' : '',
    ].filter(Boolean)
    setJobSearchTerm([...qualifiers, role.trim()].filter(Boolean).join(' '))
  }

  const clearResumeAndSearchData = () => {
    setResumeProfile(null)
    setResumeFile(null)
    setCandidateSkills('')
    setJobRequirements('')
    setMatchMessage('')
    setRole('')
    setLocation('')
    setJobSearchTerm('')
    setJobType('any')
    setJobLevel('any')
    setJobRecency('any')
    setRemoteOnly(false)
  }

  const compareJobSkills = () => {
    const candidate = candidateSkills.split(/[,;\n]/).map((skill) => skill.trim().toLowerCase()).filter(Boolean)
    const required = jobRequirements.split(/[,;\n]/).map((skill) => skill.trim()).filter(Boolean)
    if (!candidate.length || !required.length) {
      setMatchMessage('Add your skills and the requirements copied from a job post to compare them.')
      return
    }
    const matched = required.filter((skill) => candidate.includes(skill.toLowerCase()))
    const missing = required.filter((skill) => !candidate.includes(skill.toLowerCase()))
    setMatchMessage(`${matched.length} of ${required.length} exact keywords match${missing.length ? `. Review: ${missing.join(', ')}.` : '.'} This is a keyword comparison, not a hiring prediction.`)
  }

  const usesUpload = ['zip', 'image-compressor', 'image-resizer', 'images-to-pdf'].includes(tool.id)
  const multiple = tool.id === 'zip' || tool.id === 'images-to-pdf'
  const accept = tool.id === 'zip' ? undefined : 'image/jpeg,image/png,image/webp'

  return (
    <div className="workspace-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className={`workspace-dialog ${tool.id === 'resume' ? 'resume-studio-dialog' : ''}`} role="dialog" aria-modal="true" aria-labelledby="workspace-title">
        <header className="workspace-header">
          <div><span className="workspace-category">{tool.category}</span><h2 id="workspace-title">{tool.title}</h2><p>{tool.description}</p></div>
          <button className="workspace-close" onClick={onClose} aria-label="Close tool"><X size={19} /></button>
        </header>
        <div className="workspace-content">
          {tool.id === 'image-editor' && <ImageEditor />}
          {usesUpload && (
            <>
              <label className="upload-box">
                <input type="file" accept={accept} multiple={multiple} onChange={(event) => acceptFiles(event.target.files, multiple)} />
                <span className="upload-mark"><FilePlus2 size={21} /></span>
                <strong>{files.length ? `${files.length} ${files.length === 1 ? 'file' : 'files'} selected` : 'Choose files from your device'}</strong>
                <span>{multiple ? 'Select more than one file if needed' : 'JPG, PNG, or WebP · up to 25 MB'}</span>
                <span className="upload-browse">Browse files</span>
              </label>
              {files.length > 0 && <div className="selected-files">{files.map((file, index) => <div key={`${file.name}-${index}`}><span>{file.name}</span><small>{formatBytes(file.size)}</small></div>)}</div>}
              {tool.id === 'zip' && <label className="field-label">ZIP file name<input value={archiveName} onChange={(event) => setArchiveName(event.target.value.replace(/\.zip$/i, ''))} placeholder="my-files" /></label>}
              {tool.id === 'image-compressor' && <label className="field-label">Image quality <span>{quality}%</span><input type="range" min="25" max="95" step="5" value={quality} onChange={(event) => setQuality(Number(event.target.value))} /><small>Quality applies to JPEG and WebP. PNG is lossless; actual output size is shown after processing.</small></label>}
              {tool.id === 'image-resizer' && <div className="resize-options">
                <label className="field-label">Width (px)<input type="number" min="1" max="10000" value={width} onChange={(event) => setWidth(event.target.value)} placeholder="e.g. 1200" /></label>
                <label className="field-label">Height (px)<input type="number" min="1" max="10000" value={height} onChange={(event) => setHeight(event.target.value)} placeholder="e.g. 800" /></label>
                <label className="check-label"><input type="checkbox" checked={keepRatio} onChange={(event) => setKeepRatio(event.target.checked)} /> Keep aspect ratio</label>
              </div>}
              {(tool.id === 'image-compressor' || tool.id === 'image-resizer') && <label className="field-label">Output format<select value={format} onChange={(event) => setFormat(event.target.value)}><option value="image/webp">WebP (smaller files)</option><option value="image/jpeg">JPEG</option><option value="image/png">PNG</option></select></label>}
              <button className="workspace-primary" onClick={run} disabled={busy || (!files.length && tool.id !== 'image-resizer')}><span>{busy ? <LoaderCircle className="spin" size={15} /> : <ArrowDownToLine size={15} />}</span>{busy ? 'Working on it…' : tool.id === 'zip' ? 'Create & download ZIP' : tool.id === 'images-to-pdf' ? 'Create & download PDF' : 'Process & download'}</button>
            </>
          )}
          {tool.id === 'resume' && <Suspense fallback={<div className="workspace-loading">Opening Resume Studio…</div>}><ResumeStudio onFindJobs={(profile) => {
            setResumeProfile(profile)
            setCandidateSkills(profile.skills.join(', '))
            setRole(profile.role)
            setLocation(profile.location)
            setJobSearchTerm(profile.role)
            onFindJobs?.(profile)
          }} /></Suspense>}
          {tool.id === 'jobs' && <div className="jobs-workspace">
            <button type="button" className="resume-helper-button" onClick={clearResumeAndSearchData}>Clear Resume and Search Data</button>
            <div className="privacy-callout"><span><Check size={15} /></span><p>Search links open original job boards. NexTools does not create or verify job listings.</p></div>
            <div className="privacy-callout"><span><LockKeyhole size={15} /></span><p><strong>Your Privacy Matters:</strong> We do not store your personal data or uploaded files. Resume data is processed temporarily in browser memory and is not saved on servers. Clear your session to remove temporary information.</p></div>
            <div className="job-upload-section">
              <strong>Upload Resume to Find Jobs</strong>
              <label className="upload-box">
                <input type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) void analyzeResumeUpload(file)
                }} />
                <span className="upload-mark"><FilePlus2 size={21} /></span>
                <strong>{resumeFile ? resumeFile.name : 'Choose a PDF or DOCX resume'}</strong>
                <span>Up to 25 MB · parsed locally in your browser</span>
                <span className="upload-browse">Browse resume</span>
              </label>
              {resumeAnalysisBusy && <div className="workspace-message" role="status"><LoaderCircle className="spin" size={15} />Analyzing resume locally…</div>}
            </div>
            {resumeProfile && (
              <div className="job-profile-editor">
                <strong>Extracted resume details</strong>
                <label className="field-label">Career interest<input value={role} onChange={(event) => setRole(event.target.value)} /></label>
                <label className="field-label">Skills (editable)<input value={candidateSkills} onChange={(event) => setCandidateSkills(event.target.value)} /></label>
                <label className="field-label">Education / degree<input value={resumeProfile.education} onChange={(event) => setResumeProfile((current) => current ? { ...current, education: event.target.value } : current)} /></label>
                {resumeProfile.skills.length === 0 && <p className="workspace-note">No recognized skills were found. Add the most important skills above before searching.</p>}
              </div>
            )}
            <label className="field-label">Role or job title<input value={role} onChange={(event) => setRole(event.target.value)} placeholder="e.g. UX design internship" /></label>
            <label className="field-label">City or country <span className="field-hint">(optional)</span><input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="e.g. Toronto or remote" /></label>
            <div className="jobs-filter-grid">
              <label className="field-label">Employment type<select value={jobType} onChange={(event) => setJobType(event.target.value)}><option value="any">Any type</option><option value="internship">Internship</option><option value="part-time">Part-time</option><option value="full-time">Full-time</option><option value="contract">Contract</option></select></label>
              <label className="field-label">Experience level<select value={jobLevel} onChange={(event) => setJobLevel(event.target.value)}><option value="any">Any level</option><option value="entry-level">Entry level</option><option value="graduate">Graduate</option><option value="mid-level">Mid level</option></select></label>
              <label className="field-label">Posted<select value={jobRecency} onChange={(event) => setJobRecency(event.target.value)}><option value="any">Any time</option><option value="24 hours">Past 24 hours</option><option value="7 days">Past 7 days</option><option value="30 days">Past 30 days</option></select></label>
            </div>
            <label className="check-label"><input type="checkbox" checked={remoteOnly} onChange={(event) => setRemoteOnly(event.target.checked)} /> Include remote roles only</label>
            <button className="workspace-primary" onClick={searchJobs}><ArrowUpRight size={15} /> Search Google Jobs & Indeed</button>
            {jobSearchTerm && (() => {
              const terms = [jobSearchTerm, remoteOnly ? 'remote' : '', jobType === 'any' ? '' : jobType, location.trim()].filter(Boolean).join(' ')
              const skillsText = candidateSkills.trim()
              const linkedinUrl = `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent([jobSearchTerm, skillsText].filter(Boolean).join(' '))}&location=${encodeURIComponent(location.trim())}`
              const sources = [
                { name: 'LinkedIn', detail: 'Targeted search link — availability not verified', url: linkedinUrl },
                { name: 'Indeed', detail: 'Job-board search — availability not verified', url: `https://www.indeed.com/jobs?q=${encodeURIComponent(jobSearchTerm)}&l=${encodeURIComponent(location.trim())}` },
                { name: 'Glassdoor', detail: 'Job-board search — availability not verified', url: `https://www.glassdoor.com/Job/jobs.htm?sc.keyword=${encodeURIComponent(jobSearchTerm)}&locT=&locId=&locKeyword=${encodeURIComponent(location.trim())}` },
                { name: 'Rozee.pk', detail: 'Job-board search — availability not verified', url: `https://rozee.pk/job/jsearch/q/${encodeURIComponent(jobSearchTerm)}` },
                { name: 'Mustakbil', detail: 'Job-board search — availability not verified', url: `https://www.mustakbil.com/jobs/search?q=${encodeURIComponent(jobSearchTerm)}&l=${encodeURIComponent(location.trim())}` },
                { name: 'Wellfound', detail: 'Startup-job search — availability not verified', url: `https://wellfound.com/jobs?keywords=${encodeURIComponent(jobSearchTerm)}&location=${encodeURIComponent(location.trim())}` },
                { name: 'Company career pages', detail: 'Company-career search — company names and vacancies are not inferred', url: `https://www.google.com/search?q=${encodeURIComponent(`${jobSearchTerm} careers jobs company`)}${location.trim() ? `+${encodeURIComponent(location.trim())}` : ''}` },
                { name: 'Google Jobs', detail: 'Searches indexed listings — availability not verified', url: `https://www.google.com/search?q=${encodeURIComponent(terms)}&ibp=htl;jobs` },
              ]
              return <div className="job-results">
                <div className="job-search-links"><span>Relevant search terms: “{terms}”</span></div>
                {sources.map((source) => (
                  <article className="job-card" key={source.name}>
                    <span className="job-source">{source.name}</span>
                    <h3>{jobSearchTerm}</h3>
                    <p><strong>Location:</strong> {location.trim() || 'Anywhere / not specified'} · {remoteOnly ? 'Remote' : 'Remote, onsite, or hybrid preference not specified'}</p>
                    <p><strong>Relevant skills:</strong> {skillsText || 'No skills extracted; add them above'}</p>
                    <p><strong>Match explanation:</strong> This search was generated from the role and skills present in your resume; this source has not verified an open vacancy.</p>
                    <p className="job-disclaimer">{source.detail}. No job vacancy or company is invented.</p>
                    <a href={source.url} target="_blank" rel="noreferrer">View search <ArrowUpRight size={13} /></a>
                  </article>
                ))}
              </div>
            })()}
            <div className="job-match-helper">
              <strong>Compare skills from a job post</strong>
              <p>Paste comma-separated keywords. Comparison runs locally and checks exact matches only.</p>
              <label className="field-label">My skills<input value={candidateSkills} onChange={(event) => setCandidateSkills(event.target.value)} placeholder="Research, Figma, writing" /></label>
              <label className="field-label">Job requirements<textarea rows={2} value={jobRequirements} onChange={(event) => setJobRequirements(event.target.value)} placeholder="Paste required skills from a listing" /></label>
              <button type="button" className="resume-helper-button" onClick={compareJobSkills}>Compare keywords</button>
              {matchMessage && <p className="job-match-result" role="status">{matchMessage}</p>}
            </div>
          </div>}
          {message && <div className="workspace-message"><Check size={15} />{message}</div>}
          {error && <div className="workspace-error" role="alert">{error}</div>}
          {usesUpload && <p className="local-note"><LockKeyhole size={12} /> Your files are processed in this browser and are not uploaded to NexTools.</p>}
        </div>
      </section>
    </div>
  )
}
