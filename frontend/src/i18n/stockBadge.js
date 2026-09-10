const translations = {
  th: {
    inStock: "พร้อมส่ง",
    lowStock: (count) => `เหลือน้อย (เหลือ ${count} ชิ้น)`,
    outOfStock: "สินค้าหมด",
  },
  en: {
    inStock: "In stock",
    lowStock: (count) => `Low stock (${count} left)`,
    outOfStock: "Out of stock",
  },
};

export default translations;
