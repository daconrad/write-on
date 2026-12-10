# Write_On

A web recreation of Jason Fried's personal writing app **Write_On** (from [x.com/jasonfried/status/2105403067793584590](https://x.com/jasonfried/status/2105403067793584590)).

## Features

- **Distraction-free by default**: Starts as a clean dark monospace editor; click the top-left word count (`535 words ...`) to reveal the Write_On chrome.
- **Alternative Control (Word, Sentence, Paragraph)**:
  - Hover any underlined word/sentence (or paragraph with a left margin bar) and press `←` / `→` to flip through alternatives inline in context.
  - Automatic `a` / `an` article agreement when cycling word alternatives (e.g., `a paperclip` → `a thumbtack` → `an eraser`).
  - Left **Alternatives** sidebar (`Ctrl+Shift+A` or right-click) with `Word` / `Sentence` / `Paragraph` tabs, live inline typing preview, human bullet points (`•`) vs AI bot-points, and AI suggestions (`Ctrl+Shift+S`).
- **Ghosting / Dimming (`Ghost it` / `Revive it`)**: Highlight any passage and press `Ctrl+G` (or right-click → `Ghost it`) to fade it to ~13% opacity without deleting it. Right-click to revive.
- **Overflow Sidebar (`XYZ` / `Ctrl+Shift+O`)**: Keep extra paragraphs, notes, and links beside your draft. Drag items back into the page or press `Ctrl+Enter`.
- **The Lab (`LAB` / `Ctrl+L`)**:
  - 6 diagnostics (typos/punctuation, weakest sentences, long sentences, convoluted sentences, tone mismatches, hedges & filler).
  - Non-destructive **Trim Preview** (`Slight trim ~10%`, `Tighten more ~20%`, `Even sharper ~30%`, `Cut in half ~50%`) that dims suggested cuts in place, lets you click any faded span to keep it, walk through cuts one by one, or commit them with Undo support.
- **Save / Open / Markdown (`M↓`) / Post to X** — plus the runaway LinkedIn button that dodges your cursor and shatters away.

## Running locally

```bash
python3 server.py --port 8091
```
# write-on
