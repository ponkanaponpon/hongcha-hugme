-- อีเมลไม่สนตัวพิมพ์เล็ก/ใหญ่ ตั้งแต่นี้ระบบเก็บเป็นตัวพิมพ์เล็กเสมอ
-- แปลงบัญชีเดิมให้ตรงกัน ยกเว้นบัญชีที่ถ้าแปลงแล้วจะซ้ำกับบัญชีอื่น (ปล่อยไว้ ระบบล็อกอินยังหาเจอแบบไม่สนตัวพิมพ์)
UPDATE "User" AS u
SET "email" = lower(trim(u."email"))
WHERE u."email" <> lower(trim(u."email"))
  AND NOT EXISTS (
    SELECT 1
    FROM "User" AS other
    WHERE other."id" <> u."id"
      AND lower(trim(other."email")) = lower(trim(u."email"))
  );
