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
 * Installs a BioLab package from the command line and optionally adds an activity to a course.
 *
 * Used by "biolab deploy". Prints one line of JSON as the last line of output.
 *
 *   php mod/biolab/cli/deploy.php --package=/tmp/module.zip [--course=2 --section=0 --name="..."]
 *
 * @package    mod_biolab
 * @copyright  2026 Justinas Tomkevičius
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

define('CLI_SCRIPT', true);

require(__DIR__ . '/../../../config.php');
require_once($CFG->libdir . '/clilib.php');
require_once($CFG->dirroot . '/course/modlib.php');

use mod_biolab\local\package_exception;
use mod_biolab\local\package_manager;

[$options, $unrecognized] = cli_get_params(
    ['package' => '', 'course' => 0, 'section' => 0, 'name' => '', 'allow-downgrade' => false, 'help' => false],
    ['h' => 'help']
);

$finish = function(array $report, int $code) {
    echo json_encode($report, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n";
    exit($code);
};

if ($options['help'] || !$options['package']) {
    echo "Installs a BioLab package.\n\n" .
        "  --package=PATH      zip archive to install (required)\n" .
        "  --course=ID         also create an activity in this course\n" .
        "  --section=N         course section for the activity (default 0)\n" .
        "  --name=TEXT         activity name (default: package title)\n" .
        "  --allow-downgrade   replace a newer installed version\n";
    exit($options['help'] ? 0 : 1);
}
if (!is_readable($options['package'])) {
    $finish(['success' => false, 'error' => 'Package file not found: ' . $options['package']], 1);
}

\core\session\manager::set_user(get_admin());

try {
    $package = package_manager::install_from_zip($options['package'], (bool)$options['allow-downgrade']);
} catch (package_exception $e) {
    $finish(['success' => false, 'error' => 'The package is not valid', 'issues' => $e->issues], 1);
}

$report = [
    'success' => true,
    'package' => [
        'id' => (int)$package->id,
        'shortname' => $package->shortname,
        'version' => $package->version,
        'revision' => (int)$package->revision,
        'action' => $package->action,
    ],
];

if ($options['course']) {
    $course = $DB->get_record('course', ['id' => $options['course']], '*', MUST_EXIST);
    $manifest = package_manager::manifest($package);
    $grade = isset($manifest->grading) ? 100 : 0;
    $passfraction = package_manager::pass_fraction($manifest);
    $moduleinfo = (object)[
        'modulename' => 'biolab',
        'module' => $DB->get_field('modules', 'id', ['name' => 'biolab'], MUST_EXIST),
        'course' => $course->id,
        'section' => (int)$options['section'],
        'visible' => 1,
        'name' => $options['name'] ?: $package->title,
        'introeditor' => ['text' => '', 'format' => FORMAT_HTML, 'itemid' => 0],
        'packageid' => $package->id,
        'config' => '',
        'grade' => $grade,
    ];
    if ($grade && $passfraction !== null) {
        $moduleinfo->gradepass = round($passfraction * $grade, 2);
    }
    $created = create_module($moduleinfo);
    $report['activity'] = [
        'cmid' => (int)$created->coursemodule,
        'url' => (new moodle_url('/mod/biolab/view.php', ['id' => $created->coursemodule]))->out(false),
    ];
}

$finish($report, 0);
