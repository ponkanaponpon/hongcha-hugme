-- ซ่อมประวัติ migration ที่ขาดหายไป
-- คอลัมน์ images/flavors ถูกเพิ่มเข้า schema.prisma ตอนที่ยังใช้ prisma db push
-- จึงไม่เคยมีไฟล์ migration รองรับ ทำให้ฐานข้อมูลที่สร้างใหม่จาก migrate deploy ขาดสองคอลัมน์นี้

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "flavors" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "images" TEXT[] DEFAULT ARRAY[]::TEXT[];
