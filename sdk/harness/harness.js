/**
 * BioLab preview harness: a stand-in for the Moodle host. It speaks the same
 * protocol as mod/biolab/amd/src/player.js but keeps state in localStorage and
 * shows scores on the page instead of writing them to the gradebook.
 */
(function () {
    'use strict';

    var frame = document.getElementById('frame');
    var configBox = document.getElementById('config');
    var logList = document.getElementById('log');
    var pkg = null;

    function stateKey() {
        return 'biolab-preview-state:' + (pkg && pkg.manifest ? pkg.manifest.id : '?');
    }

    function log(direction, data) {
        var item = document.createElement('li');
        var copy = Object.assign({}, data);
        item.textContent = new Date().toLocaleTimeString() + ' ' + direction + ' ' + JSON.stringify(copy);
        logList.insertBefore(item, logList.firstChild);
    }

    function send(message) {
        log('→', message);
        frame.contentWindow.postMessage(message, '*');
    }

    function sendInit() {
        var config;
        try {
            config = JSON.parse(configBox.value || '{}');
        } catch (e) {
            alert('Configuration is not valid JSON: ' + e.message);
            return;
        }
        var saved = localStorage.getItem(stateKey());
        send({
            type: 'biolab:init',
            apiVersion: 1,
            config: config,
            state: saved ? JSON.parse(saved) : null,
            grading: pkg.manifest.grading || null,
            lang: navigator.language.slice(0, 2),
            host: 'preview'
        });
    }

    var initSent = false;

    window.addEventListener('message', function (event) {
        if (event.source !== frame.contentWindow || !event.data || typeof event.data.type !== 'string') {
            return;
        }
        var data = event.data;
        if (data.type !== 'biolab:resize') {
            log('←', data);
        }
        switch (data.type) {
            case 'biolab:ready':
                if (!initSent) {
                    initSent = true;
                    sendInit();
                }
                break;
            case 'biolab:resize':
                frame.style.height = Math.max(400, data.height + 20) + 'px';
                break;
            case 'biolab:saveState':
                localStorage.setItem(stateKey(), JSON.stringify(data.state));
                send({ type: 'biolab:ack', requestId: data.requestId, ok: true });
                break;
            case 'biolab:submitScore':
                document.getElementById('score').textContent = data.score + ' / ' + data.maxScore +
                    (data.completed ? ' (completed)' : ' (in progress)');
                send({ type: 'biolab:ack', requestId: data.requestId, ok: true });
                break;
            default:
                send({ type: 'biolab:ack', requestId: data.requestId, ok: false, error: 'Unknown message' });
        }
    });

    function loadModule() {
        initSent = false;
        frame.src = '/module/' + pkg.manifest.entry + '?t=' + Date.now();
    }

    function showValidation(validation) {
        var badge = document.getElementById('validation');
        badge.textContent = validation.valid ? 'valid' : validation.errors.length + ' error(s)';
        badge.className = 'badge ' + (validation.valid ? 'ok' : 'bad');
        var list = document.getElementById('issues');
        list.innerHTML = '';
        validation.errors.concat(validation.warnings).forEach(function (issue) {
            var item = document.createElement('li');
            item.className = issue.severity;
            item.textContent = issue.code + (issue.file ? ' [' + issue.file + ']' : '') + ' ' + issue.path + ': ' + issue.message;
            list.appendChild(item);
        });
        if (!list.children.length) {
            list.innerHTML = '<li>No problems found.</li>';
        }
    }

    document.getElementById('apply').addEventListener('click', loadModule);
    document.getElementById('defaults').addEventListener('click', function () {
        configBox.value = JSON.stringify(pkg.defaults, null, 2);
        loadModule();
    });
    document.getElementById('clear-state').addEventListener('click', function () {
        localStorage.removeItem(stateKey());
        loadModule();
    });

    fetch('/api/package').then(function (r) { return r.json(); }).then(function (data) {
        pkg = data;
        showValidation(data.validation);
        if (!data.manifest) {
            return;
        }
        document.getElementById('module-title').textContent = data.manifest.title + ' ' + data.manifest.version;
        configBox.value = JSON.stringify(data.defaults, null, 2);
        loadModule();
    });
})();
