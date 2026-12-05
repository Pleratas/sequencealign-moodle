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
 * Backup structure of a BioLab activity.
 *
 * @package    mod_biolab
 * @copyright  2026 Justinas Tomkevičius
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

defined('MOODLE_INTERNAL') || die();

use mod_biolab\local\package_manager;

/**
 * Writes biolab.xml.
 *
 * Packages live in a site-wide library, not in the course, so the backup
 * carries the package as well: its manifest id and version, and the package
 * zip itself (base64). Restoring on the same site reuses the installed package;
 * on another site the package can be installed from the backup.
 */
class backup_biolab_activity_structure_step extends backup_activity_structure_step {

    /**
     * Defines the structure.
     *
     * @return backup_nested_element
     */
    protected function define_structure() {
        global $DB;
        $userinfo = $this->get_setting_value('userinfo');

        $biolab = new backup_nested_element('biolab', ['id'], [
            'name', 'intro', 'introformat', 'config', 'grade', 'timecreated', 'timemodified',
            'packageshortname', 'packageversion', 'packagezip',
        ]);
        $attempts = new backup_nested_element('attempts');
        $attempt = new backup_nested_element('attempt', ['id'], [
            'userid', 'state', 'bestscore', 'lastscore', 'submissions', 'completed', 'details',
            'timecreated', 'timemodified',
        ]);
        $biolab->add_child($attempts);
        $attempts->add_child($attempt);

        // The package is not a column of the biolab table, so the activity record is built here.
        $record = $DB->get_record('biolab', ['id' => $this->task->get_activityid()], '*', MUST_EXIST);
        $row = [
            'id' => $record->id,
            'name' => $record->name,
            'intro' => $record->intro,
            'introformat' => $record->introformat,
            'config' => $record->config,
            'grade' => $record->grade,
            'timecreated' => $record->timecreated,
            'timemodified' => $record->timemodified,
            'packageshortname' => '',
            'packageversion' => '',
            'packagezip' => '',
        ];
        if ($package = $DB->get_record('biolab_package', ['id' => $record->packageid])) {
            $row['packageshortname'] = $package->shortname;
            $row['packageversion'] = $package->version;
            $zippath = make_request_directory() . '/package.zip';
            if (package_manager::export_zip($package, $zippath)) {
                $row['packagezip'] = base64_encode(file_get_contents($zippath));
            }
        }
        $biolab->set_source_array([$row]);

        if ($userinfo) {
            $attempt->set_source_table('biolab_attempt', ['biolabid' => backup::VAR_PARENTID]);
        }

        $attempt->annotate_ids('user', 'userid');
        $biolab->annotate_files('mod_biolab', 'intro', null);

        return $this->prepare_activity_structure($biolab);
    }
}
