/**
 * User interface of the module. It waits for the host to send the activity
 * configuration (BioLab.onInit), renders the task and reports the score with
 * BioLab.submitScore.
 */
(function () {
    'use strict';

    var logic = window.ModuleLogic;

    BioLab.onInit(function (ctx) {
        var config = ctx.config;
        var maxScore = ctx.grading ? ctx.grading.maxScore : 10;
        var seed = ctx.state && ctx.state.seed ? ctx.state.seed : Math.floor(Math.random() * 1e9);
        var sequence = config.sequence || logic.randomSequence(config.length || 30, logic.createRandom(seed));
        var correct = logic.gcContent(sequence);

        document.getElementById('sequence').textContent = sequence;
        BioLab.saveState({ seed: seed });

        document.getElementById('check').addEventListener('click', function () {
            var answer = parseFloat(document.getElementById('answer').value);
            var feedback = document.getElementById('feedback');
            if (isNaN(answer)) {
                feedback.textContent = 'Enter a number first.';
                return;
            }
            var score = logic.scoreAnswer(answer, correct, config.tolerance, maxScore);
            feedback.className = 'feedback ' + (score === maxScore ? 'correct' : 'wrong');
            feedback.textContent = 'Correct GC content: ' + correct.toFixed(1) + ' %. Score: ' +
                score.toFixed(1) + ' / ' + maxScore + '.';
            BioLab.submitScore({ score: score, maxScore: maxScore, completed: true, details: { answer: answer } });
        });
    });
})();
