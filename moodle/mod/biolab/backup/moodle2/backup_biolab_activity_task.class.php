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
 * Backup task of a BioLab activity.
 *
 * @package    mod_biolab
 * @copyright  2026 Justinas Tomkevičius
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

defined('MOODLE_INTERNAL') || die();

require_once($CFG->dirroot . '/mod/biolab/backup/moodle2/backup_biolab_stepslib.php');

/**
 * Backs up one BioLab activity: settings, the package it uses and, with user data, the attempts.
 */
class backup_biolab_activity_task extends backup_activity_task {

    /**
     * No settings of its own.
     */
    protected function define_my_settings() {
    }

    /**
     * One structure step writes biolab.xml.
     */
    protected function define_my_steps() {
        $this->add_step(new backup_biolab_activity_structure_step('biolab_structure', 'biolab.xml'));
    }

    /**
     * Encodes links to the plugin's pages so that restore can point them to the new course.
     *
     * @param string $content
     * @return string
     */
    public static function encode_content_links($content) {
        global $CFG;
        $base = preg_quote($CFG->wwwroot, '/');
        $content = preg_replace('/(' . $base . '\/mod\/biolab\/index.php\?id\=)([0-9]+)/', '$@BIOLABINDEX*$2@$', $content);
        $content = preg_replace('/(' . $base . '\/mod\/biolab\/view.php\?id\=)([0-9]+)/', '$@BIOLABVIEWBYID*$2@$', $content);
        return $content;
    }
}
