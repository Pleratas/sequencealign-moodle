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
 * Results of all learners in a BioLab activity.
 *
 * @package    mod_biolab
 * @copyright  2026 Justinas Tomkevičius
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

require(__DIR__ . '/../../config.php');

$id = required_param('id', PARAM_INT);
[$course, $cm] = get_course_and_cm_from_cmid($id, 'biolab');
$biolab = $DB->get_record('biolab', ['id' => $cm->instance], '*', MUST_EXIST);
require_login($course, false, $cm);
$context = context_module::instance($cm->id);
require_capability('mod/biolab:viewreports', $context);

$PAGE->set_url('/mod/biolab/report.php', ['id' => $cm->id]);
$PAGE->set_title(format_string($biolab->name) . ': ' . get_string('report', 'mod_biolab'));
$PAGE->set_heading(format_string($course->fullname));
$PAGE->set_context($context);

echo $OUTPUT->header();
echo $OUTPUT->heading(get_string('report', 'mod_biolab'));

$userfields = \core_user\fields::for_name()->get_sql('u', false, '', '', false)->selects;
$sql = "SELECT a.*, {$userfields}
          FROM {biolab_attempt} a
          JOIN {user} u ON u.id = a.userid
         WHERE a.biolabid = :biolabid
      ORDER BY u.lastname, u.firstname";
$attempts = $DB->get_records_sql($sql, ['biolabid' => $biolab->id]);

$percent = function($value) {
    return $value === null ? '-' : format_float($value * 100, 1) . ' %';
};
$table = new html_table();
$table->head = [get_string('fullname'), get_string('bestscore', 'mod_biolab'), get_string('lastscore', 'mod_biolab'),
    get_string('attempts', 'mod_biolab'), get_string('completed', 'mod_biolab'), get_string('timemodified', 'mod_biolab')];
foreach ($attempts as $attempt) {
    $table->data[] = [
        fullname($attempt),
        $percent($attempt->bestscore),
        $percent($attempt->lastscore),
        $attempt->submissions,
        $attempt->completed ? get_string('yes') : get_string('no'),
        userdate($attempt->timemodified),
    ];
}
echo html_writer::table($table);
echo $OUTPUT->footer();
