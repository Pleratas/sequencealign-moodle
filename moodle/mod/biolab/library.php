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
 * Site-wide BioLab package library: list, install (upload) and delete packages.
 *
 * @package    mod_biolab
 * @copyright  2026 Justinas Tomkevičius
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

require(__DIR__ . '/../../config.php');
require_once($CFG->libdir . '/adminlib.php');

use mod_biolab\local\package_exception;
use mod_biolab\local\package_manager;

admin_externalpage_setup('mod_biolab_library');
$context = context_system::instance();
require_capability('mod/biolab:managepackages', $context);

$url = new moodle_url('/mod/biolab/library.php');
$delete = optional_param('delete', 0, PARAM_INT);
if ($delete && confirm_sesskey()) {
    if (package_manager::delete_package($delete)) {
        redirect($url);
    }
    redirect($url, get_string('packageinuse', 'mod_biolab'), null, \core\output\notification::NOTIFY_ERROR);
}

$form = new \mod_biolab\form\upload_package_form($url);
if ($data = $form->get_data()) {
    $tempdir = make_request_directory();
    $zippath = $tempdir . '/package.zip';
    $form->save_file('package', $zippath, true);
    try {
        $package = package_manager::install_from_zip($zippath);
        redirect($url, get_string('installed', 'mod_biolab', $package), null, \core\output\notification::NOTIFY_SUCCESS);
    } catch (package_exception $e) {
        $errors = $e->issues;
    }
}

echo $OUTPUT->header();
echo $OUTPUT->heading(get_string('library', 'mod_biolab'));

if (!empty($errors)) {
    $items = array_map(function($issue) {
        return html_writer::tag('li', s($issue['code'] . (isset($issue['file']) ? ' [' . $issue['file'] . ']' : '') .
            ' ' . $issue['path'] . ': ' . $issue['message']));
    }, $errors);
    echo $OUTPUT->notification(get_string('invalidpackage', 'mod_biolab') . html_writer::tag('ul', implode('', $items)), 'error');
}

$table = new html_table();
$table->head = [get_string('package', 'mod_biolab'), 'ID', get_string('version', 'mod_biolab'),
    get_string('revision', 'mod_biolab'), get_string('usage', 'mod_biolab'), get_string('timemodified', 'mod_biolab'),
    get_string('actions', 'mod_biolab')];
foreach ($DB->get_records('biolab_package', null, 'title ASC') as $package) {
    $usage = $DB->count_records('biolab', ['packageid' => $package->id]);
    $action = $usage ? '' : html_writer::link(new moodle_url($url, ['delete' => $package->id, 'sesskey' => sesskey()]),
        get_string('deletepackage', 'mod_biolab'));
    $table->data[] = [
        html_writer::tag('strong', format_string($package->title)) . html_writer::div(s($package->description), 'small text-muted'),
        s($package->shortname),
        s($package->version),
        $package->revision,
        $usage,
        userdate($package->timemodified),
        $action,
    ];
}
echo html_writer::table($table);

$form->display();
echo $OUTPUT->footer();
