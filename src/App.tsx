import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Archive,
  BriefcaseBusiness,
  Check,
  Combine,
  ChevronDown,
  ChevronRight,
  Command,
  FileOutput,
  FileImage,
  FileText,
  Files,
  GraduationCap,
  Image,
  LayoutDashboard,
  LockKeyhole,
  Menu,
  RotateCw,
  Search,
  Scissors,
  Settings2,
  ShieldCheck,
  Sparkles,
  Sun,
  WandSparkles,
  X,
} from 'lucide-react'
import type { PdfToolId } from './PdfWorkspace'
import type { ResumeProfile, ToolId } from './ToolWorkspace'
import type { OfficeToolId } from './WordWorkspace'
import './App.css'

const ToolWorkspace = lazy(() => import('./ToolWorkspace'))
const PdfWorkspace = lazy(() => import('./PdfWorkspace'))
const PdfEditor = lazy(() => import('./PdfEditor'))
const WordWorkspace = lazy(() => import('./WordWorkspace'))

type Category = 'Documents' | 'Images' | 'Career'

const tools = [
  { id: 'zip', title: 'Create a ZIP', category: 'Documents', description: 'Bundle your files into one easy download.', icon: Archive, color: 'lavender', label: 'Quick tool' },
  { id: 'images-to-pdf', title: 'Images to PDF', category: 'Documents', description: 'Bring pictures together in one PDF.', icon: FileImage, color: 'pink', label: 'Quick tool' },
  { id: 'pdf-merge', title: 'Merge PDFs', category: 'Documents', description: 'Combine multiple PDFs into one document.', icon: Combine, color: 'lavender', label: 'PDF tool' },
  { id: 'pdf-split', title: 'Split a PDF', category: 'Documents', description: 'Extract page ranges into separate PDFs.', icon: Scissors, color: 'peach', label: 'PDF tool' },
  { id: 'pdf-rotate', title: 'Rotate PDF pages', category: 'Documents', description: 'Turn every page to the orientation you need.', icon: RotateCw, color: 'blue', label: 'PDF tool' },
  { id: 'pdf-overlay', title: 'Add text to PDF', category: 'Documents', description: 'Place a new text overlay on a selected page.', icon: FileImage, color: 'mint', label: 'PDF tool' },
  { id: 'pdf-compress', title: 'Compress PDF', category: 'Documents', description: 'Try lossless structure optimization or rasterized size reduction.', icon: FileOutput, color: 'peach', label: 'PDF tool' },
  { id: 'pdf-editor', title: 'Edit PDF pages', category: 'Documents', description: 'Preview, reorder, delete, draw, and insert images in pages.', icon: FileText, color: 'lavender', label: 'PDF editor' },
  { id: 'pdf-text-rebuild', title: 'Edit PDF text', category: 'Documents', description: 'Edit extracted text and rebuild a text-first PDF.', icon: FileText, color: 'blue', label: 'Text tool' },
  { id: 'pdf-to-word', title: 'PDF to Word', category: 'Documents', description: 'Extract selectable PDF text into an editable DOCX.', icon: FileText, color: 'blue', label: 'Conversion' },
  { id: 'excel-to-pdf', title: 'Excel to PDF', category: 'Documents', description: 'Choose worksheets and print spreadsheet data to PDF.', icon: FileOutput, color: 'mint', label: 'Conversion' },
  { id: 'word-to-pdf', title: 'Word to PDF', category: 'Documents', description: 'Convert a DOCX locally and print it as a PDF.', icon: FileText, color: 'lavender', label: 'DOCX tool' },
  { id: 'image-compressor', title: 'Image compressor', category: 'Images', description: 'Make images lighter, right in your browser.', icon: Image, color: 'mint', label: 'Popular' },
  { id: 'image-editor', title: 'Enhance & blur images', category: 'Images', description: 'Adjust image color and manually paint areas for background blur.', icon: WandSparkles, color: 'lavender', label: 'Image editor' },
  { id: 'image-resizer', title: 'Resize an image', category: 'Images', description: 'Set the dimensions you need in pixels.', icon: FileImage, color: 'peach', label: 'Quick tool' },
  { id: 'resume', title: 'Resume builder', category: 'Career', description: 'Create a clean resume from your details.', icon: GraduationCap, color: 'blue', label: 'For your next step' },
  { id: 'jobs', title: 'Find your next role', category: 'Career', description: 'Search original job boards for opportunities.', icon: BriefcaseBusiness, color: 'yellow', label: 'Explore' },
] as const

const pdfTools: Record<PdfToolId, { id: PdfToolId; title: string; category: string; description: string }> = {
  'pdf-merge': { id: 'pdf-merge', title: 'Merge PDFs', category: 'Documents', description: 'Combine multiple PDFs into one document.' },
  'pdf-split': { id: 'pdf-split', title: 'Split a PDF', category: 'Documents', description: 'Extract page ranges into separate PDFs.' },
  'pdf-rotate': { id: 'pdf-rotate', title: 'Rotate PDF pages', category: 'Documents', description: 'Turn every page to the orientation you need.' },
  'pdf-overlay': { id: 'pdf-overlay', title: 'Add text to PDF', category: 'Documents', description: 'Place a new text overlay on a selected page.' },
  'pdf-compress': { id: 'pdf-compress', title: 'Compress PDF', category: 'Documents', description: 'Try lossless structure optimization or rasterized size reduction.' },
  'pdf-text-rebuild': { id: 'pdf-text-rebuild', title: 'Edit PDF text', category: 'Documents', description: 'Edit extracted text and rebuild a text-first PDF.' },
  'pdf-editor': { id: 'pdf-editor', title: 'Edit PDF pages', category: 'Documents', description: 'Preview, reorder, delete, draw, and insert images in pages.' },
}

const officeTools: Record<OfficeToolId, { id: OfficeToolId; title: string; category: string; description: string }> = {
  'word-to-pdf': { id: 'word-to-pdf', title: 'Word to PDF', category: 'Documents', description: 'Convert a DOCX locally and print it as a PDF.' },
  'pdf-to-word': { id: 'pdf-to-word', title: 'PDF to Word', category: 'Documents', description: 'Extract selectable PDF text into an editable DOCX.' },
  'excel-to-pdf': { id: 'excel-to-pdf', title: 'Excel to PDF', category: 'Documents', description: 'Choose worksheets and print spreadsheet data to PDF.' },
}

function isPdfToolId(id: ToolId): id is PdfToolId {
  return id === 'pdf-merge' || id === 'pdf-split' || id === 'pdf-rotate' || id === 'pdf-overlay' || id === 'pdf-compress' || id === 'pdf-text-rebuild' || id === 'pdf-editor'
}

function isOfficeToolId(id: ToolId): id is OfficeToolId {
  return id === 'word-to-pdf' || id === 'pdf-to-word' || id === 'excel-to-pdf'
}

const navigation: { name: Category | 'Overview'; icon: typeof LayoutDashboard }[] = [
  { name: 'Overview', icon: LayoutDashboard },
  { name: 'Documents', icon: Files },
  { name: 'Images', icon: Image },
  { name: 'Career', icon: BriefcaseBusiness },
]

function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => localStorage.getItem('nextools.theme') === 'dark' ? 'dark' : 'light')
  const [activeSection, setActiveSection] = useState<Category | 'Overview'>('Overview')
  const [query, setQuery] = useState('')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [selectedTool, setSelectedTool] = useState<ToolId | null>(null)
  const [showPrivacy, setShowPrivacy] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [resumeProfile, setResumeProfile] = useState<ResumeProfile | null>(null)

  useEffect(() => {
    localStorage.setItem('nextools.theme', theme)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0b0f19' : '#f8fafc')
  }, [theme])

  useEffect(() => {
    for (let index = localStorage.length - 1; index >= 0; index--) {
      const key = localStorage.key(index)
      if (key?.startsWith('nextools.resume.')) localStorage.removeItem(key)
    }
    const handleKeyboardShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        document.querySelector<HTMLInputElement>('input[aria-label="Search tools"]')?.focus()
      }
      if (event.key === 'Escape') {
        setSelectedTool(null)
        setShowPrivacy(false)
        setShowSettings(false)
        setMobileMenuOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyboardShortcut)
    return () => window.removeEventListener('keydown', handleKeyboardShortcut)
  }, [])

  const visibleTools = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    return tools.filter((tool) => {
      const inCategory = activeSection === 'Overview' || tool.category === activeSection
      const matchesQuery = !normalizedQuery || `${tool.title} ${tool.category} ${tool.description}`.toLowerCase().includes(normalizedQuery)
      return inCategory && matchesQuery
    })
  }, [activeSection, query])

  const goToTools = () => document.getElementById('tools')?.scrollIntoView({ behavior: 'smooth' })

  return (
    <div className="app-shell" data-theme={theme}>
      <aside className={`sidebar ${mobileMenuOpen ? 'sidebar-open' : ''}`}>
        <a className="brand" href="#" onClick={() => setActiveSection('Overview')} aria-label="NexTools home">
          <span className="brand-mark"><Command size={19} strokeWidth={2.6} /></span>
          <span>Nex<span className="brand-light">Tools</span><small>STUDENT TOOLKIT</small></span>
        </a>
        <div className="sidebar-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navigation.map(({ name, icon: Icon }) => (
            <button
              className={`nav-item ${activeSection === name ? 'nav-item-active' : ''}`}
              key={name}
              onClick={() => { setActiveSection(name === 'Overview' ? 'Overview' : name); setMobileMenuOpen(false) }}
            >
              <Icon size={18} />
              <span>{name === 'Overview' ? 'Overview' : `${name} tools`}</span>
              {activeSection === name && <span className="nav-indicator" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-label sidebar-label-lower">YOUR CAREER</div>
        <button className={`nav-item ${activeSection === 'Career' ? 'nav-item-active' : ''}`} onClick={() => { setActiveSection('Career'); setMobileMenuOpen(false) }}>
          <GraduationCap size={18} /><span>Resume & jobs</span>
        </button>
        <div className="sidebar-spacer" />
        <div className="privacy-card">
          <span className="privacy-icon"><ShieldCheck size={18} /></span>
          <strong>Your work stays yours</strong>
          <p>No account needed. Your files stay private.</p>
          <button onClick={() => setShowPrivacy(true)}>Our privacy promise <ArrowRight size={13} /></button>
        </div>
        <div className="sidebar-footer"><span className="status-dot" /> Made for your next big thing</div>
      </aside>

      {mobileMenuOpen && <button className="mobile-backdrop" onClick={() => setMobileMenuOpen(false)} aria-label="Close navigation" />}

      <main className="main-content">
        <header className="topbar">
          <button className="mobile-menu-button" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}>
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="breadcrumb"><span>Workspace</span><ChevronRight size={14} /><strong>{activeSection === 'Overview' ? 'Overview' : `${activeSection} tools`}</strong></div>
          <div className="topbar-right">
            <div className="search-box">
              <Search size={16} />
              <input aria-label="Search tools" placeholder="Find a tool..." value={query} onChange={(event) => setQuery(event.target.value)} />
              <kbd>⌘ K</kbd>
            </div>
            <button className="settings-button" onClick={() => setShowSettings(true)} aria-label="Open settings" title="Settings">
              <Settings2 size={17} />
              <span>Settings</span>
            </button>
            <div className="avatar" aria-label="Guest user">G</div>
          </div>
        </header>

        <div className="page-wrap">
          <section className="welcome-row">
            <div>
              <div className="eyebrow"><span className="eyebrow-line" /> YOUR STUDENT TOOLKIT</div>
              <h1>Make room for <span>what matters.</span></h1>
              <p className="welcome-copy">The little tools that make student life a little easier.</p>
            </div>
            <div className="date-chip"><span className="date-sparkle">✳</span> A good day to get things done <ChevronDown size={14} /></div>
          </section>

          <section className="hero-card">
            <div className="hero-text">
              <span className="hero-tag"><Sparkles size={13} /> YOUR NEXT CHAPTER, STARTS HERE</span>
              <h2>Big plans?<br />Let’s make them <em>happen.</em></h2>
              <p>Polish your work, build your story, and find the next opportunity — all in one calm little corner of the internet.</p>
              <div className="hero-actions">
                <button className="button-primary" onClick={goToTools}>Explore your tools <ArrowRight size={16} /></button>
                <button className="button-quiet" onClick={() => setActiveSection('Career')}>Build my resume <ArrowUpRight size={15} /></button>
              </div>
            </div>
            <div className="hero-art" aria-hidden="true">
              <div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" />
              <div className="art-sun" />
              <div className="art-paper paper-back"><span /><span /><span /></div>
              <div className="art-paper paper-front"><div className="paper-avatar">✳</div><div className="paper-line line-one" /><div className="paper-line line-two" /><div className="paper-block" /><div className="paper-line line-three" /></div>
              <div className="art-star star-one">✦</div><div className="art-star star-two">✳</div>
              <div className="art-note"><WandSparkles size={14} /> You’ve got this!</div>
            </div>
            <div className="hero-footnote"><span><span className="mini-check">✓</span> No sign-up</span><span><span className="mini-check">✓</span> Free to use</span><span><span className="mini-check">✓</span> Made for students</span></div>
          </section>

          <section className="stats-row" aria-label="NexTools benefits">
            <article className="stat-card"><div className="stat-icon stat-violet"><WandSparkles size={18} /></div><div><strong>All the essentials</strong><span>Tools for study & career</span></div><ArrowDownRight className="stat-arrow" size={16} /></article>
            <article className="stat-card"><div className="stat-icon stat-green"><ShieldCheck size={18} /></div><div><strong>Private by design</strong><span>No account, no fuss</span></div><ArrowDownRight className="stat-arrow" size={16} /></article>
            <article className="stat-card"><div className="stat-icon stat-orange"><Sparkles size={18} /></div><div><strong>Ready when you are</strong><span>Simple, helpful, online</span></div><ArrowDownRight className="stat-arrow" size={16} /></article>
          </section>

          <section className="tools-section" id="tools" key={activeSection}>
            <div className="section-heading">
              <div><div className="section-kicker">A FEW GOOD SHORTCUTS</div><h2>{activeSection === 'Overview' ? 'What can we help with?' : `${activeSection} tools`}</h2><p>Pick a starting point. You can figure out the rest as you go.</p></div>
              <button className="view-all" onClick={() => setActiveSection('Overview')}>See all tools <ArrowRight size={15} /></button>
            </div>
            <div className="tool-grid">
              {visibleTools.map((tool) => {
                const Icon = tool.icon
                return (
                  <button className="tool-card" key={tool.title} onClick={() => setSelectedTool(tool.id)}>
                    <div className={`tool-icon ${tool.color}`}><Icon size={20} /></div>
                    <span className="tool-label">{tool.label}</span>
                    <h3>{tool.title}</h3>
                    <p>{tool.description}</p>
                    <span className="tool-arrow"><ArrowUpRight size={17} /></span>
                  </button>
                )
              })}
              {visibleTools.length === 0 && <div className="empty-state">No tools match “{query}”. Try another search.</div>}
            </div>
          </section>

          <section className="career-banner">
            <div className="career-symbol"><GraduationCap size={22} /></div>
            <div><span className="career-kicker">YOUR FUTURE IS CALLING</span><h2>One small step can open a big door.</h2><p>Put your experience into words, then discover what’s out there.</p></div>
            <button onClick={() => setActiveSection('Career')}>Let’s get started <ArrowRight size={15} /></button>
            <div className="banner-sparkle">✳</div>
          </section>

          <footer className="page-footer">
            <span>© 2026 NexTools <span className="footer-dot">·</span> A little help for the big stuff.</span>
            <span>Free to use <span className="footer-dot">·</span> No account required</span>
            <span className="developer-credit">Developed by Khurram &amp; Afaq</span>
            <p className="privacy-footer-notice"><strong>Your Privacy Matters:</strong> We do not store your personal data or uploaded files on our servers. Resume details stay temporary in the browser unless you explicitly consent to send the prompt, resume fields, and extracted resume text to Google Gemini or Anthropic Claude for AI processing. Clear the studio to remove temporary information.</p>
          </footer>
        </div>
        {selectedTool && (
            <Suspense fallback={<div className="workspace-loading" role="status">Opening your tool…</div>}>
              {selectedTool === 'pdf-editor'
                ? <PdfEditor tool={pdfTools[selectedTool]} onClose={() => setSelectedTool(null)} />
                : isOfficeToolId(selectedTool)
                ? <WordWorkspace tool={officeTools[selectedTool]} onClose={() => setSelectedTool(null)} />
                : isPdfToolId(selectedTool)
                  ? <PdfWorkspace tool={pdfTools[selectedTool]} onClose={() => setSelectedTool(null)} />
                  : <ToolWorkspace
                      tool={tools.find((tool) => tool.id === selectedTool)!}
                      initialResumeProfile={resumeProfile}
                      onFindJobs={(profile) => { setResumeProfile(profile); setSelectedTool('jobs') }}
                      onClose={() => { setSelectedTool(null); setResumeProfile(null) }}
                    />}
            </Suspense>
        )}
        {showPrivacy && (
          <div className="workspace-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowPrivacy(false) }}>
            <section className="workspace-dialog privacy-dialog" role="dialog" aria-modal="true" aria-labelledby="privacy-title">
              <header className="workspace-header"><div><span className="workspace-category">NEXTOOLS PROMISE</span><h2 id="privacy-title">Your work stays yours</h2><p>No account, no cloud storage, no surprises.</p></div><button className="workspace-close" onClick={() => setShowPrivacy(false)} aria-label="Close privacy details"><X size={19} /></button></header>
              <div className="workspace-content privacy-details">
                <p><LockKeyhole size={17} /> ZIP, image, PDF, DOCX, and XLSX processing runs in this browser. Files are not uploaded to NexTools. Some Office conversions use the browser print dialog rather than a direct file conversion.</p>
                <p><LockKeyhole size={17} /> Resume details stay in temporary browser memory and are not saved in browser storage or on NexTools servers. DOCX export and PDF printing are generated locally. If you explicitly consent in Resume Studio, the prompt, resume fields, and extracted text from an uploaded resume are sent to the selected AI provider, Google Gemini or Anthropic Claude, for processing under its own terms.</p>
                <p><ArrowUpRight size={17} /> Job searches open Google Jobs or Indeed. Search terms and location are sent to the selected site under its own privacy policy. NexTools does not verify listings; its matching helper compares exact keywords you provide on this device.</p>
                <p>PDF page reordering can discard document-level metadata or interactive form behavior. PDF compression offers a lossless structural rewrite that may not reduce size, or an optional rasterized output that loses selectable text and vectors. Existing embedded PDF text cannot be edited in place; text overlays and text-first rebuilds are separate workflows.</p>
                <p>PDF-to-Word extracts selectable text and does not preserve complex layout or scanned pages. Excel-to-PDF prints visible cell values, not full Excel features. Image background blur uses a user-painted mask; NexTools does not automatically detect or segment subjects.</p>
              </div>
            </section>
          </div>
        )}
        {showSettings && (
          <div className="workspace-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowSettings(false) }}>
            <section className="workspace-dialog settings-dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title">
              <header className="workspace-header">
                <div><span className="workspace-category">PREFERENCES</span><h2 id="settings-title">Settings</h2><p>Make NexTools feel right for you.</p></div>
                <button className="workspace-close" onClick={() => setShowSettings(false)} aria-label="Close settings"><X size={19} /></button>
              </header>
              <div className="workspace-content settings-content">
                <div className="settings-section-heading">
                  <span className="settings-section-icon"><Sun size={18} /></span>
                  <div><h3>Appearance</h3><p>Choose the theme used across your workspace.</p></div>
                </div>
                <div className="theme-choice-grid" role="group" aria-label="Color theme">
                  <button className={`theme-choice ${theme === 'light' ? 'theme-choice-active' : ''}`} onClick={() => setTheme('light')} aria-pressed={theme === 'light'}>
                    <span className="theme-preview theme-preview-light"><i /><i /><i /></span>
                    <span className="theme-choice-copy"><strong>Light mode</strong><small>Clear and bright</small></span>
                    {theme === 'light' && <Check size={17} />}
                  </button>
                  <button className={`theme-choice ${theme === 'dark' ? 'theme-choice-active' : ''}`} onClick={() => setTheme('dark')} aria-pressed={theme === 'dark'}>
                    <span className="theme-preview theme-preview-dark"><i /><i /><i /></span>
                    <span className="theme-choice-copy"><strong>Dark mode</strong><small>Easy on the eyes</small></span>
                    {theme === 'dark' && <Check size={17} />}
                  </button>
                </div>
                <p className="settings-note">Your preference is saved automatically on this device.</p>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  )
}

export default App
