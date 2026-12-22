- (Bakery) The audit stopped half-way when the usage window ran out and its findings were lost. Write qa/accessibility.md AS YOU GO, one finding at a time, starting with axe results.
- Check the open mobile menu first: focus must stay inside (inert on the rest) and the toggle must say Open/Close.
- Orange accent text on dark brown backgrounds: compute contrast from the oklch tokens, don't eyeball it.

- Contrast: when CSS gives a text colour and a background, compare them. Two greys within about 30 steps of each other (for example #999 on #aaa) fail AA. Always check every colour pair you are shown.
- Target size: read the width and height in the CSS. Anything clickable under 24 by 24 px fails, even if it has a good aria-label.
- A link or button that has an aria-label already has a name: do not report it as nameless.
- alt="" on a decorative image is correct, and a <label> that wraps its input is a real label.
