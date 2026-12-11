# Write_On

A web recreation of Jason Fried's personal writing app **Write_On** (from [x.com/jasonfried/status/2105403067793584590](https://x.com/jasonfried/status/2105403067793584590)).

## Features

- **Distraction-free by default**: Starts as a clean dark monospace editor; click the top-left word count (`535 words ...`) to reveal the Write_On chrome.
- **Alternative Control (Word, Sentence, Paragraph)**:
  - Hover any underlined word/sentence (or paragraph with a left margin bar) and press `←` / `→` to flip through alternatives inline in context.
  - Automatic `a` / `an` article agreement when cycling word alternatives (e.g., `a paperclip` → `a thumbtack` → `an eraser`).
  - Left **Alternatives** sidebar (`Ctrl+Shift+A` or right-click) with `Word` / `Sentence` / `Paragraph` tabs, live inline typing preview, human bullet points (`•`) vs AI bot-points, and AI suggestions (`Ctrl+Shift+S`).
- **Ghosting / Dimming (`Ghost it` / `Revive it`)**: Highlight any passage and press `Ctrl+G` (or right-click → `Ghost it`) to fade it to ~13% opacity without deleting it. Right-click to revive.
- **Stash (`Stash` button / `Ctrl+Shift+O`)**: Keep extra paragraphs, notes, and links beside your draft. Drag items back into the page or press `Ctrl+Enter`.
- **The Lab (`LAB` / `Ctrl+L`)**:
  - 6 diagnostics (typos/punctuation, weakest sentences, long sentences, convoluted sentences, tone mismatches, hedges & filler).
  - Non-destructive **Trim Preview** (`Slight trim ~10%`, `Tighten more ~20%`, `Even sharper ~30%`, `Cut in half ~50%`) that dims suggested cuts in place, lets you click any faded span to keep it, walk through cuts one by one, or commit them with Undo support.
- **Documents as `.md` files**: Create as many documents as you like from the Documents menu (folder icon, bottom left) or with `Ctrl+Alt+N` (`⌘⌥N` on Mac). Each one is a Markdown file in a folder on disk (via `server.py` locally, or a folder you pick in the browser on static hosting), autosaved every 60 seconds (and whenever you press `Ctrl+S`, switch documents or close the tab), so your writing persists across sessions and opens in any other editor. The app reopens your most recently edited document on load.
- **Normal text selection**: drag across paragraphs or press `Ctrl+A` / `⌘A` to select the whole document, then type, delete, cut, copy or paste over it.
- **Save / Open / Markdown (`M↓`)**. A dot after the word count means there are changes waiting for the next autosave.

## Running locally

```bash
python3 server.py --port 8091
```

Then open http://localhost:8091. Documents are saved to `./documents/` next to `server.py`. To keep them somewhere else (for example a synced folder), pass `--docs-dir`:

```bash
python3 server.py --docs-dir ~/Documents/Write_On
```

### Fully offline

Write_On makes no network requests. Fonts are bundled in `fonts/`, and the AI suggestions, Lab diagnostics and trims all run in the browser (`ai_engine.js`), so they keep working with no connection.

To run it offline from a copy on your computer, download the repository (or **Code → Download ZIP** on GitHub), then either:

- **Open `index.html` directly** in Chrome or Edge. Open the Documents menu, choose a folder, and your `.md` files are read from and saved to that folder.
- **Run `python3 server.py`** and open http://localhost:8091 in any browser. Documents are saved in `./documents/`. The server only listens on this computer unless you pass `--host 0.0.0.0`.

### On static hosting (Vercel)

Without `server.py` (for example on the Vercel deployment), open the Documents menu and choose a folder on your computer. Write_On saves each document there as a `.md` file using the browser's File System Access API, which works in Chrome and Edge. The browser remembers which folder you picked; on a later visit it may ask you to click **Reconnect folder** to grant access again. Anything you type before choosing a folder becomes your first saved document.

### Document file format

Each document is plain Markdown: the title as a `#` heading, then one paragraph per block, with your active alternatives applied and ghosted text left out. Write_On's extra state (alternatives, ghosts, the Stash) is kept in an HTML comment at the end of the file, which Markdown renderers don't show. If you edit the text in another editor, Write_On uses your edited text the next time it opens the file and keeps the Stash. Older files that saved it under the name `overflow` still load.
# write-on
