<?php
$host = "localhost";
$user = "root";
$pass = "";
$dbname = "lifestylish";

$conn = new mysqli($host, $user, $pass, $dbname);
if ($conn->connect_error) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'DB connection error: ' . $conn->connect_error]);
    exit;
}
$conn->set_charset('utf8mb4');
