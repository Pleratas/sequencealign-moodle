// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Moodle is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Moodle.  If not, see <https://www.gnu.org/licenses/>.

/**
 * Host side of the BioLab runtime protocol (see sdk/biolab-runtime.js).
 *
 * Loads the module in the sandboxed frame, answers its "ready" message with
 * "init" (configuration, saved state, grading), and forwards saveState and
 * submitScore to Moodle web services. Messages are accepted only from the
 * frame's own window.
 *
 * @module     mod_biolab/player
 * @copyright  2026 Justinas Tomkevičius
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
define(['core/ajax', 'core/str'], function(Ajax, Str) {
    'use strict';

    var MAX_STATE_BYTES = 65536;

    /**
     * Starts a player.
     *
     * @param {String} selector of the .biolab-player element
     */
    function init(selector) {
        var root = document.querySelector(selector);
        if (!root) {
            return;
        }
        var params = JSON.parse(root.dataset.player);
        var frame = root.querySelector('iframe');
        var status = root.querySelector('.biolab-status');
        var initSent = false;

        var post = function(message) {
            message.apiVersion = 1;
            // The frame has an opaque origin ("null"), so '*' is the only usable target.
            // Only data meant for the module (its configuration and the learner's own state) is sent.
            frame.contentWindow.postMessage(message, '*');
        };

        var ack = function(requestId, ok, error) {
            post({type: 'biolab:ack', requestId: requestId, ok: ok, error: error || null});
        };

        var showStatus = function(key, param) {
            Str.get_string(key, 'mod_biolab', param).then(function(text) {
                status.textContent = text;
                return text;
            }).catch(function() {
                status.textContent = '';
            });
        };

        var sendInit = function() {
            if (initSent) {
                return;
            }
            initSent = true;
            post({
                type: 'biolab:init',
                config: params.config,
                state: params.state,
                grading: params.grading,
                lang: params.lang,
                host: 'moodle'
            });
        };

        var call = function(methodname, args, requestId, onDone) {
            if (!params.cansubmit) {
                // Teachers and guests can try the module; nothing is stored.
                ack(requestId, true);
                return;
            }
            Ajax.call([{methodname: methodname, args: args}])[0].then(function(result) {
                ack(requestId, true);
                if (onDone) {
                    onDone(result);
                }
                return result;
            }).catch(function(error) {
                ack(requestId, false, error && error.message ? error.message : 'Request failed');
            });
        };

        window.addEventListener('message', function(event) {
            if (event.source !== frame.contentWindow) {
                return;
            }
            var data = event.data;
            if (!data || typeof data.type !== 'string' || data.type.indexOf('biolab:') !== 0) {
                return;
            }
            switch (data.type) {
                case 'biolab:ready':
                    sendInit();
                    break;
                case 'biolab:resize':
                    var height = parseInt(data.height, 10);
                    if (height > 0) {
                        frame.style.height = Math.min(Math.max(height + 16, 200), 5000) + 'px';
                    }
                    break;
                case 'biolab:saveState':
                    var state = JSON.stringify(data.state === undefined ? null : data.state);
                    if (state.length > MAX_STATE_BYTES) {
                        ack(data.requestId, false, 'State is larger than 64 KB');
                        break;
                    }
                    params.state = data.state;
                    call('mod_biolab_save_state', {cmid: params.cmid, state: state}, data.requestId);
                    break;
                case 'biolab:submitScore':
                    call('mod_biolab_submit_score', {
                        cmid: params.cmid,
                        score: Number(data.score),
                        maxscore: Number(data.maxScore),
                        completed: !!data.completed,
                        details: JSON.stringify(data.details === undefined ? null : data.details).slice(0, MAX_STATE_BYTES)
                    }, data.requestId, function(result) {
                        if (params.grading) {
                            showStatus('scoresaved', result.percentage);
                        } else if (data.completed) {
                            showStatus('progresssaved');
                        }
                    });
                    break;
                default:
                    if (data.requestId) {
                        ack(data.requestId, false, 'Unknown message type');
                    }
            }
        });

        frame.addEventListener('load', function() {
            // Fallback if the ready message was sent before this listener existed.
            setTimeout(sendInit, 300);
        });
        frame.src = params.src;
    }

    return {init: init};
});
