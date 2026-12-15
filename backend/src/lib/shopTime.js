// ร้านใช้เวลาไทย (UTC+7 ไม่มีการปรับเวลาตามฤดูกาล) แต่ฐานข้อมูลและเซิร์ฟเวอร์เก็บเวลาเป็น UTC
// ถ้าตัดวันด้วย UTC ตรงๆ ออเดอร์ช่วงเที่ยงคืนถึง 7 โมงเช้าจะถูกนับเป็นของวันก่อนหน้า
const SHOP_UTC_OFFSET = "+07:00";
const SHOP_OFFSET_MS = 7 * 60 * 60 * 1000;

/** ชื่อเขตเวลาของร้าน ใช้ใน SQL */
export const SHOP_TIME_ZONE = "Asia/Bangkok";

/** วันที่ตามเวลาร้าน รูปแบบ yyyy-mm-dd */
export function toShopDate(date = new Date()) {
  return new Date(date.getTime() + SHOP_OFFSET_MS).toISOString().slice(0, 10);
}

/** แปลงค่าจาก query เป็น Date โดยถือว่าวันที่ล้วน (yyyy-mm-dd) คือเที่ยงคืนตามเวลาร้าน */
export function parseShopDate(raw) {
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00:00${SHOP_UTC_OFFSET}` : raw);
}
