-- เพิ่มสถานะบัญชีสำหรับการระงับ/คืนสถานะโดยผู้ดูแลระบบ (UC-1)
-- บัญชีเดิมทั้งหมดถือว่าใช้งานได้ตามปกติ

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true;
