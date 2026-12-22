- (Bakery) Webfonts were 320 KB of a 340 KB page; report font weight first and suggest display=optional and fewer axes.
- noindex on practice/demo sites makes Lighthouse SEO show ~63; say it is intentional, not a failure.
- Report CLS per page and its cause (font swap, images without size).

- Convert units before judging: 1 MB = 1000 KB. Any single image over 300 KB is a problem, so a 1.8 MB hero always is.
- A <script src> in the <head> with no defer and no async blocks the page: report it every time you see one.
- Images far down the page (gallery, footer) need loading="lazy". No loading attribute at all counts as missing.
- Only report what the facts show. Width/height set, defer present, and sizes under the limits are fine.
