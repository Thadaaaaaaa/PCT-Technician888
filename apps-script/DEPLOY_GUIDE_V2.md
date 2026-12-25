# คู่มือการอัปเกรดหลังบ้าน Google Apps Script (`Code.gs`) — PCT v3.7 (7 Workbooks & Full Edit)

## สิ่งที่อัปเกรดใน `Code.gs` v3.7
1. **สถาปัตยกรรมแยก 7 ไฟล์ Google Sheets ตามแผนก (`WB1`–`WB7`) แบบไร้รอยต่อ (Zero-Downtime):**
   - **📗 WB1 (`Catalog`):** `ราคาและประวัติ`, `แพ็กเกจและประวัติ` — ฝ่ายราคาสินค้า/บริการ
   - **📘 WB2 (`Main Warehouse`):** `Warehouse_Stock`, `Stock_In_PO`, `Stock_Transfer_TF`, `Stock_Ledger`, `Vehicle_Cap_Config`, `Vehicles` — คลังกลางและราคาทุน
   - **📙 WB3 (`Field Jobs & QA`):** `Jobs_Header`, `Job_Items`, `Job_Material_Usage`, `Digital_Forms`, `Private_Feedback`, `Feishu_QA_Export`, `Jobs_Monthly_Summary` — ทีมตรวจงานและ QA
   - **📕 WB4 (`Knowledge Base`):** `Error_แอร์`..`Error_เครื่องดูดฝุ่น`, `Product_Specs`, `ข้อมูล_QA_*` — คลังความรู้ช่างและขนาดสินค้า
   - **🧾 WB5 (`Tax Invoices`):** `Documents_INV_RE`, `Tax_Invoice_Lines`, `Tax_Monthly_Summary` — ฝ่ายบัญชีและภาษีขาย
   - **🚚 WB6 (`Van Stock & Audit` — ใหม่):** `Vehicle_Stock_Balance`, `Stock_Audit` และแท็บแยกตามทะเบียนรถทุกคัน (`4ฒฌ3421` .. `4ฒญ4174`) — ให้ทีมตรวจนับสต็อกรถเปิดกรอกยอดนับจริงได้โดย**ไม่เห็นราคาทุนคลังกลางใน WB2**
   - **🔐 WB7 (`System Auth & Security` — ใหม่ เฉพาะ Manager):** `Users_Auth`, `Company_Config`, `Audit_Log` — แยกตารางรหัสผ่านและประวัติการแก้ไขออกจาก WB3 อย่างปลอดภัย (พร้อมซ่อนแท็บเดิมใน WB2/WB3 อัตโนมัติโดยไม่ลบข้อมูลเก่า)
2. **รองรับการแก้ไขข้อมูล (Full Edit APIs) พร้อมกระทบยอดสต็อกรถอัตโนมัติ:**
   - `adminUpdateJob` (Admin + Manager): แก้ไขเลข SO, วันที่, รถ, ช่าง, ข้อมูลลูกค้า, รายการคิดเงิน และยอดวัสดุใช้จริง พร้อมคืน/ตัดสต็อกรถอัตโนมัติ
   - `updateDocumentFull` (Admin + Manager): แก้ไขใบกำกับภาษี/ใบเสร็จ (วันที่, เลข SO, ลูกค้า/ที่อยู่/เลขผู้เสียภาษี, หมายเหตุ และรายการบรรทัดบิลพร้อมคำนวณ VAT 7% ใหม่)
   - `saveKnowledgeItem` / `deleteKnowledgeItem` (Admin + Manager): เพิ่ม/แก้ไข/ลบ Error Code, ขนาดสินค้า `Product_Specs` และคู่มือ QA ใน WB4 จากหน้าเว็บได้ทันที
   - `updateWarehouseSku`, `approveTransfer` (ปรับจำนวนอนุมัติจริงก่อนตัดคลัง), `saveVehicle` (แก้ไขข้อมูลรถเดิมได้) — สงวนสิทธิ์เฉพาะ **Manager (`ADMIN01`)**

---

## ขั้นตอนการอัปเดต `Code.gs` และจัดระเบียบครบ 7 ชีท (ใช้เวลา ~1 นาที)
1. ล็อกอินบัญชี Google ของ Manager (**`thada.konklang96@gmail.com`**)
2. เปิดโปรเจกต์ **Google Apps Script** ตัวเดิมของระบบ PCT แล้วคัดลอกโค้ดทั้งหมดจากไฟล์ [`apps-script/Code.gs`](./Code.gs) ไปวางทับ แล้วกด **Save (💾)**
3. กดปุ่ม **Deploy → Manage deployments → Edit (ไอคอนดินสอ) → Version: New version → Deploy**
   *(ใช้ URL `/exec` เดิม ไม่ต้องเปลี่ยนลิงก์บนมือถือช่างหรือแอดมิน และช่างหน้างานใช้งานต่อได้ทันทีโดยไม่สะดุด)*
4. เปิดหน้าเว็บ **`admin.html`** ล็อกอินด้วยบัญชี **Manager (`ADMIN01`)** → ไปที่เมนู **`⚙️ ตั้งค่า, Drive & ผู้ใช้`** → กดปุ่ม **`🗂️ สร้าง & จัดระเบียบครบ 7 ชีท (WB1–WB7)`** เพียงครั้งเดียว (หรือกด Run ฟังก์ชัน `setupV37Workbooks` ใน Apps Script ก็ได้เช่นกัน)
