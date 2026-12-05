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

/**
 * Thrown when a package cannot be installed; carries the validation issues.
 *
 * @package    mod_biolab
 * @copyright  2026 Justinas Tomkevičius
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class package_exception extends \moodle_exception {

    /** @var array validation issues */
    public $issues;

    /**
     * Constructor.
     *
     * @param array $issues list of ['code', 'path', 'message', 'file'?]
     */
    public function __construct(array $issues) {
        $this->issues = $issues;
        $lines = array_map(function($issue) {
            return $issue['code'] . (isset($issue['file']) ? ' [' . $issue['file'] . ']' : '') . ' ' .
                $issue['path'] . ': ' . $issue['message'];
        }, $issues);
        parent::__construct('invalidpackage', 'mod_biolab', '', implode('; ', $lines));
    }
}
