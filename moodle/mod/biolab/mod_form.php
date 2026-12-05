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
 * Activity settings form: choose a library package and configure it.
 *
 * @package    mod_biolab
 * @copyright  2026 Justinas Tomkevičius
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

defined('MOODLE_INTERNAL') || die();

require_once($CFG->dirroot . '/course/moodleform_mod.php');

use mod_biolab\local\package_manager;

/**
 * Settings form of a BioLab activity.
 */
class mod_biolab_mod_form extends moodleform_mod {

    /**
     * Form definition.
     */
    public function definition() {
        global $DB, $PAGE;
        $mform = $this->_form;

        $mform->addElement('header', 'general', get_string('general', 'form'));
        $mform->addElement('text', 'name', get_string('name'), ['size' => '64']);
        $mform->setType('name', PARAM_TEXT);
        $mform->addRule('name', null, 'required', null, 'client');
        $mform->addRule('name', get_string('maximumchars', '', 255), 'maxlength', 255, 'client');
        $this->standard_intro_elements();

        $mform->addElement('header', 'modulehdr', get_string('learningmodule', 'mod_biolab'));
        $options = package_manager::package_options();
        if (!$options) {
            $mform->addElement('static', 'nopackages', '', get_string('nopackages', 'mod_biolab',
                (new moodle_url('/mod/biolab/library.php'))->out()));
        }
        $mform->addElement('select', 'packageid', get_string('package', 'mod_biolab'), $options);
        $mform->addRule('packageid', null, 'required', null, 'client');
        $mform->addHelpButton('packageid', 'package', 'mod_biolab');

        $mform->addElement('textarea', 'config', get_string('config', 'mod_biolab'),
            ['rows' => 12, 'cols' => 70, 'class' => 'biolab-config', 'spellcheck' => 'false']);
        $mform->setType('config', PARAM_RAW);
        $mform->addHelpButton('config', 'config', 'mod_biolab');

        // Defaults and field descriptions of every package, used by amd/src/form.js.
        $packages = [];
        foreach ($DB->get_records('biolab_package') as $package) {
            $manifest = package_manager::manifest($package);
            $fields = [];
            foreach (package_manager::fields($manifest) as $name => $field) {
                $fields[$name] = ['title' => $field->title, 'description' => $field->description ?? ''];
            }
            $packages[$package->id] = [
                'defaults' => package_manager::default_config($manifest),
                'fields' => $fields,
                'description' => $manifest->description ?? '',
                'graded' => isset($manifest->grading),
                'passfraction' => package_manager::pass_fraction($manifest),
            ];
        }
        $mform->addElement('html', html_writer::div('', 'biolab-package-help', [
            'id' => 'biolab-package-data',
            'data-packages' => json_encode($packages),
        ]));
        $PAGE->requires->js_call_amd('mod_biolab/form', 'init');

        $this->standard_grading_coursemodule_elements();
        $this->standard_coursemodule_elements();
        $this->add_action_buttons();
    }

    /**
     * Pretty-prints the stored configuration.
     *
     * @param array $defaultvalues
     */
    public function data_preprocessing(&$defaultvalues) {
        if (!empty($defaultvalues['config'])) {
            $decoded = json_decode($defaultvalues['config']);
            if ($decoded !== null) {
                $defaultvalues['config'] = json_encode($decoded, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            }
        }
    }

    /**
     * Validates the configuration against the chosen package.
     *
     * @param array $data
     * @param array $files
     * @return array errors
     */
    public function validation($data, $files) {
        global $DB;
        $errors = parent::validation($data, $files);
        $package = empty($data['packageid']) ? false : $DB->get_record('biolab_package', ['id' => $data['packageid']]);
        if (!$package) {
            $errors['packageid'] = get_string('required');
            return $errors;
        }
        if (trim($data['config']) === '') {
            return $errors;
        }
        $config = json_decode($data['config']);
        if ($config === null && json_last_error() !== JSON_ERROR_NONE) {
            $errors['config'] = get_string('configinvalidjson', 'mod_biolab', json_last_error_msg());
            return $errors;
        }
        $issues = package_manager::validate_config($config, package_manager::manifest($package));
        if ($issues) {
            $errors['config'] = implode('<br>', array_map(function($issue) {
                return s($issue['path'] . ': ' . $issue['message']);
            }, $issues));
        }
        return $errors;
    }
}
