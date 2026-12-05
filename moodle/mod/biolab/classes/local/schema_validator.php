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
 * Validator for the BioLab JSON Schema subset.
 *
 * PHP counterpart of cli/biolab/schema.py. JSON must be decoded with
 * json_decode($text, false) so that objects stay \stdClass and can be told
 * apart from arrays. Each problem is returned as
 * ['code' => ..., 'path' => JSON Pointer, 'message' => ...].
 *
 * @package    mod_biolab
 * @copyright  2026 Justinas Tomkevičius
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class schema_validator {

    /** @var object root schema used to resolve local $ref values */
    private $root;

    /**
     * Constructor.
     *
     * @param object $root root schema (decoded JSON object)
     */
    public function __construct($root) {
        $this->root = $root;
    }

    /**
     * Validates a value against a schema (defaults to the root schema).
     *
     * @param mixed $instance decoded JSON value
     * @param mixed $schema schema node, or null for the root schema
     * @param string $path JSON Pointer of the instance
     * @return array list of issues
     */
    public function validate($instance, $schema = null, string $path = ''): array {
        if ($schema === null) {
            $schema = $this->root;
        }
        if ($schema === true || (is_object($schema) && !get_object_vars($schema))) {
            return [];
        }
        if ($schema === false) {
            return [self::issue('false-schema', $path, 'No value is allowed here.')];
        }
        if (isset($schema->{'$ref'})) {
            return $this->validate($instance, $this->resolve($schema->{'$ref'}), $path);
        }

        $issues = [];
        $type = self::json_type($instance);

        if (isset($schema->type)) {
            $options = is_array($schema->type) ? $schema->type : [$schema->type];
            $ok = false;
            foreach ($options as $option) {
                if ($option === $type || ($option === 'number' && $type === 'integer')) {
                    $ok = true;
                }
            }
            if (!$ok) {
                return [self::issue('type', $path, 'Expected ' . implode(' or ', $options) . ', got ' . $type . '.')];
            }
        }

        if (isset($schema->enum)) {
            $found = false;
            foreach ($schema->enum as $option) {
                if (self::json_equal($instance, $option)) {
                    $found = true;
                    break;
                }
            }
            if (!$found) {
                $issues[] = self::issue('enum', $path, 'Value must be one of ' . json_encode($schema->enum) . '.');
            }
        }
        if (property_exists($schema, 'const') && !self::json_equal($instance, $schema->const)) {
            $issues[] = self::issue('const', $path, 'Value must be ' . json_encode($schema->const) . '.');
        }

        if ($type === 'integer' || $type === 'number') {
            if (isset($schema->minimum) && $instance < $schema->minimum) {
                $issues[] = self::issue('minimum', $path, "Value must be >= {$schema->minimum}.");
            }
            if (isset($schema->maximum) && $instance > $schema->maximum) {
                $issues[] = self::issue('maximum', $path, "Value must be <= {$schema->maximum}.");
            }
            if (isset($schema->exclusiveMinimum) && $instance <= $schema->exclusiveMinimum) {
                $issues[] = self::issue('exclusiveMinimum', $path, "Value must be > {$schema->exclusiveMinimum}.");
            }
            if (isset($schema->exclusiveMaximum) && $instance >= $schema->exclusiveMaximum) {
                $issues[] = self::issue('exclusiveMaximum', $path, "Value must be < {$schema->exclusiveMaximum}.");
            }
        }

        if ($type === 'string') {
            $length = \core_text::strlen($instance);
            if (isset($schema->minLength) && $length < $schema->minLength) {
                $issues[] = self::issue('minLength', $path, "Text must have at least {$schema->minLength} characters.");
            }
            if (isset($schema->maxLength) && $length > $schema->maxLength) {
                $issues[] = self::issue('maxLength', $path, "Text must have at most {$schema->maxLength} characters.");
            }
            if (isset($schema->pattern)) {
                $result = @preg_match(self::regex($schema->pattern), $instance);
                if ($result === false) {
                    $issues[] = self::issue('schema-pattern', $path, 'Invalid pattern in schema.');
                } else if ($result === 0) {
                    $issues[] = self::issue('pattern', $path, "Text must match the pattern {$schema->pattern}.");
                }
            }
        }

        if ($type === 'array') {
            $count = count($instance);
            if (isset($schema->minItems) && $count < $schema->minItems) {
                $issues[] = self::issue('minItems', $path, "List must have at least {$schema->minItems} items.");
            }
            if (isset($schema->maxItems) && $count > $schema->maxItems) {
                $issues[] = self::issue('maxItems', $path, "List must have at most {$schema->maxItems} items.");
            }
            if (isset($schema->items)) {
                foreach ($instance as $index => $item) {
                    $issues = array_merge($issues, $this->validate($item, $schema->items, $path . '/' . $index));
                }
            }
        }

        if ($type === 'object') {
            $values = get_object_vars($instance);
            if (isset($schema->minProperties) && count($values) < $schema->minProperties) {
                $issues[] = self::issue('minProperties', $path, "Object must have at least {$schema->minProperties} properties.");
            }
            if (isset($schema->maxProperties) && count($values) > $schema->maxProperties) {
                $issues[] = self::issue('maxProperties', $path, "Object must have at most {$schema->maxProperties} properties.");
            }
            foreach ($schema->required ?? [] as $name) {
                if (!array_key_exists($name, $values)) {
                    $issues[] = self::issue('required', $path, "Missing required property '{$name}'.");
                }
            }
            $properties = isset($schema->properties) ? get_object_vars($schema->properties) : [];
            $additional = property_exists($schema, 'additionalProperties') ? $schema->additionalProperties : true;
            foreach ($values as $name => $value) {
                $child = $path . '/' . str_replace(['~', '/'], ['~0', '~1'], (string)$name);
                if (isset($schema->propertyNames)) {
                    foreach ($this->validate((string)$name, $schema->propertyNames, $child) as $issue) {
                        $issue['code'] = 'propertyNames';
                        $issue['message'] = "Invalid property name '{$name}': " . $issue['message'];
                        $issues[] = $issue;
                    }
                }
                if (array_key_exists($name, $properties)) {
                    $issues = array_merge($issues, $this->validate($value, $properties[$name], $child));
                } else if ($additional === false) {
                    $issues[] = self::issue('additionalProperties', $child, "Unknown property '{$name}'.");
                } else if (is_object($additional)) {
                    $issues = array_merge($issues, $this->validate($value, $additional, $child));
                }
            }
        }

        return $issues;
    }

    /**
     * JSON type name of a decoded value.
     *
     * @param mixed $value
     * @return string
     */
    public static function json_type($value): string {
        if ($value === null) {
            return 'null';
        }
        if (is_bool($value)) {
            return 'boolean';
        }
        if (is_int($value)) {
            return 'integer';
        }
        if (is_float($value)) {
            return floor($value) == $value && is_finite($value) ? 'integer' : 'number';
        }
        if (is_string($value)) {
            return 'string';
        }
        if (is_array($value)) {
            return 'array';
        }
        return 'object';
    }

    /**
     * JSON equality (true is not equal to 1, 1 is equal to 1.0).
     *
     * @param mixed $a
     * @param mixed $b
     * @return bool
     */
    public static function json_equal($a, $b): bool {
        $ta = self::json_type($a);
        $tb = self::json_type($b);
        $numeric = ['integer', 'number'];
        if (in_array($ta, $numeric) && in_array($tb, $numeric)) {
            return $a == $b;
        }
        if ($ta !== $tb) {
            return false;
        }
        if ($ta === 'array') {
            if (count($a) !== count($b)) {
                return false;
            }
            foreach ($a as $i => $value) {
                if (!self::json_equal($value, $b[$i])) {
                    return false;
                }
            }
            return true;
        }
        if ($ta === 'object') {
            $va = get_object_vars($a);
            $vb = get_object_vars($b);
            if (array_diff_key($va, $vb) || array_diff_key($vb, $va)) {
                return false;
            }
            foreach ($va as $key => $value) {
                if (!self::json_equal($value, $vb[$key])) {
                    return false;
                }
            }
            return true;
        }
        return $a === $b;
    }

    /**
     * Converts a JSON Schema pattern to a PCRE expression.
     *
     * @param string $pattern
     * @return string
     */
    public static function regex(string $pattern): string {
        return '/' . str_replace('/', '\\/', $pattern) . '/u';
    }

    /**
     * Resolves a local reference such as #/$defs/field.
     *
     * @param string $ref
     * @return mixed
     */
    private function resolve(string $ref) {
        if (strpos($ref, '#/') !== 0) {
            throw new \coding_exception('Only local $ref values are supported: ' . $ref);
        }
        $node = $this->root;
        foreach (explode('/', substr($ref, 2)) as $token) {
            $token = str_replace(['~1', '~0'], ['/', '~'], $token);
            $node = $node->{$token};
        }
        return $node;
    }

    /**
     * Builds an issue record.
     *
     * @param string $code
     * @param string $path
     * @param string $message
     * @return array
     */
    public static function issue(string $code, string $path, string $message): array {
        return ['code' => $code, 'path' => $path === '' ? '/' : $path, 'message' => $message];
    }
}
