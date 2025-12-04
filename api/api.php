<?php
header('Content-Type: application/json; charset=utf-8');
require_once __DIR__ . '/db.php';

$UPLOAD_DIR = __DIR__ . '/../uploads/';
if (!file_exists($UPLOAD_DIR)) mkdir($UPLOAD_DIR, 0777, true);

$action = $_REQUEST['action'] ?? '';

function send($data) {
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

switch($action) {

    // GET: lista de peças
    case 'get_items':
        $sql = "SELECT id, name, category, color, season, tags, image_path, favorite FROM items ORDER BY id DESC";
        $res = $GLOBALS['conn']->query($sql);
        $items = [];
        while ($row = $res->fetch_assoc()) {
            // garante que image_path seja acessível (se relativo não altera)
            $items[] = $row;
        }
        send($items);
        break;

    // Adicionar peça (arquivo ou link)
    case 'add_item':
        $name = $_POST['name'] ?? '';
        $category = $_POST['category'] ?? '';
        $color = $_POST['color'] ?? '';
        $season = $_POST['season'] ?? 'todas';
        $tags = $_POST['tags'] ?? '';
        $image_link = $_POST['image_link'] ?? '';

        if (empty($name) || empty($category)) {
            send(['success'=>false,'error'=>'Nome e categoria são obrigatórios']);
        }

        $image_path = '';

        // Upload de arquivo tem prioridade se fornecido
        if (!empty($_FILES['image']['name'])) {
            $img = $_FILES['image'];
            if ($img['error'] !== 0) send(['success'=>false,'error'=>'Erro no upload: '.$img['error']]);
            $ext = strtolower(pathinfo($img['name'], PATHINFO_EXTENSION));
            if (!in_array($ext, ['jpg','jpeg','png','gif','webp'])) {
                send(['success'=>false,'error'=>'Formato de imagem não permitido']);
            }
            $filename = uniqid('item_', true) . '.' . $ext;
            $dest = $UPLOAD_DIR . $filename;
            if (!move_uploaded_file($img['tmp_name'], $dest)) {
                send(['success'=>false,'error'=>'Falha ao mover arquivo']);
            }
            $image_path = 'uploads/' . $filename; 
        } elseif (!empty($image_link) && filter_var($image_link, FILTER_VALIDATE_URL)) {
            $image_path = $image_link;
        } else {
            
            $image_path = '';
        }

        $stmt = $conn->prepare("INSERT INTO items (name, category, color, season, tags, image_path, favorite) VALUES (?, ?, ?, ?, ?, ?, 0)");
        $stmt->bind_param("ssssss", $name, $category, $color, $season, $tags, $image_path);
        if ($stmt->execute()) {
            $id = $stmt->insert_id;
            $item = [
                'id' => $id,
                'name' => $name,
                'category' => $category,
                'color' => $color,
                'season' => $season,
                'tags' => $tags,
                'image_path' => $image_path,
                'favorite' => 0
            ];
            send(['success'=>true,'item'=>$item]);
        } else {
            send(['success'=>false,'error'=>'DB insert failed']);
        }
        break;

    // Toggle favorito
    case 'toggle_favorite':
        $id = $_POST['id'] ?? '';
        if (!$id) send(['success'=>false,'error'=>'id ausente']);
        $id = (int)$id;
        // pega valor atual
        $res = $conn->query("SELECT favorite FROM items WHERE id = $id LIMIT 1");
        if (!$res || $res->num_rows === 0) send(['success'=>false,'error'=>'Item não encontrado']);
        $row = $res->fetch_assoc();
        $new = $row['favorite'] ? 0 : 1;
        $stmt = $conn->prepare("UPDATE items SET favorite = ? WHERE id = ?");
        $stmt->bind_param("ii", $new, $id);
        $stmt->execute();
        send(['success'=>true,'favorite'=>$new]);
        break;

    // Deletar peça
    case 'delete_item':
        $id = $_POST['id'] ?? '';
        if (!$id) send(['success'=>false,'error'=>'id ausente']);
        $id = (int)$id;
        // obtém image_path para remover arquivo se for upload local
        $res = $conn->query("SELECT image_path FROM items WHERE id = $id LIMIT 1");
        if ($res && $res->num_rows) {
            $row = $res->fetch_assoc();
            $path = $row['image_path'] ?? '';
            if ($path && strpos($path, 'uploads/') === 0) {
                $f = __DIR__ . '/../' . $path;
                if (file_exists($f)) @unlink($f);
            }
        }
        $stmt = $conn->prepare("DELETE FROM items WHERE id = ?");
        $stmt->bind_param("i",$id);
        $stmt->execute();
        send(['success'=>true]);
        break;

    // Salvar look (JSON no body ou POST form)
    case 'save_look':
        // aceitar JSON
        $input = file_get_contents('php://input');
        $data = json_decode($input, true);
        if (!$data) {
            // tente pegar via POST tradicional
            $name = $_POST['name'] ?? 'Look Salvo';
            $look = $_POST['look'] ?? null;
            $lookData = json_decode($look, true);
        } else {
            $name = $data['name'] ?? 'Look Salvo';
            $lookData = $data['look'] ?? null;
        }
        if (!$lookData) send(['success'=>false,'error'=>'Look inválido']);

        $top = isset($lookData['top']) ? (int)$lookData['top'] : null;
        $bottom = isset($lookData['bottom']) ? (int)$lookData['bottom'] : null;
        $outer = isset($lookData['outer']) ? (int)$lookData['outer'] : null;
        $shoes = isset($lookData['shoes']) ? (int)$lookData['shoes'] : null;

        $stmt = $conn->prepare("INSERT INTO looks (name, top, bottom, `outer`, shoes) VALUES (?, ?, ?, ?, ?)");
        $stmt->bind_param("siiii", $name, $top, $bottom, $outer, $shoes);
        if ($stmt->execute()) {
            send(['success'=>true,'id'=>$stmt->insert_id]);
        } else send(['success'=>false,'error'=>'DB insert look failed']);
        break;

    // Buscar looks (com informações básicas dos itens para exibir imagens)
    case 'get_looks':
        $sql = "SELECT 
    l.id, l.name, l.created_at,
    t.id AS top_id, t.name AS top_name, t.image_path AS top_image,
    b.id AS bottom_id, b.name AS bottom_name, b.image_path AS bottom_image,
    o.id AS outer_id, o.name AS outer_name, o.image_path AS outer_image,
    s.id AS shoes_id, s.name AS shoes_name, s.image_path AS shoes_image
        FROM looks l
        LEFT JOIN items t ON l.top = t.id
        LEFT JOIN items b ON l.bottom = b.id
        LEFT JOIN items o ON l.outer = o.id
        LEFT JOIN items s ON l.shoes = s.id
        ORDER BY l.id DESC";

        $res = $conn->query($sql);
        $arr = [];
        while ($r = $res->fetch_assoc()) $arr[] = $r;
        send($arr);
        break;

    // Deletar look
    case 'delete_look':
        $id = $_POST['id'] ?? '';
        if (!$id) send(['success'=>false,'error'=>'id ausente']);
        $id = (int)$id;
        $stmt = $conn->prepare("DELETE FROM looks WHERE id = ?");
        $stmt->bind_param("i",$id);
        $stmt->execute();
        send(['success'=>true]);
        break;

    default:
        send(['success'=>false,'error'=>'Ação inválida ou ausente']);
}
