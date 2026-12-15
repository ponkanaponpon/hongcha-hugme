export const PAYMENT_METHODS = ["card", "promptpay", "bank", "cod"];

/**
 * สถานะแรกของคำสั่งซื้อ
 * เก็บเงินปลายทางยังไม่ได้รับเงินตอนสั่งซื้อ จึงเริ่มที่ "รอชำระเงิน" และถือว่าได้รับเงินเมื่อ "ส่งถึงแล้ว"
 */
export function initialOrderStatus(paymentMethod) {
  return paymentMethod === "cod" ? "pending" : "paid";
}

/** สถานะที่ผู้ดูแลเลือกได้ ขึ้นอยู่กับวิธีชำระเงินของคำสั่งซื้อนั้น */
export function orderStatusesFor(paymentMethod) {
  return [initialOrderStatus(paymentMethod), "shipped", "delivered", "cancelled"];
}
