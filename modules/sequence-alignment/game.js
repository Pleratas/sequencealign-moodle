/**
 * User interface of the sequence alignment module.
 *
 * The teacher's configuration (BioLab.onInit) sets the sequences, algorithm and
 * scores and decides what students may change. The module computes the
 * alignment in the browser (logic.js), draws the dynamic programming matrix and
 * animates the traceback from the end cell back to its start. Watching the
 * whole traceback once marks the activity as completed.
 */
(function () {
    'use strict';

    var logic = window.AlignmentLogic;

    var STRINGS = {
        en: {
            title: 'Pairwise sequence alignment',
            lead: 'Change the sequences or scores, run the alignment and follow the traceback through the matrix.',
            input: 'Input data',
            seq1: 'Sequence 1 (rows)',
            seq2: 'Sequence 2 (columns)',
            algorithm: 'Algorithm',
            nwShort: 'Needleman–Wunsch (global)',
            swShort: 'Smith–Waterman (local)',
            match: 'Match',
            mismatch: 'Mismatch',
            gap: 'Gap',
            align: 'Align',
            restore: 'Teacher\'s example',
            nwName: 'Needleman–Wunsch algorithm',
            nwText: 'Global alignment: both sequences are aligned along their whole length. The first row and ' +
                'column hold gap penalties, every other cell takes the best of three moves, and the traceback ' +
                'runs from the bottom-right cell to the top-left corner.',
            swName: 'Smith–Waterman algorithm',
            swText: 'Local alignment: the algorithm looks for the most similar region of the two sequences. ' +
                'A cell never drops below zero, and the traceback starts at the highest score and stops at ' +
                'the first zero.',
            pathHint: 'Green cells form the traceback path used to reconstruct the alignment.',
            optimalScore: 'Optimal score',
            identity: 'Identity',
            scoring: 'Match / mismatch / gap',
            alignment: 'Alignment',
            matrix: 'Score matrix',
            legendDiag: '↖ match or mismatch',
            legendUp: '↑ gap in sequence 2',
            legendLeft: '← gap in sequence 1',
            legendPath: 'Green cells: traceback path',
            prev: 'Previous step',
            next: 'Next step',
            play: 'Play',
            pause: 'Pause',
            reset: 'Reset',
            allArrows: 'Show all arrows',
            counter: 'Traceback step {0} / {1}',
            path: 'Traceback path',
            stepStart: 'Press "Next step" to start the traceback at cell ({0},{1}).',
            stepDiag: 'Cell ({0},{1}) = {2}: {3} and {4} {5}, so {6} {7} {8} = {2} comes from the diagonal.',
            stepUp: 'Cell ({0},{1}) = {2}: {3} is aligned with a gap; {4} + ({5}) = {2} comes from above.',
            stepLeft: 'Cell ({0},{1}) = {2}: {3} is aligned with a gap; {4} + ({5}) = {2} comes from the left.',
            stepEndNw: 'Cell (0,0) is the origin: the global alignment is complete.',
            stepEndSw: 'Cell ({0},{1}) holds 0: the local alignment starts here and the traceback stops.',
            matchWord: 'match',
            mismatchWord: 'do not match',
            errEmpty: 'Both sequences are required.',
            errBases: 'Only the bases A, C, G, T and U are allowed.',
            errLength: 'A sequence may have at most {0} bases.',
            errScore: 'Scores must be whole numbers from -10 to 10, and the gap penalty may not be positive.'
        },
        lt: {
            title: 'Porinis sekų sulyginimas',
            lead: 'Pakeiskite sekas arba balus, paleiskite sulyginimą ir sekite atgalinį kelią matricoje.',
            input: 'Pradiniai duomenys',
            seq1: '1 seka (eilutės)',
            seq2: '2 seka (stulpeliai)',
            algorithm: 'Algoritmas',
            nwShort: 'Needleman–Wunsch (globalus)',
            swShort: 'Smith–Waterman (lokalus)',
            match: 'Sutapimas',
            mismatch: 'Nesutapimas',
            gap: 'Tarpas',
            align: 'Sulyginti',
            restore: 'Dėstytojo pavyzdys',
            nwName: 'Needlemano–Wunscho algoritmas',
            nwText: 'Globalusis sulyginimas: abi sekos sulyginamos per visą ilgį. Pirmoje eilutėje ir ' +
                'stulpelyje įrašomos tarpų baudos, kiekvienas kitas langelis gauna geriausią iš trijų ėjimų, ' +
                'o atgalinis kelias eina nuo apatinio dešiniojo langelio iki viršutinio kairiojo kampo.',
            swName: 'Smitho–Watermano algoritmas',
            swText: 'Lokalusis sulyginimas: ieškoma panašiausios abiejų sekų srities. Langelio reikšmė ' +
                'niekada nebūna mažesnė už nulį, o atgalinis kelias prasideda didžiausioje reikšmėje ir ' +
                'baigiasi pirmajame nulyje.',
            pathHint: 'Žali langeliai sudaro atgalinį kelią, pagal kurį atkuriamas sulyginimas.',
            optimalScore: 'Optimalus įvertis',
            identity: 'Tapatumas',
            scoring: 'Sutapimas / nesutapimas / tarpas',
            alignment: 'Sulyginimas',
            matrix: 'Įverčių matrica',
            legendDiag: '↖ sutapimas arba nesutapimas',
            legendUp: '↑ tarpas 2 sekoje',
            legendLeft: '← tarpas 1 sekoje',
            legendPath: 'Žali langeliai: atgalinis kelias',
            prev: 'Ankstesnis žingsnis',
            next: 'Kitas žingsnis',
            play: 'Rodyti',
            pause: 'Pristabdyti',
            reset: 'Iš naujo',
            allArrows: 'Rodyti visas rodykles',
            counter: 'Atgalinio kelio žingsnis {0} / {1}',
            path: 'Atgalinis kelias',
            stepStart: 'Spauskite „Kitas žingsnis“, kad pradėtumėte atgalinį kelią langelyje ({0},{1}).',
            stepDiag: 'Langelis ({0},{1}) = {2}: {3} ir {4} {5}, todėl reikšmė {6} {7} {8} = {2} gaunama įstrižai.',
            stepUp: 'Langelis ({0},{1}) = {2}: bazė {3} sulyginama su tarpu, o reikšmė {4} + ({5}) = {2} gaunama iš viršaus.',
            stepLeft: 'Langelis ({0},{1}) = {2}: bazė {3} sulyginama su tarpu, o reikšmė {4} + ({5}) = {2} gaunama iš kairės.',
            stepEndNw: 'Langelis (0,0) yra pradžia: globalusis sulyginimas baigtas.',
            stepEndSw: 'Langelyje ({0},{1}) yra 0: čia prasideda lokalusis sulyginimas ir atgalinis kelias baigiasi.',
            matchWord: 'sutampa',
            mismatchWord: 'nesutampa',
            errEmpty: 'Reikia įvesti abi sekas.',
            errBases: 'Leidžiamos tik bazės A, C, G, T ir U.',
            errLength: 'Sekos ilgis negali viršyti {0}.',
            errScore: 'Balai turi būti sveikieji skaičiai nuo -10 iki 10, o tarpo bauda negali būti teigiama.'
        }
    };

    var ARROWS = { D: '↖', U: '↑', L: '←', S: '', O: '' };

    function format(text, args) {
        return text.replace(/\{(\d+)\}/g, function (all, index) {
            return args[index] === undefined ? all : String(args[index]);
        });
    }

    function $(id) {
        return document.getElementById(id);
    }

    BioLab.onInit(function (ctx) {
        var lang = String(ctx.lang || 'en').toLowerCase().indexOf('lt') === 0 ? 'lt' : 'en';
        var strings = STRINGS[lang];
        var config = ctx.config || {};
        var teacher = {
            seq1: config.seq1 || 'GATTACA',
            seq2: config.seq2 || 'GCATGCU',
            algorithm: config.algorithm === 'sw' ? 'sw' : 'nw',
            match: config.match !== undefined ? config.match : 1,
            mismatch: config.mismatch !== undefined ? config.mismatch : -1,
            gap: config.gap !== undefined ? config.gap : -1
        };
        var editable = config.editable !== false;
        var allowAlgorithm = config.allowAlgorithmChoice !== false;
        var maxLength = config.maxLength || 20;
        var completed = false;
        var current = null;   // result of logic.align
        var order = [];       // path cells in traceback order (end -> start)
        var step = -1;
        var timer = null;

        function t(key) {
            return strings[key] || STRINGS.en[key] || key;
        }

        document.documentElement.lang = lang;
        document.title = t('title');
        Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (el) {
            el.textContent = t(el.getAttribute('data-i18n'));
        });

        ['seq1', 'seq2', 'match', 'mismatch', 'gap'].forEach(function (id) {
            $(id).disabled = !editable;
        });
        $('seq1').maxLength = $('seq2').maxLength = Math.max(maxLength, teacher.seq1.length, teacher.seq2.length);
        $('algorithm').disabled = !allowAlgorithm;
        $('run').hidden = !(editable || allowAlgorithm);
        $('restore').hidden = !(editable || allowAlgorithm);

        function fill(values) {
            $('seq1').value = values.seq1;
            $('seq2').value = values.seq2;
            $('algorithm').value = values.algorithm;
            $('match').value = values.match;
            $('mismatch').value = values.mismatch;
            $('gap').value = values.gap;
        }

        /** Reads the form; teacher values are used for everything students may not change. */
        function readForm() {
            var values = {
                seq1: editable ? $('seq1').value.trim().toUpperCase() : teacher.seq1,
                seq2: editable ? $('seq2').value.trim().toUpperCase() : teacher.seq2,
                algorithm: allowAlgorithm ? $('algorithm').value : teacher.algorithm,
                match: editable ? Number($('match').value) : teacher.match,
                mismatch: editable ? Number($('mismatch').value) : teacher.mismatch,
                gap: editable ? Number($('gap').value) : teacher.gap
            };
            if (!values.seq1 || !values.seq2) {
                throw new Error(t('errEmpty'));
            }
            if (!/^[ACGTU]+$/.test(values.seq1 + values.seq2)) {
                throw new Error(t('errBases'));
            }
            if (editable && (values.seq1 !== teacher.seq1.toUpperCase() || values.seq2 !== teacher.seq2.toUpperCase()) &&
                    (values.seq1.length > maxLength || values.seq2.length > maxLength)) {
                throw new Error(format(t('errLength'), [maxLength]));
            }
            var scores = [values.match, values.mismatch, values.gap];
            if (scores.some(function (v) { return !Number.isInteger(v) || v < -10 || v > 10; }) || values.gap > 0) {
                throw new Error(t('errScore'));
            }
            return values;
        }

        function renderSummary(result) {
            var a1 = result.aligned1, a2 = result.aligned2, same = 0;
            for (var k = 0; k < a1.length; k++) {
                if (a1[k] === a2[k] && a1[k] !== '-') {
                    same++;
                }
            }
            var nw = result.algorithm === 'needleman_wunsch';
            $('algo-name').textContent = t(nw ? 'nwName' : 'swName');
            $('algo-text').textContent = t(nw ? 'nwText' : 'swText');
            $('score').textContent = result.optimalScore;
            $('identity').textContent = a1.length ? same + ' / ' + a1.length : '—';
            $('scoring').textContent = result.scoring.match + ' / ' + result.scoring.mismatch + ' / ' + result.scoring.gap;
            $('alignment').textContent = a1.length
                ? a1 + '\n' + logic.comparisonLine(a1, a2) + '\n' + a2
                : '—';
            $('path').textContent = result.path.map(function (p) {
                return '(' + p[0] + ',' + p[1] + ')';
            }).join(' → ');
        }

        function header(text, cls) {
            var th = document.createElement('th');
            th.textContent = text;
            if (cls) {
                th.className = cls;
            }
            return th;
        }

        function renderMatrix(result) {
            var table = $('matrix');
            table.textContent = '';
            var top = document.createElement('tr');
            top.appendChild(header(''));
            top.appendChild(header('–'));
            result.seq2.split('').forEach(function (base) {
                top.appendChild(header(base, 'base base-' + base.toLowerCase()));
            });
            table.appendChild(top);
            for (var i = 0; i <= result.seq1.length; i++) {
                var row = document.createElement('tr');
                row.appendChild(i === 0 ? header('–') : header(result.seq1[i - 1], 'base base-' + result.seq1[i - 1].toLowerCase()));
                for (var j = 0; j <= result.seq2.length; j++) {
                    var td = document.createElement('td');
                    td.className = 'cell';
                    td.id = 'cell-' + i + '-' + j;
                    var value = document.createElement('div');
                    value.className = 'cell-score';
                    value.textContent = result.scoreMatrix[i][j];
                    var arrow = document.createElement('div');
                    arrow.className = 'cell-arrow';
                    arrow.textContent = ARROWS[result.tracebackMatrix[i][j]] || '';
                    td.appendChild(value);
                    td.appendChild(arrow);
                    row.appendChild(td);
                }
                table.appendChild(row);
            }
        }

        /** Explanation of one traceback step in the student's language. */
        function explain(cell) {
            var r = current, i = cell[0], j = cell[1];
            var value = r.scoreMatrix[i][j];
            var direction = r.tracebackMatrix[i][j];
            if (direction === logic.DIAG) {
                var same = r.seq1[i - 1] === r.seq2[j - 1];
                var add = same ? r.scoring.match : r.scoring.mismatch;
                return format(t('stepDiag'), [i, j, value, r.seq1[i - 1], r.seq2[j - 1],
                    t(same ? 'matchWord' : 'mismatchWord'), r.scoreMatrix[i - 1][j - 1], add < 0 ? '−' : '+', Math.abs(add)]);
            }
            if (direction === logic.UP) {
                return format(t('stepUp'), [i, j, value, r.seq1[i - 1], r.scoreMatrix[i - 1][j], r.scoring.gap]);
            }
            if (direction === logic.LEFT) {
                return format(t('stepLeft'), [i, j, value, r.seq2[j - 1], r.scoreMatrix[i][j - 1], r.scoring.gap]);
            }
            return r.algorithm === 'needleman_wunsch' ? t('stepEndNw') : format(t('stepEndSw'), [i, j]);
        }

        function updateSteps() {
            order.forEach(function (cell, index) {
                var td = $('cell-' + cell[0] + '-' + cell[1]);
                td.classList.toggle('on-path', index <= step);
                td.classList.toggle('current', index === step);
            });
            $('counter').textContent = format(t('counter'), [step + 1, order.length]);
            $('prev').disabled = step < 0;
            $('next').disabled = step >= order.length - 1;
            var first = order[0];
            $('step-text').textContent = step < 0 ? format(t('stepStart'), first) : explain(order[step]);
            if (step === order.length - 1 && !completed) {
                completed = true;
                BioLab.submitScore({ score: 1, maxScore: 1, completed: true,
                    details: { algorithm: current.algorithm, steps: order.length } });
            }
        }

        function stop() {
            if (timer) {
                clearInterval(timer);
                timer = null;
            }
            $('play').textContent = t('play');
        }

        function run(values, save) {
            stop();
            var result = logic.align(values.algorithm, values.seq1, values.seq2, values.match, values.mismatch, values.gap);
            current = result;
            order = result.path.slice().reverse();
            step = -1;
            renderSummary(result);
            renderMatrix(result);
            updateSteps();
            if (save && (editable || allowAlgorithm)) {
                BioLab.saveState({ values: values });
            }
        }

        // The sandbox does not allow form submission, so the button and Enter key run the alignment directly.
        function align() {
            $('error').textContent = '';
            try {
                run(readForm(), true);
            } catch (e) {
                $('error').textContent = e.message;
            }
        }

        $('run').addEventListener('click', align);
        $('input').addEventListener('keydown', function (event) {
            if (event.key === 'Enter' && event.target.tagName === 'INPUT') {
                event.preventDefault();
                align();
            }
        });

        $('restore').addEventListener('click', function () {
            $('error').textContent = '';
            fill(teacher);
            run(teacher, true);
        });

        $('next').addEventListener('click', function () {
            stop();
            if (step < order.length - 1) {
                step++;
                updateSteps();
            }
        });

        $('prev').addEventListener('click', function () {
            stop();
            if (step > -1) {
                step--;
                updateSteps();
            }
        });

        $('reset').addEventListener('click', function () {
            stop();
            step = -1;
            updateSteps();
        });

        $('play').addEventListener('click', function () {
            if (timer) {
                stop();
                return;
            }
            if (step >= order.length - 1) {
                step = -1;
            }
            $('play').textContent = t('pause');
            timer = setInterval(function () {
                if (step < order.length - 1) {
                    step++;
                    updateSteps();
                } else {
                    stop();
                }
            }, 700);
        });

        $('all-arrows').addEventListener('change', function () {
            $('matrix').classList.toggle('all-arrows', this.checked);
        });

        // Restore the student's last input when it is still allowed by the configuration.
        var start = teacher;
        var saved = ctx.state && ctx.state.values;
        if (saved && (editable || allowAlgorithm)) {
            fill(saved);
            try {
                start = readForm();
            } catch (e) {
                start = teacher;
            }
        }
        fill(start);
        try {
            run(start, false);
        } catch (e) {
            $('error').textContent = e.message;
        }
    });
})();
