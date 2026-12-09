# ระบบติดตามและวิเคราะห์งานสนับสนุนเครือข่าย รพ.สต. (Lab & ทะเบียนเบิกยา)

Interactive Analytics Dashboard สำหรับติดตามและประมวลผลข้อมูลการสนับสนุน 2 ระบบ:
1. **รายการสนับสนุนส่งสิ่งส่งตรวจทางห้องปฏิบัติการ (Lab Support)**
2. **ทะเบียนเบิกยาที่ไม่มีใช้ใน รพ.สต. (Drug Support)**

---

## 1. การตั้งค่า Google Apps Script (คงความเป็นส่วนตัวของ Google Sheets)

1. เข้าสู่บัญชี Google ที่เป็นเจ้าของไฟล์ Google Sheets ทั้ง 2 ไฟล์ แล้วเปิด [Google Apps Script](https://script.google.com)
2. สร้างโปรเจกต์ใหม่ แล้วคัดลอกโค้ดทั้งหมดจาก [`apps-script/Code.gs`](apps-script/Code.gs) ไปวางแทนที่โค้ดเดิม
3. ไปที่ **Project Settings (รูปเฟือง)** → **Script Properties** → เพิ่มค่าต่อไปนี้:
   - `AUTH_SALT` : ข้อความสุ่มยาว 32 ตัวขึ้นไป (ใช้ผสมกับรหัสผ่านก่อนแฮช)
   - `AUTH_ITERATIONS` : จำนวนรอบแฮช (เริ่มที่ `5000`)
   - `SETUP_USERNAME` / `SETUP_PASSWORD` : ใส่ชั่วคราวเพื่อสร้างค่าแฮช
   - รันฟังก์ชัน `buildSetupHashes` ใน Apps Script หนึ่งครั้ง แล้วนำผลไปใส่ `APP_USERNAME_HASH` และ `APP_PASSWORD_HASH`
   - ลบ `SETUP_USERNAME` และ `SETUP_PASSWORD` ออกหลังตั้งค่าเสร็จ (ฟังก์ชันลบ `SETUP_PASSWORD` ให้อัตโนมัติ)
4. กด **Deploy** → **New deployment** → เลือกประเภท **Web app**:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
5. คัดลอก **Web app URL** (`https://script.google.com/macros/s/.../exec`) เก็บไว้ใช้ในขั้นตอนถัดไป

### การรองรับปีงบประมาณถัดไป (1 ต.ค. – 30 ก.ย.)
- หากบันทึกข้อมูลต่อเนื่องในชีทเดิม: ระบบเว็บแอปจะแยก **ปีงบประมาณ พ.ศ.** ให้อัตโนมัติจากคอลัมน์ `วันที่ดำเนินการ`
- หากขึ้นปีงบประมาณใหม่แล้วสร้างไฟล์ Google Sheets แยก: เพียงเพิ่มข้อมูล `spreadsheetId` และ `gid` ของปีงบประมาณใหม่ในตัวแปร `FISCAL_YEAR_SOURCES` ภายใน `apps-script/Code.gs` แล้วกด **Deploy → Manage deployments → แก้ไขเป็น New version** โดยไม่ต้องแก้โค้ดหน้าเว็บ

---

## 2. การตั้งค่า Username / Password และขึ้นระบบ GitHub Pages (Public Repo)

เพื่อความปลอดภัยเมื่อใช้ Public Repository **ห้ามใส่รหัสผ่านลงในโค้ด** และไฟล์ที่ deploy ขึ้น Pages จะไม่เก็บรหัสหรือคีย์ใด ๆ ไว้เลย:

1. เปิด Repository บน GitHub → ไปที่ **Settings** → **Pages** → เลือก Source เป็น **GitHub Actions**
2. ไปที่ **Settings** → **Secrets and variables** → **Actions** → เพิ่ม secret **เพียง 1 รายการ**:
   - `APPS_SCRIPT_URL` : Web App URL ที่ได้จาก Google Apps Script
3. ชื่อผู้ใช้และรหัสผ่านเก็บเป็นค่าแฮชใน **Script Properties ของ Apps Script** (ไม่อยู่บน GitHub) ตามข้อ 1 — แนะนำรหัสผ่านสุ่มยาว 24 ตัวขึ้นไป เพราะตรวจรหัสได้ไม่เกิน 5 ครั้งต่อชั่วโมง
4. เมื่อ push ขึ้นสาขา `main` ระบบจะ build แล้วตรวจว่าไม่มีชื่อตัวแปรลับหลงเหลือในไฟล์ที่ deploy ก่อนอัปโหลด
5. token ที่ได้จากการเข้าสู่ระบบมีอายุ 60 นาทีเท่ากับข้อมูลชั่วคราวบนหน้าเว็บ เมื่อหมดอายุต้องเข้าสู่ระบบใหม่

---

## 3. การรันทดสอบในเครื่อง (Local Development)

```bash
npm install
npm test
npm run dev
```

*(ในโหมด Development หากยังไม่ได้สร้างไฟล์ `.env.local` สามารถทดลองเข้าสู่ระบบด้วยชุดข้อมูลตัวอย่างในเครื่องได้)*
