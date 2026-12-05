<?php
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
 * Shows a BioLab activity: the module runs in a sandboxed frame driven by amd/src/player.js.
 *
 * @package    mod_biolab
 * @copyright  2026 Justinas Tomkevičius
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

require(__DIR__ . '/../../config.php');
require_once(__DIR__ . '/lib.php');

use mod_biolab\local\package_manager;

$id = required_param('id', PARAM_INT);
[$course, $cm] = get_course_and_cm_from_cmid($id, 'biolab');
$biolab = $DB->get_record('biolab', ['id' => $cm->instance], '*', MUST_EXIST);

require_login($course, true, $cm);
$context = context_module::instance($cm->id);
require_capability('mod/biolab:view', $context);

$event = \mod_biolab\event\course_module_viewed::create(['objectid' => $biolab->id, 'context' => $context]);
$event->add_record_snapshot('course', $course);
$event->add_record_snapshot('biolab', $biolab);
$event->trigger();
$completion = new completion_info($course);
$completion->set_module_viewed($cm);

$PAGE->set_url('/mod/biolab/view.php', ['id' => $cm->id]);
$PAGE->set_title(format_string($biolab->name));
$PAGE->set_heading(format_string($course->fullname));
$PAGE->set_context($context);

$package = $DB->get_record('biolab_package', ['id' => $biolab->packageid]);
echo $OUTPUT->header();

if (!$package) {
    echo $OUTPUT->notification(get_string('packagemissing', 'mod_biolab'), 'error');
    echo $OUTPUT->footer();
    die();
}

$manifest = package_manager::manifest($package);
$cansubmit = has_capability('mod/biolab:submit', $context) && !isguestuser();
$attempt = $DB->get_record('biolab_attempt', ['biolabid' => $biolab->id, 'userid' => $USER->id]);

if (has_capability('mod/biolab:viewreports', $context)) {
    $count = $DB->count_records('biolab_attempt', ['biolabid' => $biolab->id]);
    echo html_writer::div(html_writer::link(new moodle_url('/mod/biolab/report.php', ['id' => $cm->id]),
        get_string('viewreport', 'mod_biolab', $count)), 'biolab-report-link mb-2');
}
if (!$cansubmit) {
    echo $OUTPUT->notification(get_string('previewmode', 'mod_biolab'), 'info');
}

$player = [
    'cmid' => $cm->id,
    'src' => package_manager::file_url($package, $manifest->entry)->out(false),
    'config' => package_manager::effective_config($biolab->config, $manifest),
    'state' => $attempt && $attempt->state !== null ? json_decode($attempt->state) : null,
    'grading' => $manifest->grading ?? null,
    'lang' => current_language(),
    'cansubmit' => $cansubmit,
];
echo html_writer::start_div('biolab-player', ['id' => 'biolab-player-' . $cm->id, 'data-player' => json_encode($player)]);
echo html_writer::tag('iframe', '', [
    'class' => 'biolab-frame',
    'title' => format_string($biolab->name),
    'sandbox' => 'allow-scripts',
    'referrerpolicy' => 'no-referrer',
]);
echo html_writer::div('', 'biolab-status small text-muted', ['aria-live' => 'polite']);
echo html_writer::end_div();
$PAGE->requires->js_call_amd('mod_biolab/player', 'init', ['#biolab-player-' . $cm->id]);

echo $OUTPUT->footer();
