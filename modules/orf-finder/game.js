/**
 * User interface of the ORF finder.
 *
 * Every reading frame is drawn as a row of codon buttons aligned under its
 * strand. A student marks an ORF by clicking its start codon and then its stop
 * codon; clicking a marked ORF removes it. Marks are kept in the saved state.
 */
(function () {
    'use strict';

    var logic = window.OrfLogic;

    var STRINGS = {
        en: {
            title: 'ORF finder',
            lead: 'Find every open reading frame in the sequence and mark its start and stop codon.',
            rulesTitle: 'What counts as an ORF here',
            rules: [
                'An ORF starts with ATG and ends with the first stop codon (TAA, TAG or TGA) in the same frame; the stop codon is part of the ORF.',
                'An ATG inside an ORF does not start a new ORF, so mark the first ATG before the stop.',
                'A frame that reaches the end of the sequence without a stop codon is not an ORF.',
                'An ORF must have at least {0} codon(s) before the stop codon.',
                'Frames −1, −2 and −3 are read on the reverse complement, also from 5′ to 3′.',
                'Scoring: both missed ORFs and wrong marks lower the score (F1 measure of precision and recall).'
            ],
            forwardOnly: 'Only the three forward frames are used in this task.',
            legendStart: 'ATG start',
            legendStop: 'stop codon',
            legendMarked: 'your ORF',
            given: 'Given strand 5′→3′',
            reverse: 'Reverse complement 5′→3′',
            frame: 'Frame {0}',
            statusIdle: 'Click the start codon of an ORF.',
            statusPending: 'Start marked in frame {0} at codon {1}. Now click the stop codon in the same frame.',
            statusChecked: 'Dashed outline: ORFs you did not mark.',
            yourOrfs: 'Your ORFs',
            none: 'No ORFs marked yet.',
            markText: 'Frame {0}: codons {1}–{2} ({3} … {4})',
            remove: 'Remove',
            check: 'Check ORFs',
            newTask: 'New task',
            empty: 'You have not marked any ORF. Press "Check ORFs" again if you think there is none.',
            result: 'Correct ORFs: {0} of {1}; wrong marks: {2}. Score: {3} / {4}.',
            allCorrect: 'Excellent, you found every ORF! Score: {3} / {4}.',
            noOrfs: 'This sequence has no ORF.'
        },
        lt: {
            title: 'ORF paieška',
            lead: 'Raskite visus atviruosius skaitymo rėmelius (ORF) sekoje ir pažymėkite jų pradžios ir stop kodonus.',
            rulesTitle: 'Kas šioje užduotyje laikoma ORF',
            rules: [
                'ORF prasideda kodonu ATG ir baigiasi pirmuoju tame pačiame rėmelyje esančiu stop kodonu (TAA, TAG arba TGA); stop kodonas priklauso ORF.',
                'ATG, esantis ORF viduje, naujo ORF nepradeda, todėl žymėkite pirmąjį ATG prieš stop kodoną.',
                'Rėmelis, kuris pasiekia sekos galą be stop kodono, nėra ORF.',
                'Prieš stop kodoną ORF turi turėti bent tiek kodonų: {0}.',
                'Rėmeliai −1, −2 ir −3 skaitomi atvirkštinėje komplementarioje grandinėje, taip pat nuo 5′ iki 3′ galo.',
                'Vertinimas: įvertį mažina ir nerasti ORF, ir klaidingos žymos (tikslumo ir išsamumo F1 matas).'
            ],
            forwardOnly: 'Šioje užduotyje naudojami tik trys tiesioginiai rėmeliai.',
            legendStart: 'ATG pradžia',
            legendStop: 'stop kodonas',
            legendMarked: 'jūsų ORF',
            given: 'Duotoji grandinė 5′→3′',
            reverse: 'Atvirkštinė komplementari grandinė 5′→3′',
            frame: 'Rėmelis {0}',
            statusIdle: 'Spustelėkite ORF pradžios kodoną.',
            statusPending: 'Pradžia pažymėta rėmelyje {0}, kodonas {1}. Dabar spustelėkite stop kodoną tame pačiame rėmelyje.',
            statusChecked: 'Punktyrinis rėmelis – ORF, kurių nepažymėjote.',
            yourOrfs: 'Jūsų ORF',
            none: 'Dar nepažymėtas nė vienas ORF.',
            markText: 'Rėmelis {0}: kodonai {1}–{2} ({3} … {4})',
            remove: 'Pašalinti',
            check: 'Tikrinti ORF',
            newTask: 'Nauja užduotis',
            empty: 'Nepažymėjote nė vieno ORF. Jei manote, kad jų nėra, paspauskite „Tikrinti ORF“ dar kartą.',
            result: 'Teisingų ORF: {0} iš {1}; klaidingų žymų: {2}. Įvertis: {3} / {4}.',
            allCorrect: 'Puiku, radote visus ORF! Įvertis: {3} / {4}.',
            noOrfs: 'Šioje sekoje ORF nėra.'
        }
    };

    function format(text, args) {
        return text.replace(/\{(\d+)\}/g, function (all, index) {
            return args[index] === undefined ? all : String(args[index]);
        });
    }

    function frameName(frame) {
        return (frame > 0 ? '+' : '−') + Math.abs(frame);
    }

    function $(id) {
        return document.getElementById(id);
    }

    BioLab.onInit(function (ctx) {
        var lang = String(ctx.lang || 'en').toLowerCase().indexOf('lt') === 0 ? 'lt' : 'en';
        var config = ctx.config || {};
        var maxScore = ctx.grading ? ctx.grading.maxScore : 10;
        var fixed = typeof config.sequence === 'string' && config.sequence.trim() !== '';
        var frames = logic.framesFor(config.frames);
        var minCodons = config.minCodons || 4;
        var highlight = config.highlightCodons !== false;
        var state = ctx.state || {};
        var restored = false, seed, signature, seq, orfs, codonsByFrame, marks, pending = null, checked, warned = false;

        function t(key) {
            return STRINGS[lang][key] || STRINGS.en[key] || key;
        }

        document.documentElement.lang = lang;
        document.title = t('title');
        Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (el) {
            el.textContent = t(el.getAttribute('data-i18n'));
        });
        t('rules').forEach(function (rule, i) {
            if (i === 4 && frames.length === 3) {
                rule = t('forwardOnly');
            }
            var li = document.createElement('li');
            li.textContent = format(rule, [minCodons]);
            $('rules').appendChild(li);
        });
        $('legend').hidden = !highlight;
        $('new').hidden = fixed || config.allowNewTask === false;

        function save() {
            BioLab.saveState({ seed: seed, task: signature, marks: marks, checked: checked });
        }

        function inMark(frame, index) {
            for (var m = 0; m < marks.length; m++) {
                if (marks[m].frame === frame && index >= marks[m].startCodon && index <= marks[m].stopCodon) {
                    return m;
                }
            }
            return -1;
        }

        function button(frame, index) {
            return $('codon-' + frame + '-' + index);
        }

        function strandRow(label, strand) {
            var row = document.createElement('div');
            row.className = 'row strand-row';
            var name = document.createElement('div');
            name.className = 'row-label';
            name.textContent = label;
            row.appendChild(name);
            var bases = document.createElement('div');
            bases.className = 'bases';
            strand.split('').forEach(function (base) {
                var span = document.createElement('span');
                span.textContent = base;
                bases.appendChild(span);
            });
            row.appendChild(bases);
            return row;
        }

        function frameRow(frame) {
            var row = document.createElement('div');
            row.className = 'row';
            var name = document.createElement('div');
            name.className = 'row-label';
            name.textContent = format(t('frame'), [frameName(frame)]);
            row.appendChild(name);
            var line = document.createElement('div');
            line.className = 'codon-line';
            var spacer = document.createElement('span');
            spacer.className = 'spacer';
            spacer.style.width = 'calc(' + (Math.abs(frame) - 1) + ' * var(--base))';
            line.appendChild(spacer);
            codonsByFrame[frame].forEach(function (c) {
                var b = document.createElement('button');
                b.type = 'button';
                b.className = 'codon';
                b.id = 'codon-' + frame + '-' + c.index;
                b.textContent = c.codon;
                b.title = format(t('frame'), [frameName(frame)]) + ', ' + (c.index + 1);
                if (highlight && c.codon === logic.START) {
                    b.classList.add('start');
                }
                if (highlight && logic.isStop(c.codon)) {
                    b.classList.add('stop');
                }
                b.addEventListener('click', function () {
                    clickCodon(frame, c.index);
                });
                line.appendChild(b);
            });
            row.appendChild(line);
            return row;
        }

        function renderFrames() {
            var box = $('frames');
            box.textContent = '';
            codonsByFrame = {};
            frames.forEach(function (frame) {
                codonsByFrame[frame] = logic.frameCodons(seq, frame);
            });
            var groups = [[1, t('given'), seq]];
            if (frames.length === 6) {
                groups.push([-1, t('reverse'), logic.reverseComplement(seq)]);
            }
            groups.forEach(function (group) {
                var section = document.createElement('div');
                section.className = 'strand-group';
                section.appendChild(strandRow(group[1], group[2]));
                [1, 2, 3].forEach(function (k) {
                    section.appendChild(frameRow(group[0] * k));
                });
                box.appendChild(section);
            });
        }

        function refresh() {
            Array.prototype.forEach.call(document.querySelectorAll('.codon'), function (b) {
                b.classList.remove('marked', 'pending', 'ok', 'bad', 'missed', 'first', 'last');
            });
            marks.forEach(function (mark) {
                for (var i = mark.startCodon; i <= mark.stopCodon; i++) {
                    var b = button(mark.frame, i);
                    if (b) {
                        b.classList.add('marked');
                        if (checked) {
                            b.classList.add(mark.correct ? 'ok' : 'bad');
                        }
                    }
                }
                button(mark.frame, mark.startCodon).classList.add('first');
                button(mark.frame, mark.stopCodon).classList.add('last');
            });
            if (pending) {
                button(pending.frame, pending.index).classList.add('pending');
            }
            var list = $('marks');
            list.textContent = '';
            if (!marks.length) {
                var li = document.createElement('li');
                li.className = 'empty';
                li.textContent = t('none');
                list.appendChild(li);
            }
            marks.forEach(function (mark, m) {
                var item = document.createElement('li');
                if (checked) {
                    item.className = mark.correct ? 'ok' : 'bad';
                }
                var codons = codonsByFrame[mark.frame];
                item.appendChild(document.createTextNode(format(t('markText'), [frameName(mark.frame),
                    mark.startCodon + 1, mark.stopCodon + 1, codons[mark.startCodon].codon, codons[mark.stopCodon].codon]) + ' '));
                if (!checked) {
                    var remove = document.createElement('button');
                    remove.type = 'button';
                    remove.className = 'bl-btn bl-secondary small';
                    remove.textContent = t('remove');
                    remove.addEventListener('click', function () {
                        marks.splice(m, 1);
                        save();
                        refresh();
                    });
                    item.appendChild(remove);
                }
                list.appendChild(item);
            });
            if (checked) {
                $('status').textContent = t('statusChecked');
            } else {
                $('status').textContent = pending
                    ? format(t('statusPending'), [frameName(pending.frame), pending.index + 1])
                    : t('statusIdle');
            }
        }

        function clickCodon(frame, index) {
            if (checked) {
                return;
            }
            warned = false;
            if (!pending) {
                var existing = inMark(frame, index);
                if (existing !== -1) {
                    marks.splice(existing, 1);
                    save();
                } else {
                    pending = { frame: frame, index: index };
                }
            } else if (pending.frame === frame && pending.index === index) {
                pending = null;
            } else if (pending.frame === frame && index > pending.index) {
                var mark = { frame: frame, startCodon: pending.index, stopCodon: index };
                marks = marks.filter(function (m) {
                    return m.frame !== frame || m.stopCodon < mark.startCodon || m.startCodon > mark.stopCodon;
                });
                marks.push(mark);
                pending = null;
                save();
            } else {
                pending = { frame: frame, index: index };
            }
            refresh();
        }

        function showResult(result) {
            marks.forEach(function (mark, m) {
                mark.correct = result.marks[m].correct;
            });
            refresh();
            result.missed.forEach(function (orf) {
                for (var i = orf.startCodon; i <= orf.stopCodon; i++) {
                    button(orf.frame, i).classList.add('missed');
                }
            });
            var feedback = $('feedback');
            var all = result.correct === result.total && result.wrong === 0;
            feedback.className = 'bl-feedback ' + (all ? 'bl-ok' : 'bl-bad');
            if (result.total === 0) {
                feedback.textContent = t('noOrfs') + ' ' + format(t('result'), [0, 0, result.wrong, result.score, maxScore]);
            } else {
                feedback.textContent = format(t(all ? 'allCorrect' : 'result'),
                    [result.correct, result.total, result.wrong, result.score, maxScore]);
            }
            $('check').disabled = true;
            $('new').disabled = false;
        }

        function start(newSeed, saved) {
            seed = newSeed;
            seq = fixed ? logic.normalise(config.sequence)
                : logic.randomTask(config.length || 60, frames, minCodons, logic.createRandom(seed));
            orfs = logic.findOrfs(seq, frames, minCodons);
            signature = JSON.stringify([seq, frames.length, minCodons]);
            if (saved && saved.task !== signature) {
                saved = null;   // the teacher changed the task since this state was saved
            }
            marks = saved && Array.isArray(saved.marks) ? saved.marks.map(function (m) {
                return { frame: m.frame, startCodon: m.startCodon, stopCodon: m.stopCodon };
            }) : [];
            checked = !!(saved && saved.checked);
            restored = !!saved;
            pending = null;
            warned = false;
            $('feedback').textContent = '';
            $('feedback').className = 'bl-feedback';
            $('check').disabled = false;
            $('new').disabled = true;
            renderFrames();
            marks = marks.filter(function (m) {
                return codonsByFrame[m.frame] && codonsByFrame[m.frame][m.stopCodon];
            });
            refresh();
            if (checked) {
                showResult(logic.grade(orfs, marks, maxScore));
            }
        }

        $('check').addEventListener('click', function () {
            if (!marks.length && !warned) {
                warned = true;
                $('feedback').className = 'bl-feedback bl-bad';
                $('feedback').textContent = t('empty');
                return;
            }
            pending = null;
            checked = true;
            var result = logic.grade(orfs, marks, maxScore);
            showResult(result);
            save();
            BioLab.submitScore({
                score: result.score,
                maxScore: maxScore,
                completed: true,
                details: { correct: result.correct, wrong: result.wrong, total: result.total, sequence: seq }
            });
        });

        $('new').addEventListener('click', function () {
            start(Math.floor(Math.random() * 1e9), null);
            save();
        });

        start(typeof state.seed === 'number' ? state.seed : Math.floor(Math.random() * 1e9), state);
        if (!restored) {
            save();
        }
    });
})();
