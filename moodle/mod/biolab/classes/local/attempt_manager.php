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

namespace mod_biolab\local;

use context_module;
use stdClass;

/**
 * Learner attempts: saved state and best score, synchronised with the gradebook.
 *
 * Scores are stored as fractions (score / maxScore) so that the module's own
 * scale does not matter; the gradebook value is fraction * activity maximum grade.
 *
 * @package    mod_biolab
 * @copyright  2026 Justinas Tomkevičius
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class attempt_manager {

    /** Maximum stored JSON size. */
    const MAX_JSON_BYTES = 65536;

    /**
     * Loads the instance for a course module id.
     *
     * @param int $cmid
     * @return array [biolab record, cm_info, context_module]
     */
    public static function load_for_submission(int $cmid): array {
        global $DB;
        [$course, $cm] = get_course_and_cm_from_cmid($cmid, 'biolab');
        $biolab = $DB->get_record('biolab', ['id' => $cm->instance], '*', MUST_EXIST);
        return [$biolab, $cm, context_module::instance($cm->id)];
    }

    /**
     * Saves the current user's state.
     *
     * @param stdClass $biolab
     * @param string $state JSON
     */
    public static function save_state(stdClass $biolab, string $state): void {
        global $DB;
        self::check_json($state, 'state');
        $attempt = self::get_or_create($biolab->id);
        $attempt->state = $state;
        $attempt->timemodified = time();
        $DB->update_record('biolab_attempt', $attempt);
    }

    /**
     * Records a score of the current user and updates grade and completion.
     *
     * @param stdClass $biolab
     * @param \cm_info $cm
     * @param float $score
     * @param float $maxscore
     * @param bool $completed
     * @param string $details JSON
     * @return float stored fraction 0..1
     */
    public static function submit_score(stdClass $biolab, $cm, float $score, float $maxscore, bool $completed,
            string $details): float {
        global $DB, $CFG, $USER;
        require_once($CFG->dirroot . '/mod/biolab/lib.php');
        if ($maxscore <= 0 || !is_finite($score) || !is_finite($maxscore)) {
            throw new \invalid_parameter_exception('maxscore must be positive');
        }
        self::check_json($details, 'details');
        $fraction = max(0.0, min(1.0, $score / $maxscore));

        $attempt = self::get_or_create($biolab->id);
        $attempt->lastscore = $fraction;
        $attempt->bestscore = $attempt->bestscore === null ? $fraction : max((float)$attempt->bestscore, $fraction);
        $attempt->submissions++;
        $attempt->completed = $attempt->completed || $completed ? 1 : 0;
        $attempt->details = $details;
        $attempt->timemodified = time();
        $DB->update_record('biolab_attempt', $attempt);

        $biolab->cmidnumber = $cm->idnumber;
        biolab_update_grades($biolab, $USER->id);

        $course = $DB->get_record('course', ['id' => $biolab->course], '*', MUST_EXIST);
        $completion = new \completion_info($course);
        if ($completion->is_enabled($cm)) {
            $completion->update_state($cm, COMPLETION_UNKNOWN, $USER->id);
        }
        return $fraction;
    }

    /**
     * The attempt record of the current user, created on first use.
     *
     * @param int $biolabid
     * @return stdClass
     */
    private static function get_or_create(int $biolabid): stdClass {
        global $DB, $USER;
        $attempt = $DB->get_record('biolab_attempt', ['biolabid' => $biolabid, 'userid' => $USER->id]);
        if (!$attempt) {
            $attempt = (object)[
                'biolabid' => $biolabid,
                'userid' => $USER->id,
                'state' => null,
                'bestscore' => null,
                'lastscore' => null,
                'submissions' => 0,
                'completed' => 0,
                'details' => null,
                'timecreated' => time(),
                'timemodified' => time(),
            ];
            $attempt->id = $DB->insert_record('biolab_attempt', $attempt);
        }
        return $attempt;
    }

    /**
     * Checks that a string is JSON of acceptable size.
     *
     * @param string $json
     * @param string $name parameter name for the error message
     */
    private static function check_json(string $json, string $name): void {
        if (strlen($json) > self::MAX_JSON_BYTES) {
            throw new \invalid_parameter_exception("{$name} is larger than 64 KB");
        }
        json_decode($json);
        if (json_last_error() !== JSON_ERROR_NONE) {
            throw new \invalid_parameter_exception("{$name} is not valid JSON");
        }
    }
}
