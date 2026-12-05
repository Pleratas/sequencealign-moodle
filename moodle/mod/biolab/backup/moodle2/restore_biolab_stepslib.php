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
 * Restore structure of a BioLab activity.
 *
 * @package    mod_biolab
 * @copyright  2026 Justinas Tomkevičius
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

defined('MOODLE_INTERNAL') || die();

use mod_biolab\local\package_manager;
use mod_biolab\local\package_exception;

/**
 * Reads biolab.xml.
 *
 * Package rules, so that restoring a course cannot change the site-wide
 * library behind the administrator's back:
 *  - if a package with the same id is installed (any version), it is reused
 *    and never reinstalled or upgraded by a restore;
 *  - if it is missing, it is installed from the backup only when the user who
 *    restores may manage packages (mod/biolab:managepackages in the system
 *    context); the zip is validated like an upload and its own manifest decides
 *    which package it is;
 *  - otherwise the activity is restored without a package and a warning is
 *    logged; an administrator can install the package later.
 */
class restore_biolab_activity_structure_step extends restore_activity_structure_step {

    /**
     * Defines the paths to process.
     *
     * @return restore_path_element[]
     */
    protected function define_structure() {
        $paths = [new restore_path_element('biolab', '/activity/biolab')];
        if ($this->get_setting_value('userinfo')) {
            $paths[] = new restore_path_element('biolab_attempt', '/activity/biolab/attempts/attempt');
        }
        return $this->prepare_activity_structure($paths);
    }

    /**
     * Restores the activity record.
     *
     * @param array $data
     */
    protected function process_biolab($data) {
        global $DB;
        $data = (object)$data;
        $data->course = $this->get_courseid();
        $data->packageid = $this->resolve_package($data);
        if ($data->grade < 0) {
            $data->grade = -($this->get_mappingid('scale', abs($data->grade)));
        }
        unset($data->packageshortname, $data->packageversion, $data->packagezip);
        $newid = $DB->insert_record('biolab', $data);
        $this->apply_activity_instance($newid);
    }

    /**
     * Restores one learner attempt.
     *
     * @param array $data
     */
    protected function process_biolab_attempt($data) {
        global $DB;
        $data = (object)$data;
        $data->biolabid = $this->get_new_parentid('biolab');
        $data->userid = $this->get_mappingid('user', $data->userid);
        if (!$data->userid) {
            return;
        }
        $DB->insert_record('biolab_attempt', $data);
    }

    /**
     * Restores the files of the activity description.
     */
    protected function after_execute() {
        $this->add_related_files('mod_biolab', 'intro', null);
    }

    /**
     * Finds or installs the package of the restored activity.
     *
     * @param stdClass $data activity data from the backup
     * @return int biolab_package id, or 0 when the package is not available
     */
    private function resolve_package(stdClass $data): int {
        global $DB;
        $shortname = $data->packageshortname ?? '';
        if ($shortname !== '' && ($existing = $DB->get_record('biolab_package', ['shortname' => $shortname]))) {
            return (int)$existing->id;
        }
        if (empty($data->packagezip)) {
            $this->log(get_string('restorepackagemissing', 'mod_biolab', $shortname), backup::LOG_WARNING);
            return 0;
        }
        $userid = $this->task->get_userid();
        if (!has_capability('mod/biolab:managepackages', context_system::instance(), $userid)) {
            $this->log(get_string('restorepackagenocap', 'mod_biolab', $shortname), backup::LOG_WARNING);
            return 0;
        }

        $zippath = make_request_directory() . '/package.zip';
        file_put_contents($zippath, (string)base64_decode($data->packagezip, true));
        [$manifest, $issues] = package_manager::validate_zip($zippath);
        if ($issues) {
            $this->log(get_string('restorepackageinvalid', 'mod_biolab', $shortname), backup::LOG_WARNING);
            return 0;
        }
        // The validated manifest, not the backup XML, says which package this is.
        if ($existing = $DB->get_record('biolab_package', ['shortname' => $manifest->id])) {
            return (int)$existing->id;
        }
        try {
            $package = package_manager::install_from_zip($zippath);
        } catch (package_exception $e) {
            $this->log(get_string('restorepackageinvalid', 'mod_biolab', $shortname), backup::LOG_WARNING);
            return 0;
        }
        $this->log(get_string('restorepackageinstalled', 'mod_biolab', $package->shortname . ' ' . $package->version),
            backup::LOG_INFO);
        return (int)$package->id;
    }
}
