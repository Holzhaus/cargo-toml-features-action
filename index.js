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

let exclude;
try {
  exclude = JSON.parse(core.getInput("exclude") || "[]");
  const is_valid =
    Array.isArray(exclude) &&
    exclude.every(
      (group) =>
        Array.isArray(group) &&
        group.length > 0 &&
        group.every((feature) => typeof feature === "string"),
    );
  if (!is_valid) {
    throw new Error("expected a JSON array of non-empty arrays of strings");
  }
} catch (error) {
  let message = `Failed to parse input 'exclude': ${error.message}`;
  core.setFailed(message);
  throw new Error(message, { cause: error });
}

for (const feature of new Set(exclude.flat())) {
  if (!features.includes(feature)) {
    core.warning(`Input 'exclude' contains unknown feature '${feature}'.`);
  }
}

const is_excluded = (combination) =>
  exclude.some((group) =>
    group.every((feature) => combination.includes(feature)),
  );

// Yields all combinations that are not excluded, ordered by length. Adding
// features to an excluded combination cannot make it allowed again, so these are
// dropped right away instead of being extended further.
const combinations = function* (pool) {
  let current = [[]];
  while (current.length > 0) {
    yield* current;
    current = current.flatMap((combination) =>
      pool
        .slice(pool.indexOf(combination.at(-1)) + 1)
        .map((feature) => [...combination, feature])
        .filter((extended) => !is_excluded(extended)),
    );
  }
};

// GitHub rejects workflows with a matrix that generates more jobs than this.
const MAX_MATRIX_JOBS = 256;

let feature_combinations = [];
for (const combination of combinations(features)) {
  feature_combinations.push(combination);
  // Warn right away, because generating the remaining ones might take very long.
  if (feature_combinations.length === MAX_MATRIX_JOBS + 1) {
    core.warning(
      `There are more than ${MAX_MATRIX_JOBS} feature combinations, but GitHub allows at most ${MAX_MATRIX_JOBS} jobs per matrix. Use the 'exclude' input to reduce the number of combinations.`,
    );
  }
}
core.setOutput("feature-combinations", JSON.stringify(feature_combinations));
