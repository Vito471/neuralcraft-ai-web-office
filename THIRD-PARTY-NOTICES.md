# Third-party notices

This project includes work by others. Their licences apply to their parts, whatever licence covers the rest.

## Agent definitions: agency-agents (MIT)

The specialist agents in `.claude/agents/` are based on https://github.com/msitarzewski/agency-agents,
adapted for this office (studio rules added at the top of each file).

```
MIT License

Copyright (c) 2025 AgentLand Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## three.js (MIT)

`office/app/public/vendor/three/` is three.js, https://threejs.org. Its licence is in
`office/app/public/vendor/three/LICENSE`:

```
The MIT License

Copyright © 2010-2024 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## Map data

The Manhattan city model (`office/app/public/data/manhattan.json`) is built from:

- **NYC Open Data**: building footprints and heights (City of New York, NYC Open Data terms of use,
  https://opendata.cityofnewyork.us/overview/#termsofuse).
- **OpenStreetMap**: Central Park's lakes, lawns and paths, © OpenStreetMap contributors, available under the
  Open Database License (ODbL) 1.0, https://www.openstreetmap.org/copyright. The OpenStreetMap-derived data
  stays under the ODbL whatever licence covers the rest of this project.

The credit line "Map: NYC Open Data · © OpenStreetMap contributors" is shown in the app and must stay visible.

## Fonts, images and music

The office app uses system fonts. No music is included (`Music/` is empty); add only audio you have the right to play.
