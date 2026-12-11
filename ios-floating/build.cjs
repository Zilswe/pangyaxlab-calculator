const fs = require('node:fs');
const path = require('node:path');

const dir = __dirname;
const files = ['engine.mjs', 'profile.mjs', 'geometry.mjs', 'drag.mjs', 'ui.mjs', 'inject.mjs'];
const chunks = files.map(file => fs.readFileSync(path.join(dir, 'src', file), 'utf8')
  .replace(/^import .* from ['"].*['"];\s*$/gm, '')
  .replace(/^export /gm, ''));
const metadata = `// ==UserScript==
// @name         XLAB Floating Calculator
// @namespace    pangyaxlab-floating
// @version      0.1.0
// @description  Local experimental calculator for PangyaXlab
// @match        https://play.pangyaxlab.com/*
// @noframes
// @grant        none
// @run-at       document-idle
// ==/UserScript==
`;
fs.writeFileSync(path.join(dir, 'xlab-floating.user.js'), metadata + '\n/*\n' + fs.readFileSync(path.join(dir, 'LICENSE'), 'utf8') + '\n*/\n(() => {\n\'use strict\';\n' + chunks.join('\n') + '\n})();\n');
