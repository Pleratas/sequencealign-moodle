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

namespace mod_biolab\privacy;

use context;
use context_module;
use core_privacy\local\metadata\collection;
use core_privacy\local\request\approved_contextlist;
use core_privacy\local\request\approved_userlist;
use core_privacy\local\request\contextlist;
use core_privacy\local\request\helper;
use core_privacy\local\request\transform;
use core_privacy\local\request\userlist;
use core_privacy\local\request\writer;

/**
 * Privacy API implementation: learner attempts (saved module state and results).
 *
 * Packages and activity settings contain no personal data. Grades and
 * completion are handled by the core gradebook and completion subsystems.
 *
 * @package    mod_biolab
 * @copyright  2026 Justinas Tomkevičius
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class provider implements
        \core_privacy\local\metadata\provider,
        \core_privacy\local\request\core_userlist_provider,
        \core_privacy\local\request\plugin\provider {

    /**
     * Describes the personal data stored by the plugin.
     *
     * @param collection $collection
     * @return collection
     */
    public static function get_metadata(collection $collection): collection {
        $collection->add_database_table('biolab_attempt', [
            'userid' => 'privacy:metadata:biolab_attempt:userid',
            'state' => 'privacy:metadata:biolab_attempt:state',
            'bestscore' => 'privacy:metadata:biolab_attempt:bestscore',
            'lastscore' => 'privacy:metadata:biolab_attempt:lastscore',
            'submissions' => 'privacy:metadata:biolab_attempt:submissions',
            'completed' => 'privacy:metadata:biolab_attempt:completed',
            'details' => 'privacy:metadata:biolab_attempt:details',
            'timecreated' => 'privacy:metadata:biolab_attempt:timecreated',
            'timemodified' => 'privacy:metadata:biolab_attempt:timemodified',
        ], 'privacy:metadata:biolab_attempt');
        return $collection;
    }

    /**
     * Activity contexts in which the user has an attempt.
     *
     * @param int $userid
     * @return contextlist
     */
    public static function get_contexts_for_userid(int $userid): contextlist {
        $sql = "SELECT ctx.id
                  FROM {context} ctx
                  JOIN {course_modules} cm ON cm.id = ctx.instanceid AND ctx.contextlevel = :contextlevel
                  JOIN {modules} m ON m.id = cm.module AND m.name = :modname
                  JOIN {biolab_attempt} a ON a.biolabid = cm.instance
                 WHERE a.userid = :userid";
        $contextlist = new contextlist();
        $contextlist->add_from_sql($sql, ['contextlevel' => CONTEXT_MODULE, 'modname' => 'biolab', 'userid' => $userid]);
        return $contextlist;
    }

    /**
     * Users who have an attempt in the given context.
     *
     * @param userlist $userlist
     */
    public static function get_users_in_context(userlist $userlist) {
        $context = $userlist->get_context();
        if (!$context instanceof context_module) {
            return;
        }
        $sql = "SELECT a.userid
                  FROM {course_modules} cm
                  JOIN {modules} m ON m.id = cm.module AND m.name = :modname
                  JOIN {biolab_attempt} a ON a.biolabid = cm.instance
                 WHERE cm.id = :cmid";
        $userlist->add_from_sql('userid', $sql, ['modname' => 'biolab', 'cmid' => $context->instanceid]);
    }

    /**
     * Exports the user's attempt in every approved context.
     *
     * @param approved_contextlist $contextlist
     */
    public static function export_user_data(approved_contextlist $contextlist) {
        global $DB;
        $user = $contextlist->get_user();
        foreach ($contextlist->get_contexts() as $context) {
            $biolabid = self::instance_id($context);
            if (!$biolabid) {
                continue;
            }
            $attempt = $DB->get_record('biolab_attempt', ['biolabid' => $biolabid, 'userid' => $user->id]);
            if (!$attempt) {
                continue;
            }
            $data = helper::get_context_data($context, $user);
            helper::export_context_files($context, $user);
            $data->attempt = (object)[
                'state' => self::decode($attempt->state),
                'bestscore' => self::percentage($attempt->bestscore),
                'lastscore' => self::percentage($attempt->lastscore),
                'submissions' => (int)$attempt->submissions,
                'completed' => transform::yesno($attempt->completed),
                'details' => self::decode($attempt->details),
                'timecreated' => transform::datetime($attempt->timecreated),
                'timemodified' => transform::datetime($attempt->timemodified),
            ];
            writer::with_context($context)->export_data([], $data);
        }
    }

    /**
     * Deletes all attempts in a context.
     *
     * @param context $context
     */
    public static function delete_data_for_all_users_in_context(context $context) {
        global $DB;
        if ($biolabid = self::instance_id($context)) {
            $DB->delete_records('biolab_attempt', ['biolabid' => $biolabid]);
        }
    }

    /**
     * Deletes the user's attempts in the approved contexts.
     *
     * @param approved_contextlist $contextlist
     */
    public static function delete_data_for_user(approved_contextlist $contextlist) {
        global $DB;
        $userid = $contextlist->get_user()->id;
        foreach ($contextlist->get_contexts() as $context) {
            if ($biolabid = self::instance_id($context)) {
                $DB->delete_records('biolab_attempt', ['biolabid' => $biolabid, 'userid' => $userid]);
            }
        }
    }

    /**
     * Deletes the attempts of several users in one context.
     *
     * @param approved_userlist $userlist
     */
    public static function delete_data_for_users(approved_userlist $userlist) {
        global $DB;
        $biolabid = self::instance_id($userlist->get_context());
        $userids = $userlist->get_userids();
        if (!$biolabid || !$userids) {
            return;
        }
        [$insql, $params] = $DB->get_in_or_equal($userids, SQL_PARAMS_NAMED);
        $params['biolabid'] = $biolabid;
        $DB->delete_records_select('biolab_attempt', "biolabid = :biolabid AND userid $insql", $params);
    }

    /**
     * BioLab instance id of a module context, or null for other contexts.
     *
     * @param context $context
     * @return int|null
     */
    private static function instance_id(context $context): ?int {
        if (!$context instanceof context_module) {
            return null;
        }
        $cm = get_coursemodule_from_id('biolab', $context->instanceid);
        return $cm ? (int)$cm->instance : null;
    }

    /**
     * Decodes stored JSON for a readable export.
     *
     * @param string|null $json
     * @return mixed
     */
    private static function decode(?string $json) {
        return $json === null || $json === '' ? null : json_decode($json);
    }

    /**
     * Score fraction as a percentage string.
     *
     * @param string|float|null $fraction
     * @return string|null
     */
    private static function percentage($fraction): ?string {
        return $fraction === null ? null : round((float)$fraction * 100, 2) . ' %';
    }
}
