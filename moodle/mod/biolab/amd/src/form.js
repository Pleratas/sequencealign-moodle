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
 * Activity form helper: fills the configuration with the package defaults and
 * lists the available settings when the teacher picks a package.
 *
 * @module     mod_biolab/form
 * @copyright  2026 Justinas Tomkevičius
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
define([], function() {
    'use strict';

    /**
     * Initialises the helper.
     */
    function init() {
        var holder = document.getElementById('biolab-package-data');
        var select = document.getElementById('id_packageid');
        var textarea = document.getElementById('id_config');
        if (!holder || !select || !textarea) {
            return;
        }
        var packages = JSON.parse(holder.dataset.packages || '{}');
        var pretty = function(value) {
            return JSON.stringify(value, null, 2);
        };

        var describe = function(id) {
            holder.innerHTML = '';
            var pkg = packages[id];
            if (!pkg) {
                return;
            }
            if (pkg.description) {
                var p = document.createElement('p');
                p.textContent = pkg.description;
                holder.appendChild(p);
            }
            var list = document.createElement('dl');
            Object.keys(pkg.fields).forEach(function(name) {
                var dt = document.createElement('dt');
                dt.textContent = name + ' - ' + pkg.fields[name].title;
                var dd = document.createElement('dd');
                dd.textContent = pkg.fields[name].description + ' (default: ' + JSON.stringify(pkg.defaults[name]) + ')';
                list.appendChild(dt);
                list.appendChild(dd);
            });
            holder.appendChild(list);
        };

        // "Grade to pass" follows the package's pass mark until the teacher types a value of their own.
        var gradepass = document.getElementById('id_gradepass');
        var gradeMax = document.getElementById('id_grade_modgrade_point');
        var suggested = null;
        var suggestPass = function(id) {
            var pkg = packages[id];
            if (!gradepass || !gradeMax || !pkg) {
                return;
            }
            if (gradepass.value.trim() !== '' && gradepass.value !== suggested) {
                return;
            }
            var max = parseFloat(gradeMax.value);
            suggested = pkg.passfraction === null || isNaN(max) ? '' : String(Math.round(pkg.passfraction * max * 100) / 100);
            gradepass.value = suggested;
        };

        var previous = select.value;
        if (textarea.value.trim() === '' && packages[select.value]) {
            textarea.value = pretty(packages[select.value].defaults);
            suggestPass(select.value);
        }
        describe(select.value);
        if (gradeMax) {
            gradeMax.addEventListener('change', function() {
                suggestPass(select.value);
            });
        }

        select.addEventListener('change', function() {
            var old = packages[previous];
            var unchanged = textarea.value.trim() === '' || (old && textarea.value.trim() === pretty(old.defaults));
            if (unchanged && packages[select.value]) {
                textarea.value = pretty(packages[select.value].defaults);
            }
            previous = select.value;
            describe(select.value);
            suggestPass(select.value);
        });
    }

    return {init: init};
});
