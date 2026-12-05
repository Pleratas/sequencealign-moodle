/**
 * User interface of the codon translation module.
 *
 * The task is either the teacher's sequence or a random reading frame built
 * from a seed kept in the saved state, so a reload shows the same task with the
 * student's answers. Each codon is answered with a drop-down list, and the
 * score is the share of correctly translated codons.
 */
(function () {
    'use strict';

    var logic = window.CodonLogic;

    var STRINGS = {
        en: {
            title: 'Codon translation',
            lead: 'Translate the reading frame into a protein, one codon at a time.',
            howTitle: 'How translation works',
            how1: 'The ribosome reads mRNA from the 5′ end in groups of three bases called codons. ' +
                'Each codon stands for one amino acid; AUG (methionine) usually starts the protein.',
            how2: 'A stop codon (UAA, UAG or UGA) adds no amino acid and ends translation. ' +
                'On the DNA coding strand the same codons are written with T instead of U.',
            seqMrna: 'mRNA',
            seqDna: 'DNA coding strand',
            check: 'Check answers',
            newTask: 'New task',
            answered: 'Answered {0} / {1}',
            choose: '—',
            stop: 'Stop',
            missing: '{0} codon(s) are still empty. Press "Check answers" again to submit anyway.',
            result: 'Correct codons: {0} / {1}. Score: {2} / {3}.',
            allCorrect: 'Excellent, every codon is correct! Score: {2} / {3}.',
            correctWas: 'Correct: {0}',
            protein: 'Protein',
            tableTitle: 'Standard genetic code',
            tableHint: 'Rows: first base; columns: second base; inside each cell: third base.',
            firstBase: '1st',
            secondBase: '2nd base',
            noCodons: 'The configured sequence has no complete codon.'
        },
        lt: {
            title: 'Kodonų transliacija',
            lead: 'Išverskite skaitymo rėmelį į baltymą – po vieną kodoną.',
            howTitle: 'Kaip vyksta transliacija',
            how1: 'Ribosoma skaito iRNR nuo 5′ galo po tris bazes – kodonus. Kiekvienas kodonas koduoja ' +
                'vieną aminorūgštį; baltymas dažniausiai prasideda kodonu AUG (metioninu).',
            how2: 'Stop kodonas (UAA, UAG arba UGA) aminorūgšties neprideda ir užbaigia transliaciją. ' +
                'Koduojančioje DNR grandinėje tie patys kodonai užrašomi su T vietoje U.',
            seqMrna: 'iRNR',
            seqDna: 'Koduojanti DNR grandinė',
            check: 'Tikrinti atsakymus',
            newTask: 'Nauja užduotis',
            answered: 'Atsakyta: {0} / {1}',
            choose: '—',
            stop: 'Stop',
            missing: 'Neatsakytų kodonų: {0}. Paspauskite „Tikrinti atsakymus“ dar kartą, jei vis tiek norite pateikti.',
            result: 'Teisingų kodonų: {0} / {1}. Įvertis: {2} / {3}.',
            allCorrect: 'Puiku, visi kodonai teisingi! Įvertis: {2} / {3}.',
            correctWas: 'Teisingai: {0}',
            protein: 'Baltymas',
            tableTitle: 'Standartinis genetinis kodas',
            tableHint: 'Eilutės – pirmoji bazė, stulpeliai – antroji bazė, langelio viduje – trečioji bazė.',
            firstBase: '1-oji',
            secondBase: '2-oji bazė',
            noCodons: 'Nustatytoje sekoje nėra nė vieno pilno kodono.'
        }
    };

    function format(text, args) {
        return text.replace(/\{(\d+)\}/g, function (all, index) {
            return args[index] === undefined ? all : String(args[index]);
        });
    }

    function $(id) {
        return document.getElementById(id);
    }

    function baseSpans(text) {
        var fragment = document.createDocumentFragment();
        text.split('').forEach(function (base) {
            var span = document.createElement('span');
            span.className = 'base-' + base.toLowerCase();
            span.textContent = base;
            fragment.appendChild(span);
        });
        return fragment;
    }

    BioLab.onInit(function (ctx) {
        var lang = String(ctx.lang || 'en').toLowerCase().indexOf('lt') === 0 ? 'lt' : 'en';
        var config = ctx.config || {};
        var maxScore = ctx.grading ? ctx.grading.maxScore : 10;
        var fixed = typeof config.sequence === 'string' && config.sequence.trim() !== '';
        var dna = config.display === 'dna';
        var notation = config.notation === 'one' ? 'one' : 'three';
        var state = ctx.state || {};
        var restored = false, seed, signature, entries, answers, checked, warned = false, saveTimer = null;

        function t(key) {
            return STRINGS[lang][key] || STRINGS.en[key] || key;
        }

        function show(codon) {
            return dna ? logic.toDna(codon) : codon;
        }

        function label(aa) {
            var info = logic.INFO[aa];
            if (aa === logic.STOP) {
                return notation === 'one' ? t('stop') + ' (*)' : t('stop');
            }
            return notation === 'one' ? info.one : info.three;
        }

        document.documentElement.lang = lang;
        document.title = t('title');
        Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (el) {
            el.textContent = t(el.getAttribute('data-i18n'));
        });
        $('seq-title').textContent = t(dna ? 'seqDna' : 'seqMrna');
        $('table-card').hidden = config.showTable === false;
        $('new').hidden = fixed || config.allowNewTask === false;

        function save() {
            clearTimeout(saveTimer);
            saveTimer = setTimeout(function () {
                BioLab.saveState({ seed: seed, task: signature, answers: answers, checked: checked });
            }, 600);
        }

        function updateProgress() {
            var done = answers.filter(function (a) { return a; }).length;
            $('progress').textContent = format(t('answered'), [done, entries.length]);
        }

        function renderTask() {
            var strand = $('sequence');
            strand.textContent = '5′–';
            entries.forEach(function (entry, i) {
                var span = document.createElement('span');
                span.className = 'codon';
                span.appendChild(baseSpans(show(entry.codon)));
                strand.appendChild(span);
                if (i < entries.length - 1) {
                    strand.appendChild(document.createTextNode(' '));
                }
            });
            strand.appendChild(document.createTextNode('–3′'));

            var box = $('codons');
            box.textContent = '';
            entries.forEach(function (entry, i) {
                var card = document.createElement('div');
                card.className = 'codon-card';
                card.id = 'card-' + i;
                var head = document.createElement('div');
                head.className = 'codon-head';
                head.appendChild(baseSpans(show(entry.codon)));
                var select = document.createElement('select');
                select.id = 'answer-' + i;
                select.setAttribute('aria-label', (i + 1) + ': ' + show(entry.codon));
                var empty = document.createElement('option');
                empty.value = '';
                empty.textContent = t('choose');
                select.appendChild(empty);
                logic.AMINO_ACIDS.forEach(function (aa) {
                    var option = document.createElement('option');
                    option.value = aa;
                    option.textContent = label(aa);
                    select.appendChild(option);
                });
                select.value = answers[i] || '';
                select.addEventListener('change', function () {
                    answers[i] = select.value;
                    warned = false;
                    updateProgress();
                    save();
                });
                var note = document.createElement('div');
                note.className = 'codon-note';
                card.appendChild(head);
                card.appendChild(select);
                card.appendChild(note);
                box.appendChild(card);
            });
            updateProgress();
        }

        function showResult(report) {
            var expected = entries.map(function (e) { return e.aa; });
            entries.forEach(function (entry, i) {
                var ok = answers[i] === entry.aa;
                var card = $('card-' + i);
                card.classList.toggle('ok', ok);
                card.classList.toggle('bad', !ok);
                $('answer-' + i).disabled = true;
                card.querySelector('.codon-note').textContent = ok ? '✓' : format(t('correctWas'), [label(entry.aa)]);
            });
            var feedback = $('feedback');
            feedback.className = 'bl-feedback ' + (report.correct === report.total ? 'bl-ok' : 'bl-bad');
            feedback.textContent = format(t(report.correct === report.total ? 'allCorrect' : 'result'),
                [report.correct, report.total, report.score, maxScore]);
            $('protein').textContent = expected.map(function (aa) {
                return aa === logic.STOP ? '*' : (notation === 'one' ? aa : logic.INFO[aa].three);
            }).join(notation === 'one' ? '' : '-');
            $('protein-box').hidden = false;
            $('check').disabled = true;
            $('new').disabled = false;
        }

        function start(newSeed, saved) {
            seed = newSeed;
            entries = fixed ? logic.translate(config.sequence) :
                logic.translate(logic.randomOrf(config.codons || 8, logic.createRandom(seed)));
            signature = entries.map(function (e) { return e.codon; }).join(' ');
            if (saved && saved.task !== signature) {
                saved = null;   // the teacher changed the task since this state was saved
            }
            answers = saved && Array.isArray(saved.answers) ? saved.answers.slice(0, entries.length) : [];
            checked = !!(saved && saved.checked);
            warned = false;
            restored = !!saved;
            $('feedback').textContent = '';
            $('feedback').className = 'bl-feedback';
            $('protein-box').hidden = true;
            $('check').disabled = false;
            $('new').disabled = true;
            renderTask();
            if (checked) {
                showResult(logic.score(entries.map(function (e) { return e.aa; }), answers, maxScore));
            }
        }

        function renderTable() {
            var tableEl = $('table');
            var head = document.createElement('tr');
            var corner = document.createElement('th');
            corner.textContent = t('firstBase') + ' \\ ' + t('secondBase');
            head.appendChild(corner);
            logic.BASES.forEach(function (base) {
                var th = document.createElement('th');
                th.className = 'base-' + base.toLowerCase();
                th.textContent = show(base);
                head.appendChild(th);
            });
            tableEl.appendChild(head);
            logic.table().forEach(function (row, r) {
                var tr = document.createElement('tr');
                var th = document.createElement('th');
                th.className = 'base-' + logic.BASES[r].toLowerCase();
                th.textContent = show(logic.BASES[r]);
                tr.appendChild(th);
                row.forEach(function (cell) {
                    var td = document.createElement('td');
                    cell.forEach(function (item) {
                        var line = document.createElement('div');
                        line.className = item.aa === logic.STOP ? 'stop' : (item.aa === 'M' ? 'start' : '');
                        line.textContent = show(item.codon) + ' ' + label(item.aa);
                        line.title = logic.INFO[item.aa].name;
                        td.appendChild(line);
                    });
                    tr.appendChild(td);
                });
                tableEl.appendChild(tr);
            });
        }

        $('check').addEventListener('click', function () {
            var missing = entries.length - answers.filter(function (a) { return a; }).length;
            if (missing > 0 && !warned) {
                warned = true;
                $('feedback').className = 'bl-feedback bl-bad';
                $('feedback').textContent = format(t('missing'), [missing]);
                return;
            }
            checked = true;
            var report = logic.score(entries.map(function (e) { return e.aa; }), answers, maxScore);
            showResult(report);
            clearTimeout(saveTimer);
            BioLab.saveState({ seed: seed, task: signature, answers: answers, checked: true });
            BioLab.submitScore({
                score: report.score,
                maxScore: maxScore,
                completed: true,
                details: { correct: report.correct, total: report.total, codons: entries.map(function (e) { return e.codon; }).join(' ') }
            });
        });

        $('new').addEventListener('click', function () {
            start(Math.floor(Math.random() * 1e9), null);
            BioLab.saveState({ seed: seed, task: signature, answers: answers, checked: false });
        });

        renderTable();
        start(typeof state.seed === 'number' ? state.seed : Math.floor(Math.random() * 1e9), state);
        if (!entries.length) {
            $('feedback').className = 'bl-feedback bl-bad';
            $('feedback').textContent = t('noCodons');
            $('check').disabled = true;
        } else if (!restored) {
            BioLab.saveState({ seed: seed, task: signature, answers: [], checked: false });
        }
    });
})();
