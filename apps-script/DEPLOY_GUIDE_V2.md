# คู่มือการติดตั้งและอัปเกรดระบบ PCT Technician & Back-Office v2.0

## ขั้นตอนที่ 1: อัปเดต Google Apps Script (`Code.gs`) ภายใต้บัญชี Manager
1. ล็อกอินบัญชี Google ของ Manager (**`thada.konklang96@gmail.com`**)
2. เปิดโปรเจกต์ Google Apps Script เดิม แล้วนำโค้ดจากไฟล์ `apps-script/Code.gs` ไปวางแทนที่
3. เลือกฟังก์ชัน **`setupV2Schema`** จากเมนูด้านบนแล้วกด **Run (เรียกใช้)** 1 ครั้ง — สคริปต์จะดำเนินการอัตโนมัติ (ปลอดภัย ไม่ลบข้อมูลเดิม):
   - อัปเกรด `ADMIN01` ใน `Users_Auth` เป็นสิทธิ์ **`MANAGER`**
   - แก้บั๊ก `COMPANY_TAX_ID` เป็นข้อความ `'0105568165636`
   - ตั้งค่า `ORDER_PREFIX = ASTH`, `ORDER_LENGTH = 18`, `MANAGER_DRIVE_EMAIL = thada.konklang96@gmail.com`
   - สร้างไฟล์ **Workbook 5 (Tax Invoices & Receipts)** ใหม่แยกต่างหาก พร้อมบันทึกลิงก์เข้า `Company_Config`
   - เพิ่มคอลัมน์ราคาทุน (`WH_Unit_Cost`, `Van_Unit_Cost`, `Unit_Cost_Snapshot`, `Line_Cost`), แท็บ `Private_Feedback` (WB3) และ `Product_Specs` (WB4)
4. กด **Deploy → Manage deployments → Edit (รูปดินสอ) → New version → Deploy** (ใช้ URL `/exec` เดิมได้เลย ไม่ต้องเปลี่ยนลิงก์บนมือถือช่าง!)

## ขั้นตอนที่ 2: อัปเดตความปลอดภัย WB1 (แนะนำให้ทำทันที)
- เปิดไฟล์ WB1 (`ราคากลางและประวัติการเปลี่ยนแปลง`) → กดปุ่ม **Share** → เปลี่ยนสิทธิ์ **Anyone with the link** จาก **Editor** เป็น **Restricted** หรือ **Viewer** เพื่อป้องกันบุคคลภายนอกแก้ไขราคาขาย

## ขั้นตอนที่ 3: อัปเดตหน้าเว็บขึ้น GitHub Pages
```powershell
cd "D:\PCT AI CRM\PCT_Technician888"
git status
git add .
git commit -m "Upgrade PCT Technician & Admin to v2.0"
git push origin main
```
*(หากต้องการอัปเดตไฟล์ APK สามารถรัน GitHub Actions build APK จากโฟลเดอร์ `android-v4` ได้ตามปกติ)*
