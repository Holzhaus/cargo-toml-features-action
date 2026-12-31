# Cargo Features Action

Determine feature combinations from `Cargo.toml`.


## Example

Here's an example workflow that tests all feature combinations of a Rust project:

```yaml
name: Build
on: [push, pull_request]

jobs:
    cargo-toml-features:
        name: Generate Feature Combinations
        runs-on: ubuntu-latest
        outputs:
            feature-combinations: ${{ steps.cargo-toml-features.outputs.feature-combinations }}
        steps:
            - name: Check out repository
              uses: actions/checkout@v7
            - name: Determine Cargo Features
              id: cargo-toml-features
              uses: Holzhaus/cargo-toml-features-action@v0

    build:
        needs: cargo-toml-features
        runs-on: ubuntu-latest
        strategy:
            matrix:
                features: ${{ fromJson(needs.cargo-toml-features.outputs.feature-combinations) }}
        steps:
            - name: Check out repository
              uses: actions/checkout@v7
            - name: Print Rust version
              run: rustc -vV
            - name: Run tests
              run: cargo test --no-default-features --features "${{ join(matrix.features, ',') }}" --verbose
            - name: Run bench
              run: cargo bench --no-default-features --features "${{ join(matrix.features, ',') }}" --verbose
            - name: Run doc
              run: cargo doc --no-default-features --features "${{ join(matrix.features, ',') }}" --verbose
```


## Inputs

| Name                | Description                                                           | Default      |
| ------------------- | --------------------------------------------------------------------- | ------------ |
| `cargo-toml`        | Path of `Cargo.toml` file.                                            | `Cargo.toml` |
| `implicit-features` | Also include the implicit features of optional dependencies.          | `false`      |
| `exclude`           | A JSON array of feature arrays, see [below](#excluding-combinations). | `[]`         |

### Excluding combinations

Use `exclude` to skip combinations that are not supported or not worth testing. A combination is excluded if it contains all features of at least one of the arrays. This example excludes all combinations that contain `foo`, and all that contain both `bar` and `baz`:

```yaml
- name: Determine Cargo Features
  id: cargo-toml-features
  uses: Holzhaus/cargo-toml-features-action@v0
  with:
      exclude: '[["foo"], ["bar", "baz"]]'
```

The value has to be a string that contains JSON, because GitHub does not support lists as action inputs. Longer lists are easier to read as a YAML block:

```yaml
exclude: |
    [
      ["foo"],
      ["bar", "baz"]
    ]
```

Only the listed features of a combination are considered, not those that they enable in `Cargo.toml`. The `features` output is not affected.


## Outputs

| Name                    | Description                                                        | Example                                              |
| ----------------------- | ------------------------------------------------------------------ | ---------------------------------------------------- |
| `features`              | A JSON array for features found in `Cargo.toml`.                   | `["feat-a", "feat-b"]`                               |
| `feature-combinations`  | A JSON array of all feature combinations that are not excluded.    | `[[], ["feat-a"], ["feat-b"], ["feat-a", "feat-b"]]` |

The number of combinations doubles with every feature. GitHub allows at most 256 jobs per matrix, which is reached with 8 features if none are excluded. The action prints a warning if there are more than 256 combinations left after applying `exclude`.


## Development

GitHub runs the bundled code in `dist`, not `index.js`. After changing the code or its dependencies, rebuild the bundle and commit it:

```bash
npm ci
npm run build
```

For Renovate pull requests, a workflow does this automatically.
