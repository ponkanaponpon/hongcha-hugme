FROM node:20-alpine

RUN apk add --no-cache openssl

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .
RUN npx prisma generate

EXPOSE 4000

# ใช้ migrate deploy ไม่ใช่ db push เพราะโปรเจกต์มี prisma/migrations จริงแล้ว
# db push จะพยายาม drop คอลัมน์ที่ schema ไม่มีแล้ว (เช่น resetToken -> resetTokenHash)
# ซึ่งเป็นการทำข้อมูลหายโดยไม่ผ่าน migration ที่ตรวจทานไว้
CMD ["sh", "-c", "node prisma/ensure-baseline.js && npx prisma migrate deploy && node prisma/seed.js && node index.js"]
