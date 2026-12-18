# โฮงชาฮักมี (HongCha Hugme)

เว็บไซต์ร้านขายชาออนไลน์ พร้อมระบบตะกร้าสินค้า, checkout (จำลองการชำระเงิน), รีวิวสินค้า และระบบสมาชิกที่ใช้งานได้จริง

## Requirements

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (รวม Docker Compose มาให้แล้ว)

## เริ่มต้นใช้งาน

### 1. สร้างไฟล์ `.env` (ทำครั้งแรกครั้งเดียว)

คัดลอกไฟล์ตัวอย่างในโฟลเดอร์โปรเจกต์:

```bash
cp .env.example .env            # macOS / Linux / Git Bash
Copy-Item .env.example .env     # Windows PowerShell
```

จากนั้นเปิด `.env` แล้วเปลี่ยนค่าตัวอย่างเป็นค่าของตัวเอง ถ้าไม่มีไฟล์นี้ `docker compose` จะหยุดพร้อมแจ้งว่าขาดค่าใด

| ค่า | ต้องใส่ไหม | รายละเอียด |
| --- | --- | --- |
| `POSTGRES_PASSWORD` | ต้องใส่ | รหัสผ่านฐานข้อมูล ใช้เฉพาะตัวอักษรอังกฤษและตัวเลข เพราะค่านี้ถูกนำไปต่อใน URL ของฐานข้อมูล |
| `JWT_SECRET` | ต้องใส่ | อย่างน้อย 32 ตัวอักษร |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | ไม่บังคับ | บัญชีแอดมินเริ่มต้น รหัสผ่านอย่างน้อย 12 ตัวอักษร ถ้าไม่ใส่จะไม่มีบัญชีที่เข้าแผงควบคุมได้ |

### 2. รันระบบ

```bash
docker compose up --build
```

รอสักครู่ (ครั้งแรกจะโหลด image ประมาณ 2-3 นาที ครั้งต่อไปจะเร็วขึ้นมาก) ระบบจะสร้างฐานข้อมูลและใส่ข้อมูลสินค้าตัวอย่างให้อัตโนมัติ จากนั้นเปิดเบราว์เซอร์ไปที่:

```
http://localhost:8090
```

ถ้าเครื่องนี้ติดตั้ง PostgreSQL ไว้แล้ว ให้หยุด service ของ PostgreSQL ก่อน เพราะใช้พอร์ต 5432 เหมือนกัน

## รันบน Windows โดยไม่ใช้ Docker

ต้องมี [Node.js](https://nodejs.org/) 20.19 ขึ้นไป และ [PostgreSQL](https://www.postgresql.org/download/windows/) 16

ตั้งค่าครั้งแรก:

1. สร้างฐานข้อมูลชื่อ `hongcha`
2. คัดลอก `backend/.env.example` เป็น `backend/.env` แล้วใส่ `DATABASE_URL`, `JWT_SECRET` และบัญชีแอดมิน
3. รันคำสั่งต่อไปนี้จากโฟลเดอร์โปรเจกต์

```bash
cd backend
npm ci
npx prisma generate
npx prisma migrate deploy
npx prisma db seed
cd ../frontend
npm ci
```

ครั้งต่อไปดับเบิลคลิก `start-local.cmd` ระบบจะเปิดเบราว์เซอร์ที่ http://localhost:5173 ให้ ถ้าจะหยุดให้ปิดหน้าต่าง "HongCha API" และ "HongCha Web"

## คำสั่งที่ใช้บ่อย (Docker)

```bash
docker compose up -d          # รันแบบ background
docker compose logs -f        # ดู log แบบ real-time
docker compose down           # ปิดการทำงานทั้งหมด
docker compose down -v        # ปิด + ล้างข้อมูลในฐานข้อมูลทั้งหมด (เริ่มใหม่)
```

## ลืมรหัสผ่านแอดมิน

หน้า "ลืมรหัสผ่าน" ใช้กับบัญชีแอดมินไม่ได้ ให้ตั้งรหัสใหม่ด้วยสคริปต์นี้แทน ระบบจะถามรหัสใหม่สองครั้งโดยไม่แสดงบนจอ (อย่างน้อย 12 ตัวอักษร)

```bash
docker compose exec backend node scripts/reset-admin-password.js admin@example.com   # รันด้วย Docker
cd backend && node scripts/reset-admin-password.js admin@example.com                 # รันบน Windows โดยไม่ใช้ Docker
```

ถ้าหน้าต่างที่ใช้ถามรหัสไม่ได้ (เช่น Git Bash) ให้ใส่รหัสใหม่ต่อท้ายคำสั่ง หรือรันใน Command Prompt / PowerShell แทน

## หมายเหตุสำหรับ Demo

- **การชำระเงินเป็นการจำลอง** ไม่ได้ต่อ payment gateway จริง — ใช้เลขบัตรอะไรก็ได้ (อย่างน้อย 12 หลัก) เพื่อทดสอบ ถ้าอยากทดสอบกรณี "บัตรถูกปฏิเสธ" ให้ใช้เลขบัตรที่ลงท้ายด้วย `0002`
- ปุ่มล็อกอินด้วย Google/Facebook เป็น **โหมดทดลอง** สร้างบัญชีทดสอบให้อัตโนมัติ ยังไม่ได้เชื่อมต่อ OAuth จริง
- **ลืมรหัสผ่าน** ยังไม่มีการส่งอีเมลจริง หน้าเว็บจะแจ้งให้ติดต่อร้าน
- สลับภาษาไทย/อังกฤษได้จากเมนู "บัญชีของฉัน" มุมขวาบนหลังล็อกอิน
