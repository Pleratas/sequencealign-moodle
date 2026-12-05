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

namespace mod_biolab\external;

use core_external\external_api;
use core_external\external_function_parameters;
use core_external\external_single_structure;
use core_external\external_value;
use mod_biolab\local\attempt_manager;

/**
 * Records a score reported by a module (BioLab.submitScore) and updates the gradebook.
 *
 * @package    mod_biolab
 * @copyright  2026 Justinas Tomkevičius
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class submit_score extends external_api {

    /**
     * Parameters.
     *
     * @return external_function_parameters
     */
    public static function execute_parameters(): external_function_parameters {
        return new external_function_parameters([
            'cmid' => new external_value(PARAM_INT, 'Course module id'),
            'score' => new external_value(PARAM_FLOAT, 'Score reported by the module'),
            'maxscore' => new external_value(PARAM_FLOAT, 'Maximum score reported by the module'),
            'completed' => new external_value(PARAM_BOOL, 'Whether the learner finished the task'),
            'details' => new external_value(PARAM_RAW, 'Optional details as JSON', VALUE_DEFAULT, 'null'),
        ]);
    }

    /**
     * Records the score.
     *
     * @param int $cmid
     * @param float $score
     * @param float $maxscore
     * @param bool $completed
     * @param string $details
     * @return array
     */
    public static function execute(int $cmid, float $score, float $maxscore, bool $completed, string $details = 'null'): array {
        $params = self::validate_parameters(self::execute_parameters(), [
            'cmid' => $cmid, 'score' => $score, 'maxscore' => $maxscore, 'completed' => $completed, 'details' => $details,
        ]);
        [$biolab, $cm, $context] = attempt_manager::load_for_submission($params['cmid']);
        self::validate_context($context);
        require_capability('mod/biolab:submit', $context);
        $fraction = attempt_manager::submit_score($biolab, $cm, $params['score'], $params['maxscore'],
            $params['completed'], $params['details']);
        return ['success' => true, 'percentage' => round($fraction * 100, 1)];
    }

    /**
     * Return description.
     *
     * @return external_single_structure
     */
    public static function execute_returns(): external_single_structure {
        return new external_single_structure([
            'success' => new external_value(PARAM_BOOL, 'Whether the score was recorded'),
            'percentage' => new external_value(PARAM_FLOAT, 'Recorded result in percent'),
        ]);
    }
}
