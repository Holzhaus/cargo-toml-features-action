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

import * as core from "@actions/core";
import * as toml from "smol-toml";
import fs from "node:fs";

let cargo_toml_path;
try {
  cargo_toml_path = core.getInput("cargo-toml");
} catch (error) {
  let message = `Failed to get input 'cargo-toml': ${error.message}`;
  core.setFailed(message);
  throw new Error(message, { cause: error });
}

let cargo_toml_content;
try {
  cargo_toml_content = fs.readFileSync(cargo_toml_path, "utf8");
} catch (error) {
  let message = `Failed to open file '${cargo_toml_path}': ${error.message}`;
  core.setFailed(message);
  throw new Error(message, { cause: error });
}

let cargo_toml;
try {
  cargo_toml = toml.parse(cargo_toml_content);
} catch (error) {
  let message = `Failed to parse '${cargo_toml_path}', line ${error.line}, column ${error.column}: ${error.message}`;
  core.setFailed(message);
  throw new Error(message, { cause: error });
}

// Cargo turns every optional dependency into a feature of the same name, unless
// a feature refers to it using the `dep:` syntax.
const implicit_features = (manifest) => {
  const feature_values = Object.values(manifest.features ?? {}).flat();
  return [manifest, ...Object.values(manifest.target ?? {})]
    .flatMap((table) => [table.dependencies, table["build-dependencies"]])
    .flatMap((dependencies) => Object.entries(dependencies ?? {}))
    .filter(
      ([name, spec]) =>
        spec.optional && !feature_values.includes(`dep:${name}`),
    )
    .map(([name]) => name);
};

let features = [
  ...new Set([
    ...Object.getOwnPropertyNames(cargo_toml.features ?? {}),
    ...(core.getBooleanInput("implicit-features")
      ? implicit_features(cargo_toml)
      : []),
  ]),
].filter((feature) => feature != "default");
core.setOutput("features", JSON.stringify(features));

const combinations = function* (pool, r) {
  let n = pool.length;
  if (r > n) {
    return;
  }

  let indices = [...Array(r).keys()];

  yield indices.map((i) => pool[i]);

  while (true) {
    let i = -1;
    for (let k = r - 1; k >= 0; k--) {
      if (indices[k] != k + n - r) {
        i = k;
        break;
      }
    }

    if (i < 0) {
      return;
    }

    indices[i] += 1;

    for (let j = i + 1; j < r; j++) {
      indices[j] = indices[j - 1] + 1;
    }

    yield indices.map((i) => pool[i]);
  }
};

const combinations_all_lengths = function* (pool) {
  for (let i = 0; i <= pool.length; i++) {
    yield* combinations(pool, i);
  }
};

// GitHub rejects workflows with a matrix that generates more jobs than this.
const MAX_MATRIX_JOBS = 256;
const combination_count = 2 ** features.length;
if (combination_count > MAX_MATRIX_JOBS) {
  core.warning(
    `${features.length} features result in ${combination_count} combinations, but GitHub allows at most ${MAX_MATRIX_JOBS} jobs per matrix.`,
  );
}

let feature_combinations = Array.from(combinations_all_lengths(features));
core.setOutput("feature-combinations", JSON.stringify(feature_combinations));
