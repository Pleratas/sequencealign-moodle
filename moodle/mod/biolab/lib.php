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
 * Library of functions for mod_biolab (activity API, gradebook and file serving).
 *
 * @package    mod_biolab
 * @copyright  2026 Justinas Tomkevičius
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

defined('MOODLE_INTERNAL') || die();

use mod_biolab\local\package_manager;

/**
 * Features supported by the module.
 *
 * @param string $feature FEATURE_xx constant
 * @return mixed true/false or null if unknown
 */
function biolab_supports($feature) {
    switch ($feature) {
        case FEATURE_MOD_INTRO:
        case FEATURE_SHOW_DESCRIPTION:
        case FEATURE_COMPLETION_TRACKS_VIEWS:
        case FEATURE_GRADE_HAS_GRADE:
            return true;
        case FEATURE_MOD_PURPOSE:
            return MOD_PURPOSE_INTERACTIVECONTENT;
        case FEATURE_BACKUP_MOODLE2:
            return false;
        default:
            return null;
    }
}

/**
 * Normalises the configuration submitted by the activity form.
 *
 * @param stdClass $data form data
 * @return void
 */
function biolab_prepare_instance(stdClass $data): void {
    global $DB;
    $package = $DB->get_record('biolab_package', ['id' => $data->packageid], '*', MUST_EXIST);
    $manifest = package_manager::manifest($package);
    $config = trim($data->config ?? '') === '' ? package_manager::default_config($manifest) : json_decode($data->config);
    $data->config = json_encode(package_manager::effective_config(json_encode($config), $manifest),
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $data->timemodified = time();
}

/**
 * Adds a new activity instance.
 *
 * @param stdClass $data form data
 * @param mod_biolab_mod_form|null $mform
 * @return int new instance id
 */
function biolab_add_instance(stdClass $data, $mform = null) {
    global $DB;
    biolab_prepare_instance($data);
    $data->timecreated = $data->timemodified;
    $data->id = $DB->insert_record('biolab', $data);
    biolab_grade_item_update($data);
    return $data->id;
}

/**
 * Updates an activity instance.
 *
 * @param stdClass $data form data
 * @param mod_biolab_mod_form|null $mform
 * @return bool
 */
function biolab_update_instance(stdClass $data, $mform = null) {
    global $DB;
    $data->id = $data->instance;
    biolab_prepare_instance($data);
    $DB->update_record('biolab', $data);
    biolab_grade_item_update($data);
    biolab_update_grades($data);
    return true;
}

/**
 * Deletes an activity instance with its attempts and grade item.
 *
 * @param int $id instance id
 * @return bool
 */
function biolab_delete_instance($id) {
    global $DB;
    if (!$biolab = $DB->get_record('biolab', ['id' => $id])) {
        return false;
    }
    $DB->delete_records('biolab_attempt', ['biolabid' => $id]);
    biolab_grade_item_delete($biolab);
    $DB->delete_records('biolab', ['id' => $id]);
    return true;
}

/**
 * Creates or updates the grade item of an instance.
 *
 * @param stdClass $biolab instance record (with cmidnumber if available)
 * @param array|string|null $grades grades or 'reset'
 * @return int GRADE_UPDATE_xx
 */
function biolab_grade_item_update($biolab, $grades = null) {
    global $CFG;
    require_once($CFG->libdir . '/gradelib.php');

    $params = ['itemname' => $biolab->name];
    if (isset($biolab->cmidnumber)) {
        $params['idnumber'] = $biolab->cmidnumber;
    }
    if ($biolab->grade > 0) {
        $params['gradetype'] = GRADE_TYPE_VALUE;
        $params['grademax'] = $biolab->grade;
        $params['grademin'] = 0;
    } else if ($biolab->grade < 0) {
        $params['gradetype'] = GRADE_TYPE_SCALE;
        $params['scaleid'] = -$biolab->grade;
    } else {
        $params['gradetype'] = GRADE_TYPE_NONE;
    }
    if ($grades === 'reset') {
        $params['reset'] = true;
        $grades = null;
    }
    return grade_update('mod/biolab', $biolab->course, 'mod', 'biolab', $biolab->id, 0, $grades, $params);
}

/**
 * Deletes the grade item of an instance.
 *
 * @param stdClass $biolab
 * @return int GRADE_UPDATE_xx
 */
function biolab_grade_item_delete($biolab) {
    global $CFG;
    require_once($CFG->libdir . '/gradelib.php');
    return grade_update('mod/biolab', $biolab->course, 'mod', 'biolab', $biolab->id, 0, null, ['deleted' => 1]);
}

/**
 * Grades of users: the best score scaled to the maximum grade.
 *
 * @param stdClass $biolab
 * @param int $userid 0 for all users
 * @return array userid => grade object
 */
function biolab_get_user_grades($biolab, $userid = 0) {
    global $DB;
    $params = ['biolabid' => $biolab->id];
    if ($userid) {
        $params['userid'] = $userid;
    }
    $grades = [];
    foreach ($DB->get_records('biolab_attempt', $params) as $attempt) {
        if ($attempt->bestscore === null) {
            continue;
        }
        $grades[$attempt->userid] = (object)[
            'userid' => $attempt->userid,
            'rawgrade' => $biolab->grade > 0 ? $attempt->bestscore * $biolab->grade : null,
            'dategraded' => $attempt->timemodified,
            'datesubmitted' => $attempt->timemodified,
        ];
    }
    return $grades;
}

/**
 * Pushes grades to the gradebook.
 *
 * @param stdClass $biolab
 * @param int $userid 0 for all users
 * @param bool $nullifnone
 * @return void
 */
function biolab_update_grades($biolab, $userid = 0, $nullifnone = true) {
    if ($biolab->grade == 0) {
        biolab_grade_item_update($biolab);
        return;
    }
    $grades = biolab_get_user_grades($biolab, $userid);
    if ($grades) {
        biolab_grade_item_update($biolab, $grades);
    } else if ($userid && $nullifnone) {
        biolab_grade_item_update($biolab, [$userid => (object)['userid' => $userid, 'rawgrade' => null]]);
    } else {
        biolab_grade_item_update($biolab);
    }
}

/**
 * Serves files of installed packages.
 *
 * Package files are learning content code, not user data, and are served
 * without a login check: the module document runs in a sandbox with an opaque
 * origin, so the browser does not send the Moodle session cookie with the
 * requests for its scripts, styles and images. Every HTML file is sent with a
 * Content-Security-Policy that re-applies the sandbox even if the file is opened
 * directly.
 *
 * URL: /pluginfile.php/{systemcontextid}/mod_biolab/package/{packageid}/r{revision}/{path}
 *
 * @param stdClass $course
 * @param stdClass|null $cm
 * @param context $context
 * @param string $filearea
 * @param array $args
 * @param bool $forcedownload
 * @param array $options
 * @return bool false if the file was not found
 */
function biolab_pluginfile($course, $cm, $context, $filearea, $args, $forcedownload, array $options = []) {
    if ($filearea !== 'package' || $context->contextlevel != CONTEXT_SYSTEM || count($args) < 3) {
        return false;
    }
    $packageid = (int)array_shift($args);
    $revision = array_shift($args); // Only used to make URLs unique per revision.
    if (!preg_match('/^r\d+$/', $revision)) {
        return false;
    }
    $filename = array_pop($args);
    $filepath = $args ? '/' . implode('/', $args) . '/' : '/';
    $file = get_file_storage()->get_file($context->id, 'mod_biolab', 'package', $packageid, $filepath, $filename);
    if (!$file || $file->is_directory()) {
        return false;
    }
    if (preg_match('/\.html?$/i', $filename)) {
        header('Content-Security-Policy: ' . package_manager::content_security_policy());
    }
    header('X-Content-Type-Options: nosniff');
    send_stored_file($file, DAYSECS, 0, false, $options);
}
