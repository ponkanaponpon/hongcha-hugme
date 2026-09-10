const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

async function request(path, { method = "GET", body, token } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบว่า backend กำลังทำงานอยู่");
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // แนบ status และ body ไปกับ error ด้วย เพราะบาง endpoint ส่งรายละเอียดที่หน้าจอต้องใช้
    // (เช่น 409 ตอนสต๊อกไม่พอ จะบอกมาว่าสินค้าไหนขาดและเหลือเท่าไหร่)
    const error = new Error(data.error || "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง");
    error.status = res.status;
    error.data = data;
    throw error;
  }
  return data;
}

export const api = {
  get: (path, token) => request(path, { token }),
  post: (path, body, token) => request(path, { method: "POST", body, token }),
  patch: (path, body, token) => request(path, { method: "PATCH", body, token }),
  del: (path, token) => request(path, { method: "DELETE", token }),
};
