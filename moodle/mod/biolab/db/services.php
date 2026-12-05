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
 * External functions used by the BioLab player (AJAX).
 *
 * @package    mod_biolab
 * @copyright  2026 Justinas Tomkevičius
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

defined('MOODLE_INTERNAL') || die();

$functions = [
    'mod_biolab_save_state' => [
        'classname' => 'mod_biolab\external\save_state',
        'description' => 'Stores the learner state reported by a BioLab module.',
        'type' => 'write',
        'ajax' => true,
        'capabilities' => 'mod/biolab:submit',
    ],
    'mod_biolab_submit_score' => [
        'classname' => 'mod_biolab\external\submit_score',
        'description' => 'Records a score reported by a BioLab module and updates the gradebook.',
        'type' => 'write',
        'ajax' => true,
        'capabilities' => 'mod/biolab:submit',
    ],
];
