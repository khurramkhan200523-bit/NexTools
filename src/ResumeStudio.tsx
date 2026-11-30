import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowDownToLine, ArrowLeft, ArrowUpRight, Check, ChevronRight, FileText, LayoutTemplate, Sparkles, Trash2, X } from 'lucide-react'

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

type ResumeStudioProps = {
  onFindJobs: (profile: ResumeProfile) => void
}

type Entry = { id: string; title: string; subtitle: string; description: string }
type AiProvider = 'gemini' | 'claude'
type ResumeData = {
  name: string
  role: string
  email: string
  phone: string
  location: string
  website: string
  summary: string
  objective: string
  skills: string[]
  education: Entry[]
  experience: Entry[]
  projects: Entry[]
  certifications: Entry[]
  achievements: string[]
  languages: string[]
  sectionOrder: string[]
  hiddenSections: string[]
}

const emptyData = (): ResumeData => ({
  name: '', role: '', email: '', phone: '', location: '', website: '', summary: '', objective: '',
  skills: [], education: [], experience: [], projects: [], certifications: [], achievements: [], languages: [],
  sectionOrder: ['summary', 'experience', 'projects', 'education', 'skills', 'certifications', 'achievements', 'languages'],
  hiddenSections: [],
})

const templates = [
  { id: 'modern', name: 'Modern Professional', category: 'Professional', accent: '#6257a7', font: 'Inter, Arial, sans-serif', layout: 'single' },
  { id: 'corporate', name: 'Corporate Classic', category: 'Professional', accent: '#274b70', font: 'Georgia, serif', layout: 'single' },
  { id: 'minimal', name: 'Minimalist', category: 'Minimal', accent: '#20212a', font: 'Arial, sans-serif', layout: 'single' },
  { id: 'creative', name: 'Creative Designer', category: 'Creative', accent: '#ca6678', font: 'Trebuchet MS, sans-serif', layout: 'single' },
  { id: 'tech', name: 'Tech Developer', category: 'Technology', accent: '#287d77', font: 'Consolas, monospace', layout: 'two' },
  { id: 'student', name: 'Student / Fresh Graduate', category: 'Student', accent: '#705eb3', font: 'Verdana, sans-serif', layout: 'single' },
  { id: 'executive', name: 'Executive', category: 'Professional', accent: '#8a6a3c', font: 'Georgia, serif', layout: 'single' },
  { id: 'twocol', name: 'Two-Column Modern', category: 'Professional', accent: '#3e70b2', font: 'Arial, sans-serif', layout: 'two' },
  { id: 'elegant', name: 'Elegant', category: 'Creative', accent: '#7a5f83', font: 'Georgia, serif', layout: 'single' },
  { id: 'ats', name: 'ATS-Friendly', category: 'Minimal', accent: '#242424', font: 'Arial, sans-serif', layout: 'single' },
] as const

const id = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)
const filenameStem = (value: string) => value.trim().replace(/[^a-z0-9-_ ]/gi, '').replace(/\s+/g, '_') || 'Resume'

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

export default function ResumeStudio({ onFindJobs }: ResumeStudioProps) {
  const [data, setData] = useState<ResumeData>(emptyData)
  const [templateId, setTemplateId] = useState('modern')
  const [category, setCategory] = useState('All')
  const [mode, setMode] = useState<'template' | 'ai' | 'manual' | 'editor'>('template')
  const [aiProvider, setAiProvider] = useState<AiProvider>('gemini')
  const [mobileView, setMobileView] = useState<'edit' | 'preview'>('edit')
  const [prompt, setPrompt] = useState('')
  const [uploadedResumeText, setUploadedResumeText] = useState('')
  const [aiConsent, setAiConsent] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [chat, setChat] = useState<{ role: 'agent' | 'user'; text: string }[]>([
    { role: 'agent', text: 'Tell me about your education, skills, projects, experience, and target role. I will organize it without inventing missing details.' },
  ])
  const [uploadBusy, setUploadBusy] = useState(false)
  const [exportBusy, setExportBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [accent, setAccent] = useState('')
  const [fontScale, setFontScale] = useState(100)
  const [spacing, setSpacing] = useState(100)
  const [zoom, setZoom] = useState(100)
  const [history, setHistory] = useState<ResumeData[]>([])
  const [future, setFuture] = useState<ResumeData[]>([])

  const template = templates.find((item) => item.id === templateId) || templates[0]
  const providerName = aiProvider === 'claude' ? 'Claude' : 'Gemini'
  const activeAccent = accent || template.accent
  const visibleTemplates = useMemo(() => category === 'All' ? templates : templates.filter((item) => item.category === category), [category])

  const commit = (next: ResumeData) => {
    setHistory((current) => [...current.slice(-19), data])
    setFuture([])
    setData(next)
  }
  const undo = () => {
    if (!history.length) return
    const previous = history[history.length - 1]
    setFuture((current) => [data, ...current])
    setHistory((current) => current.slice(0, -1))
    setData(previous)
  }
  const redo = () => {
    if (!future.length) return
    setHistory((current) => [...current, data])
    setData(future[0])
    setFuture((current) => current.slice(1))
  }

  const clear = () => {
    setData(emptyData())
    setHistory([])
    setFuture([])
    setPrompt('')
    setUploadedResumeText('')
    setAiConsent(false)
    setChat([{ role: 'agent', text: 'Tell me about your education, skills, projects, experience, and target role. I will organize it without inventing missing details.' }])
    setMessage('Resume data cleared.')
  }

  const updateEntry = (section: 'education' | 'experience' | 'projects' | 'certifications', entryId: string, field: 'title' | 'subtitle' | 'description', value: string) => {
    commit({ ...data, [section]: data[section].map((entry) => entry.id === entryId ? { ...entry, [field]: value } : entry) })
  }
  const addEntry = (section: 'education' | 'experience' | 'projects' | 'certifications') => {
    commit({ ...data, [section]: [...data[section], { id: id(), title: '', subtitle: '', description: '' }] })
  }
  const removeEntry = (section: 'education' | 'experience' | 'projects' | 'certifications', entryId: string) => {
    commit({ ...data, [section]: data[section].filter((entry) => entry.id !== entryId) })
  }

  const parseDescription = (text: string) => {
    const lower = text.toLowerCase()
    const skillVocabulary = ['c++', 'html', 'css', 'javascript', 'typescript', 'react', 'flutter', 'dart', 'python', 'java', 'node.js', 'sql', 'git', 'figma', 'excel', 'communication', 'project management']
    const foundSkills = skillVocabulary.filter((skill) => skill.length <= 2
      ? lower.includes(skill)
      : new RegExp(`(^|[^a-z0-9])${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i').test(lower))
    const nameMatch = text.match(/\b(?:my name is|i am|name[:\s]+)\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})/i)
    const roleMatch = text.match(/(?:looking for|target(?:ing)?|seeking)\s+(?:a\s+)?([^.\n]+)/i)
    const degreeMatch = text.match(/(?:BS|BSc|Bachelor(?:'s)?|MS|MSc|Master(?:'s)?|Diploma|Associate)\s+(?:of\s+)?[^,.\n]*(?:Engineering|Science|Technology|Arts|Business|Computer Science)[^,.\n]* /i)
    const projectNames = ['flutter workout application', 'al quran application', 'student productivity website']
    const projects = projectNames.filter((name) => lower.includes(name)).map((name) => ({
      id: id(), title: name.replace(/\b\w/g, (letter) => letter.toUpperCase()), subtitle: '', description: '',
    }))
    return {
      name: nameMatch?.[1]?.trim() || '',
      role: roleMatch?.[1]?.trim().replace(/\b(?:in|at)\b.*$/i, '').trim() || '',
      location: '',
      summary: '',
      skills: foundSkills,
      education: degreeMatch ? [{ id: id(), title: degreeMatch[0].trim(), subtitle: '', description: '' }] : [],
      projects,
    }
  }

  const generateLocally = () => {
    if (!prompt.trim()) return
    const parsed = parseDescription(prompt)
    const missing: string[] = []
    if (!parsed.name) missing.push('What is your full name?')
    if (!parsed.education.length) missing.push('Which university or institution are you attending?')
    if (!prompt.toLowerCase().includes('graduat')) missing.push('What is your expected graduation year?')
    if (!prompt.toLowerCase().match(/experience|internship|work/i)) missing.push('Do you have any internship or work experience?')
    const next: ResumeData = {
      ...data,
      name: data.name || parsed.name,
      role: data.role || parsed.role,
      summary: data.summary || parsed.summary,
      skills: data.skills.length ? data.skills : parsed.skills,
      education: data.education.length ? data.education : parsed.education,
      projects: data.projects.length ? data.projects : parsed.projects,
    }
    commit(next)
    setChat((current) => [
      ...current,
      { role: 'user', text: prompt },
      { role: 'agent', text: missing.length
        ? `I extracted recognizable details locally and left missing fields empty. ${missing.slice(0, 2).join(' ')} For natural-language editing, choose an AI provider and explicitly consent.`
        : 'I extracted recognizable details locally. Review and complete the resume manually, or choose an AI provider and explicitly consent for natural-language drafting.' },
    ])
    setPrompt('')
  }

  const generateWithAi = async () => {
    if (!prompt.trim() || !aiConsent || aiBusy) return
    setAiBusy(true)
    setError('')
    setMessage('')
    const userMessage = prompt.trim()
    const resumeForAgent = {
      name: data.name,
      role: data.role,
      email: data.email,
      phone: data.phone,
      location: data.location,
      website: data.website,
      summary: data.summary,
      objective: data.objective,
      skills: data.skills,
      education: data.education.map(({ title, subtitle, description }) => ({ title, subtitle, description })),
      experience: data.experience.map(({ title, subtitle, description }) => ({ title, subtitle, description })),
      projects: data.projects.map(({ title, subtitle, description }) => ({ title, subtitle, description })),
      certifications: data.certifications.map(({ title, subtitle, description }) => ({ title, subtitle, description })),
      achievements: data.achievements,
      languages: data.languages,
      sectionOrder: data.sectionOrder,
    }
    try {
      const endpoint = aiProvider === 'claude' ? '/api/claude-resume-agent' : '/api/resume-agent'
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: userMessage, resume: resumeForAgent, sourceText: uploadedResumeText }),
      })
      const responseText = await response.text()
      let payload: { result?: string; error?: string }
      try {
        payload = JSON.parse(responseText) as { result?: string; error?: string }
      } catch {
        throw new Error(responseText || `Resume agent request failed (HTTP ${response.status}).`)
      }
      if (!response.ok) throw new Error(payload.error || `Resume agent request failed (HTTP ${response.status}).`)
      if (!payload.result) throw new Error(`${providerName} returned no resume content.`)

      let result: Record<string, unknown>
      try {
        result = JSON.parse(payload.result) as Record<string, unknown>
      } catch {
        throw new Error(`${providerName} returned invalid structured resume data. Please retry.`)
      }
      const readString = (key: string, previous: string) => typeof result[key] === 'string' ? result[key] as string : previous
      const readStrings = (key: string, previous: string[]) => Array.isArray(result[key]) ? (result[key] as unknown[]).filter((value): value is string => typeof value === 'string') : previous
      const readEntries = (key: string, previous: Entry[]): Entry[] => Array.isArray(result[key])
        ? (result[key] as unknown[]).flatMap((value, index) => {
          if (!value || typeof value !== 'object') return []
          const entry = value as Record<string, unknown>
          return [{
            id: previous[index]?.id || id(),
            title: typeof entry.title === 'string' ? entry.title : '',
            subtitle: typeof entry.subtitle === 'string' ? entry.subtitle : '',
            description: typeof entry.description === 'string' ? entry.description : '',
          }]
        })
        : previous
      const next: ResumeData = {
        ...data,
        name: readString('name', data.name),
        role: readString('role', data.role),
        email: readString('email', data.email),
        phone: readString('phone', data.phone),
        location: readString('location', data.location),
        website: readString('website', data.website),
        summary: readString('summary', data.summary),
        objective: readString('objective', data.objective),
        skills: readStrings('skills', data.skills),
        education: readEntries('education', data.education),
        experience: readEntries('experience', data.experience),
        projects: readEntries('projects', data.projects),
        certifications: readEntries('certifications', data.certifications),
        achievements: readStrings('achievements', data.achievements),
        languages: readStrings('languages', data.languages),
        sectionOrder: readStrings('sectionOrder', data.sectionOrder),
      }
      commit(next)
      const questions = readStrings('questions', [])
      setChat((current) => [
        ...current,
        { role: 'user', text: userMessage },
        { role: 'agent', text: questions.length
          ? `${questions.slice(0, 2).join(' ')} You can skip anything optional.`
          : 'I updated your resume using the information provided. Review every field; AI can make mistakes and may have misinterpreted details.' },
      ])
      setPrompt('')
      setMessage(`${providerName} generated the current resume in memory. Review it carefully before use.`)
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Resume agent could not complete the request.'
      setError(message.toLowerCase() === 'failed to fetch'
        ? 'Could not reach the resume AI endpoint. If running locally, make sure npm run dev is still running, then retry.'
        : message)
    } finally {
      setAiBusy(false)
      setAiConsent(false)
    }
  }

  const handleUploadedResume = async (file: File) => {
    setUploadBusy(true)
    setError('')
    setMessage('')
    try {
      if (file.size > 25 * 1024 * 1024) throw new Error('Resume uploads must be smaller than 25 MB.')
      const extension = file.name.split('.').pop()?.toLowerCase()
      let text = ''
      if (extension === 'docx') {
        const { default: mammoth } = await import('mammoth')
        text = (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value
      } else if (extension === 'pdf') {
        const { getDocument } = await import('./pdfRenderer')
        const loadingTask = getDocument({ data: await file.arrayBuffer() })
        const pdf = await loadingTask.promise
        try {
          for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
            const page = await pdf.getPage(pageNumber)
            const content = await page.getTextContent()
            text += `${content.items.map((item) => 'str' in item ? item.str : '').join(' ')}\n`
            page.cleanup()
          }
        } finally {
          await loadingTask.destroy()
        }
      } else throw new Error('Upload a PDF or DOCX resume.')
      if (!text.trim()) throw new Error('No readable text was found in the uploaded resume.')
      const parsed = parseDescription(text)
      setUploadedResumeText(text.slice(0, 30_000))
      commit({
        ...data,
        name: parsed.name || file.name.replace(/\.(pdf|docx)$/i, '').replace(/[-_]/g, ' '),
        role: parsed.role,
        summary: data.summary || parsed.summary,
        skills: parsed.skills,
      })
      setPrompt('Organize my uploaded resume into clear resume sections. Ask concise questions about any essential missing details.')
      setMessage('Resume text extracted locally. Review and correct every parsed field.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not read the uploaded resume.')
    } finally {
      setUploadBusy(false)
    }
  }

  const exportDocx = async () => {
    if (!data.name.trim()) { setError('Add a full name before exporting.'); return }
    setExportBusy(true)
    setError('')
    try {
      const { Document, HeadingLevel, Packer, Paragraph, TextRun } = await import('docx')
      const paragraphs: InstanceType<typeof Paragraph>[] = []
      paragraphs.push(new Paragraph({ alignment: 'center', children: [new TextRun({ text: data.name, bold: true, size: 34, color: activeAccent.replace('#', '') })] }))
      if (data.role) paragraphs.push(new Paragraph({ alignment: 'center', children: [new TextRun({ text: data.role, italics: true, size: 24 })] }))
      const contact = [data.email, data.phone, data.location, data.website].filter(Boolean).join(' · ')
      if (contact) paragraphs.push(new Paragraph({ alignment: 'center', text: contact }))
      const addSection = (heading: string, entries: Entry[] | undefined, plain?: string) => {
        if (data.hiddenSections.includes(heading.toLowerCase())) return
        const values = entries?.filter((entry) => entry.title || entry.subtitle || entry.description)
        if (!plain && !values?.length) return
        paragraphs.push(new Paragraph({ text: heading, heading: HeadingLevel.HEADING_1 }))
        if (plain) paragraphs.push(new Paragraph(plain))
        values?.forEach((entry) => {
          if (entry.title) paragraphs.push(new Paragraph({ children: [new TextRun({ text: entry.title, bold: true })] }))
          if (entry.subtitle) paragraphs.push(new Paragraph({ children: [new TextRun({ text: entry.subtitle, italics: true })] }))
          if (entry.description) entry.description.split(/\n/).filter(Boolean).forEach((line) => paragraphs.push(new Paragraph({ text: line, bullet: { level: 0 } })))
        })
      }
      addSection('Profile', undefined, data.summary)
      addSection('Experience', data.experience)
      addSection('Projects', data.projects)
      addSection('Education', data.education)
      addSection('Skills', undefined, data.skills.join(', '))
      addSection('Certifications', data.certifications)
      addSection('Achievements', undefined, data.achievements.join('\n'))
      addSection('Languages', undefined, data.languages.join(', '))
      const document = new Document({ sections: [{ properties: { page: { margin: { top: 720, right: 720, bottom: 720, left: 720 } } }, children: paragraphs }] })
      saveBlob(await Packer.toBlob(document), `${filenameStem(data.name)}_Resume.docx`)
      setMessage('Editable DOCX downloaded.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not export the DOCX.')
    } finally {
      setExportBusy(false)
    }
  }

  const printPdf = () => {
    if (!data.name.trim()) { setError('Add a full name before downloading PDF.'); return }
    const printWindow = window.open('', '_blank')
    if (!printWindow) { setError('Allow pop-ups to open the PDF print preview.'); return }
    const entryMarkup = (entries: Entry[]) => entries.filter((entry) => entry.title || entry.subtitle || entry.description).map((entry) => `
      <article><h3>${escapeHtml(entry.title)}</h3>${entry.subtitle ? `<div class="sub">${escapeHtml(entry.subtitle)}</div>` : ''}${entry.description ? `<p>${escapeHtml(entry.description).replace(/\n/g, '<br>')}</p>` : ''}</article>`).join('')
    const section = (title: string, content: string) => data.hiddenSections.includes(title.toLowerCase()) ? '' : content ? `<section><h2>${escapeHtml(title)}</h2>${content}</section>` : ''
    const columns = template.layout === 'two'
    const sideMarkup = columns
      ? section('Skills', data.skills.length ? `<div class="skills">${data.skills.map((skill) => `<span>${escapeHtml(skill)}</span>`).join('')}</div>` : '')
        + section('Education', entryMarkup(data.education))
        + section('Languages', data.languages.length ? `<p>${escapeHtml(data.languages.join(', '))}</p>` : '')
      : ''
    const mainMarkup = section('Profile', data.summary ? `<p>${escapeHtml(data.summary)}</p>` : '')
      + section('Experience', entryMarkup(data.experience))
      + section('Projects', entryMarkup(data.projects))
      + (columns ? '' : section('Education', entryMarkup(data.education)))
      + (columns ? '' : section('Skills', data.skills.length ? `<div class="skills">${data.skills.map((skill) => `<span>${escapeHtml(skill)}</span>`).join('')}</div>` : ''))
      + section('Certifications', entryMarkup(data.certifications))
      + section('Achievements', data.achievements.length ? `<p>${escapeHtml(data.achievements.join('\n'))}</p>` : '')
      + (columns ? '' : section('Languages', data.languages.length ? `<p>${escapeHtml(data.languages.join(', '))}</p>` : ''))
    printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(filenameStem(data.name))} Resume</title><style>
      *{box-sizing:border-box}body{max-width:820px;margin:32px auto;padding:${spacing < 100 ? 32 : spacing > 100 ? 52 : 42}px;font-family:${template.font};font-size:${fontScale}%;color:#252633}
      .head{border-bottom:3px solid ${activeAccent};padding-bottom:16px;margin-bottom:18px}.head h1{font-size:32px;margin:0}.role{color:${activeAccent};font-size:17px;margin-top:4px}.contact{color:#666;font-size:12px;margin-top:8px}
      .layout{display:${columns ? 'grid' : 'block'};grid-template-columns:${columns ? '32% minmax(0,1fr)' : '1fr'};gap:28px}.side section,.main section{margin-bottom:16px}
      h2{font-size:12px;color:${activeAccent};text-transform:uppercase;letter-spacing:1.2px;border-bottom:1px solid #ddd;padding-bottom:5px;margin:0 0 8px}h3{font-size:14px;margin:7px 0 2px}.sub{color:#666;font-size:11px}p{font-size:12px;line-height:1.55;white-space:pre-wrap}.skills{display:flex;flex-wrap:wrap;gap:6px}.skills span{padding:4px 8px;border:1px solid ${activeAccent};border-radius:20px;font-size:11px}
      @media print{body{margin:0 auto}@page{margin:14mm}}
    </style></head><body><header class="head"><h1>${escapeHtml(data.name)}</h1>${data.role ? `<div class="role">${escapeHtml(data.role)}</div>` : ''}<div class="contact">${escapeHtml([data.email,data.phone,data.location,data.website].filter(Boolean).join(' · '))}</div></header>
      <div class="layout">${columns ? `<aside class="side">${sideMarkup}</aside><main class="main">${mainMarkup}</main>` : `<main class="main">${mainMarkup}</main>`}
      </div><script>window.onload=()=>window.print()<\\/script></body></html>`)
    printWindow.document.close()
  }

  const profile = (): ResumeProfile => ({
    name: data.name, role: data.role || data.objective, location: data.location,
    skills: data.skills, education: data.education.map((entry) => `${entry.title} ${entry.subtitle}`.trim()).join('\n'),
    experience: data.experience.map((entry) => `${entry.title} ${entry.subtitle}\n${entry.description}`.trim()).join('\n\n'),
    projects: data.projects.map((entry) => `${entry.title}\n${entry.description}`.trim()).join('\n\n'),
    certifications: data.certifications.map((entry) => `${entry.title} ${entry.subtitle}`.trim()).join('\n'),
    languages: data.languages.join(', '), objective: data.objective,
  })

  const renderEntryEditor = (title: string, section: 'education' | 'experience' | 'projects' | 'certifications') => (
    <div className="resume-section-editor">
      <div className="resume-section-title"><strong>{title}</strong><button type="button" onClick={() => addEntry(section)}>+ Add</button></div>
      {data[section].map((entry) => (
        <div className="resume-entry" key={entry.id}>
          <input value={entry.title} onChange={(event) => updateEntry(section, entry.id, 'title', event.target.value)} placeholder={section === 'education' ? 'Degree / course' : section === 'projects' ? 'Project name' : 'Title'} />
          <input value={entry.subtitle} onChange={(event) => updateEntry(section, entry.id, 'subtitle', event.target.value)} placeholder="Organization, institution, dates" />
          <textarea rows={3} value={entry.description} onChange={(event) => updateEntry(section, entry.id, 'description', event.target.value)} placeholder="Describe your real contribution or outcome" />
          <button className="resume-remove" type="button" onClick={() => removeEntry(section, entry.id)} aria-label={`Remove ${title} entry`}><Trash2 size={14} /></button>
        </div>
      ))}
      {!data[section].length && <p className="resume-empty-section">No {title.toLowerCase()} added yet.</p>}
    </div>
  )

  const sectionMarkup = (section: string) => {
    if (data.hiddenSections.includes(section)) return null
    if (section === 'summary') return data.summary ? <section><h2>Profile</h2><p>{data.summary}</p></section> : null
    if (section === 'skills') return data.skills.length ? <section><h2>Skills</h2><div className="studio-preview-skills">{data.skills.map((skill) => <span key={skill}>{skill}</span>)}</div></section> : null
    if (section === 'education') return data.education.length ? <section><h2>Education</h2>{data.education.map((entry) => <article key={entry.id}><h3>{entry.title}</h3>{entry.subtitle && <div>{entry.subtitle}</div>}<p>{entry.description}</p></article>)}</section> : null
    if (section === 'experience') return data.experience.length ? <section><h2>Experience</h2>{data.experience.map((entry) => <article key={entry.id}><h3>{entry.title}</h3>{entry.subtitle && <div>{entry.subtitle}</div>}<p>{entry.description}</p></article>)}</section> : null
    if (section === 'projects') return data.projects.length ? <section><h2>Projects</h2>{data.projects.map((entry) => <article key={entry.id}><h3>{entry.title}</h3>{entry.subtitle && <div>{entry.subtitle}</div>}<p>{entry.description}</p></article>)}</section> : null
    if (section === 'certifications') return data.certifications.length ? <section><h2>Certifications</h2>{data.certifications.map((entry) => <article key={entry.id}><h3>{entry.title}</h3>{entry.subtitle && <div>{entry.subtitle}</div>}<p>{entry.description}</p></article>)}</section> : null
    if (section === 'achievements') return data.achievements.length ? <section><h2>Achievements</h2><p>{data.achievements.join('\n')}</p></section> : null
    if (section === 'languages') return data.languages.length ? <section><h2>Languages</h2><p>{data.languages.join(', ')}</p></section> : null
    return null
  }

  if (mode === 'template') return (
    <div className="studio-template-mode">
      <div className="studio-mode-heading">
        <div><span>STEP 1</span><h3>Choose a template</h3><p>Start with a professional layout. You can switch anytime.</p></div>
        <div className="studio-mode-actions">
          <a className="studio-secondary" href="https://www.canva.com/resumes/templates/" target="_blank" rel="noopener noreferrer">Browse Canva templates <ArrowUpRight size={14} /></a>
          <button type="button" onClick={clear}><Trash2 size={14} /> Clear data</button>
        </div>
      </div>
      <p className="studio-canva-limit">Canva Free opens templates on Canva for manual use; it does not let NexTools import or autofill them. Build your resume here, then export and upload it to Canva.</p>
      <div className="template-categories">{['All', 'Professional', 'Student', 'Creative', 'Technology', 'Minimal'].map((item) => <button type="button" className={category === item ? 'active' : ''} key={item} onClick={() => setCategory(item)}>{item}</button>)}</div>
      <div className="template-library">{visibleTemplates.map((item) => (
        <button type="button" key={item.id} className={`template-card ${templateId === item.id ? 'selected' : ''}`} onClick={() => setTemplateId(item.id)}>
          <div className={`template-mini template-mini-${item.layout}`} style={{ '--template-accent': item.accent } as CSSProperties}>
            <div className="mini-name" /><div className="mini-role" /><div className="mini-columns"><div /><div /></div>
          </div>
          <span>{item.category}</span><strong>{item.name}</strong>{templateId === item.id && <div className="template-selected"><Check size={12} /> Selected</div>}
        </button>
      ))}</div>
      <div className="template-actions"><button type="button" className="studio-secondary" onClick={() => setMode('manual')}><FileText size={15} /> Build manually</button><button type="button" className="studio-primary" onClick={() => setMode('ai')}><Sparkles size={15} /> Build with AI <ArrowUpRight size={14} /></button></div>
    </div>
  )

  if (mode === 'ai') return (
    <div className="studio-ai-mode">
      <button type="button" className="studio-back" onClick={() => setMode('template')}><ArrowLeft size={14} /> Templates</button>
      <div className="studio-ai-grid">
        <div className="studio-chat">
          <div className="studio-chat-head">
            <span><Sparkles size={16} /></span>
            <div className="studio-chat-provider">
              <strong>AI Resume Agent</strong>
              <label className="studio-provider-select"><span>Provider</span><select aria-label="AI provider" disabled={aiBusy} value={aiProvider} onChange={(event) => {
                setAiProvider(event.target.value === 'claude' ? 'claude' : 'gemini')
                setAiConsent(false)
              }}><option value="gemini">Google Gemini</option><option value="claude">Claude</option></select></label>
              <small>{aiProvider === 'claude' ? 'Claude · requires ANTHROPIC_API_KEY' : 'Gemini · request only when you choose'}</small>
            </div>
          </div>
          <div className="studio-chat-messages">{chat.map((messageItem, index) => <div className={`chat-message ${messageItem.role}`} key={index}>{messageItem.text}</div>)}</div>
          <label className="upload-box studio-upload"><input type="file" accept=".pdf,.docx" onChange={(event) => { const file = event.target.files?.[0]; if (file) void handleUploadedResume(file) }} /><span className="upload-mark"><FileText size={18} /></span><strong>{uploadBusy ? 'Extracting locally…' : 'Upload existing PDF or DOCX'}</strong><span>Up to 25 MB</span></label>
          <div className="studio-composer"><textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} rows={4} placeholder="Describe your education, skills, projects, experience, achievements, and target role..." />
            <div className="studio-ai-submit">
              <button type="button" className="studio-secondary" disabled={!prompt.trim()} onClick={generateLocally}>Organize locally</button>
              <button type="button" className="studio-primary" disabled={!prompt.trim() || !aiConsent || aiBusy} onClick={() => void generateWithAi()}>{aiBusy ? 'Sending…' : `Send to ${providerName}`} <ArrowUpRight size={14} /></button>
            </div>
          </div>
          <label className="studio-consent"><input type="checkbox" checked={aiConsent} onChange={(event) => setAiConsent(event.target.checked)} />
            <span>I consent to send my prompt, current resume fields, and any uploaded resume text to {aiProvider === 'claude' ? 'Anthropic Claude' : 'Google Gemini'} for AI processing. The provider may process this information under its own terms. I can use local organization instead.</span>
          </label>
        </div>
        <div className="studio-ai-preview"><Preview data={data} template={template} activeAccent={activeAccent} fontScale={fontScale} spacing={spacing} zoom={zoom} sectionMarkup={sectionMarkup} /></div>
      </div>
      <div className="studio-ai-actions">
        <button type="button" className="studio-secondary" onClick={() => setMode('manual')}>Edit manually</button>
        <button type="button" className="studio-primary" onClick={() => setMode('editor')} disabled={!data.name}>Open resume editor <ChevronRight size={14} /></button>
        <button type="button" className="studio-secondary" onClick={printPdf} disabled={!data.name}><ArrowDownToLine size={14} /> Download PDF</button>
        <button type="button" className="studio-secondary" onClick={() => void exportDocx()} disabled={!data.name || exportBusy}>{exportBusy ? 'Creating…' : 'Download DOCX'}</button>
      </div>
      {message && <div className="workspace-message"><Check size={14} /> {message}</div>}{error && <div className="workspace-error" role="alert">{error}</div>}
    </div>
  )

  return (
    <div className="studio-editor-mode">
      <div className="studio-toolbar">
        <button type="button" className="studio-back" onClick={() => setMode('template')}><ArrowLeft size={14} /> Templates</button>
        <div className="studio-toolbar-actions">
          <button type="button" onClick={undo} disabled={!history.length} title="Undo">↶</button><button type="button" onClick={redo} disabled={!future.length} title="Redo">↷</button>
          <label><span>Template</span><select value={templateId} onChange={(event) => setTemplateId(event.target.value)}>{templates.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
          <label><span>Color</span><input type="color" value={activeAccent} onChange={(event) => setAccent(event.target.value)} /></label>
          <button type="button" className="studio-clear" onClick={clear}><Trash2 size={13} /> Clear</button>
        </div>
      </div>
      <div className="studio-mobile-switch"><button className={mobileView === 'edit' ? 'active' : ''} onClick={() => setMobileView('edit')}>Edit</button><button className={mobileView === 'preview' ? 'active' : ''} onClick={() => setMobileView('preview')}>Preview</button></div>
      <div className="studio-editor-grid">
        <aside className={`studio-edit-panel ${mobileView === 'preview' ? 'mobile-hidden' : ''}`}>
          <div className="studio-edit-section"><strong>Personal information</strong><div className="studio-fields">
            <label>Full name<input value={data.name} onChange={(event) => commit({ ...data, name: event.target.value })} placeholder="Your full name" /></label>
            <label>Target role<input value={data.role} onChange={(event) => commit({ ...data, role: event.target.value })} placeholder="Software engineering intern" /></label>
            <label>Email<input value={data.email} onChange={(event) => commit({ ...data, email: event.target.value })} /></label>
            <label>Phone<input value={data.phone} onChange={(event) => commit({ ...data, phone: event.target.value })} /></label>
            <label>Location<input value={data.location} onChange={(event) => commit({ ...data, location: event.target.value })} /></label>
            <label>Portfolio / LinkedIn<input value={data.website} onChange={(event) => commit({ ...data, website: event.target.value })} /></label>
          </div></div>
          <div className="studio-edit-section"><strong>Professional summary</strong><textarea value={data.summary} onChange={(event) => commit({ ...data, summary: event.target.value })} rows={4} /><strong>Career objective</strong><textarea value={data.objective} onChange={(event) => commit({ ...data, objective: event.target.value })} rows={2} /></div>
          {renderEntryEditor('Education', 'education')}
          {renderEntryEditor('Work experience', 'experience')}
          {renderEntryEditor('Projects', 'projects')}
          {renderEntryEditor('Certifications', 'certifications')}
          <div className="studio-edit-section"><strong>Technical and soft skills</strong><textarea value={data.skills.join(', ')} onChange={(event) => commit({ ...data, skills: event.target.value.split(/[,;\n]/).map((skill) => skill.trim()).filter(Boolean) })} rows={3} placeholder="C++, React, communication" /></div>
          <div className="studio-edit-section"><strong>Languages</strong><input value={data.languages.join(', ')} onChange={(event) => commit({ ...data, languages: event.target.value.split(/[,;\n]/).map((item) => item.trim()).filter(Boolean) })} /></div>
        </aside>
        <main className={`studio-preview-panel ${mobileView === 'edit' ? 'mobile-hidden' : ''}`}>
          <div className="studio-preview-toolbar"><label>Font <select onChange={(event) => setFontScale(Number(event.target.value))} value={fontScale}><option value={90}>Small</option><option value={100}>Medium</option><option value={112}>Large</option></select></label><label>Spacing <select onChange={(event) => setSpacing(Number(event.target.value))} value={spacing}><option value={85}>Compact</option><option value={100}>Standard</option><option value={115}>Relaxed</option></select></label><label>Zoom <input type="range" min="70" max="120" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /></label></div>
          <div className="studio-preview-scroll"><div style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}><Preview data={data} template={template} activeAccent={activeAccent} fontScale={fontScale} spacing={spacing} zoom={100} sectionMarkup={sectionMarkup} /></div></div>
          <div className="studio-export-actions">
            <div className="studio-export-buttons">
              <button type="button" className="studio-secondary" onClick={() => onFindJobs(profile())} disabled={!data.name}><LayoutTemplate size={14} /> Find Jobs Based on My Resume</button>
              <button type="button" className="studio-secondary" onClick={printPdf} disabled={!data.name}><ArrowDownToLine size={14} /> Download PDF</button>
              <button type="button" className="studio-primary" onClick={() => void exportDocx()} disabled={!data.name || exportBusy}>{exportBusy ? 'Creating…' : 'Download DOCX'}</button>
              <a className="studio-secondary" href="https://www.canva.com/resumes/templates/" target="_blank" rel="noopener noreferrer">Open Canva <ArrowUpRight size={14} /></a>
            </div>
            <p className="studio-canva-handoff">Canva Free handoff: download your resume, then upload it in Canva and choose a template. You’ll place and adjust the content manually; NexTools can’t autofill Canva templates on the Free plan.</p>
          </div>
        </main>
      </div>
      {message && <div className="workspace-message"><Check size={14} /> {message}</div>}{error && <div className="workspace-error" role="alert">{error}</div>}
      <div className="studio-privacy"><X size={12} /> Your Privacy Matters: resume and personal information stay temporary in this app and are cleared when you clear or close this studio. No resume is saved to browser storage or NexTools servers. Only send to the selected AI provider if you explicitly consent above.</div>
    </div>
  )
}

function Preview({ data, template, activeAccent, fontScale, spacing, zoom, sectionMarkup }: { data: ResumeData; template: typeof templates[number]; activeAccent: string; fontScale: number; spacing: number; zoom: number; sectionMarkup: (section: string) => ReactNode }) {
  void zoom
  return (
    <article className={`studio-preview-document preview-layout-${template.layout}`} style={{ '--accent': activeAccent, '--resume-font': template.font, '--resume-scale': fontScale / 100, '--resume-spacing': spacing / 100, fontSize: `${fontScale / 100 * 12}px` } as CSSProperties}>
      <header><h1>{data.name || 'Your name'}</h1>{data.role && <div className="preview-role">{data.role}</div>}<div className="preview-contact">{[data.email, data.phone, data.location, data.website].filter(Boolean).join(' · ')}</div></header>
      {template.layout === 'two' ? <div className="preview-two-column"><aside>{sectionMarkup('skills')}{sectionMarkup('education')}{sectionMarkup('languages')}</aside><main>{sectionMarkup('summary')}{sectionMarkup('experience')}{sectionMarkup('projects')}{sectionMarkup('certifications')}{sectionMarkup('achievements')}</main></div>
        : <div className="preview-main">{data.sectionOrder.map((section) => <div key={section}>{sectionMarkup(section)}</div>)}</div>}
    </article>
  )
}
