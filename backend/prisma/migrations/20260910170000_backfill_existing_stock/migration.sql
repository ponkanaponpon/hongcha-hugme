-- ใส่สต๊อกตั้งต้นให้สินค้าที่มีอยู่ก่อนระบบสต๊อกจะถูกเพิ่ม
-- คอลัมน์ stock ถูกเพิ่มด้วย DEFAULT 0 ทำให้สินค้าเดิมทุกชิ้นกลายเป็น "สินค้าหมด" ทันทีที่ deploy
-- และหน้าร้านจะสั่งซื้ออะไรไม่ได้เลยจนกว่าผู้ดูแลจะเข้าไปตั้งค่าเอง
-- migration นี้จึงเติมจำนวนตั้งต้นไว้ให้ก่อน แล้วผู้ดูแลค่อยแก้เป็นจำนวนจริงภายหลัง
--
-- แตะเฉพาะสินค้าที่ยังไม่เคยมีการเคลื่อนไหวสต๊อกเลย เพื่อไม่ให้เขียนทับจำนวนจริง
-- ถ้า migration นี้ถูกรันซ้ำหรือรันบนฐานข้อมูลที่ตั้งค่าไปแล้ว

UPDATE "Product" p
SET "stock" = 100
WHERE p."stock" = 0
  AND NOT EXISTS (
    SELECT 1 FROM "StockMovement" m WHERE m."productId" = p."id"
  );

-- ทุกจำนวนในสต๊อกต้องอธิบายที่มาได้ ไม่งั้นยอดรับเข้าในรายงานจะไม่ตรงกับยอดคงเหลือ
INSERT INTO "StockMovement" ("productId", "delta", "reason", "note", "createdAt")
SELECT p."id", p."stock", 'purchase', 'สต๊อกตั้งต้นตอนเริ่มใช้ระบบจัดการสต๊อก', CURRENT_TIMESTAMP
FROM "Product" p
WHERE p."stock" > 0
  AND NOT EXISTS (
    SELECT 1 FROM "StockMovement" m WHERE m."productId" = p."id"
  );
