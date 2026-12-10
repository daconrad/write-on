// Client-side editorial intelligence engine for Write_On
// Powers AI Alternatives, The Lab Diagnostics, and Non-Destructive Trim Preview.

window.WriteOnAI = (function () {
  const THESAURUS = {
    calls: ['judgments', 'decisions', 'trade-offs', 'choices', 'bets'],
    call: ['judgment', 'decision', 'choice', 'bet', 'move'],
    tension: ['pressure', 'friction', 'struggle', 'pull', 'strain', 'tug-of-war'],
    pressure: ['tension', 'weight', 'strain', 'friction', 'pull'],
    struggle: ['tension', 'friction', 'challenge', 'tug-of-war', 'fight'],
    obvious: ['unmistakable', 'plain', 'clear', 'immediate', 'effortless'],
    easy: ['simple', 'approachable', 'smooth', 'lightweight', 'natural'],
    possible: ['reachable', 'available', 'doable', 'within reach', 'supported'],
    paperclip: ['thumbtack', 'eraser', 'bookmark', 'doorstop', 'rubber band'],
    thumbtack: ['paperclip', 'eraser', 'bookmark', 'pin', 'coaster'],
    eraser: ['paperclip', 'thumbtack', 'bookmark', 'pencil', 'ruler'],
    cost: ['price', 'tax', 'trade-off', 'weight', 'toll'],
    expensive: ['costly', 'steep', 'heavy', 'taxing', 'demanding'],
    tough: ['hard', 'difficult', 'tricky', 'uncomfortable', 'sharp'],
    hard: ['tough', 'difficult', 'tricky', 'messy', 'demanding'],
    balance: ['weigh', 'juggle', 'reconcile', 'calibrate', 'harmonize'],
    critical: ['essential', 'vital', 'key', 'central', 'necessary'],
    useful: ['valuable', 'helpful', 'practical', 'worthwhile', 'effective'],
    product: ['tool', 'app', 'thing', 'piece of software', 'experience'],
    products: ['tools', 'apps', 'software', 'experiences', 'things'],
    problem: ['question', 'challenge', 'dilemma', 'puzzle', 'issue'],
    priority: ['ranking', 'importance', 'urgency', 'order', 'weight'],
    prioritizing: ['ranking', 'sorting', 'ordering', 'triaging', 'scoring'],
    limited: ['scarce', 'finite', 'tight', 'fixed', 'constrained'],
    resources: ['budget', 'room', 'bandwidth', 'capacity', 'space'],
    dominates: ['takes over', 'commands the room', 'wins', 'leads', 'owns the screen'],
    dominate: ['take over', 'command attention', 'lead', 'win', 'stand out'],
    always: ['constantly', 'every time', 'nonstop', 'daily', 'habitually'],
    often: ['frequently', 'regularly', 'routinely', 'repeatedly', 'commonly'],
    frequently: ['often', 'regularly', 'routinely', 'habitually', 'repeatedly'],
    sometimes: ['occasionally', 'now and then', 'once in a while', 'seldom', 'rarely'],
    rarely: ['seldom', 'barely ever', 'once in a blue moon', 'infrequently', 'hardly ever'],
    trickiest: ['hardest', 'thorniest', 'messiest', 'toughest', 'most slippery'],
    realistic: ['honest', 'actual', 'real-world', 'practical', 'true'],
    significantly: ['far', 'much', 'dramatically', 'notably', 'way'],
    practice: ['repetition', 'reps', 'experience', 'work', 'time'],
    debate: ['argument', 'friction', 'pushback', 'discussion', 'back-and-forth'],
    buckets: ['categories', 'tiers', 'groups', 'shelves', 'layers'],
    internalize: ['accept', 'absorb', 'grasp', 'own', 'remember'],
    primarily: ['mostly', 'mainly', 'chiefly', 'largely', 'at heart'],
    essence: ['heart', 'soul', 'core', 'center', 'spirit'],
    epicenter: ['center', 'heart', 'hub', 'focal point', 'core'],
    comprehension: ['clarity', 'understanding', 'grasp', 'readability', 'sense'],
    better: ['stronger', 'sharper', 'cleaner', 'smarter', 'clearer'],
    good: ['solid', 'strong', 'sharp', 'clear', 'sound'],
    great: ['remarkable', 'sharp', 'memorable', 'exceptional', 'standout'],
    big: ['major', 'massive', 'steep', 'wide', 'heavy'],
    small: ['modest', 'tight', 'lean', 'compact', 'quiet'],
    fast: ['quick', 'swift', 'brisk', 'snappy', 'immediate'],
    simple: ['plain', 'clean', 'direct', 'pared-down', 'straightforward'],
    idea: ['notion', 'concept', 'thought', 'angle', 'bet'],
    ideas: ['notions', 'concepts', 'thoughts', 'angles', 'options'],
    write: ['draft', 'sketch', 'compose', 'shape', 'put down'],
    writing: ['prose', 'drafting', 'copy', 'words', 'craft'],
    think: ['believe', 'suspect', 'reckon', 'sense', 'figure'],
    make: ['build', 'craft', 'shape', 'create', 'design'],
    making: ['building', 'crafting', 'shaping', 'designing', 'creating'],
    build: ['make', 'craft', 'shape', 'ship', 'design'],
    building: ['making', 'crafting', 'shaping', 'designing', 'shipping'],
    people: ['folks', 'customers', 'users', 'readers', 'everyone'],
    things: ['elements', 'details', 'features', 'pieces', 'parts'],
    thing: ['element', 'piece', 'feature', 'detail', 'object'],
    stuff: ['things', 'details', 'work', 'material', 'pieces'],
    difference: ['line', 'gap', 'distinction', 'boundary', 'split'],
    matter: ['count', 'stick', 'hold weight', 'stand out', 'last'],
    matters: ['counts', 'sticks', 'holds weight', 'stands out', 'wins']
  };

  const TONE_WORDS = new Set([
    'internalize', 'significantly', 'primarily', 'epicenter', 'comprehension',
    'prioritizing', 'utilize', 'leverage', 'facilitate', 'methodology',
    'paradigm', 'synergy', 'optimize', 'operationalize', 'furthermore',
    'consequently', 'subsequently', 'aforementioned', 'hereinafter',
    'implementation', 'functionality', 'deliverables', 'stakeholders',
    'critical analysis', 'interface design', 'product development'
  ]);

  const HEDGE_PATTERNS = [
    /\ba whole bunch of\b/gi,
    /\ba lot of\b/gi,
    /\bkind of\b/gi,
    /\bsort of\b/gi,
    /\bin terms of\b/gi,
    /\bjust\b/gi,
    /\breally\b/gi,
    /\bactually\b/gi,
    /\bmaybe\b/gi,
    /\busually\b/gi,
    /\boften\b/gi,
    /\bcompletely\b/gi,
    /\btruly\b/gi,
    /\bfully\b/gi,
    /\bprobably\b/gi,
    /\bperhaps\b/gi,
    /\bvery\b/gi,
    /\bquite\b/gi,
    /\bpossibly\b/gi,
    /\bbasically\b/gi,
    /\bpretty much\b/gi,
    /\beven\b/gi
  ];

  function matchCase(source, target) {
    if (!source || !target) return target;
    if (source === source.toUpperCase() && source.length > 1) return target.toUpperCase();
    if (source[0] === source[0].toUpperCase() && source[0] !== source[0].toLowerCase()) {
      return target[0].toUpperCase() + target.slice(1);
    }
    return target;
  }

  function generateWordAlternatives(word, existingLower) {
    const clean = word.trim().replace(/^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$/g, '');
    const lower = clean.toLowerCase();
    let pool = [];

    if (THESAURUS[lower]) {
      pool = [...THESAURUS[lower]];
    } else if (lower.endsWith('s') && THESAURUS[lower.slice(0, -1)]) {
      pool = THESAURUS[lower.slice(0, -1)].map(w => (w.includes(' ') ? w : w + 's'));
    } else if (lower.endsWith('ing') && THESAURUS[lower.slice(0, -3)]) {
      pool = THESAURUS[lower.slice(0, -3)].map(w => w + 'ing');
    } else if (lower.endsWith('ed') && THESAURUS[lower.slice(0, -2)]) {
      pool = THESAURUS[lower.slice(0, -2)].map(w => w + 'ed');
    } else {
      // Thoughtful general fallback based on word shape
      if (lower.endsWith('ly')) {
        pool = ['clearly', 'sharply', 'plainly', 'quietly', 'directly'];
      } else if (lower.endsWith('tion') || lower.endsWith('ment')) {
        pool = ['shift', 'choice', 'move', 'outcome', 'effect'];
      } else if (lower.endsWith('ing')) {
        pool = ['shaping', 'working through', 'balancing', 'weighing', 'navigating'];
      } else {
        pool = ['core', 'real', 'direct', 'sharp', 'clear'];
      }
    }

    return pool
      .map(w => matchCase(clean, w))
      .filter(w => !existingLower.has(w.toLowerCase()))
      .slice(0, 5);
  }

  function generateSentenceAlternatives(sentence, existingLower) {
    const s = sentence.trim();
    const candidates = [];

    // Variant 1: Tighter / punchier (remove hedges & filler)
    let tighter = s
      .replace(/\b(really|just|actually|fully|completely|truly|usually|often|very|quite|basically)\s+/gi, '')
      .replace(/\s*\([^)]*\)/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (tighter && tighter !== s) candidates.push(tighter);

    // Variant 2: Direct rhetorical reframe
    if (s.endsWith('?')) {
      const bare = s.slice(0, -1);
      candidates.push(`Why not ask: ${bare.charAt(0).toLowerCase() + bare.slice(1)}?`);
      candidates.push(bare.replace(/^Shouldn't /i, 'Can we really expect ') + '?');
    } else if (s.includes(', ')) {
      const parts = s.split(', ');
      if (parts.length === 2) {
        const second = parts[1].replace(/\.$/, '');
        const first = parts[0].charAt(0).toLowerCase() + parts[0].slice(1);
        candidates.push(`${second.charAt(0).toUpperCase() + second.slice(1)} — ${first}.`);
      }
      candidates.push(s.replace(/, /g, '. ').replace(/\. ([a-z])/g, (_, c) => '. ' + c.toUpperCase()));
    } else {
      candidates.push(s.replace(/\.$/, '') + ' — and nothing less.');
    }

    // Variant 3: Word-level swap on one notable word
    const words = s.split(/(\b[a-zA-Z]+\b)/);
    for (let i = 0; i < words.length; i++) {
      const key = words[i].toLowerCase();
      if (THESAURUS[key] && THESAURUS[key].length > 0) {
        const swapped = [...words];
        swapped[i] = matchCase(words[i], THESAURUS[key][0]);
        candidates.push(swapped.join(''));
        break;
      }
    }

    // Dedupe
    const seen = new Set(existingLower);
    const out = [];
    for (const c of candidates) {
      const clean = c.trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        out.push(clean);
      }
      if (out.length >= 3) break;
    }
    return out;
  }

  function generateParagraphAlternatives(paragraph, existingLower) {
    const p = paragraph.trim();
    const sentences = p.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || [p];
    const candidates = [];

    // Tighter version: strip hedges & parentheticals
    const tight = p
      .replace(/\s*\([^)]*\)/g, '')
      .replace(/\b(really|just|actually|fully|completely|truly|usually|often|primarily|significantly|a whole bunch of|a lot of)\s+/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (tight && tight !== p) candidates.push(tight);

    // Shorter punchy version: keep first + last sentence if 3+ sentences
    if (sentences.length >= 3) {
      const lean = `${sentences[0].trim()} ${sentences[sentences.length - 1].trim()}`;
      candidates.push(lean);
    }

    // Swapped lead vocabulary
    const words = p.split(/(\b[a-zA-Z]+\b)/);
    let swaps = 0;
    const swapped = words.map(w => {
      const k = w.toLowerCase();
      if (swaps < 2 && THESAURUS[k]) {
        swaps++;
        return matchCase(w, THESAURUS[k][0]);
      }
      return w;
    }).join('');
    if (swapped !== p) candidates.push(swapped);

    const seen = new Set(existingLower);
    const out = [];
    for (const c of candidates) {
      const clean = c.trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        out.push(clean);
      }
      if (out.length >= 3) break;
    }
    return out;
  }

  function generateAlternatives(text, scope, existingOptions = []) {
    const existingLower = new Set(existingOptions.map(o => o.text.toLowerCase()));
    existingLower.add(text.trim().toLowerCase());
    if (scope === 'word' || (!text.includes(' ') && scope !== 'paragraph')) {
      return generateWordAlternatives(text, existingLower);
    }
    if (scope === 'paragraph') {
      return generateParagraphAlternatives(text, existingLower);
    }
    return generateSentenceAlternatives(text, existingLower);
  }

  // Run one of the 6 Lab diagnostics on plain text of each block.
  // Returns Map<blockId, Array<{start, end, reason, replacement?}>>
  function runDiagnostic(diagType, blockTexts) {
    const results = new Map();
    let totalCount = 0;

    for (const { id, text, isHeading } of blockTexts) {
      if (isHeading && diagType !== 'typos') continue;
      const marks = [];

      if (diagType === 'typos') {
        // Repeated words like "off off"
        const dupRe = /\b([a-zA-Z]+)\s+\1\b/gi;
        let m;
        while ((m = dupRe.exec(text)) !== null) {
          marks.push({
            start: m.index,
            end: m.index + m[0].length,
            reason: `Repeated word: "${m[1]} ${m[1]}"`,
            replacement: m[1]
          });
        }
        // Double spaces
        const spRe = / {2,}/g;
        while ((m = spRe.exec(text)) !== null) {
          marks.push({ start: m.index, end: m.index + m[0].length, reason: 'Extra space', replacement: ' ' });
        }
        // Missing space after dash like "–although"
        const dashRe = /([a-zA-Z])–([a-zA-Z])| –([a-zA-Z])/g;
        while ((m = dashRe.exec(text)) !== null) {
          marks.push({
            start: m.index,
            end: m.index + m[0].length,
            reason: 'Inconsistent dash spacing',
            replacement: m[0].replace('–', ' – ').replace(/\s{2,}/g, ' ')
          });
        }
        // "etc)" without period
        const etcRe = /\betc\)/g;
        while ((m = etcRe.exec(text)) !== null) {
          marks.push({ start: m.index, end: m.index + 3, reason: 'Missing period on "etc."', replacement: 'etc.' });
        }
      } else if (diagType === 'long') {
        const sentRe = /[^.!?]+[.!?]+|[^.!?]+$/g;
        let m;
        while ((m = sentRe.exec(text)) !== null) {
          const s = m[0];
          const wc = s.trim().split(/\s+/).filter(Boolean).length;
          if (wc >= 24) {
            marks.push({
              start: m.index,
              end: m.index + s.length,
              reason: `Runs long (${wc} words)`
            });
          }
        }
      } else if (diagType === 'convoluted') {
        const sentRe = /[^.!?]+[.!?]+|[^.!?]+$/g;
        let m;
        while ((m = sentRe.exec(text)) !== null) {
          const s = m[0];
          const commas = (s.match(/,/g) || []).length;
          const hasParen = /\([^)]+\)/.test(s);
          const hasDashes = (s.match(/[–—]/g) || []).length >= 2;
          if (commas >= 3 || (hasParen && commas >= 2) || hasDashes) {
            marks.push({
              start: m.index,
              end: m.index + s.length,
              reason: 'Convoluted structure (multiple clauses or parentheticals)'
            });
          }
        }
      } else if (diagType === 'weakest') {
        const sentRe = /[^.!?]+[.!?]+|[^.!?]+$/g;
        let m;
        while ((m = sentRe.exec(text)) !== null) {
          const s = m[0];
          if (/\b(This can be|It may be|It's a constant|It helps you|might be better|etc\.?|things that)\b/i.test(s)) {
            marks.push({
              start: m.index,
              end: m.index + s.length,
              reason: 'Softer / lower-punch phrasing'
            });
          }
        }
      } else if (diagType === 'tone') {
        for (const term of TONE_WORDS) {
          const re = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
          let m;
          while ((m = re.exec(text)) !== null) {
            marks.push({
              start: m.index,
              end: m.index + m[0].length,
              reason: `"${m[0]}" feels stiffer than the surrounding plain voice`
            });
          }
        }
      } else if (diagType === 'hedges') {
        for (const re of HEDGE_PATTERNS) {
          re.lastIndex = 0;
          let m;
          while ((m = re.exec(text)) !== null) {
            marks.push({
              start: m.index,
              end: m.index + m[0].length,
              reason: `Hedge / filler: "${m[0]}"`
            });
          }
        }
      }

      // Sort & remove overlapping marks
      marks.sort((a, b) => a.start - b.start);
      const nonOverlapping = [];
      let lastEnd = -1;
      for (const mk of marks) {
        if (mk.start >= lastEnd) {
          nonOverlapping.push(mk);
          lastEnd = mk.end;
        }
      }

      if (nonOverlapping.length) {
        results.set(id, nonOverlapping);
        totalCount += nonOverlapping.length;
      }
    }

    return { marksByBlock: results, totalCount };
  }

  // Non-destructive trim engine: identifies candidate removable spans in order of priority
  // until we reach roughly targetPercent of total words.
  function computeTrimCuts(blockTexts, targetPercent) {
    if (!targetPercent || targetPercent <= 0) {
      return { cutsByBlock: new Map(), totalWords: 0, cutWords: 0 };
    }

    let totalWords = 0;
    const candidates = []; // { blockId, start, end, words, priority }

    for (const { id, text, isHeading } of blockTexts) {
      const blockWords = text.trim().split(/\s+/).filter(Boolean).length;
      totalWords += blockWords;
      if (isHeading) continue;

      // Priority 1: Parentheticals, "for example", "etc", hedges & filler words
      const p1Patterns = [
        /\s*\([^)]+\)/g,
        /,?\s*for example\s*[–—-]?/gi,
        /,?\s*etc\.?/gi,
        /\b(really|actually|fully|completely|truly|just|maybe|usually|primarily|significantly)\s+/gi,
        /\ba whole bunch of\s+/gi,
        /\bMuch of the\s+/g,
        /\bRarely, even\.\s*/gi,
        /\bthe always stuff,\s*/gi
      ];
      for (const re of p1Patterns) {
        let m;
        while ((m = re.exec(text)) !== null) {
          const wc = m[0].trim().split(/\s+/).filter(Boolean).length;
          if (wc > 0) candidates.push({ blockId: id, start: m.index, end: m.index + m[0].length, words: wc, priority: 1 });
        }
      }

      // Priority 2: Redundant clauses / secondary phrases
      const p2Patterns = [
        /–\s*although that may be part of it too\.?/gi,
        /\bbecause you have limited resources/gi,
        /,?\s*and will often lead to the most internal debates,?/gi,
        /,\s*and,\s*often,\s*debate/gi,
        /\bShouldn't everything be obvious\?\s*/gi,
        /\bIt all depends on your product, and your customer,\s*/gi,
        /\bThe core, the epicenter,\s*/gi
      ];
      for (const re of p2Patterns) {
        let m;
        while ((m = re.exec(text)) !== null) {
          const wc = m[0].trim().split(/\s+/).filter(Boolean).length;
          if (wc > 0) candidates.push({ blockId: id, start: m.index, end: m.index + m[0].length, words: wc, priority: 2 });
        }
      }

      // Priority 3 & 4: Elaborative / secondary sentences within multi-sentence paragraphs
      const sentRe = /[^.!?]+[.!?]+(?:\s|$)/g;
      const sentences = [];
      let m;
      while ((m = sentRe.exec(text)) !== null) {
        sentences.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
      }
      if (sentences.length >= 2) {
        sentences.forEach((s, idx) => {
          const wc = s.text.trim().split(/\s+/).filter(Boolean).length;
          if (wc < 3) return;
          // Middle sentences are priority 3; trailing elaborations priority 4
          if (idx > 0 && idx < sentences.length - 1) {
            candidates.push({ blockId: id, start: s.start, end: s.end, words: wc, priority: 3 });
          } else if (idx === sentences.length - 1 && sentences.length >= 3) {
            candidates.push({ blockId: id, start: s.start, end: s.end, words: wc, priority: 4 });
          } else if (idx === 0 && sentences.length >= 4) {
            candidates.push({ blockId: id, start: s.start, end: s.end, words: wc, priority: 5 });
          }
        });
      }
    }

    candidates.sort((a, b) => a.priority - b.priority || a.words - b.words);

    const targetCutWords = Math.max(1, Math.round((totalWords * targetPercent) / 100));
    const cutsByBlock = new Map();
    let cutWords = 0;
    let cutIdCounter = 1;

    for (const c of candidates) {
      if (cutWords >= targetCutWords) break;
      const list = cutsByBlock.get(c.blockId) || [];
      // Avoid overlapping an already-selected cut in the same block
      const overlaps = list.some(existing => !(c.end <= existing.start || c.start >= existing.end));
      if (overlaps) continue;
      list.push({ id: `cut-${cutIdCounter++}`, start: c.start, end: c.end, kept: false });
      cutsByBlock.set(c.blockId, list);
      cutWords += c.words;
    }

    for (const list of cutsByBlock.values()) {
      list.sort((a, b) => a.start - b.start);
    }

    return { cutsByBlock, totalWords, cutWords };
  }

  return {
    generateAlternatives,
    runDiagnostic,
    computeTrimCuts
  };
})();
