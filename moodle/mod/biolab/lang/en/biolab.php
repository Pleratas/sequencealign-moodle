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
 * English strings for mod_biolab.
 *
 * @package    mod_biolab
 * @copyright  2026 Justinas Tomkevičius
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

defined('MOODLE_INTERNAL') || die();

$string['actions'] = 'Actions';
$string['attempts'] = 'Submissions';
$string['bestscore'] = 'Best result';
$string['biolab:addinstance'] = 'Add a new BioLab activity';
$string['biolab:managepackages'] = 'Install and remove BioLab packages';
$string['biolab:submit'] = 'Submit results of BioLab activities';
$string['biolab:view'] = 'View BioLab activities';
$string['biolab:viewreports'] = 'View BioLab results of all learners';
$string['completed'] = 'Completed';
$string['config'] = 'Configuration (JSON)';
$string['config_help'] = 'Settings of this activity as a JSON object. The available settings and their defaults are defined by the chosen package and listed below the field. Leave empty to use the defaults.';
$string['configinvalidjson'] = 'The configuration is not valid JSON: {$a}';
$string['deletepackage'] = 'Delete';
$string['installed'] = 'Package {$a->title} {$a->version} was {$a->action}.';
$string['invalidpackage'] = 'The package is not valid';
$string['lastscore'] = 'Last result';
$string['learningmodule'] = 'Learning module';
$string['library'] = 'BioLab package library';
$string['modulename'] = 'BioLab';
$string['modulename_help'] = 'A BioLab activity runs an interactive bioinformatics learning module (for example sequence alignment or codon translation) from the site-wide BioLab package library. The module can save the learner\'s progress and report a score to the gradebook.';
$string['modulenameplural'] = 'BioLab activities';
$string['nopackages'] = 'No packages are installed yet. Install them in the <a href="{$a}">BioLab package library</a> or with the biolab deploy command.';
$string['package'] = 'Package';
$string['package_help'] = 'The learning module to run. Packages are installed site-wide in the BioLab package library.';
$string['packagefile'] = 'Package file (.zip)';
$string['packageinuse'] = 'The package is used by activities and cannot be deleted.';
$string['packagemissing'] = 'The package of this activity is no longer installed.';
$string['pluginadministration'] = 'BioLab administration';
$string['pluginname'] = 'BioLab';
$string['previewmode'] = 'Preview mode: you can try the module, but results are not saved.';
$string['progresssaved'] = 'Activity completed: your progress has been saved.';
$string['privacy:metadata:biolab_attempt'] = 'The learner\'s state and results in a BioLab activity.';
$string['privacy:metadata:biolab_attempt:bestscore'] = 'Best result, as a fraction of the maximum score.';
$string['privacy:metadata:biolab_attempt:completed'] = 'Whether the learner has completed the learning module.';
$string['privacy:metadata:biolab_attempt:details'] = 'Details of the latest submission sent by the learning module, such as the answers.';
$string['privacy:metadata:biolab_attempt:lastscore'] = 'Latest result, as a fraction of the maximum score.';
$string['privacy:metadata:biolab_attempt:state'] = 'Progress saved by the learning module, such as the current task and answers.';
$string['privacy:metadata:biolab_attempt:submissions'] = 'Number of submitted results.';
$string['privacy:metadata:biolab_attempt:timecreated'] = 'When the learner first opened the activity.';
$string['privacy:metadata:biolab_attempt:timemodified'] = 'When the attempt last changed.';
$string['privacy:metadata:biolab_attempt:userid'] = 'The learner the attempt belongs to.';
$string['report'] = 'Results';
$string['restorepackageinstalled'] = 'BioLab package {$a} was installed from the backup.';
$string['restorepackageinvalid'] = 'The BioLab package "{$a}" in the backup is not valid; the activity was restored without a package.';
$string['restorepackagemissing'] = 'The backup does not contain the BioLab package "{$a}"; the activity was restored without a package.';
$string['restorepackagenocap'] = 'The BioLab package "{$a}" is not installed on this site and you may not install packages; the activity was restored without it. An administrator can install the package from the BioLab package library.';
$string['revision'] = 'Revision';
$string['scoresaved'] = 'Result saved: {$a} %';
$string['timemodified'] = 'Last change';
$string['upload'] = 'Install package';
$string['usage'] = 'Activities';
$string['version'] = 'Version';
$string['viewreport'] = 'View results ({$a} learners)';
