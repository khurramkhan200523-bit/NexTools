# NexTools

A no-login student toolkit for everyday documents, images, resumes, and job searches. The current starter release focuses on a responsive dashboard and a small set of working, browser-first tools.

## Run locally

```sh
npm install
npm run dev
```

Vite prints the local URL. If its default port is already in use, it will select the next available port.

## Optional AI Resume Providers

The Resume Studio can use Google Gemini or Anthropic Claude through Vite server-side development endpoints. Copy `.env.example` to `.env.local`, set `GEMINI_API_KEY` and/or `ANTHROPIC_API_KEY`, then restart `npm run dev`. `CLAUDE_MODEL` is optional and defaults to `claude-sonnet-5-5`. `.env.local` is ignored by Git; do not use a `VITE_` prefix because that exposes values in browser bundles. Never paste API keys into the frontend or commit them.

The selected AI provider is used only after the user explicitly consents. On consent, the prompt, current resume fields, and extracted text from an uploaded resume are sent to that provider for processing. Local organization and PDF/DOCX resume export remain available without sending data. Review AI-generated content because it can make mistakes; never use it without checking each fact.

## Deploy to Render

Render deploys the Node web service described in `render.yaml`. It builds the Vite app and serves the production files and AI routes from the same service. Connect a Git repository containing this project to Render and create a Blueprint from `render.yaml`; the intended service name is `nextools` and its default URL is `https://nextools.onrender.com` if that name is available. If Render assigns a different URL, use the URL shown in the service dashboard.

Set `GEMINI_API_KEY` and `ANTHROPIC_API_KEY` as secret environment variables in the Render dashboard. Rotate any API key previously exposed in chat or source control before adding it. Never paste keys into chat, frontend code, or `render.yaml`.

The server process uses `PORT` provided by Render, serves the SPA with a no-cache entry document and immutable hashed assets, and exposes `/healthz` for health checks. The AI endpoints apply request-size validation and a per-instance IP request limit; configure provider quotas as an additional spending safeguard. Free Render services may spin down after inactivity and take time to wake up.

## Available tools

- **Create a ZIP:** package selected files into a downloadable archive.
- **Images to PDF:** combine JPG, PNG, or WebP images into a PDF.
- **Merge PDFs:** combine selected PDF files into one document.
- **Split a PDF:** extract comma-separated page numbers/ranges into separate PDFs in a ZIP.
- **Rotate PDF pages:** rotate every page clockwise by 90°, 180°, or 270°.
- **Add text to PDF:** place a clearly disclosed text overlay on one page; embedded text is not edited.
- **Edit PDF pages:** preview pages, reorder or delete them, draw ink, insert PNG/JPEG images, and undo/redo recent edits.
- **Compress PDF:** try a lossless structural rewrite or rasterize pages at high, medium, or low quality. Actual sizes are compared; no reduction is claimed unless measured.
- **Edit PDF text:** edit text extracted from selectable text and rebuild a new text-first PDF. This does not edit the original PDF objects or preserve its layout.
- **PDF to Word:** extract selectable text into a DOCX. Scanned pages need OCR, and complex layout, tables, and graphics are not preserved.
- **OCR fallback:** pages without selectable text can be processed with browser OCR in English in PDF-to-Word and Edit PDF text workflows. OCR accuracy varies and scanned page complexity may reduce results.
- **Excel to PDF:** select worksheets and print cell values through the browser print dialog. Charts, formulas, and advanced Excel layout are not reproduced.
- **Word to PDF:** convert DOCX to an HTML preview locally, then use the browser print dialog to save as PDF.
- **Image compressor:** re-encode an image locally and show the actual output size.
- **Resize an image:** set pixel dimensions and optionally preserve aspect ratio.
- **Enhance and blur images:** adjust brightness, contrast, and saturation; paint a manual mask to blur selected image areas locally.
- **Resume builder:** create a resume with AI or enter details manually, then export DOCX or print to PDF from either flow. For Canva Free, browse templates on Canva and upload the exported resume manually; Canva templates cannot be imported or autofilled directly on the Free plan. Resume data remains temporary in browser memory and is cleared when the feature closes or is reset. A helper only formats user-provided notes as bullets.
- **Find your next role:** search Google Jobs or Indeed with type, experience-level, date, location, and remote filters. Compare exact keywords you paste from a listing with your own skills.

File processing runs in the browser; selected files are not uploaded to NexTools. Job-search links send the search criteria to the selected external job board; NexTools does not verify listings or predict hiring outcomes. DOCX conversion can change complex Word layouts. PDF rasterization can reduce quality and removes selectable text/vector content; the lossless rewrite may not reduce size. Page reordering can discard document-level metadata or interactive form behavior. The PDF text workflows do not edit original embedded text in place. Background blur uses a user-painted mask and does not automatically identify subjects. The optional AI Resume Agent sends user-approved resume information to the selected AI provider; without consent, only local organization is used.

## Checks

```sh
npm run lint
npm run build
```
