/**
 * BioLab runtime (protocol version 1).
 *
 * This file is copied into every BioLab learning module package. It is the only
 * channel between a module, which runs inside a sandboxed <iframe>, and the
 * host that embeds it (the Moodle mod_biolab plugin or the CLI preview harness).
 *
 * Communication uses window.postMessage. Every message is a plain object whose
 * "type" starts with "biolab:".
 *
 *   module -> host   biolab:ready        the module has loaded and waits for init
 *                    biolab:resize       { height }   content height in pixels
 *                    biolab:saveState    { requestId, state }
 *                    biolab:submitScore  { requestId, score, maxScore, completed, details }
 *
 *   host -> module   biolab:init         { config, state, grading, lang, host }
 *                    biolab:ack          { requestId, ok, error }
 *
 * If no host answers (the file is opened directly in a browser), the module
 * starts in standalone mode with window.BIOLAB_DEV_CONFIG (or {}) as config.
 *
 * @license GPL-3.0-or-later
 */
(function (global) {
    'use strict';

    var API_VERSION = 1;
    var PREFIX = 'biolab:';
    var INIT_TIMEOUT_MS = 1500;
    var ACK_TIMEOUT_MS = 10000;

    var hostWindow = global.parent && global.parent !== global ? global.parent : null;
    var context = null;
    var initCallbacks = [];
    var pending = {};
    var nextRequestId = 1;
    var lastHeight = 0;

    function post(type, payload) {
        if (!hostWindow) {
            return false;
        }
        var message = { type: PREFIX + type, apiVersion: API_VERSION };
        Object.keys(payload || {}).forEach(function (key) {
            message[key] = payload[key];
        });
        // The sandboxed frame has an opaque origin and cannot know the host
        // origin in advance; the host verifies event.source instead.
        hostWindow.postMessage(message, '*');
        return true;
    }

    function request(type, payload) {
        if (context && context.standalone) {
            console.info('[BioLab standalone] ' + type, payload);
            return Promise.resolve({ ok: true, standalone: true });
        }
        return new Promise(function (resolve, reject) {
            var requestId = nextRequestId++;
            var timer = setTimeout(function () {
                delete pending[requestId];
                reject(new Error('BioLab host did not answer ' + type));
            }, ACK_TIMEOUT_MS);
            pending[requestId] = function (ack) {
                clearTimeout(timer);
                if (ack.ok) {
                    resolve(ack);
                } else {
                    reject(new Error(ack.error || 'BioLab host rejected ' + type));
                }
            };
            payload.requestId = requestId;
            post(type, payload);
        });
    }

    function start(ctx) {
        if (context) {
            return;
        }
        context = ctx;
        initCallbacks.splice(0).forEach(function (cb) {
            cb(context);
        });
        reportHeight();
    }

    function reportHeight() {
        var height = Math.ceil(document.documentElement.scrollHeight);
        if (height !== lastHeight) {
            lastHeight = height;
            post('resize', { height: height });
        }
    }

    global.addEventListener('message', function (event) {
        if (!hostWindow || event.source !== hostWindow) {
            return;
        }
        var data = event.data;
        if (!data || typeof data.type !== 'string' || data.type.indexOf(PREFIX) !== 0) {
            return;
        }
        if (data.type === PREFIX + 'init') {
            start({
                config: data.config || {},
                state: data.state === undefined ? null : data.state,
                grading: data.grading || null,
                lang: data.lang || 'en',
                host: data.host || 'unknown',
                standalone: false
            });
        } else if (data.type === PREFIX + 'ack' && pending[data.requestId]) {
            var handler = pending[data.requestId];
            delete pending[data.requestId];
            handler(data);
        }
    });

    function boot() {
        if (global.ResizeObserver) {
            new ResizeObserver(reportHeight).observe(document.documentElement);
        } else {
            setInterval(reportHeight, 500);
        }
        if (!post('ready', {})) {
            start(standaloneContext());
            return;
        }
        setTimeout(function () {
            start(standaloneContext());
        }, INIT_TIMEOUT_MS);
    }

    function standaloneContext() {
        return {
            config: global.BIOLAB_DEV_CONFIG || {},
            state: null,
            grading: null,
            lang: 'en',
            host: 'standalone',
            standalone: true
        };
    }

    var BioLab = {
        apiVersion: API_VERSION,

        /**
         * Registers a callback that receives the context
         * { config, state, grading, lang, host, standalone }.
         * Called immediately if the module is already initialised.
         */
        onInit: function (callback) {
            if (context) {
                callback(context);
            } else {
                initCallbacks.push(callback);
            }
        },

        /** Promise form of onInit. */
        ready: function () {
            return new Promise(function (resolve) {
                BioLab.onInit(resolve);
            });
        },

        /** Stores any JSON-serialisable value as the learner's state. */
        saveState: function (state) {
            return request('saveState', { state: state });
        },

        /**
         * Reports a result. score and maxScore are numbers, completed is a
         * boolean, details is optional JSON-serialisable data for the teacher.
         */
        submitScore: function (result) {
            result = result || {};
            if (typeof result.score !== 'number' || typeof result.maxScore !== 'number' || result.maxScore <= 0) {
                return Promise.reject(new Error('submitScore needs numeric score and positive maxScore'));
            }
            return request('submitScore', {
                score: Math.max(0, Math.min(result.score, result.maxScore)),
                maxScore: result.maxScore,
                completed: result.completed !== false,
                details: result.details === undefined ? null : result.details
            });
        },

        /** Asks the host to re-measure the frame height. */
        resize: reportHeight
    };

    global.BioLab = BioLab;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})(window);
