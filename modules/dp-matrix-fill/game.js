/**
 * User interface of the matrix filling exercise.
 *
 * The student types the value of every cell; the selected cell is explained
 * (which neighbours and which score apply), entries are saved as they are
 * typed, and "Check" grades the matrix with logic.grade.
 */
(function () {
    'use strict';

    var logic = window.MatrixLogic;
    var alignment = window.AlignmentLogic;

    var STRINGS = {
        en: {
            title: 'Fill the alignment matrix',
            lead: 'Compute every cell of the dynamic programming matrix, then check your answers.',
            nwName: 'Needleman–Wunsch (global alignment)',
            swName: 'Smith–Waterman (local alignment)',
            nwRule: 'The first row and column hold multiples of the gap penalty. Every other cell takes the largest of three moves:',
            swRule: 'The first row and column hold zeros. Every other cell takes the largest of three moves, but never less than zero:',
            nwFormula: 'F(i,j) = max( F(i−1,j−1) + s(a,b),  F(i−1,j) + gap,  F(i,j−1) + gap )',
            swFormula: 'H(i,j) = max( 0,  H(i−1,j−1) + s(a,b),  H(i−1,j) + gap,  H(i,j−1) + gap )',
            sequences: 'Sequences',
            scoring: 'Match / mismatch / gap',
            check: 'Check matrix',
            newTask: 'New task',
            showSolution: 'Show the correct matrix',
            filled: 'Filled {0} / {1}',
            hintStart: 'Select a cell to see how its value is computed.',
            hintInner: 'Cell ({0},{1}): {2} vs {3} is a {4} ({5}). Take the largest of ↖ diagonal {5}, ↑ above {6} and ← left {6}{7}.',
            hintZero: ' and 0',
            hintRow: 'Cell ({0},{1}) in the first row: the value to its left {2}.',
            hintCol: 'Cell ({0},{1}) in the first column: the value above it {2}.',
            hintBorderSw: 'Cell ({0},{1}) is on the border: in local alignment it is 0.',
            match: 'match',
            mismatch: 'mismatch',
            missing: '{0} cell(s) are still empty. Press "Check matrix" again to submit anyway.',
            result: 'Correct cells: {0} / {1}. Score: {2} / {3}.',
            allCorrect: 'Excellent, the whole matrix is correct! Score: {2} / {3}.',
            expected: 'expected {0}',
            optimal: 'Optimal score {0}; one optimal alignment:',
            fixedTask: 'Given by the teacher'
        },
        lt: {
            title: 'Užpildykite sulyginimo matricą',
            lead: 'Apskaičiuokite kiekvieną dinaminio programavimo matricos langelį ir patikrinkite atsakymus.',
            nwName: 'Needlemano–Wunscho algoritmas (globalusis sulyginimas)',
            swName: 'Smitho–Watermano algoritmas (lokalusis sulyginimas)',
            nwRule: 'Pirmoje eilutėje ir stulpelyje yra tarpo baudos kartotiniai. Kiekvienas kitas langelis gauna didžiausią iš trijų ėjimų reikšmę:',
            swRule: 'Pirmoje eilutėje ir stulpelyje yra nuliai. Kiekvienas kitas langelis gauna didžiausią iš trijų ėjimų reikšmę, bet ne mažesnę už nulį:',
            nwFormula: 'F(i,j) = max( F(i−1,j−1) + s(a,b),  F(i−1,j) + tarpas,  F(i,j−1) + tarpas )',
            swFormula: 'H(i,j) = max( 0,  H(i−1,j−1) + s(a,b),  H(i−1,j) + tarpas,  H(i,j−1) + tarpas )',
            sequences: 'Sekos',
            scoring: 'Sutapimas / nesutapimas / tarpas',
            check: 'Tikrinti matricą',
            newTask: 'Nauja užduotis',
            showSolution: 'Rodyti teisingą matricą',
            filled: 'Užpildyta: {0} / {1}',
            hintStart: 'Pasirinkite langelį ir pamatysite, kaip apskaičiuojama jo reikšmė.',
            hintInner: 'Langelis ({0},{1}): {2} ir {3} – {4} ({5}). Imkite didžiausią iš reikšmių: ↖ įstrižai {5}, ↑ iš viršaus {6} ir ← iš kairės {6}{7}.',
            hintZero: ' bei 0',
            hintRow: 'Langelis ({0},{1}) pirmoje eilutėje: reikšmė kairėje {2}.',
            hintCol: 'Langelis ({0},{1}) pirmame stulpelyje: reikšmė viršuje {2}.',
            hintBorderSw: 'Langelis ({0},{1}) yra krašte: lokaliajame sulyginime jo reikšmė lygi 0.',
            match: 'sutapimas',
            mismatch: 'nesutapimas',
            missing: 'Neužpildytų langelių: {0}. Paspauskite „Tikrinti matricą“ dar kartą, jei vis tiek norite pateikti.',
            result: 'Teisingų langelių: {0} / {1}. Įvertis: {2} / {3}.',
            allCorrect: 'Puiku, visa matrica teisinga! Įvertis: {2} / {3}.',
            expected: 'turėjo būti {0}',
            optimal: 'Optimalus įvertis {0}; vienas optimalių sulyginimų:',
            fixedTask: 'Nurodė dėstytojas'
        }
    };

    function format(text, args) {
        return text.replace(/\{(\d+)\}/g, function (all, index) {
            return args[index] === undefined ? all : String(args[index]);
        });
    }

    function signed(n) {
        return n < 0 ? '− ' + Math.abs(n) : '+ ' + n;
    }

    function $(id) {
        return document.getElementById(id);
    }

    BioLab.onInit(function (ctx) {
        var lang = String(ctx.lang || 'en').toLowerCase().indexOf('lt') === 0 ? 'lt' : 'en';
        var config = ctx.config || {};
        var maxScore = ctx.grading ? ctx.grading.maxScore : 10;
        var fixed = !!(config.seq1 && config.seq2);
        var prefill = config.prefillBorders !== false;
        var mode = config.grading === 'strict' ? 'strict' : 'carryForward';
        var state = ctx.state || {};
        var restored = false, seed, signature, task, cells, entries, checked, warned = false, saveTimer = null;

        function t(key) {
            return STRINGS[lang][key] || STRINGS.en[key] || key;
        }

        document.documentElement.lang = lang;
        document.title = t('title');
        Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (el) {
            el.textContent = t(el.getAttribute('data-i18n'));
        });
        var sw = config.algorithm === 'sw';
        $('algo-name').textContent = t(sw ? 'swName' : 'nwName');
        $('algo-rule').textContent = t(sw ? 'swRule' : 'nwRule');
        $('formula').textContent = t(sw ? 'swFormula' : 'nwFormula');
        $('new').hidden = fixed || config.allowNewTask === false;

        function key(i, j) {
            return i + ',' + j;
        }

        function input(i, j) {
            return $('c-' + i + '-' + j);
        }

        function save() {
            clearTimeout(saveTimer);
            saveTimer = setTimeout(function () {
                BioLab.saveState({ seed: seed, task: signature, entries: entries, checked: checked });
            }, 600);
        }

        function filledCount() {
            return cells.filter(function (c) {
                return logic.parseEntry(entries[key(c[0], c[1])]) !== null;
            }).length;
        }

        function updateProgress() {
            $('progress').textContent = format(t('filled'), [filledCount(), cells.length]);
        }

        function hint(i, j) {
            if (config.showHints === false) {
                return '';
            }
            if (i === 0 || j === 0) {
                if (task.algorithm === 'sw') {
                    return format(t('hintBorderSw'), [i, j]);
                }
                return format(t(i === 0 ? 'hintRow' : 'hintCol'), [i, j, signed(task.gap)]);
            }
            var same = task.seq1[i - 1] === task.seq2[j - 1];
            return format(t('hintInner'), [i, j, task.seq1[i - 1], task.seq2[j - 1], t(same ? 'match' : 'mismatch'),
                signed(same ? task.match : task.mismatch), signed(task.gap), task.algorithm === 'sw' ? t('hintZero') : '']);
        }

        function highlight(i, j, on) {
            [[i - 1, j - 1], [i - 1, j], [i, j - 1]].forEach(function (p) {
                var td = $('td-' + p[0] + '-' + p[1]);
                if (td) {
                    td.classList.toggle('neighbour', on);
                }
            });
        }

        function header(text, cls) {
            var th = document.createElement('th');
            th.textContent = text;
            if (cls) {
                th.className = cls;
            }
            return th;
        }

        function renderMatrix(reference) {
            var table = $('matrix');
            table.textContent = '';
            table.classList.remove('show-solution');
            var top = document.createElement('tr');
            top.appendChild(header(''));
            top.appendChild(header('–'));
            task.seq2.split('').forEach(function (b) {
                top.appendChild(header(b, 'base-' + b.toLowerCase()));
            });
            table.appendChild(top);
            var toFill = {};
            cells.forEach(function (c) {
                toFill[key(c[0], c[1])] = true;
            });
            for (var i = 0; i < reference.length; i++) {
                var row = document.createElement('tr');
                row.appendChild(i === 0 ? header('–') : header(task.seq1[i - 1], 'base-' + task.seq1[i - 1].toLowerCase()));
                for (var j = 0; j < reference[0].length; j++) {
                    var td = document.createElement('td');
                    td.id = 'td-' + i + '-' + j;
                    if (toFill[key(i, j)]) {
                        td.className = 'fill';
                        var field = document.createElement('input');
                        field.id = 'c-' + i + '-' + j;
                        field.inputMode = 'numeric';
                        field.autocomplete = 'off';
                        field.setAttribute('aria-label', '(' + i + ',' + j + ')');
                        field.value = entries[key(i, j)] || '';
                        bindField(field, i, j);
                        var solution = document.createElement('span');
                        solution.className = 'solution';
                        solution.textContent = reference[i][j];
                        var note = document.createElement('span');
                        note.className = 'note';
                        td.appendChild(field);
                        td.appendChild(solution);
                        td.appendChild(note);
                    } else {
                        td.className = 'given';
                        td.textContent = reference[i][j];
                    }
                    row.appendChild(td);
                }
                table.appendChild(row);
            }
        }

        function bindField(field, i, j) {
            field.addEventListener('input', function () {
                entries[key(i, j)] = field.value;
                warned = false;
                updateProgress();
                save();
            });
            field.addEventListener('focus', function () {
                $('hint').textContent = hint(i, j);
                highlight(i, j, true);
            });
            field.addEventListener('blur', function () {
                highlight(i, j, false);
            });
            field.addEventListener('keydown', function (event) {
                var moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], Enter: [0, 1] };
                if (event.key === 'ArrowLeft' && field.selectionStart === 0) {
                    moves.ArrowLeft = [0, -1];
                }
                if (event.key === 'ArrowRight' && field.selectionEnd === field.value.length) {
                    moves.ArrowRight = [0, 1];
                }
                var move = moves[event.key];
                if (!move) {
                    return;
                }
                event.preventDefault();
                var index = cells.findIndex(function (c) { return c[0] === i && c[1] === j; });
                var target = null;
                if (event.key === 'Enter') {
                    target = cells[index + 1];
                } else {
                    target = [i + move[0], j + move[1]];
                }
                if (target && input(target[0], target[1])) {
                    input(target[0], target[1]).focus();
                }
            });
        }

        function showResult(result) {
            result.cells.forEach(function (c) {
                var td = $('td-' + c.i + '-' + c.j);
                td.classList.toggle('ok', c.correct);
                td.classList.toggle('bad', !c.correct);
                td.querySelector('input').disabled = true;
                td.querySelector('.note').textContent = c.correct ? '' : format(t('expected'), [c.expected]);
            });
            var feedback = $('feedback');
            var all = result.correct === result.total;
            feedback.className = 'bl-feedback ' + (all ? 'bl-ok' : 'bl-bad');
            feedback.textContent = format(t(all ? 'allCorrect' : 'result'), [result.correct, result.total, result.score, maxScore]);
            var ref = logic.align(task);
            var box = $('alignment');
            box.textContent = format(t('optimal'), [ref.optimalScore]) + '\n\n' + (ref.aligned1
                ? ref.aligned1 + '\n' + alignment.comparisonLine(ref.aligned1, ref.aligned2) + '\n' + ref.aligned2
                : '—');
            box.hidden = false;
            $('solution-toggle').hidden = false;
            $('check').disabled = true;
            $('new').disabled = false;
            $('hint').textContent = '';
        }

        function start(newSeed, saved) {
            seed = newSeed;
            var pair = fixed ? [config.seq1.toUpperCase(), config.seq2.toUpperCase()]
                : logic.randomPair(config.length || 4, logic.createRandom(seed));
            task = {
                algorithm: sw ? 'sw' : 'nw',
                seq1: pair[0],
                seq2: pair[1],
                match: config.match !== undefined ? config.match : 1,
                mismatch: config.mismatch !== undefined ? config.mismatch : -1,
                gap: config.gap !== undefined ? config.gap : -2
            };
            signature = JSON.stringify([task, prefill, mode]);
            if (saved && saved.task !== signature) {
                saved = null;   // the teacher changed the task since this state was saved
            }
            var reference = logic.align(task).scoreMatrix;
            cells = logic.cellsToFill(reference.length, reference[0].length, prefill);
            entries = saved && saved.entries && typeof saved.entries === 'object' ? saved.entries : {};
            checked = !!(saved && saved.checked);
            warned = false;
            restored = !!saved;
            $('sequences').textContent = task.seq1 + ' / ' + task.seq2;
            $('scoring').textContent = task.match + ' / ' + task.mismatch + ' / ' + task.gap;
            $('feedback').textContent = '';
            $('feedback').className = 'bl-feedback';
            $('alignment').hidden = true;
            $('solution-toggle').hidden = true;
            $('solution').checked = false;
            $('check').disabled = false;
            $('new').disabled = true;
            $('hint').textContent = config.showHints === false ? '' : t('hintStart');
            renderMatrix(reference);
            updateProgress();
            if (checked) {
                showResult(logic.grade(task, entries, mode, prefill, maxScore));
            }
        }

        $('check').addEventListener('click', function () {
            var missing = cells.length - filledCount();
            if (missing > 0 && !warned) {
                warned = true;
                $('feedback').className = 'bl-feedback bl-bad';
                $('feedback').textContent = format(t('missing'), [missing]);
                return;
            }
            checked = true;
            var result = logic.grade(task, entries, mode, prefill, maxScore);
            showResult(result);
            clearTimeout(saveTimer);
            BioLab.saveState({ seed: seed, task: signature, entries: entries, checked: true });
            BioLab.submitScore({
                score: result.score,
                maxScore: maxScore,
                completed: true,
                details: { correct: result.correct, total: result.total, seq1: task.seq1, seq2: task.seq2, grading: mode }
            });
        });

        $('new').addEventListener('click', function () {
            start(Math.floor(Math.random() * 1e9), null);
            BioLab.saveState({ seed: seed, task: signature, entries: {}, checked: false });
        });

        $('solution').addEventListener('change', function () {
            $('matrix').classList.toggle('show-solution', this.checked);
        });

        start(typeof state.seed === 'number' ? state.seed : Math.floor(Math.random() * 1e9), state);
        if (!restored) {
            BioLab.saveState({ seed: seed, task: signature, entries: {}, checked: false });
        }
    });
})();
