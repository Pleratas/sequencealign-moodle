# BioLab: interactive bioinformatics learning modules for Moodle

BioLab separates **learning modules** from the **Moodle plugin** that runs them.
A module is a small, self-contained web package (HTML, CSS, JavaScript and a
`manifest.json`). The Moodle activity plugin `mod_biolab` installs such
packages, lets teachers configure them per activity, runs them in a sandbox
and records results in the gradebook. A command-line tool, `biolab`, creates,
checks, previews, packs and deploys modules.

The idea is similar to H5P, but focused on bioinformatics: a new exercise is a
new package, and the Moodle plugin does not change.

This repository continues the course paper *Interaktyvių bioinformatikos
mokymosi modulių kūrimas Moodle mokymosi aplinkoje* (VU MIF, 2026). The
original `local_sequencealign` plugin from that paper is kept in
[`legacy/`](legacy/) and tagged `kursinis-1`.

## Architecture

```text
   author / generator                 Moodle (mod_biolab)                    browser
 ┌──────────────────────┐   .zip   ┌──────────────────────────┐        ┌─────────────────────────┐
 │ biolab new           │ ───────► │ package library          │        │ view.php                │
 │ biolab validate      │  deploy  │  (validated, versioned)  │        │  ┌───────────────────┐  │
 │ biolab preview       │          │ activity = package +     │ ─────► │  │ sandboxed iframe  │  │
 │ biolab pack          │          │   JSON configuration     │        │  │ module + runtime  │  │
 │ biolab deploy        │          │ attempts, gradebook,     │ ◄───── │  └───────────────────┘  │
 └──────────────────────┘          │   completion             │  web   │   postMessage protocol  │
                                   └──────────────────────────┘ service └─────────────────────────┘
```

* **Package format** (`sdk/`): `manifest.json` describes the module (id,
  version, API version, entry file, optional grading and a `configSchema` with
  the settings a teacher may change). `sdk/manifest.schema.json` defines it.
* **Runtime** (`sdk/biolab-runtime.js`): the only API a module needs:
  `BioLab.onInit(ctx => ...)`, `BioLab.saveState(state)`,
  `BioLab.submitScore({score, maxScore, completed, details})`. It talks to the
  host with `postMessage` and resizes the frame automatically.
* **Host plugin** (`moodle/mod/biolab/`): package library (Site administration
  > Plugins > Activity modules > BioLab), activity form with configuration
  validated against the package schema, player, attempt storage, gradebook,
  completion, a teacher report, backup and restore (also duplicate, import
  and the recycle bin) and the Privacy API (export and deletion of learner
  attempts).
* **CLI** (`cli/`): the author's toolchain, written in Python without
  dependencies.

### Security model

* Modules run in `<iframe sandbox="allow-scripts">`, so they have an opaque
  origin: no access to Moodle cookies, the parent page or its session.
* Package files are served with a Content-Security-Policy that blocks network
  access (`connect-src 'none'`), external resources and form submission.
* Package code never runs on the server; the host only stores JSON state and
  scores, with size limits, through Moodle web services.
* Packages are validated twice, by `biolab validate` and again by the host on
  upload. Both use the same manifest schema file (a test keeps the copies
  identical) with a JSON Schema subset implemented in Python and in PHP.
* A course backup carries the package of each activity, because packages
  live in the site-wide library. On restore an installed package with the
  same id is always reused and never changed; a missing package is installed
  from the backup only if the restoring user has
  `mod/biolab:managepackages`, otherwise the activity is restored without it
  and a warning is logged. A teacher's restore therefore cannot alter the
  site library.
* Scores are computed in the browser, as in H5P, so a determined student could
  send a forged result; BioLab is meant for practice and formative assessment,
  not for exams.

## Modules

| Module | Folder | Graded | What the student does |
|---|---|---|---|
| Pairwise sequence alignment | `modules/sequence-alignment` | no (completion) | Runs Needleman–Wunsch / Smith–Waterman and follows the traceback step by step |
| Codon translation | `modules/codon-translation` | yes | Translates an mRNA or DNA coding strand codon by codon |
| Fill the alignment matrix | `modules/dp-matrix-fill` | yes | Computes the dynamic programming matrix by hand (strict or error-carried-forward grading) |
| ORF finder | `modules/orf-finder` | yes | Marks every open reading frame in three or six frames (F1 scoring) |

All modules work in English and Lithuanian (the Moodle user's language).

## Quick start

Requirements: Docker with Docker Compose, Python 3.9+, Node.js 18+ (for the
module tests). On Windows, Docker Desktop with the WSL 2 backend and Git Bash
are recommended.

```bash
# 1. Moodle 5.0.1 with mod_biolab and the legacy plugin
docker compose up -d --build          # first start takes a few minutes
# http://localhost:8080, admin / Admin123!

# 2. A demo course with a teacher and a student (password Demo123!)
docker cp scripts/create-demo-course.php biolab-moodle:/tmp/
docker exec biolab-moodle php /tmp/create-demo-course.php

# 3. The CLI
python -m venv .venv
.venv/bin/pip install -e "cli[dev]"   # Windows: .venv\Scripts\pip

# 4. Install a module and add it to the course (course id from step 2)
.venv/bin/biolab deploy modules/orf-finder --course 2 --section 1
```

`docker compose down` stops Moodle; `docker compose down -v` also deletes its
data. Bitnami keeps the Moodle code in a volume after the first start, so after
changing `moodle/mod/biolab` run `scripts/sync-plugin.sh` to copy it into the
container and upgrade the plugin.

Packages can also be uploaded by hand in the BioLab package library; then add a
*BioLab* activity to a course and choose the package.

## Writing a module

```bash
biolab new my-module --title "My module"   # copy of sdk/template
biolab preview my-module                   # local host stand-in with the same sandbox and CSP
biolab validate my-module                  # manifest, files, schema, sandbox checks (--json for tools)
biolab pack my-module                      # reproducible dist/my-module-0.1.0.zip
biolab deploy my-module --course 2         # install into the Docker Moodle
```

A minimal module:

```js
BioLab.onInit(function (ctx) {
    // ctx.config: teacher's settings (defaults from configSchema)
    // ctx.state:  this student's saved state or null
    // ctx.grading, ctx.lang ('en', 'lt', ...)
    BioLab.saveState({ step: 1 });
    BioLab.submitScore({ score: 7, maxScore: 10, completed: true });
});
```

Things the sandbox does not allow, so modules must not rely on them: network
requests, external scripts or styles, form submission (`validate` warns about
`<form>`), `localStorage`, `alert`/`confirm`, new windows and downloads. Keep all
persistence in `BioLab.saveState`. A module may link the shared
`biolab-ui.css` for the common look; `pack` adds the current runtime and
stylesheet automatically.

### Prepared for generated modules

`biolab new` uses a generator interface (`cli/biolab/generators.py`). The
template generator is the current implementation; `LLMGenerator` is the
placeholder for the next stage. `generate_with_repair` already runs the loop
generate → validate → feed the machine-readable issues back to the generator,
so a language-model generator only has to implement `generate(spec, out_dir,
feedback)`.

## Tests

```bash
cd cli && ../.venv/bin/python -m pytest      # CLI, schema, packages, oracle
cd modules/orf-finder && node --test         # module logic (each module has tests/)
```

* The legacy Python alignment code is the **test oracle** for the JavaScript
  port: `cli/tests/test_alignment_oracle.py` compares matrices, traceback and
  alignments on more than 300 random inputs.
* `dp-matrix-fill/alignment.js` must stay identical to the oracle-tested code
  (`test_module_copies.py`).
* The codon table is checked against NCBI translation table 1, and the ORF
  scanner against an independent brute-force definition.
* Every module in `modules/` must pass `biolab validate`
  (`test_repository_modules_are_valid`).

## Repository structure

```text
sdk/          package format: manifest schema, runtime, shared CSS, template, preview harness
cli/          biolab command-line tool and its tests
moodle/mod/biolab/   Moodle activity plugin (host)
modules/      learning modules (packages)
scripts/      development helpers (demo course, plugin sync)
legacy/       local_sequencealign plugin from course paper 1
```

## Tested environment

Moodle 5.0.1, PHP 8.2, MariaDB 10.11 (Bitnami images), Python 3.12,
Node.js 24, Microsoft Edge / Chromium.

## License

GPL-3.0-or-later, like Moodle.
