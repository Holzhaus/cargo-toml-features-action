// Copyright (c) 2026 Jan Holthuis <jan.holthuis@rub.de>
//
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software
// and associated documentation files (the "Software"), to deal in the Software without
// restriction, including without limitation the rights to use, copy, modify, merge, publish,
// distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the
// Software is furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all copies or
// substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING
// BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
// NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
// DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
//
// SPDX-License-Identifier: MIT

// Bundles the action and its dependencies into `dist/`, which is what GitHub
// runs. The licenses of all bundled packages are collected next to it.

import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";

const { metafile } = await build({
  entryPoints: ["index.js"],
  outfile: "dist/index.js",
  bundle: true,
  platform: "node",
  target: "node24",
  format: "cjs",
  metafile: true,
  logLevel: "info",
});

// The innermost `node_modules/<name>` or `node_modules/@<scope>/<name>`.
const package_dirs = new Set(
  Object.keys(metafile.inputs)
    .map((file) => file.match(/^.*node_modules\/(@[^/]+\/)?[^/]+/)?.[0])
    .filter(Boolean),
);

const licenses = [...package_dirs].sort().map((dir) => {
  const { name, license } = JSON.parse(
    fs.readFileSync(path.join(dir, "package.json"), "utf8"),
  );
  const file = fs.readdirSync(dir).find((f) => /^licen[sc]e/i.test(f));
  if (!file) {
    throw new Error(`No license file found for bundled package '${name}'`);
  }
  const text = fs.readFileSync(path.join(dir, file), "utf8").trim();
  return `${name} (${license})\n\n${text}\n`;
});
fs.writeFileSync("dist/licenses.txt", licenses.join(`\n${"-".repeat(79)}\n\n`));
