<?php
// Передаёт запросы игры серверу. Подпись лежит вне папки сайта.
$to = $_GET['to'] ?? '';
$base = 'https://reznik-newyear.vercel.app';
function fail($code, $error) {
  http_response_code($code);
  header('Content-Type: application/json; charset=utf-8');
  header('Cache-Control: no-store');
  echo json_encode(['error' => $error]);
  exit;
}
if ($to !== 'game' && $to !== 'admin') fail(404, 'request');
$method = $_SERVER['REQUEST_METHOD'];
if (!in_array($method, ['GET', 'HEAD', 'POST'], true)) fail(405, 'method');
$host = $_SERVER['HTTP_HOST'] ?? '';
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$site = $_SERVER['HTTP_SEC_FETCH_SITE'] ?? '';
// Чужая страница не должна отправлять запросы от имени учителя.
if ($method === 'POST' && (($origin !== '' && $origin !== 'https://' . $host) || ($site !== '' && $site !== 'same-origin'))) fail(403, 'origin');
$body = $method === 'POST' ? file_get_contents('php://input', false, null, 0, 120001) : '';
if (strlen($body) > 120000) fail(400, 'body');

$query = $_GET;
unset($query['to']);
$url = $base . '/api/' . $to . ($query ? '?' . http_build_query($query) : '');
$send = [
  'X-NY-Proxy: ' . trim((string)@file_get_contents(dirname(__DIR__, 3) . '/newyear-proxy.key')),
  'X-NY-IP: ' . ($_SERVER['REMOTE_ADDR'] ?? ''),
  'Expect:',
];
if ($method === 'POST') $send[] = 'Origin: ' . $base;
if ($to === 'admin') $send[] = 'X-Forwarded-Proto: https';
foreach (['CONTENT_TYPE' => 'Content-Type', 'HTTP_X_HNC_ACTION' => 'X-HNC-Action'] as $from => $name)
  if (!empty($_SERVER[$from])) $send[] = $name . ': ' . $_SERVER[$from];
if (isset($_COOKIE['__Host-hnc-teacher']) && preg_match('/^[\w.\-]+$/', $_COOKIE['__Host-hnc-teacher']))
  $send[] = 'Cookie: __Host-hnc-teacher=' . $_COOKIE['__Host-hnc-teacher'];

$back = [];
$c = curl_init($url);
curl_setopt_array($c, [
  CURLOPT_CUSTOMREQUEST => $method, CURLOPT_NOBODY => $method === 'HEAD',
  CURLOPT_HTTPHEADER => $send, CURLOPT_RETURNTRANSFER => true,
  CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 12, CURLOPT_ENCODING => '',
  CURLOPT_HEADERFUNCTION => function ($c, $line) use (&$back) { $back[] = trim($line); return strlen($line); },
]);
if ($method === 'POST') curl_setopt($c, CURLOPT_POSTFIELDS, $body);
$answer = curl_exec($c);
if ($answer === false) fail(503, 'offline');
http_response_code(curl_getinfo($c, CURLINFO_RESPONSE_CODE));
foreach ($back as $line)
  if (preg_match('/^(content-type|content-disposition|content-security-policy|cache-control|location|set-cookie|referrer-policy|x-content-type-options|x-frame-options|x-robots-tag|retry-after):/i', $line))
    header($line, false);
echo $answer;
