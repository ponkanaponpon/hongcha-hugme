const translations = {
  th: {
    inStock: (count) => `พร้อมส่ง (เหลือ ${count.toLocaleString()} ชิ้น)`,
    lowStock: (count) => `เหลือน้อย (เหลือ ${count} ชิ้น)`,
    outOfStock: "สินค้าหมด",
  },
  en: {
    inStock: (count) => `In stock (${count.toLocaleString()} left)`,
    lowStock: (count) => `Low stock (${count} left)`,
    outOfStock: "Out of stock",
  },
};

export default translations;
