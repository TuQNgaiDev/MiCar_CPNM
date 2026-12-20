<?php
function siteContent(): array
{
    $content = [];
    foreach (
        query("SELECT key,data FROM site_content")->fetchAll(PDO::FETCH_ASSOC)
        as $row
    ) {
        $content[$row["key"]] = json_decode($row["data"], true);
    }
    return $content;
}
function saveSiteContent(array $data): void
{
    requireAdmin();
    if (!is_array($data["site"] ?? null)) {
        fail("Thông tin website không hợp lệ.");
    }
    $site = array_intersect_key(
        $data["site"] ?? [],
        array_flip([
            "companyName",
            "phone",
            "email",
            "hours",
            "address",
            "registration",
            "officeHn",
            "officeDn",
            "officeHcm",
        ]),
    );
    foreach ($site as $value) {
        if (!is_string($value) || strlen($value) > 2000) {
            fail("Thông tin website không hợp lệ.");
        }
    }
    if (
        !empty($site["email"]) &&
        !filter_var($site["email"], FILTER_VALIDATE_EMAIL)
    ) {
        fail("Email hỗ trợ không hợp lệ.");
    }
    $faqs = $data["faqs"] ?? [];
    if (!is_array($faqs) || !array_is_list($faqs) || count($faqs) > 50) {
        fail("Danh sách câu hỏi không hợp lệ.");
    }
    foreach ($faqs as $faq) {
        if (
            !is_array($faq) ||
            !is_string($faq["q"] ?? null) ||
            !is_string($faq["a"] ?? null) ||
            trim($faq["q"]) === "" ||
            trim($faq["a"]) === "" ||
            strlen($faq["a"]) > 10000
        ) {
            fail("Mỗi câu hỏi cần có nội dung và câu trả lời.");
        }
    }
    db()->beginTransaction();
    foreach (["site" => $site, "faqs" => $faqs] as $key => $value) {
        query(
            "INSERT INTO site_content(key,data) VALUES(?,?::jsonb) ON CONFLICT(key) DO UPDATE SET data=EXCLUDED.data",
            [$key, json_encode($value, JSON_THROW_ON_ERROR)],
        );
    }
    db()->commit();
    respond(["ok" => true]);
}
