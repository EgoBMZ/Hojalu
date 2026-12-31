# Hojalu

[Español](README.md)

Do you have a PDF book made of photos, like the ones CamScanner creates? You can read it, but you cannot copy a single sentence, because every page is an image. Hojalu reads those photos and gives you the text to copy, edit or export to Word.

It runs in your phone or computer browser, and the PDF never leaves your device. If the PDF already has text, it works too: it copies the text and cleans it up.

**[Open Hojalu](https://egobmz.github.io/Hojalu/)**

![Four phone screens: home page, reading in progress, text extracted from a page and export options](docs/pantallas.png)

## What it does

- **Copies the text of digital PDFs.** If a page already has text, it is used instantly.
- **Reads scanned pages.** It removes shadows, straightens the lines that curve near the spine and recognizes text in English and Spanish.
- **Cleans the result.** It joins words split across lines, rebuilds paragraphs and removes headers, page numbers and scanner watermarks.
- **Flags its doubts.** It marks pages where text may be missing or some words were unclear, explains why and shows that part of the photo so you can confirm or correct it.
- **Keeps your books.** They appear at the top of the home page, under “Your books”, so you can continue or delete them. If you reload by accident, you return to the same book.
- **Keeps the pictures.** It extracts the photos and illustrations on each page, without enlarging them, and puts them in place. You can also save them one by one.
- **Exports** to Word or Markdown, with pictures, or to plain text.
- **Adapts to you.** Light and dark mode, in Spanish and English.
- **Works offline.** It installs like an app and, after a download of about 12 MB, reads without internet.

There are no accounts and no server: the book, the text and your corrections are stored only in your browser.

## What to expect

- **Accuracy:** on three photographed pages of an English book, compared with a transcription made by hand, it got 5 of 720 words wrong. This depends heavily on the quality of the photo.
- **Speed:** a scanned 276-page book took about 5 minutes on a laptop. A phone takes longer.
- **Limits:** it only opens PDF files, not single images or password-protected PDFs. A picture with white edges and no frame may come out slightly cropped. It is not designed for handwriting, tables or multi-column pages.

## Run it locally

You need Node.js 22.13 or later in the 22 line, or version 24 or 26.

```sh
git clone https://github.com/EgoBMZ/Hojalu.git
cd Hojalu
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm test` | Automated tests |
| `npm run lint` | Code checks |
| `npm run build` | Checks types and creates `dist/` |
| `npm run preview` | Serves `dist/`, with installation and offline mode |

Every change to `main` is tested and published to GitHub Pages. To publish it elsewhere, upload `dist/` to any static host with HTTPS.

## Contributing

Bug reports, ideas and code are welcome, in English or Spanish. You do not need to code: a good example of a page that is read badly already helps a lot.

**Reporting a bug.** Open an issue with what you did, what you expected and what happened, plus your device, browser and version. If the text came out wrong, include the output and what the page says. Please do not attach copyrighted books: a crop of the failing lines is enough.

**Suggesting a change**

1. For a large change, open an issue first to agree on the approach.
2. Fork the repository and create a branch.
3. If you change the cleaning or the reading, add a test for the case you fix.
4. Check that everything passes: `npm test && npm run lint && npm run build`.
5. Open a pull request that explains the problem and how you tested it. If the interface changes, add a phone screenshot.

Write interface texts in both languages, with `t('español', 'English')` from `src/lib/i18n.ts`.

**Terms for the code you contribute.** You keep the rights to your code. By opening a pull request, you state that you are allowed to contribute it, and you:

- publish it under the project's AGPL-3.0 license;
- give EgoBMZ perpetual, worldwide, free and irrevocable permission to use, modify and distribute it, and to offer it under other licenses too, including commercial ones.

Confirm this in your first pull request with the sentence: “I accept the Hojalu contribution terms”.

**Project principles**

- **Privacy:** nothing from the user leaves the browser. No analytics, CDNs or external services.
- **Phone first:** everything must be usable with a thumb on a 360 px screen.
- **Light animations:** mostly position, scale and opacity, respecting “reduce motion”.
- **Faithful text:** when in doubt, flag a page for review rather than invent words.

The [Spanish README](README.md#cómo-funciona-por-dentro) explains how it works inside.

## License

Copyright © 2026 EgoBMZ.

Hojalu is free software under the [GNU AGPL-3.0](LICENSE), version 3 only. You may use, study, modify and share it, including commercially. If you distribute a modified version, or offer it to other people over the internet, you must give them its source code under this same license. It comes with no warranty.

Need to use it without those conditions? A commercial license can be arranged: open an issue to start the conversation, without including private information.

The text you extract from your books is not affected by this license.

It uses software by other authors under their own licenses: PDF.js, Tesseract.js and wasm-feature-detect (Apache 2.0); React, Vite, Framer Motion and fflate (MIT); and the Outfit and Literata typefaces (SIL OFL 1.1).
