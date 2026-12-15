// เนื้อหาในไฟล์นี้อธิบายตามที่ระบบทำงานจริง ถ้าแก้ค่าส่ง วิธีชำระเงิน หรือข้อมูลที่จัดเก็บ ต้องแก้ที่นี่ด้วย
const translations = {
  th: {
    breadcrumbHome: "หน้าแรก (Home)",
    menuLabel: "หัวข้อนโยบาย",
    contactHeading: "ติดต่อร้าน",
    topics: {
      shipping: {
        title: "นโยบายการจัดส่ง",
        sections: [
          {
            heading: "วิธีจัดส่งและค่าส่ง",
            items: [
              "จัดส่งปกติ ค่าส่ง 50 บาทต่อคำสั่งซื้อ คาดว่าจะได้รับใน 3-5 วันทำการ",
              "จัดส่งด่วน ค่าส่ง 100 บาทต่อคำสั่งซื้อ คาดว่าจะได้รับใน 1-2 วันทำการ",
              "รับที่ร้าน ไม่มีค่าส่ง รับสินค้าด้วยตัวเองที่สาขาเชียงใหม่",
            ],
          },
          {
            heading: "ตรวจสอบสถานะคำสั่งซื้อ",
            items: [
              "เข้าสู่ระบบ แล้วเปิดหน้าการชำระเงิน แท็บประวัติคำสั่งซื้อ",
              "สถานะมี 5 แบบ คือ รอชำระเงิน (เฉพาะเก็บเงินปลายทาง) ชำระเงินแล้ว จัดส่งแล้ว ส่งถึงแล้ว และยกเลิก",
            ],
          },
          {
            heading: "ก่อนยืนยันคำสั่งซื้อ",
            items: ["ตรวจชื่อ ที่อยู่ และเบอร์โทรศัพท์ให้ถูกต้อง เพราะแก้ไขเองบนเว็บไซต์ภายหลังไม่ได้ ถ้ากรอกผิดให้ติดต่อร้าน"],
          },
        ],
      },
      returns: {
        title: "การคืนสินค้า",
        sections: [
          {
            heading: "วิธีแจ้งคืนหรือแจ้งปัญหาสินค้า",
            items: [
              "เว็บไซต์ยังไม่มีระบบแจ้งคืนสินค้าออนไลน์ กรุณาติดต่อร้านโดยตรง",
              "แจ้งหมายเลขคำสั่งซื้อ (ขึ้นต้นด้วย TL-) และปัญหาที่พบ ถ้าสินค้าเสียหายให้ถ่ายรูปไว้ด้วย",
              "สอบถามเงื่อนไขกับร้านให้ชัดเจนก่อนส่งสินค้ากลับ",
            ],
          },
          {
            heading: "การยกเลิกคำสั่งซื้อ",
            items: ["ลูกค้ายกเลิกเองบนเว็บไซต์ไม่ได้ ต้องติดต่อให้ร้านยกเลิกให้ เมื่อยกเลิกแล้วสถานะในประวัติคำสั่งซื้อจะเปลี่ยนเป็น \"ยกเลิก\""],
          },
        ],
      },
      faq: {
        title: "คำถามที่พบบ่อย",
        sections: [
          { heading: "ต้องสมัครสมาชิกก่อนสั่งซื้อไหม", items: ["ต้องสมัคร แต่ดูสินค้าและหยิบใส่ตะกร้าได้โดยไม่ต้องเข้าสู่ระบบ"] },
          { heading: "ชำระเงินได้ทางใดบ้าง", items: ["บัตรเครดิต/เดบิต พร้อมเพย์ โอนผ่านบัญชีธนาคาร และเก็บเงินปลายทาง ขณะนี้เว็บไซต์อยู่ในโหมดทดสอบ จึงยังไม่มีการตัดเงินจริง"] },
          { heading: "ลืมรหัสผ่านต้องทำอย่างไร", items: ["ระบบยังส่งลิงก์ตั้งรหัสผ่านใหม่ทางอีเมลไม่ได้ กรุณาติดต่อร้าน"] },
          { heading: "ทำไมเขียนรีวิวไม่ได้", items: ["รีวิวได้เฉพาะสินค้าที่เคยสั่งซื้อ และคำสั่งซื้อนั้นไม่ถูกยกเลิก โดยรีวิวได้ 1 ครั้งต่อสินค้า 1 รายการ"] },
          { heading: "ทำไมสั่งได้ไม่ครบจำนวนที่ต้องการ", items: ["สั่งได้ไม่เกินจำนวนที่เหลือในสต๊อก ถ้าสินค้าไม่พอ ระบบจะบอกจำนวนที่เหลือให้ปรับในตะกร้า"] },
        ],
      },
      terms: {
        title: "เงื่อนไขการใช้งาน",
        sections: [
          {
            heading: "บัญชีผู้ใช้",
            items: [
              "กรอกข้อมูลให้ถูกต้อง และเก็บรหัสผ่านไว้เป็นความลับ",
              "อีเมล 1 อีเมลใช้สมัครได้ 1 บัญชี",
              "ร้านระงับบัญชีได้ บัญชีที่ถูกระงับจะเข้าสู่ระบบไม่ได้",
            ],
          },
          {
            heading: "การสั่งซื้อและชำระเงิน",
            items: [
              "ยอดที่ต้องชำระคือราคาสินค้า หักส่วนลด บวกค่าส่ง ตามที่แสดงก่อนยืนยันคำสั่งซื้อ",
              "คำสั่งซื้อจะสำเร็จเมื่อสินค้ามีพอในสต๊อกเท่านั้น",
              "เว็บไซต์อยู่ในโหมดทดสอบ การชำระเงินเป็นการจำลอง ไม่มีการตัดเงินจริง จึงไม่ควรกรอกหมายเลขบัตรจริง",
            ],
          },
          {
            heading: "รีวิวสินค้า",
            items: ["รีวิวและชื่อของผู้เขียนจะแสดงให้ทุกคนที่เข้าเว็บไซต์เห็น", "ร้านลบรีวิวได้"],
          },
        ],
      },
      privacy: {
        title: "นโยบายความเป็นส่วนตัว",
        sections: [
          {
            heading: "ข้อมูลที่เว็บไซต์จัดเก็บ",
            items: [
              "บัญชี: ชื่อ อีเมล เบอร์โทรศัพท์ และรหัสผ่านที่เข้ารหัสแบบย้อนกลับไม่ได้",
              "การสั่งซื้อ: ชื่อผู้รับ ที่อยู่ เบอร์โทรศัพท์ อีเมล รายการสินค้า และยอดเงิน",
              "ที่อยู่และวิธีชำระเงินที่คุณเลือกบันทึกไว้ สำหรับบัตรจะเก็บเฉพาะเลข 4 ตัวท้ายและวันหมดอายุ",
              "คะแนนและความเห็นที่คุณรีวิว",
            ],
          },
          {
            heading: "ข้อมูลในเบราว์เซอร์ของคุณ",
            items: ["เว็บไซต์เก็บสถานะการเข้าสู่ระบบ สินค้าในตะกร้า และภาษาที่เลือกไว้ในเบราว์เซอร์ เพื่อให้ใช้งานต่อได้เมื่อกลับมาอีกครั้ง"],
          },
          {
            heading: "การใช้และการเข้าถึงข้อมูล",
            items: [
              "ใช้เพื่อดูแลบัญชี จัดเตรียมและจัดส่งคำสั่งซื้อ และทำรายงานการขายของร้าน",
              "ผู้ดูแลร้านเห็นข้อมูลสมาชิกและคำสั่งซื้อได้ ส่วนผู้เยี่ยมชมทั่วไปเห็นเฉพาะรีวิวและชื่อของผู้เขียน",
              "เว็บไซต์โหลดแบบอักษรจาก Google Fonts ทำให้ Google ได้รับหมายเลข IP ของเครื่องที่เปิดเว็บไซต์",
            ],
          },
          {
            heading: "การแก้ไขและลบข้อมูล",
            items: [
              "แก้ไขข้อมูลส่วนตัวและที่อยู่ได้ที่หน้าบัญชีของฉัน และลบวิธีชำระเงินได้ที่หน้าการชำระเงิน",
              "ถ้าต้องการลบบัญชี กรุณาติดต่อร้าน เพราะยังลบเองบนเว็บไซต์ไม่ได้",
            ],
          },
        ],
      },
    },
  },
  en: {
    breadcrumbHome: "Home",
    menuLabel: "Policy topics",
    contactHeading: "Contact the shop",
    topics: {
      shipping: {
        title: "Shipping Policy",
        sections: [
          {
            heading: "Delivery options and fees",
            items: [
              "Standard delivery: 50 baht per order, estimated to arrive in 3-5 business days",
              "Express delivery: 100 baht per order, estimated to arrive in 1-2 business days",
              "Self pick-up: free, collect in person at our Chiang Mai branch",
            ],
          },
          {
            heading: "Checking your order status",
            items: [
              "Log in, then open the Payment page and choose the Order History tab",
              "There are five statuses: Awaiting payment (cash on delivery only), Paid, Shipped, Delivered and Cancelled",
            ],
          },
          {
            heading: "Before you confirm",
            items: ["Check your name, address and phone number. They cannot be changed on the website after you order, so contact the shop if something is wrong."],
          },
        ],
      },
      returns: {
        title: "Refund Policy",
        sections: [
          {
            heading: "Returning an item or reporting a problem",
            items: [
              "The website does not have an online return form yet. Please contact the shop directly.",
              "Give your order number (it starts with TL-) and describe the problem. If the item is damaged, take photos.",
              "Confirm the conditions with the shop before sending anything back.",
            ],
          },
          {
            heading: "Cancelling an order",
            items: ["You cannot cancel an order yourself on the website. Contact the shop to cancel it. The status in your order history will then change to \"Cancelled\"."],
          },
        ],
      },
      faq: {
        title: "FAQs",
        sections: [
          { heading: "Do I need an account to order?", items: ["Yes, but you can browse and add items to your cart without logging in."] },
          { heading: "How can I pay?", items: ["Credit or debit card, PromptPay, bank transfer, or cash on delivery. The website is currently in test mode, so no real money is charged."] },
          { heading: "What if I forget my password?", items: ["The system cannot email password reset links yet. Please contact the shop."] },
          { heading: "Why can't I write a review?", items: ["You can only review products you have ordered, as long as the order was not cancelled. Each product can be reviewed once."] },
          { heading: "Why can't I order the quantity I want?", items: ["You cannot order more than we have in stock. If there is not enough, the website shows how many are left so you can adjust your cart."] },
        ],
      },
      terms: {
        title: "Terms of Service",
        sections: [
          {
            heading: "Your account",
            items: [
              "Provide accurate information and keep your password private",
              "Each email address can be used for one account",
              "The shop can suspend an account. A suspended account cannot log in.",
            ],
          },
          {
            heading: "Orders and payment",
            items: [
              "The amount due is the product price, less any discount, plus shipping, as shown before you confirm",
              "An order only goes through if there is enough stock",
              "The website is in test mode. Payments are simulated and no real money is charged, so please do not enter a real card number.",
            ],
          },
          {
            heading: "Reviews",
            items: ["Your review and your name are visible to everyone who visits the website", "The shop can remove reviews"],
          },
        ],
      },
      privacy: {
        title: "Privacy Policy",
        sections: [
          {
            heading: "What the website stores",
            items: [
              "Account: name, email, phone number, and a one-way hash of your password",
              "Orders: recipient name, address, phone number, email, items and amounts",
              "Addresses and payment methods you choose to save. For cards, only the last 4 digits and the expiry date are kept.",
              "The ratings and comments in your reviews",
            ],
          },
          {
            heading: "Data in your browser",
            items: ["The website keeps your login session, cart items and chosen language in your browser so you can pick up where you left off."],
          },
          {
            heading: "How data is used and who can see it",
            items: [
              "It is used to run your account, prepare and deliver orders, and produce the shop's sales reports",
              "Shop administrators can see member and order details. Visitors only see reviews and the reviewer's name.",
              "The website loads its font from Google Fonts, so Google receives the IP address of the device you use",
            ],
          },
          {
            heading: "Changing or deleting your data",
            items: [
              "You can edit your profile and addresses on the My Account page, and delete payment methods on the Payment page",
              "To delete your account, contact the shop. This cannot be done on the website yet.",
            ],
          },
        ],
      },
    },
  },
};

export default translations;
