# local_sequencealign (course paper 1)

This folder holds the Moodle plugin from the first course paper,
*Interaktyvių bioinformatikos mokymosi modulių kūrimas Moodle mokymosi
aplinkoje*. It visualises Needleman-Wunsch and Smith-Waterman alignment: PHP
calls a Python script and draws the score matrix, traceback and step-by-step
animation.

The repository exactly as it was submitted with that paper is the tag
[`kursinis-1`](https://github.com/Pleratas/sequencealign-moodle/tree/kursinis-1).
At that point the plugin was in `local/sequencealign/` at the repository root,
and the container was called `sequencealign-moodle`.

## Running it now

The Docker setup in the repository root still installs this plugin next to
BioLab, so nothing extra is needed:

```bash
docker compose up -d --build
```

Then log in at http://localhost:8080 (admin / Admin123!) and open
http://localhost:8080/local/sequencealign/index.php.

Example input: sequences `ATGCA` and `ATGGA`, match 1, mismatch -1, gap -1.

## Testing the Python part directly

```bash
docker exec -it biolab-moodle python /opt/bitnami/moodle/local/sequencealign/python/run_alignment.py --seq1 ATGCA --seq2 ATGGA --algorithm nw --match 1 --mismatch -1 --gap -1
```

In Git Bash on Windows, put `MSYS_NO_PATHCONV=1 ` in front, otherwise the
container path is rewritten into a Windows path. Use `--algorithm sw` for
Smith-Waterman. The script prints JSON with the score
and traceback matrices, the optimal score, the aligned sequences and the
traceback path.

Only nucleotide symbols (A, C, G, T, U) are accepted.

`python/alignment.py` is also the test oracle for the BioLab JavaScript port
(`cli/tests/test_alignment_oracle.py`), so it should not be changed.
