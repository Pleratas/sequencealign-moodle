<?php
// Development helper: creates a demo course with a teacher and a student
// account for trying BioLab activities. Run inside the Moodle container:
//
//   docker cp scripts/create-demo-course.php biolab-moodle:/tmp/
//   docker exec biolab-moodle php /tmp/create-demo-course.php
//
// Prints the course id as JSON. Safe to run more than once.

define('CLI_SCRIPT', true);
require('/opt/bitnami/moodle/config.php');
require_once($CFG->dirroot . '/course/lib.php');
require_once($CFG->dirroot . '/user/lib.php');
require_once($CFG->libdir . '/enrollib.php');

\core\session\manager::set_user(get_admin());

$course = $DB->get_record('course', ['shortname' => 'BIOLAB']);
if (!$course) {
    $course = create_course((object)[
        'fullname' => 'Bioinformatikos pagrindai (BioLab demo)',
        'shortname' => 'BIOLAB',
        'category' => $DB->get_field_sql('SELECT MIN(id) FROM {course_categories}'),
        'format' => 'topics',
        'numsections' => 4,
        'enablecompletion' => 1,
    ]);
}

$accounts = [
    'teacher' => ['Mokytojas', 'Demo', 'editingteacher'],
    'student' => ['Studentas', 'Demo', 'student'],
];
$enrol = enrol_get_plugin('manual');
$instance = $DB->get_record('enrol', ['courseid' => $course->id, 'enrol' => 'manual'], '*', MUST_EXIST);
foreach ($accounts as $username => [$firstname, $lastname, $role]) {
    $user = $DB->get_record('user', ['username' => $username]);
    if (!$user) {
        $id = user_create_user((object)[
            'username' => $username,
            'password' => 'Demo123!',
            'firstname' => $firstname,
            'lastname' => $lastname,
            'email' => $username . '@example.com',
            'auth' => 'manual',
            'confirmed' => 1,
            'mnethostid' => $CFG->mnet_localhost_id,
        ]);
        $user = $DB->get_record('user', ['id' => $id]);
    }
    $roleid = $DB->get_field('role', 'id', ['shortname' => $role], MUST_EXIST);
    $enrol->enrol_user($instance, $user->id, $roleid);
}

echo json_encode(['courseid' => (int)$course->id]) . "\n";
