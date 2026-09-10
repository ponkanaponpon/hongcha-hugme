-- หนึ่งคนรีวิวสินค้าหนึ่งชิ้นได้ครั้งเดียว (UC-10)
-- ถ้าในฐานข้อมูลมีรีวิวซ้ำอยู่แล้ว การเพิ่ม unique constraint จะล้มเหลว
-- จึงต้องลบตัวซ้ำทิ้งก่อน โดยเก็บรีวิวล่าสุดของแต่ละคู่ (userId, productId) ไว้

DELETE FROM "Review" r
USING "Review" newer
WHERE r."userId" = newer."userId"
  AND r."productId" = newer."productId"
  AND (
    r."createdAt" < newer."createdAt"
    OR (r."createdAt" = newer."createdAt" AND r."id" < newer."id")
  );

-- CreateIndex
CREATE UNIQUE INDEX "Review_userId_productId_key" ON "Review"("userId", "productId");
