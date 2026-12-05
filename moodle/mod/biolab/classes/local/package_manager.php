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

use context_system;
use moodle_url;
use stdClass;

/**
 * BioLab package library: validation, installation, configuration and file URLs.
 *
 * Packages are installed site-wide (like H5P libraries). Their files are kept in
 * the Moodle file storage (system context, component mod_biolab, file area
 * "package", item id = package id) and served by mod_biolab_pluginfile().
 *
 * @package    mod_biolab
 * @copyright  2026 Justinas Tomkevičius
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class package_manager {

    /** Runtime protocol versions this host understands. */
    const API_VERSIONS = [1];

    /** File name of the shared runtime. */
    const RUNTIME = 'biolab-runtime.js';

    /** File types a package may contain (kept equal to cli/biolab/package.py). */
    const ALLOWED_EXTENSIONS = ['html', 'js', 'css', 'json', 'svg', 'png', 'jpg', 'jpeg', 'gif', 'webp',
        'woff', 'woff2', 'txt', 'md'];

    /** Limits (kept equal to cli/biolab/package.py). */
    const MAX_FILES = 200;
    /** Maximum size of a single file in bytes. */
    const MAX_FILE_BYTES = 5 * 1024 * 1024;
    /** Maximum uncompressed size of a package in bytes. */
    const MAX_TOTAL_BYTES = 20 * 1024 * 1024;

    /** Safe relative file name. */
    const SAFE_PATH = '~^[A-Za-z0-9_-][A-Za-z0-9._-]*(/[A-Za-z0-9_-][A-Za-z0-9._-]*)*$~';

    /**
     * The manifest schema shipped with the plugin (a copy of sdk/manifest.schema.json).
     *
     * @return stdClass
     */
    public static function manifest_schema(): stdClass {
        global $CFG;
        static $schema = null;
        if ($schema === null) {
            $schema = json_decode(file_get_contents($CFG->dirroot . '/mod/biolab/schema/manifest.schema.json'));
        }
        return $schema;
    }

    /**
     * Reads and validates a package archive.
     *
     * @param string $zippath path of the zip file
     * @return array [manifest object|null, list of issues, array name => contents]
     */
    public static function validate_zip(string $zippath): array {
        $issues = [];
        $files = [];
        $zip = new \ZipArchive();
        if ($zip->open($zippath) !== true) {
            return [null, [schema_validator::issue('not-a-package', '/', 'The file is not a zip archive.')], []];
        }
        $total = 0;
        if ($zip->numFiles > self::MAX_FILES) {
            $issues[] = schema_validator::issue('too-many-files', '/', 'A package may contain at most ' . self::MAX_FILES . ' files.');
        }
        for ($i = 0; $i < $zip->numFiles && $i < self::MAX_FILES; $i++) {
            $stat = $zip->statIndex($i);
            $name = $stat['name'];
            if (substr($name, -1) === '/') {
                continue;
            }
            if (!preg_match(self::SAFE_PATH, $name) || in_array('..', explode('/', $name))) {
                $issues[] = self::file_issue('unsafe-path', 'File name contains unsupported characters or path segments.', $name);
                continue;
            }
            $extension = strtolower(pathinfo($name, PATHINFO_EXTENSION));
            if (!in_array($extension, self::ALLOWED_EXTENSIONS)) {
                $issues[] = self::file_issue('file-type', "File type '.{$extension}' is not allowed.", $name);
                continue;
            }
            if ($stat['size'] > self::MAX_FILE_BYTES) {
                $issues[] = self::file_issue('file-too-large', 'File is larger than 5 MB.', $name);
                continue;
            }
            $total += $stat['size'];
            if ($total > self::MAX_TOTAL_BYTES) {
                $issues[] = schema_validator::issue('package-too-large', '/', 'Package is larger than 20 MB.');
                break;
            }
            $files[$name] = $zip->getFromIndex($i);
        }
        $zip->close();

        if (!isset($files['manifest.json'])) {
            $issues[] = schema_validator::issue('manifest-missing', '/', 'manifest.json was not found at the package root.');
            return [null, $issues, $files];
        }
        $manifest = json_decode($files['manifest.json']);
        if (!($manifest instanceof stdClass)) {
            $issues[] = self::file_issue('manifest-json', 'manifest.json does not contain a valid JSON object.', 'manifest.json');
            return [null, $issues, $files];
        }

        $validator = new schema_validator(self::manifest_schema());
        foreach ($validator->validate($manifest) as $issue) {
            $issue['file'] = 'manifest.json';
            $issues[] = $issue;
        }
        if ($issues) {
            return [$manifest, $issues, $files];
        }

        // Semantic rules (see cli/biolab/package.py check_manifest).
        if (isset($manifest->grading->passScore) && $manifest->grading->passScore > $manifest->grading->maxScore) {
            $issues[] = self::file_issue('pass-above-max', 'passScore cannot exceed maxScore.', 'manifest.json', '/grading/passScore');
        }
        foreach (self::fields($manifest) as $name => $field) {
            foreach ($validator->validate($field->default, $field, "/configSchema/properties/{$name}/default") as $issue) {
                $issue['code'] = 'default-invalid';
                $issue['file'] = 'manifest.json';
                $issues[] = $issue;
            }
        }
        foreach ($manifest->configSchema->required ?? [] as $name) {
            if (!array_key_exists($name, self::fields($manifest))) {
                $issues[] = self::file_issue('required-unknown', "Required field '{$name}' is not defined.", 'manifest.json',
                    '/configSchema/required');
            }
        }
        if (!isset($files[$manifest->entry])) {
            $issues[] = self::file_issue('entry-missing', "Entry point '{$manifest->entry}' does not exist.", 'manifest.json', '/entry');
        } else if (strpos($files[$manifest->entry], self::RUNTIME) === false) {
            $issues[] = self::file_issue('runtime-not-loaded', 'The entry page must load ' . self::RUNTIME . '.', $manifest->entry);
        }
        if (!isset($files[self::RUNTIME])) {
            $issues[] = schema_validator::issue('runtime-missing', '/', self::RUNTIME . ' is missing (use biolab pack).');
        }
        return [$manifest, $issues, $files];
    }

    /**
     * Installs or upgrades a package from a zip archive.
     *
     * @param string $zippath
     * @param bool $allowdowngrade replace a newer installed version
     * @return stdClass biolab_package record with an extra "action" property (installed|upgraded|reinstalled)
     * @throws package_exception if the package is not valid
     */
    public static function install_from_zip(string $zippath, bool $allowdowngrade = false): stdClass {
        global $DB;
        [$manifest, $issues, $files] = self::validate_zip($zippath);
        if ($issues) {
            throw new package_exception($issues);
        }

        $now = time();
        $existing = $DB->get_record('biolab_package', ['shortname' => $manifest->id]);
        if ($existing && !$allowdowngrade && version_compare($manifest->version, $existing->version, '<')) {
            throw new package_exception([schema_validator::issue('downgrade', '/version',
                "Version {$manifest->version} is older than the installed {$existing->version}.")]);
        }

        $transaction = $DB->start_delegated_transaction();
        $record = $existing ?: new stdClass();
        $record->shortname = $manifest->id;
        $record->title = $manifest->title;
        $record->description = $manifest->description ?? '';
        $record->apiversion = $manifest->apiVersion;
        $record->manifest = json_encode($manifest, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $record->contenthash = sha1_file($zippath);
        $record->timemodified = $now;
        if ($existing) {
            $action = version_compare($manifest->version, $existing->version, '>') ? 'upgraded' : 'reinstalled';
            $record->version = $manifest->version;
            $record->revision = $existing->revision + 1;
            $DB->update_record('biolab_package', $record);
        } else {
            $action = 'installed';
            $record->version = $manifest->version;
            $record->revision = 1;
            $record->timecreated = $now;
            $record->id = $DB->insert_record('biolab_package', $record);
        }

        $fs = get_file_storage();
        $contextid = context_system::instance()->id;
        $fs->delete_area_files($contextid, 'mod_biolab', 'package', $record->id);
        foreach ($files as $name => $content) {
            $dir = dirname($name);
            $fs->create_file_from_string([
                'contextid' => $contextid,
                'component' => 'mod_biolab',
                'filearea' => 'package',
                'itemid' => $record->id,
                'filepath' => $dir === '.' ? '/' : '/' . $dir . '/',
                'filename' => basename($name),
            ], $content);
        }
        $transaction->allow_commit();

        $record->action = $action;
        return $record;
    }

    /**
     * Deletes a package that is not used by any activity.
     *
     * @param int $packageid
     * @return bool false if the package is still in use
     */
    public static function delete_package(int $packageid): bool {
        global $DB;
        if ($DB->record_exists('biolab', ['packageid' => $packageid])) {
            return false;
        }
        get_file_storage()->delete_area_files(context_system::instance()->id, 'mod_biolab', 'package', $packageid);
        $DB->delete_records('biolab_package', ['id' => $packageid]);
        return true;
    }

    /**
     * Rebuilds the installable zip of a package from its stored files (used by backup).
     *
     * @param stdClass $package biolab_package record
     * @param string $zippath where to write the archive
     * @return bool
     */
    public static function export_zip(stdClass $package, string $zippath): bool {
        $files = [];
        $stored = get_file_storage()->get_area_files(context_system::instance()->id, 'mod_biolab', 'package',
            $package->id, 'filepath, filename', false);
        foreach ($stored as $file) {
            $files[ltrim($file->get_filepath(), '/') . $file->get_filename()] = $file;
        }
        if (!$files) {
            return false;
        }
        return (bool)get_file_packer('application/zip')->archive_to_pathname($files, $zippath);
    }

    /**
     * Decoded manifest of an installed package.
     *
     * @param stdClass $package biolab_package record
     * @return stdClass
     */
    public static function manifest(stdClass $package): stdClass {
        return json_decode($package->manifest);
    }

    /**
     * The configSchema fields of a manifest.
     *
     * @param stdClass $manifest
     * @return array name => field schema
     */
    public static function fields(stdClass $manifest): array {
        if (!isset($manifest->configSchema->properties)) {
            return [];
        }
        return get_object_vars($manifest->configSchema->properties);
    }

    /**
     * Pass mark suggested by the package, as a fraction of the maximum score.
     *
     * @param stdClass $manifest
     * @return float|null null when the package is not graded or sets no pass mark
     */
    public static function pass_fraction(stdClass $manifest): ?float {
        if (!isset($manifest->grading->passScore, $manifest->grading->maxScore)) {
            return null;
        }
        return (float)$manifest->grading->passScore / (float)$manifest->grading->maxScore;
    }

    /**
     * Default configuration built from the field defaults.
     *
     * @param stdClass $manifest
     * @return stdClass
     */
    public static function default_config(stdClass $manifest): stdClass {
        $config = new stdClass();
        foreach (self::fields($manifest) as $name => $field) {
            $config->{$name} = $field->default;
        }
        return $config;
    }

    /**
     * Validates an activity configuration against the package configSchema.
     *
     * @param mixed $config decoded JSON (should be an object)
     * @param stdClass $manifest
     * @return array issues
     */
    public static function validate_config($config, stdClass $manifest): array {
        if (!($config instanceof stdClass)) {
            return [schema_validator::issue('type', '/', 'The configuration must be a JSON object.')];
        }
        $schema = (object)[
            'type' => 'object',
            'properties' => (object)self::fields($manifest),
            'required' => $manifest->configSchema->required ?? [],
            'additionalProperties' => false,
        ];
        return (new schema_validator($schema))->validate($config);
    }

    /**
     * Configuration that is sent to the module: defaults overridden by the stored values.
     *
     * Stored keys that the (possibly upgraded) package no longer defines are dropped,
     * and values that are no longer valid fall back to the default.
     *
     * @param string|null $json stored configuration
     * @param stdClass $manifest
     * @return stdClass
     */
    public static function effective_config(?string $json, stdClass $manifest): stdClass {
        $config = self::default_config($manifest);
        $stored = $json ? json_decode($json) : null;
        if ($stored instanceof stdClass) {
            $fields = self::fields($manifest);
            $validator = new schema_validator(new stdClass());
            foreach (get_object_vars($stored) as $name => $value) {
                if (isset($fields[$name]) && !$validator->validate($value, $fields[$name])) {
                    $config->{$name} = $value;
                }
            }
        }
        return $config;
    }

    /**
     * URL of a file inside an installed package. The revision is part of the path,
     * so browsers fetch new files after an upgrade, and relative links keep working.
     *
     * @param stdClass $package
     * @param string $path relative file path, e.g. index.html
     * @return moodle_url
     */
    public static function file_url(stdClass $package, string $path): moodle_url {
        $parts = explode('/', $path);
        $filename = array_pop($parts);
        $filepath = '/r' . $package->revision . '/' . ($parts ? implode('/', $parts) . '/' : '');
        return moodle_url::make_pluginfile_url(context_system::instance()->id, 'mod_biolab', 'package',
            $package->id, $filepath, $filename);
    }

    /**
     * Content-Security-Policy for package files (kept equal to cli/biolab/preview.py).
     *
     * The sandbox directive gives every module document an opaque origin, so it
     * cannot read Moodle cookies or call Moodle pages; connect-src 'none' blocks
     * all network requests; scripts, styles and images may only come from this site.
     *
     * @return string
     */
    public static function content_security_policy(): string {
        global $CFG;
        $url = parse_url($CFG->wwwroot);
        $origin = $url['scheme'] . '://' . $url['host'] . (isset($url['port']) ? ':' . $url['port'] : '');
        return "sandbox allow-scripts; default-src 'none'; " .
            "script-src {$origin} 'unsafe-inline'; style-src {$origin} 'unsafe-inline'; " .
            "img-src {$origin} data: blob:; font-src {$origin} data:; media-src {$origin} data: blob:; " .
            "connect-src 'none'; form-action 'none'; base-uri 'none'";
    }

    /**
     * Options for a package selector.
     *
     * @return array id => "Title (version)"
     */
    public static function package_options(): array {
        global $DB;
        $options = [];
        foreach ($DB->get_records('biolab_package', null, 'title ASC') as $package) {
            $options[$package->id] = format_string($package->title) . ' (' . $package->version . ')';
        }
        return $options;
    }

    /**
     * Issue about a specific file.
     *
     * @param string $code
     * @param string $message
     * @param string $file
     * @param string $path
     * @return array
     */
    private static function file_issue(string $code, string $message, string $file, string $path = '/'): array {
        $issue = schema_validator::issue($code, $path, $message);
        $issue['file'] = $file;
        return $issue;
    }
}
