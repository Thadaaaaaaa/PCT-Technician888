/**
 * PCT v2 — Mobile Technician App (7-Step Paperless Field Workflow)
 * Features:
 *  - Strict Order Number validation (ASTH + 14 digits = 18 chars, Admin-configurable)
 *  - Step 2 Separate Pre-Install Risk Waiver + Custom Risk Notes + Pre-Save (Local + Cloud)
 *  - 100% 3-Language UI & Documents (TH / EN / ZH)
 *  - Continuous IndexedDB Auto-Save & Offline Sync Queue (35-50+ Concurrent Ready)
 *  - Lock-Free Per-File Media Upload with Progress Bar
 *  - Dual Camera + Gallery Upload for Payment Slip, Survey Photo & Closing Photos
 *  - Private Customer Improvement Feedback (Locked & Hidden from Technician -> Back-Office Only)
 *  - Date-Grouped Drafts & Job History with Search + Customer Summary Preview in Edit Modal
 *  - Xiaomi Smart Home Thailand Product Dimensions & Specs in Knowledge Base (5 categories)
 */
(function () {
  'use strict';

  /* ============================================================
   * PRODUCT-SPECIFIC CHECKLISTS & PHOTO SLOTS (TH / EN / ZH)
   * ============================================================ */
  const CHECKLIST_BY_PRODUCT = {
    air: [
      { id: 'ac_level',   th: 'ติดตั้งคอยล์เย็น (IDU) และคอยล์ร้อน (ODU) ได้ระดับน้ำและเว้นระยะตามมาตรฐาน', en: 'IDU & ODU installed level with standard clearance', zh: '室内外机安装水平且预留间距达标' },
      { id: 'ac_ground',  th: 'ต่อสายดินและเบรกเกอร์ปลอดภัยแน่นหนา', en: 'Ground wire & circuit breaker secured safely', zh: '接地线与空开连接牢固安全' },
      { id: 'ac_vacuum',  th: 'แวคคั่มระบบผ่านแอปและตรวจเช็กรั่วซึมน้ำยา/ท่อน้ำทิ้งเรียบร้อย', en: 'Vacuumed via app & refrigerant/drain leak check passed', zh: 'App抽真空及冷媒/排水检漏通过' },
      { id: 'ac_cool',    th: 'ทดสอบเดินเครื่อง 16°C เย็นปกติ ไม่มีเสียงดังหรือน้ำหยด', en: 'Test run at 16°C normal cooling, no abnormal noise/leaks', zh: '16°C制冷试机正常，无异响或漏水' },
      { id: 'ac_mihome',  th: 'เชื่อมต่อแอป Mi Home (Xiaomi Home) สำเร็จ', en: 'Connected to Mi Home (Xiaomi Home) app successfully', zh: '已成功连接米家 (Mi Home) App' },
      { id: 'ac_clean',   th: 'เก็บขยะ ทำความสะอาดพื้นที่ และแนะนำการใช้งานลูกค้าเรียบร้อย', en: 'Area cleaned and operation explained to customer', zh: '清理现场并向客户演示操作' }
    ],
    washer: [
      { id: 'wm_bolts',   th: 'ถอดน็อตล็อกถังซักด้านหลังครบทั้ง 4 ตัว และใส่จุกปิดรูเรียบร้อย', en: 'Removed all 4 rear transit bolts and installed hole caps', zh: '已拆除背部全部4颗运输螺栓并装好堵盖' },
      { id: 'wm_level',   th: 'ปรับขาตั้งเครื่องซักผ้าได้ระดับน้ำ แน่นหนา ไม่โยกคลอน', en: 'Leveled washer feet firmly with spirit level (no wobble)', zh: '洗衣机底脚调平锁紧，机身稳固无晃动' },
      { id: 'wm_pipe',    th: 'การต่อท่อและก๊อกน้ำ (ท่อน้ำเข้า ก๊อกน้ำ และท่อน้ำทิ้ง) แน่นหนา ไม่มีน้ำรั่วซึม', en: 'Water pipes, faucet & drain hose secured tightly with zero leaks', zh: '进水管、水龙头与排水管连接牢固无渗漏' },
      { id: 'wm_run',     th: 'ทดสอบการทำงานของเครื่อง (เติมน้ำ/ซัก/ปั่นหมาด) ปกติ ไม่มีเสียงหรือสั่นผิดปกติ', en: 'Test run (fill/wash/spin) normal, no abnormal vibration', zh: '进水/洗涤/脱水试机正常，无异常震动异响' },
      { id: 'wm_mihome',  th: 'เชื่อมต่อแอป Mi Home (Xiaomi Home) สำเร็จ', en: 'Connected to Mi Home (Xiaomi Home) app successfully', zh: '已成功连接米家 (Mi Home) App' },
      { id: 'wm_clean',   th: 'ทำความสะอาดพื้นที่และแนะนำการใช้งานลูกค้าเรียบร้อย', en: 'Area cleaned and operation explained to customer', zh: '清理现场并向客户演示操作' }
    ],
    fridge: [
      { id: 'fr_level',   th: 'จัดวางตำแหน่งตู้เย็นและปรับขาตั้งหน้าให้ได้ระดับ ไม่โยกคลอน', en: 'Positioned refrigerator & leveled front feet firmly', zh: '冰箱摆放就位并调平前脚稳固' },
      { id: 'fr_gap',     th: 'เว้นระยะระบายความร้อนซ้าย-ขวา-หลัง-บน และตรวจการเปิดประตูเรียบร้อย', en: 'Verified ventilation clearance & smooth door swing', zh: '核查散热预留间距及开门顺畅无磕碰' },
      { id: 'fr_wait',    th: 'แจ้งลูกค้าตั้งทิ้งไว้ 4–6 ชม. ก่อนเสียบปลั๊ก (หรือตรวจการทำงานเมื่อพร้อม)', en: 'Advised 4–6 hr settle time before power-on', zh: '已告知客户静置4–6小时后再通电' },
      { id: 'fr_mihome',  th: 'เชื่อมต่อแอป Mi Home (Xiaomi Home) / แนะนำการตั้งอุณหภูมิ', en: 'Connected Mi Home app & explained temperature settings', zh: '连接米家 App 并演示温度调节' },
      { id: 'fr_clean',   th: 'ทำความสะอาดตัวเครื่อง/พื้นที่ และส่งมอบงานเรียบร้อย', en: 'Cleaned unit & area and handed over to customer', zh: '清理机身与现场并完成交付' }
    ],
    tv: [
      { id: 'tv_mount',   th: 'ยึดขาแขวนผนัง (VESA) หรือประกอบขาตั้งแน่นหนา ได้ระดับน้ำ', en: 'Wall mount (VESA) or stand installed level & secure', zh: '壁挂架 (VESA) 或底座安装水平牢固' },
      { id: 'tv_screen',  th: 'ทดสอบเปิดหน้าจอ ตรวจภาพ/สี/เสียง และพอร์ตเชื่อมต่อปกติ', en: 'Verified screen display, audio, and ports working normally', zh: '开机检测画面、音效及接口均正常' },
      { id: 'tv_wifi',    th: 'เชื่อมต่อ Wi-Fi, จับคู่รีโมท และตั้งค่าเริ่มต้นเรียบร้อย', en: 'Connected Wi-Fi, paired remote, and completed initial setup', zh: '已连接 Wi-Fi、配对遥控器并完成初始设置' },
      { id: 'tv_clean',   th: 'เก็บสายไฟ ทำความสะอาดพื้นที่ และแนะนำการใช้งานลูกค้า', en: 'Tidied cables, cleaned area, and guided customer', zh: '整理线缆、清理现场并指导客户使用' }
    ],
    vacuum: [
      { id: 'vc_dock',    th: 'วางแท่น Omni/ชาร์จชิดผนังพื้นเรียบ เว้นระยะข้างและหน้าตามมาตรฐาน', en: 'Placed dock flat against wall with recommended clearance', zh: '基站靠墙平放且两侧及前方净空达标' },
      { id: 'vc_mihome',  th: 'เชื่อมต่อแอป Mi Home (Wi-Fi 2.4GHz) และอัปเดตสถานะออนไลน์สำเร็จ', en: 'Connected Mi Home app (2.4GHz Wi-Fi) successfully', zh: '已成功连接米家 App (2.4GHz Wi-Fi)' },
      { id: 'vc_test',    th: 'ทดสอบเดินเครื่องและสั่งกลับแท่นชาร์จ/ซักผ้าถูพื้นทำงานปกติ', en: 'Tested cleaning run & auto-return to dock successfully', zh: '试机清扫及自动回充/洗拖布均正常' },
      { id: 'vc_clean',   th: 'เก็บกล่อง ทำความสะอาดพื้นที่ และแนะนำการดูแลถังน้ำ/ถุงฝุ่น', en: 'Cleaned area & explained water tank/dust bag care', zh: '清理现场并说明水箱/尘袋维护方式' }
    ],
    oow: [
      { id: 'oow_diag',   th: 'ตรวจสอบอาการเสียและแจ้งรายละเอียดค่าซ่อม/อะไหล่ให้ลูกค้าทราบแล้ว', en: 'Diagnosed fault & explained repair/parts cost clearly', zh: '已排查故障并向客户说明维修及配件费用' },
      { id: 'oow_fix',    th: 'ดำเนินการซ่อม/เปลี่ยนอะไหล่ตามมาตรฐานความปลอดภัยเรียบร้อย', en: 'Completed repair/part replacement safely to standard', zh: '已按安全规范完成维修/更换配件' },
      { id: 'oow_test',   th: 'ทดสอบเดินเครื่องหลังซ่อม ทำงานปกติ ไม่มีเสียงหรือการรั่วซึม', en: 'Post-repair test run passed normally without leaks/noise', zh: '修后试机运行正常，无异响或渗漏' },
      { id: 'oow_clean',  th: 'ทำความสะอาดพื้นที่และส่งมอบงานเรียบร้อย', en: 'Cleaned work area and handed over to customer', zh: '清理现场并交付客户' }
    ]
  };

  function getChecklistItems() {
    const cat = ($('j-category') && $('j-category').value) || 'air';
    return CHECKLIST_BY_PRODUCT[cat] || CHECKLIST_BY_PRODUCT.air;
  }

  const RISK_WAIVER_BY_PRODUCT = {
    air: {
      label: { th: 'เครื่องปรับอากาศ', en: 'Air Conditioner', zh: '空调' },
      items: [
        { id: 'ac_wall',    th: 'โครงสร้างผนังไม่แข็งแรง / ผนังมวลเบา / ผนังพรุน อาจเกิดรอยร้าวหรือความเสียหายขณะเจาะ', en: 'Weak/hollow wall structure may crack during drilling', zh: '墙体疏松或空心砖钻孔可能产生裂纹' },
        { id: 'ac_pipe',    th: 'ใช้ท่อน้ำยา ท่อน้ำทิ้ง หรือสายไฟเดิมของลูกค้า อาจเกิดการรั่วซึมหรือประสิทธิภาพลดลง', en: 'Reusing existing copper/drain pipe or wiring may cause leaks or lower cooling', zh: '沿用旧铜管/排水管/电线可能导致漏水或制冷下降' },
        { id: 'ac_height',  th: 'ติดตั้งในจุดสูง/แคบ/พื้นที่เสี่ยง ยากต่อการบำรุงรักษาในอนาคต', en: 'High/narrow mounting location restricts future maintenance access', zh: '高空或狭小位置安装可能影响后续维护' },
        { id: 'ac_power',   th: 'ระบบไฟฟ้าเดิมไม่มีสายดิน / ใช้เบรกเกอร์เดิม / แรงดันไฟไม่เสถียร', en: 'Existing power lacks grounding / reuses old breaker / unstable voltage', zh: '原电路无接地线/沿用旧空开/电压不稳定' },
        { id: 'ac_drain',   th: 'แนวท่อน้ำทิ้งมีข้อจำกัดความลาดเอียง อาจเกิดน้ำหยดหรือน้ำไหลย้อน', en: 'Drain slope limited by site layout; risk of dripping or backflow', zh: '排水管坡度受限，存在滴水或倒流风险' }
      ]
    },
    washer: {
      label: { th: 'เครื่องซักผ้า', en: 'Washing Machine', zh: '洗衣机' },
      items: [
        { id: 'wm_floor',  th: 'พื้นผิววางเครื่องไม่เรียบ/ลาดเอียง อาจทำให้เครื่องสั่นสะเทือนหรือมีเสียงดังขณะปั่นหมาด', en: 'Uneven/sloped floor may cause strong vibration or noise during spin', zh: '地面不平或倾斜可能导致脱水剧烈震动/异响' },
        { id: 'wm_faucet', th: 'ก๊อกน้ำหรือวาล์วเดิมเก่า/เกลียวหลวม อาจเกิดการรั่วซึมหลังติดตั้ง', en: 'Old/loose faucet or valve may leak after connection', zh: '旧水龙头或阀门老化松动可能导致漏水' },
        { id: 'wm_drain',  th: 'ท่อน้ำทิ้งเดิมอุดตันหรือระดับไม่เหมาะสม อาจทำให้ระบายน้ำช้าหรือน้ำล้น', en: 'Clogged or improper drain height may cause slow drainage or overflow', zh: '原排水管堵塞或高度不当可能导致排水慢/溢水' },
        { id: 'wm_power',  th: 'จุดปลั๊กไฟใกล้น้ำหรือไม่มีสายดินตามมาตรฐานความปลอดภัย', en: 'Power socket near water or lacking proper grounding', zh: '电源插座靠近水源或缺乏规范接地' }
      ]
    },
    fridge: {
      label: { th: 'ตู้เย็น', en: 'Refrigerator', zh: '冰箱' },
      items: [
        { id: 'fr_space',  th: 'พื้นที่วาง/ช่องบิวท์อินแคบกว่ามาตรฐาน อาจทำให้ระบายความร้อนไม่ดีหรือเปิดประตูได้ไม่สุด', en: 'Tight cabinet/niche clearance may hinder heat dissipation or door swing', zh: '摆放空间过窄可能影响散热或无法完全开门' },
        { id: 'fr_entry',  th: 'ทางเข้า/ประตู/บันไดแคบมาก มีความเสี่ยงเกิดรอยขีดข่วนกับผนังหรือตัวเครื่องขณะเคลื่อนย้าย', en: 'Very narrow doorway/stairs pose scratch risk during moving', zh: '入户门/楼梯过窄，搬运存在刮蹭风险' },
        { id: 'fr_power',  th: 'ปลั๊กไฟเดิมไม่มีสายดินหรือใช้ปลั๊กพ่วงร่วมกับเครื่องใช้ไฟฟ้าอื่น', en: 'Shared extension cord or ungrounded socket', zh: '使用插排或无接地插座供电' }
      ]
    },
    tv: {
      label: { th: 'ทีวี', en: 'Television (TV)', zh: '电视' },
      items: [
        { id: 'tv_wall',   th: 'ผนังเป็นยิปซั่ม/ผนังเบา/กระเบื้องแกรนิตโต้ เสี่ยงต่อการแตกร้าวหรือรับน้ำหนักขาแขวนไม่เต็มที่', en: 'Gypsum/lightweight/tile wall risks cracking or reduced load bearing', zh: '石膏板/轻质墙/瓷砖墙面钻孔存在开裂或承重不足风险' },
        { id: 'tv_mount',  th: 'ใช้ขาแขวนผนังที่ลูกค้าจัดหามาเอง ไม่ใช่ของมาตรฐานบริษัท', en: 'Using customer-supplied wall mount bracket', zh: '使用客户自备非标挂架' },
        { id: 'tv_cable',  th: 'แนวสายไฟ/ท่อน้ำฝังในผนังไม่มีแบบแปลน อาจโดนแนวท่อขณะเจาะ', en: 'No concealed pipe/wiring blueprint available prior to drilling', zh: '墙内水电管线无图纸，钻孔存在误伤风险' }
      ]
    },
    vacuum: {
      label: { th: 'เครื่องดูดฝุ่น / หุ่นยนต์ดูดฝุ่น', en: 'Vacuum / Robot Vacuum', zh: '吸尘器 / 扫地机器人' },
      items: [
        { id: 'vc_space',  th: 'พื้นที่วางแท่นชาร์จ/Omni Station แคบกว่าที่คู่มือแนะนำ อาจทำให้หุ่นยนต์กลับแท่นไม่ตรง', en: 'Docking clearance narrower than recommended may affect auto-docking', zh: '基站周围净空不足可能影响自动回充' },
        { id: 'vc_wifi',   th: 'สัญญาณ Wi-Fi 2.4GHz อ่อนหรือไม่เสถียรในบริเวณติดตั้ง', en: 'Weak or unstable 2.4GHz Wi-Fi signal at installation spot', zh: '安装位置 2.4GHz Wi-Fi 信号较弱或不稳定' }
      ]
    }
  };

  function getSurveyTemplate(cat) {
    const k = cat || ($('j-category') && $('j-category').value) || 'air';
    return PCT.getSurveyTemplate ? PCT.getSurveyTemplate(k) : { title: 'Survey', dateLabel: 'วันที่', techRows: ['ช่าง', 'ทีม'], qs: [] };
  }

  const COMMON_PHOTO_SLOTS = [
    { tag: 'MI_HOME_APP',        kind: 'image', feishuCol: 'Connected to Mi Home App？', label: { th: 'ภาพเชื่อมต่อแอป Mi Home (Connected to Mi Home App)', en: 'Connected to Mi Home App Screenshot/Photo', zh: '米家 (Mi Home) App 联网成功照' } },
    { tag: 'SURVEY_PHOTO',       kind: 'image', isSurveyPhoto: true, autoFrom: 'survey', feishuCol: 'SatisfactionForm', label: { th: 'ภาพใบประเมินความพึงพอใจ (SatisfactionForm — สร้างอัตโนมัติ/ถ่ายเพิ่ม)', en: 'Satisfaction Form Image (Auto-generated / Upload)', zh: '满意度评价表图片（系统生成/相册上传）' } },
    { tag: 'RISK_WAIVER_IMG',    kind: 'image', autoFrom: 'waiver', feishuCol: 'Service Order Signature', label: { th: 'ภาพใบความเสี่ยง (Service Order Signature — จากระบบ)', en: 'Signed Risk Waiver (System)', zh: '风险确认书图片（系统生成）' } },
    { tag: 'LINE_OA_PHOTO',      kind: 'image', feishuCol: 'Phone number on the User Manual', label: { th: 'รูปยืนยันลูกค้า Add LINE OA (Phone number on User Manual)', en: 'Customer Added LINE OA Confirmation Photo', zh: '客户添加 LINE OA 确认照片' } },
    { tag: 'CLEANING_VIDEO',     kind: 'media', feishuCol: 'Video of cleaning the room', label: { th: 'รูปภาพหรือวีดีโอทำความสะอาด (ไม่เกิน 20 MB)', en: 'Cleaning Photo or Video (Max 20 MB)', zh: '现场清理照片或视频（≤20MB）' } },
    { tag: 'SERVICE_CHARGE_IMG', kind: 'image', autoFrom: 'statement', feishuCol: 'Service Charge Form', label: { th: 'ภาพใบสรุปค่าใช้จ่ายเพิ่มเติม (Service Charge Form)', en: 'Service Charge Summary (System)', zh: '费用汇总单图片（系统生成）' } },
    { tag: 'SLIP',               kind: 'image', isSlip: true, feishuCol: 'Invoice No', label: { th: 'รูปสลิปใบเสร็จ / สลิปโอนเงิน (Invoice No)', en: 'Payment Slip / Receipt Photo (Camera or Gallery)', zh: '转账凭证/收据照片（拍照或相册上传）' } }
  ];

  const PRODUCT_PHOTO_SLOTS = {
    air: [
      { tag: 'OLD_UNIT_SPOT', kind: 'image', required: true, filePrefix: 'จุดแอร์เก่า', label: { th: '📷 รูปจุดติดตั้ง / จุดแอร์เก่า (บังคับทุกงานแอร์)', en: 'Installation Spot / Old AC Unit Area (Mandatory)', zh: '旧空调/安装位置现场照（必填）' } },
      { tag: 'IDU_16C',     kind: 'image', label: { th: 'รูปคอยล์เย็น (IDU) ภาพกว้าง 16°C / สายไฟ / ท่อ', en: 'Indoor Unit (IDU) Wide Shot 16°C / Pipes', zh: '室内机 (IDU) 16°C 全景/管线照' } },
      { tag: 'ODU_WIDE',    kind: 'image', label: { th: 'รูปคอยล์ร้อน (ODU) ภาพกว้าง / สายไฟ / ท่อ', en: 'Outdoor Unit (ODU) Wide Shot / Pipes', zh: '室外机 (ODU) 全景/管线照' } },
      { tag: 'VACUUM_APP',  kind: 'image', label: { th: 'ภาพแวคคั่มสำเร็จผ่านแอป', en: 'Vacuum Completed Proof (App)', zh: 'App 抽真空完成截图/照片' } },
      { tag: 'REMOTE_SN',   kind: 'image', label: { th: 'ภาพ SN บนรีโมท / ตัวเครื่อง (IDU & ODU)', en: 'Serial Number (SN) IDU / ODU / Remote', zh: '室内外机/遥控器 SN 序列号' } }
    ],
    washer: [
      { tag: 'WM_WIRE_PLUG', kind: 'image', feishuCol: 'Wire and plug in (WM)', label: { th: 'เดินไฟและปลั๊กเต้ารับ', en: 'Power Cord, Plug & Grounding Photo (Wire and plug in WM)', zh: '电源线与插座连接照 (Wire and plug in WM)' } },
      { tag: 'WM_PIPING',    kind: 'image', feishuCol: 'Water system (WM)', label: { th: 'ใช้ก๊อกน้ำในการติดตั้ง', en: 'Water Pipe & Faucet Connection Photo (Water system WM)', zh: '进排水管与水龙头连接照 (Water system WM)' } },
      { tag: 'WM_FULL_VIEW', kind: 'image', label: { th: 'รูปภาพเต็มของเครื่องซักผ้า (หลังติดตั้งเสร็จ)', en: 'Full View of Installed Washing Machine', zh: '洗衣机安装完成全景照' } },
      { tag: 'WM_OPERATION', kind: 'image', label: { th: 'รูปการทำงานของเครื่องซักผ้า (ทดสอบซัก/ปั่น)', en: 'Machine Operation / Test Run Photo', zh: '洗衣机运行试机照' } },
      { tag: 'WM_BOLTS',     kind: 'image', label: { th: 'รูปการถอดน็อตล็อกถัง (ครบ 4 ตัวด้านหลัง)', en: '4 Rear Transit Bolts Removed Photo', zh: '拆除背部4颗运输螺栓照' } }
    ],
    fridge: [
      { tag: 'FR_FULL_VIEW', kind: 'image', label: { th: 'รูปเต็มตัวเครื่องตู้เย็นและพื้นที่ติดตั้ง', en: 'Full Refrigerator View & Clearance', zh: '冰箱安装全景及散热间距照' } },
      { tag: 'FR_LEVEL',     kind: 'image', label: { th: 'รูปปรับระดับขาตั้ง / ด้านข้างตู้เย็น', en: 'Leveled Feet & Side Clearance Photo', zh: '底脚调平与侧面照' } },
      { tag: 'PRODUCT_SN',   kind: 'image', label: { th: 'ภาพ Serial Number (SN) ตัวเครื่อง', en: 'Product Serial Number (SN)', zh: '机身 SN 序列号照' } }
    ],
    tv: [
      { tag: 'TV_SCREEN_TEST', kind: 'image', label: { th: 'รูปภาพเต็มหน้าจอทีวีเปิดทดสอบภาพ/เสียง', en: 'Full TV Screen Powered-On Test', zh: '电视开机画面全景测试照' } },
      { tag: 'TV_MOUNT',       kind: 'image', label: { th: 'รูปการยึดขาแขวนผนัง (VESA) / ขาตั้งทีวี', en: 'VESA Wall Mount / Stand Installation', zh: 'VESA 壁挂架/底座安装照' } },
      { tag: 'PRODUCT_SN',     kind: 'image', label: { th: 'ภาพ Serial Number (SN) ด้านหลังเครื่อง', en: 'TV Rear Serial Number (SN)', zh: '电视背部 SN 序列号照' } }
    ],
    vacuum: [
      { tag: 'VC_DOCK_POS',  kind: 'image', label: { th: 'รูปเต็มตัวหุ่นยนต์และตำแหน่งแท่น Omni Station', en: 'Robot Vacuum & Omni Station Full View', zh: '扫地机与全能基站全景照' } },
      { tag: 'VC_TEST_DOCK', kind: 'image', label: { th: 'รูปทดสอบการทำงานและกลับแท่นชาร์จ', en: 'Operation & Auto-Docking Test Photo', zh: '试机与自动回充测试照' } },
      { tag: 'PRODUCT_SN',   kind: 'image', label: { th: 'ภาพ Serial Number (SN) ตัวเครื่อง/แท่น', en: 'Serial Number (SN) Unit/Dock', zh: '机身/基站 SN 序列号照' } }
    ],
    oow: []
  };

  function getActivePhotoSlots() {
    const cat = ($('j-category') && $('j-category').value) || 'air';
    const prodSlots = PRODUCT_PHOTO_SLOTS[cat] || PRODUCT_PHOTO_SLOTS.air;
    const baseNum = cat === 'oow' ? 4 : 0; // Keep standard items numbered 5-11 on repair jobs
    return [
      ...prodSlots.map((s, idx) => Object.assign({}, s, { num: idx + 1, isOtherGroup: true })),
      ...COMMON_PHOTO_SLOTS.map((s, idx) => Object.assign({}, s, { num: (cat === 'oow' ? baseNum : prodSlots.length) + idx + 1 }))
    ];
  }

  const state = {
    lang: PCT_I18N.getLang(),
    draftId: 'DRAFT-' + Date.now(),
    preSavedJobId: '',
    boot: null,
    vanStock: [],
    vanMap: {},
    transfers: [],
    myJobs: [],
    cloudDrafts: [],
    localDrafts: [],
    historyMode: 'drafts',
    step: 1,
    pickerCat: 'air',
    surveyMode: 'device',
    surveyCompleted: false,
    surveyLocked: false,
    selectedItems: [],
    materialUsage: {},
    extraMaterialSkus: [],
    materialUsageConfirmed: false,
    wmFrontCheck: { wirePlug: 'Yes', waterSystem: 'Yes', inletPipe: 'No', drainPipe: 'No' },
    oldUnitCx: 'No have',
    surveyCxNotHome: false,
    surveyNotHomeNote: '',
    miHomeWaiver: {
      enabled: false,
      mode: 'customer', // 'customer' (ลูกค้ากรอก+เซ็นเอง) | 'not_home' (ลูกค้าไม่อยู่บ้าน)
      reasons: {},
      detail: '',
      sigDataUrl: ''
    },
    jobOutcome: 'NORMAL',
    cancelPhotos: [],
    preUploadedPhotos: {},
    driveFolderId: '',
    driveFolderUrl: '',
    checklist: {},
    riskWaiver: {},
    survey: {},
    surveySigDataUrl: '',
    photos: {},
    serviceChargeCustomPhoto: false,
    repairPhotos: [],
    cleaningVideo: null,
    videoReading: false,
    videoUploading: false,
    videoUploadError: '',
    editDraft: null,
    kb: { errors: [], articles: [], specs: [], prod: 'all', type: 'specs', loadedLive: false },
    activeTab: 'job',
    lastBackPressAt: 0,
    sigs: {},
    autoSaveTimer: null,
    isFlushingQueue: false
  };

  const $ = id => document.getElementById(id);
  const L = obj => (obj && (obj[state.lang] || obj.th || obj.en)) || '';
  const T = (k, p) => PCT_I18N.t(k, p);

  // Preload K SHOP QR image so buildCustomerStatementDataUrl() can draw it onto SERVICE_CHARGE_IMG canvas
  const kshopQrCanvasImg = new Image();
  kshopQrCanvasImg.crossOrigin = 'anonymous';
  kshopQrCanvasImg.src = 'assets/qr-payment.jpg?v=4';

  function itemName(item) {
    if (state.lang === 'en') return item.nameEn || item.nameTh;
    if (state.lang === 'zh') return item.nameZh || item.nameEn || item.nameTh;
    return item.nameTh;
  }

  function currentProductKey() {
    const c = ($('j-category') && $('j-category').value) || 'air';
    return RISK_WAIVER_BY_PRODUCT[c] ? c : 'air';
  }

  function updateModeBadge() {
    const pill = $('mode-pill');
    if (!pill) return;
    if (!navigator.onLine) {
      pill.textContent = T('common.offline');
      pill.className = 'mode-pill offline';
    } else {
      pill.textContent = PCT.isLiveMode() ? 'LIVE' : 'SETUP';
      pill.className = 'mode-pill ' + (PCT.isLiveMode() ? 'live' : 'offline');
    }
  }

  /* ============================================================
   * ORDER VALIDATION (ASTH + 14 DIGITS = 18 CHARS, CONFIGURABLE)
   * ============================================================ */
  function checkOrderInput(showToastOnError) {
    const inp = $('j-so');
    const box = $('j-so-status');
    if (!inp) return { valid: false };
    const clean = inp.value.replace(/\s+/g, '').toUpperCase();
    if (inp.value !== clean) inp.value = clean;
    const comp = state.boot && state.boot.company;
    const res = PCT.validateOrderNumber(clean, comp);
    if (box) {
      if (!clean) {
        box.className = 'order-status hint';
        box.textContent = T('s1.so_hint', { len: res.rule.length, ex: res.rule.example });
      } else if (res.valid) {
        box.className = 'order-status ok';
        box.textContent = T('s1.so_ok', { len: res.rule.length });
      } else {
        box.className = 'order-status err';
        if (res.reason === 'PREFIX') {
          box.textContent = T('s1.so_err_prefix', { prefix: res.rule.prefixes.join('/'), cur: res.length, len: res.rule.length });
        } else if (res.reason === 'DIGITS') {
          box.textContent = T('s1.so_err_digits', { prefix: res.rule.prefixes.join('/') });
        } else {
          box.textContent = T('s1.so_err_len', { cur: res.length, len: res.rule.length, diff: Math.abs(res.rule.length - res.length) });
        }
      }
    }
    if (showToastOnError && !res.valid) {
      PCT.toast(box ? box.textContent : 'Invalid Order Number', 'error');
    }
    return res;
  }

  /* ============================================================
   * CONTINUOUS INDEXEDDB AUTO-SAVE & OFFLINE SYNC QUEUE
   * ============================================================ */
  function invalidateAutoServiceChargeImg() {
    if (!state.serviceChargeCustomPhoto) {
      if (state.photos && state.photos.SERVICE_CHARGE_IMG) {
        delete state.photos.SERVICE_CHARGE_IMG;
      }
      if (state.preUploadedPhotos && state.preUploadedPhotos.SERVICE_CHARGE_IMG) {
        delete state.preUploadedPhotos.SERVICE_CHARGE_IMG;
      }
    }
  }

  function collectCurrentDraft() {
    const preUp = Object.assign({}, state.preUploadedPhotos || {});
    let savedVideo = state.cleaningVideo;
    if (savedVideo && !savedVideo.isImage && preUp.CLEANING_VIDEO && preUp.CLEANING_VIDEO.url && Number(savedVideo.sizeMB || 0) > 4) {
      // Video is already safely uploaded to Google Drive; keep lightweight reference in IndexedDB so mobile browsers never hit quota limits
      savedVideo = {
        dataUrl: '',
        remoteUrl: preUp.CLEANING_VIDEO.url,
        ext: savedVideo.ext || 'mp4',
        sizeMB: savedVideo.sizeMB,
        name: savedVideo.name || 'cleaning.mp4',
        isImage: false
      };
    }
    return {
      draftId: state.draftId,
      preSavedJobId: state.preSavedJobId || '',
      soNumber: ($('j-so') ? $('j-so').value.trim().toUpperCase() : ''),
      serviceDate: ($('j-date') ? $('j-date').value : '') || PCT.todayStr(),
      plateNo: ($('j-plate') ? $('j-plate').value : ''),
      category: ($('j-category') ? $('j-category').value : 'air'),
      customerName: ($('j-cust-name') ? $('j-cust-name').value.trim() : ''),
      customerPhone: ($('j-cust-phone') ? $('j-cust-phone').value.trim() : ''),
      needTax: Boolean($('j-need-tax') && $('j-need-tax').checked),
      customerTaxId: ($('j-cust-taxid') ? $('j-cust-taxid').value.trim() : ''),
      customerBranch: ($('j-cust-branch') ? $('j-cust-branch').value.trim() : ''),
      customerAddress: ($('j-cust-addr') ? $('j-cust-addr').value.trim() : ''),
      riskWaiverEnabled: Boolean($('rw-enabled') && $('rw-enabled').checked),
      riskWaiver: Object.assign({}, state.riskWaiver),
      customRiskNote: ($('rw-custom-note') ? $('rw-custom-note').value : ''),
      rwCustName: ($('rw-cust-name') ? $('rw-cust-name').value : ''),
      selectedItems: JSON.parse(JSON.stringify(state.selectedItems || [])),
      materialUsage: Object.assign({}, state.materialUsage || {}),
      extraMaterialSkus: (state.extraMaterialSkus || []).slice(),
      materialUsageConfirmed: Boolean(state.materialUsageConfirmed),
      wmFrontCheck: Object.assign({ wirePlug: 'Yes', waterSystem: 'Yes', inletPipe: 'No', drainPipe: 'No' }, state.wmFrontCheck || {}),
      discountPct: Number(($('j-discount') && $('j-discount').value) || 0),
      discountNote: ($('j-discount-note') ? $('j-discount-note').value : ''),
      checklist: Object.assign({}, state.checklist),
      surveyMode: state.surveyMode,
      surveyLocked: state.surveyLocked,
      surveyCompleted: state.surveyCompleted,
      survey: Object.assign({}, state.survey),
      surveySigDataUrl: state.surveySigDataUrl || '',
      miHomeWaiver: JSON.parse(JSON.stringify(state.miHomeWaiver || { enabled: false, mode: 'customer', reasons: {}, detail: '', sigDataUrl: '' })),
      paymentMethod: ($('j-pay-method') ? $('j-pay-method').value : 'TRANSFER'),
      photos: Object.assign({}, state.photos),
      serviceChargeCustomPhoto: Boolean(state.serviceChargeCustomPhoto),
      preUploadedPhotos: preUp,
      driveFolderId: state.driveFolderId || '',
      driveFolderUrl: state.driveFolderUrl || '',
      repairPhotos: (state.repairPhotos || []).slice(),
      cleaningVideo: savedVideo,
      sigsData: {
        waiver: state.sigs.waiver ? state.sigs.waiver.toDataURL() : '',
        cust: state.sigs.cust ? state.sigs.cust.toDataURL() : '',
        tech: state.sigs.tech ? state.sigs.tech.toDataURL() : '',
        survey: (!state.surveyLocked && state.sigs.survey) ? state.sigs.survey.toDataURL() : ''
      },
      step: state.step
    };
  }

  async function flushDraftNow() {
    if (!PCT.getSession()) return;
    const draft = collectCurrentDraft();
    if (draft.soNumber || draft.customerName || draft.customerPhone || draft.selectedItems.length || draft.riskWaiverEnabled || Object.keys(draft.photos).length) {
      await PCT_DB.saveDraft(draft);
      localStorage.setItem('pct.v2.activeDraftId', state.draftId);
      updateSyncBar(T('common.autosaved') + ' (' + new Date().toTimeString().slice(0, 5) + ')');
    }
  }

  function scheduleAutoSave() {
    if (!PCT.getSession()) return;
    if (state.autoSaveTimer) clearTimeout(state.autoSaveTimer);
    state.autoSaveTimer = setTimeout(flushDraftNow, 350);
  }

  /* ============================================================
   * SMART BACK-BUTTON GUARD (WEB PWA + ANDROID APK)
   * Prevents accidental app exit & session loss when pressing Back!
   * ============================================================ */
  function handleAppBackAction() {
    // 1. Close QR / Spec Photo Lightbox
    if ($('qr-lightbox') && !$('qr-lightbox').classList.contains('hidden')) {
      closeQrZoom();
      return true;
    }
    // 2. Close Generic Modal
    if ($('modal-root') && !$('modal-root').classList.contains('hidden')) {
      closeModal();
      return true;
    }
    // 3. Guest KB back to Login
    if (!PCT.getSession() && $('tab-kb') && !$('tab-kb').classList.contains('hidden')) {
      $('tab-kb').classList.add('hidden');
      $('app-view').classList.add('hidden');
      $('login-view').classList.remove('hidden');
      $('btn-kb-back-login').classList.add('hidden');
      return true;
    }
    if (!PCT.getSession()) return false;

    // 4. If on another bottom tab -> return to main Job tab
    if (state.activeTab !== 'job') {
      switchTab('job');
      return true;
    }
    // 5. If on Job Step > 1 -> step backward safely
    if (state.step > 1) {
      goStep(state.step - 1);
      return true;
    }
    // 6. On Step 1 of Job tab: require double-back within 2s to exit!
    flushDraftNow();
    const now = Date.now();
    if (now - state.lastBackPressAt < 2000) {
      return false; // Allow exit on 2nd quick back press
    }
    state.lastBackPressAt = now;
    PCT.toast('กดย้อนกลับอีกครั้งเพื่อออกจากแอป (ข้อมูลลูกค้าบันทึกไว้แล้ว)', 'info');
    return true;
  }

  function initBackButtonGuard() {
    window.PCT_HANDLE_BACK = handleAppBackAction;
    try { history.pushState({ pctGuard: true }, ''); } catch (_) {}
    window.addEventListener('popstate', () => {
      const handled = handleAppBackAction();
      if (handled) {
        try { history.pushState({ pctGuard: true }, ''); } catch (_) {}
      }
    });
    // Immediate save whenever technician switches apps, locks phone, or minimizes WebView
    document.addEventListener('visibilitychange', () => { if (document.hidden) flushDraftNow(); });
    window.addEventListener('pagehide', () => { flushDraftNow(); });
    window.addEventListener('blur', () => { flushDraftNow(); });
  }

  async function updateSyncBar(statusMsg) {
    const bar = $('sync-status-bar');
    const txt = $('sync-status-text');
    const btn = $('btn-flush-queue');
    if (!bar || !PCT.getSession()) return;
    bar.classList.remove('hidden', 'offline', 'syncing');
    const q = await PCT_DB.listQueue();
    if (!navigator.onLine) {
      bar.classList.add('offline');
      txt.textContent = '🟡 ' + T('common.offline') + (q.length ? ' — ' + T('common.sync_pending', { n: q.length }) : ' — ' + T('common.autosaved'));
      btn.classList.add('hidden');
    } else if (q.length > 0) {
      bar.classList.add('syncing');
      txt.textContent = '⏳ ' + T('common.sync_pending', { n: q.length });
      btn.classList.remove('hidden');
    } else {
      txt.textContent = '🟢 ' + (statusMsg || T('common.autosaved'));
      btn.classList.add('hidden');
    }
  }

  async function flushSyncQueue(showToast) {
    if (state.isFlushingQueue || !navigator.onLine) return;
    const queue = await PCT_DB.listQueue();
    if (!queue.length) return updateSyncBar();
    state.isFlushingQueue = true;
    updateSyncBar('⏳ กำลังซิงก์คิว ' + queue.length + ' รายการ...');
    let synced = 0;

    for (const item of queue) {
      try {
        if (item.type === 'PRIVATE_FEEDBACK') {
          const r = await PCT.api('submitPrivateFeedback', item.payload, { retries: 2 });
          if (r.ok) { await PCT_DB.removeQueueItem(item.queueId); synced++; }
        } else if (item.type === 'PRE_SAVE_DRAFT') {
          let payload = Object.assign({}, item.payload);
          if (item.mediaList && item.mediaList.length) {
            const up = await PCT.uploadMediaList(item.mediaList, { soNumber: item.soNumber, serviceDate: item.serviceDate });
            if (up.ok) {
              payload.driveFolderId = up.folderId;
              payload.driveFolderUrl = up.folderUrl;
              if (up.results.RISK_WAIVER_IMG) payload.riskWaiverImageUrl = up.results.RISK_WAIVER_IMG.url;
              if (up.results.SIG_WAIVER) payload.riskWaiverSigUrl = up.results.SIG_WAIVER.url;
            }
          }
          const r = await PCT.api('savePreInstallDraft', payload, { retries: 2 });
          if (r.ok) { await PCT_DB.removeQueueItem(item.queueId); synced++; }
        } else if (item.type === 'SUBMIT_JOB') {
          const ok = await executeJobUploadAndSubmit(item.payload, item.mediaList, null);
          if (ok) {
            await PCT_DB.removeQueueItem(item.queueId);
            if (item.payload && item.payload.draftId) await PCT_DB.deleteDraft(item.payload.draftId);
            synced++;
          }
        }
      } catch (e) {
        item.retries = (item.retries || 0) + 1;
        item.lastError = e.message;
        await PCT_DB.updateQueueItem(item);
      }
    }

    state.isFlushingQueue = false;
    await updateSyncBar();
    if (showToast && synced > 0) {
      PCT.toast(`ซิงก์ข้อมูลค้างสำเร็จ ${synced} รายการ!`, 'success');
      loadMyJobs();
    }
  }

  /* ============================================================
   * INITIALIZATION
   * ============================================================ */
  async function init() {
    updateModeBadge();
    PCT_I18N.setLang(state.lang);
    $('lang-select').value = state.lang;
    $('lang-select').addEventListener('change', e => {
      state.lang = PCT_I18N.setLang(e.target.value);
      refreshLocalizedUI();
    });

    $('j-date').value = PCT.todayStr();
    // Auto-fill remembered Employee ID
    if ($('j-date')) $('j-date').addEventListener('change', () => { checkJobDateFreshness(); scheduleAutoSave(); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && $('j-date')) {
        if (!$('j-so') || !$('j-so').value.trim()) {
          $('j-date').value = PCT.todayStr();
        }
        checkJobDateFreshness();
      }
    });
    const savedUid = PCT.getSavedLoginId();
    if (savedUid && $('login-uid')) $('login-uid').value = savedUid;
    initBackButtonGuard();

    if ($('login-form')) {
      $('login-form').addEventListener('submit', e => { e.preventDefault(); doLogin(); });
    } else if ($('btn-login')) {
      $('btn-login').addEventListener('click', doLogin);
    }
    $('login-pin').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
    $('btn-logout').addEventListener('click', () => { PCT.setSession(null); location.reload(); });
    if ($('btn-config-api')) $('btn-config-api').addEventListener('click', openApiConfigModal);
    if ($('btn-config-api-login')) $('btn-config-api-login').addEventListener('click', openApiConfigModal);
    $('btn-flush-queue').addEventListener('click', () => flushSyncQueue(true));

    window.addEventListener('online', () => { updateModeBadge(); updateSyncBar(); flushSyncQueue(true); });
    window.addEventListener('offline', () => { updateModeBadge(); updateSyncBar(); });

    // Guest KB Access
    $('btn-open-kb-guest').addEventListener('click', () => {
      $('login-view').classList.add('hidden');
      $('app-view').classList.remove('hidden');
      $('bottom-nav').classList.add('hidden');
      $('btn-kb-back-login').classList.remove('hidden');
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
      $('tab-kb').classList.remove('hidden');
      initKnowledgeBase();
    });
    $('btn-kb-back-login').addEventListener('click', () => {
      $('tab-kb').classList.add('hidden');
      $('app-view').classList.add('hidden');
      $('login-view').classList.remove('hidden');
      $('btn-kb-back-login').classList.add('hidden');
    });

    // KB Listeners (Clean 2-row layout: 3 primary tabs + horizontal product chips)
    $('kb-search').addEventListener('input', renderKb);
    $('btn-kb-sync').addEventListener('click', () => syncKnowledgeFromSheet(true));
    document.querySelectorAll('#kb-prod-tabs .kb-chip').forEach(b => {
      b.addEventListener('click', () => {
        document.querySelectorAll('#kb-prod-tabs .kb-chip').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        state.kb.prod = b.dataset.prod;
        renderKb();
      });
    });
    document.querySelectorAll('#kb-type-tabs .cat-tab').forEach(b => {
      b.addEventListener('click', () => {
        document.querySelectorAll('#kb-type-tabs .cat-tab').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        state.kb.type = b.dataset.kbtype;
        renderKb();
      });
    });

    // Stepper & Bottom Nav
    document.querySelectorAll('#job-stepper .step-pill').forEach(b => {
      b.addEventListener('click', () => goStep(Number(b.dataset.step)));
    });
    document.querySelectorAll('#bottom-nav .nav-btn').forEach(b => {
      b.addEventListener('click', () => switchTab(b.dataset.tab));
    });

    // Auto-Save + Form Listeners
    ['j-so', 'j-date', 'j-cust-name', 'j-cust-phone', 'j-cust-taxid', 'j-cust-branch', 'j-cust-addr', 'rw-custom-note', 'rw-cust-name', 'j-discount-note'].forEach(id => {
      const el = $(id);
      if (el) el.addEventListener('input', () => {
        if (id === 'j-so') checkOrderInput(false);
        if (['j-so', 'j-date', 'j-cust-name', 'j-cust-phone', 'j-discount-note'].includes(id)) {
          invalidateAutoServiceChargeImg();
        }
        scheduleAutoSave();
      });
    });
    $('j-need-tax').addEventListener('change', e => {
      $('j-tax-box').classList.toggle('hidden', !e.target.checked);
      scheduleAutoSave();
    });
    $('j-plate').addEventListener('change', e => {
      $('job-plate-badge').textContent = e.target.value;
      if ($('mat-plate-badge')) $('mat-plate-badge').textContent = e.target.value;
      loadVanStock(e.target.value);
      scheduleAutoSave();
    });
    $('j-category').addEventListener('change', () => {
      state.materialUsageConfirmed = false;
      if ($('mat-usage-confirmed')) $('mat-usage-confirmed').checked = false;
      renderWmFrontCheck();
      renderPackageRef();
      renderRiskWaiver();
      renderSurvey();
      renderChecklist();
      renderMaterialConfirmation();
      renderPhotoSlots();
      scheduleAutoSave();
    });
    $('j-pay-method').addEventListener('change', scheduleAutoSave);

    $('rw-enabled').addEventListener('change', e => {
      const on = e.target.checked;
      $('rw-body').classList.toggle('hidden', !on);
      $('rw-no-risk-box').classList.toggle('hidden', on);
      $('btn-step2-next').textContent = on ? T('s2.next') : T('s2.skip_next');
      if (on && state.sigs.waiver) setTimeout(() => state.sigs.waiver.resize(true), 60);
      if (on && !$('rw-cust-name').value.trim()) $('rw-cust-name').value = $('j-cust-name').value.trim();
      scheduleAutoSave();
    });

    // Catalog & Discount
    document.querySelectorAll('#picker-cat-tabs .cat-tab').forEach(b => {
      b.addEventListener('click', () => {
        document.querySelectorAll('#picker-cat-tabs .cat-tab').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        state.pickerCat = b.dataset.cat;
        renderCatalog();
      });
    });
    $('catalog-search').addEventListener('input', renderCatalog);
    $('j-discount').addEventListener('input', () => {
      invalidateAutoServiceChargeImg();
      syncDiscountPresetPills();
      renderTechTotals();
      scheduleAutoSave();
    });

    // Survey Mode Tabs & Private Feedback Lock
    document.querySelectorAll('#survey-mode-tabs .cat-tab').forEach(b => {
      b.addEventListener('click', () => {
        if (state.surveyLocked && b.dataset.smode === 'device') return;
        document.querySelectorAll('#survey-mode-tabs .cat-tab').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        state.surveyMode = b.dataset.smode;
        state.surveyCxNotHome = (state.surveyMode === 'not_home');
        if (state.surveyCxNotHome) state.surveyCompleted = true;
        $('survey-device-box').classList.toggle('hidden', state.surveyMode !== 'device' || state.surveyLocked);
        $('survey-online-box').classList.toggle('hidden', state.surveyMode !== 'online');
        if ($('survey-not-home-box')) $('survey-not-home-box').classList.toggle('hidden', state.surveyMode !== 'not_home');
        if (state.surveyMode === 'online') renderOnlineSurveyQr();
        else if (state.surveyMode === 'device' && !state.surveyLocked && state.sigs.survey) setTimeout(() => state.sigs.survey.resize(true), 60);
        scheduleAutoSave();
      });
    });

    $('btn-confirm-survey').addEventListener('click', onConfirmDeviceSurvey);
    $('btn-online-survey-done').addEventListener('click', () => {
      state.surveyCompleted = true;
      showLineOaPostScreen();
    });
    $('btn-back-to-survey').addEventListener('click', () => {
      $('line-oa-post-card').classList.add('hidden');
      $('survey-main-card').classList.remove('hidden');
      updateSurveyLockUI();
    });
    $('btn-copy-survey-link').addEventListener('click', () => {
      const url = buildOnlineSurveyUrl();
      navigator.clipboard && navigator.clipboard.writeText(url);
      PCT.toast('Copied survey link!', 'success');
    });
    $('btn-copy-so-order').addEventListener('click', () => {
      const so = $('j-so').value.trim() || '-';
      navigator.clipboard && navigator.clipboard.writeText('Order: ' + so);
      PCT.toast('Copied: ' + so, 'success');
    });

    // Checklist, Export, Submit
    $('btn-tick-all-check').addEventListener('click', () => {
      getChecklistItems().forEach(c => { state.checklist[c.id] = true; });
      renderChecklist();
      scheduleAutoSave();
    });
    $('btn-export-png').addEventListener('click', () => exportCustomerPng());
    if ($('btn-copy-bank')) $('btn-copy-bank').addEventListener('click', copyBankNo);
    if ($('btn-copy-bank-svc')) $('btn-copy-bank-svc').addEventListener('click', copyBankNo);
    if ($('mat-usage-confirmed')) {
      $('mat-usage-confirmed').addEventListener('change', e => {
        state.materialUsageConfirmed = Boolean(e.target.checked);
        updateSubmitPlateText();
        scheduleAutoSave();
      });
    }
    $('btn-submit-job').addEventListener('click', submitJob);

    // Van Stock & History Controls
    $('btn-refresh-van').addEventListener('click', async () => {
      const btn = $('btn-refresh-van');
      const oldTxt = btn ? btn.textContent : '';
      if (btn) { btn.disabled = true; btn.textContent = '⏳ กำลังรีเฟรช...'; }
      try {
        await loadVanTab();
        PCT.toast('✅ รีเฟรชสต็อกรถล่าสุดแล้ว', 'success');
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = oldTxt || '🔄 รีเฟรช'; }
      }
    });
    $('van-search').addEventListener('input', renderVanStockList);
    $('btn-open-request-tf').addEventListener('click', () => openTransferModal('REQUEST'));
    $('btn-open-return-tf').addEventListener('click', () => openTransferModal('RETURN'));
    $('btn-refresh-jobs').addEventListener('click', async () => {
      const btn = $('btn-refresh-jobs');
      const oldTxt = btn ? btn.textContent : '';
      if (btn) { btn.disabled = true; btn.textContent = '⏳ กำลังรีเฟรช...'; }
      try {
        await loadMyJobs();
        PCT.toast('✅ รีเฟรชประวัติงานล่าสุดแล้ว', 'success');
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = oldTxt || '🔄 รีเฟรช'; }
      }
    });
    $('hist-search').addEventListener('input', renderHistoryCurrentTab);
    $('hist-date-filter').addEventListener('change', renderHistoryCurrentTab);
    $('btn-hist-clear-date').addEventListener('click', () => {
      $('hist-date-filter').value = '';
      renderHistoryCurrentTab();
    });
    document.querySelectorAll('#history-mode-tabs .cat-tab').forEach(b => {
      b.addEventListener('click', () => {
        document.querySelectorAll('#history-mode-tabs .cat-tab').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        state.historyMode = b.dataset.hmode;
        renderHistoryCurrentTab();
      });
    });

    // Restore persistent 30-day session (localStorage + IndexedDB backup)
    const restoredSess = await PCT.restoreSessionAsync();
    if (restoredSess) {
      await enterApp();
    }
  }

  function refreshLocalizedUI() {
    PCT_I18N.applyDom();
    checkOrderInput(false);
    renderPackageRef();
    renderWmFrontCheck();
    renderCatalog();
    renderSelectedItems();
    renderTechTotals();
    renderRiskWaiver();
    renderCustomerView();
    renderSurvey();
    renderChecklist();
    renderMaterialConfirmation();
    renderPhotoSlots();
    renderKb();
    renderHistoryCurrentTab();
    updateSubmitPlateText();
  }

  function copyBankNo() {
    const comp = (state.boot && state.boot.company) || window.PCT_CONFIG.defaultCompany;
    navigator.clipboard && navigator.clipboard.writeText(comp.bankAccountNo);
    PCT.toast('Copied: ' + comp.bankAccountNo, 'success');
  }

  /* ============================================================
   * LOGIN & BOOTSTRAP (WITH OFFLINE CACHE FALLBACK)
   * ============================================================ */
  async function doLogin() {
    const uid = $('login-uid').value.trim();
    const pin = $('login-pin').value.trim();
    const rememberMe = $('login-remember') ? $('login-remember').checked : true;
    if (!uid || !pin) return PCT.toast('Please enter Employee ID and PIN', 'error');
    const btn = $('btn-login');
    btn.disabled = true;
    try {
      const res = await PCT.api('login', { userId: uid, pin });
      if (!res.ok) return PCT.toast(res.error || 'Login failed', 'error');
      PCT.setSession(res.session, rememberMe);
      await enterApp();
    } catch (e) {
      PCT.toast('Connection error: ' + e.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function buildFallbackBootFromLocalSeed() {
    return {
      ok: true,
      company: (window.PCT_CONFIG && window.PCT_CONFIG.defaultCompany) || {},
      catalog: window.PCT_CATALOG_SEED || [],
      packages: window.PCT_PACKAGES_SEED || [],
      vehicles: ((window.PCT_CONFIG && window.PCT_CONFIG.defaultVehicles) || []).map(p => ({ Plate_No: p }))
    };
  }

  function applyBootstrapToMobileUI(boot, sess) {
    state.boot = boot;
    const isBackOffice = PCT.isAdminOrManager(sess);
    $('topbar-user').textContent = `${sess.fullName} (${sess.defaultPlate || PCT.normalizeRole(sess)})`;
    if ($('btn-topbar-admin')) $('btn-topbar-admin').classList.toggle('hidden', !isBackOffice);
    if ($('adm-only-service-tools')) $('adm-only-service-tools').classList.toggle('hidden', !isBackOffice);

    let vehicles = (boot.vehicles && boot.vehicles.length)
      ? boot.vehicles.map(v => v.Plate_No)
      : window.PCT_CONFIG.defaultVehicles.slice();
    const prevPlate = $('j-plate') ? $('j-plate').value : '';
    if (isBackOffice) {
      if (!vehicles.includes('DEMO-TEST')) vehicles.push('DEMO-TEST');
      $('j-plate').innerHTML = vehicles.map(p => `<option value="${PCT.esc(p)}">${p === 'DEMO-TEST' ? '🧪 DEMO-TEST (รถเทสระบบ)' : PCT.esc(p)}</option>`).join('');
      $('j-plate').disabled = false;
      if (prevPlate && vehicles.includes(prevPlate)) $('j-plate').value = prevPlate;
      else if (sess.defaultPlate && vehicles.includes(sess.defaultPlate)) $('j-plate').value = sess.defaultPlate;
    } else {
      vehicles = vehicles.filter(p => p !== 'DEMO-TEST');
      const lockedPlate = (sess.defaultPlate && vehicles.includes(sess.defaultPlate)) ? sess.defaultPlate : (sess.defaultPlate || vehicles[0] || '');
      $('j-plate').innerHTML = lockedPlate
        ? `<option value="${PCT.esc(lockedPlate)}">🔒 ${PCT.esc(lockedPlate)} (ล็อกตามไอดีช่าง)</option>`
        : vehicles.map(p => `<option value="${PCT.esc(p)}">${PCT.esc(p)}</option>`).join('');
      $('j-plate').value = lockedPlate;
      $('j-plate').disabled = Boolean(lockedPlate);
    }
    $('job-plate-badge').textContent = $('j-plate').value;

    const comp = boot.company || window.PCT_CONFIG.defaultCompany;
    const ks = PCT.getKShopDisplay(comp);
    if ($('svc-bank-info')) {
      $('svc-bank-info').innerHTML = `
        <div style="font-size:14px;font-weight:800;color:#065F46;">${PCT.esc(ks.channel)}</div>
        <div style="font-size:14px;font-weight:700;color:#0F172A;margin:4px 0;">${PCT.esc(T('s4.kshop_merchant'))}</div>
        <div style="font-size:12px;color:#475569;">${PCT.esc(T('s4.kshop_ref'))}</div>`;
    }
    if ($('svc-user-info')) {
      $('svc-user-info').innerHTML = `
        <strong>${PCT.esc(sess.fullName)}</strong> (${PCT.esc(sess.userId)}) • <span class="badge badge-blue">${PCT.esc(PCT.normalizeRole(sess))}</span><br/>
        🚚 รถประจำตัว: <strong>${PCT.esc(sess.defaultPlate || '-')}</strong>`;
    }
  }

  async function enterApp() {
    const sess = PCT.getSession();
    if (!sess) return;

    // 1. INSTANT (<0.2s) CACHE-FIRST UI OPEN — Zero waiting on network!
    const cachedBoot = await PCT_DB.getCache('bootstrap');
    const initialBoot = (cachedBoot && cachedBoot.ok) ? cachedBoot : buildFallbackBootFromLocalSeed();
    applyBootstrapToMobileUI(initialBoot, sess);

    $('login-view').classList.add('hidden');
    $('app-view').classList.remove('hidden');
    $('bottom-nav').classList.remove('hidden');
    $('btn-kb-back-login').classList.add('hidden');

    // Initialize Signature Pads immediately
    if (!state.sigs.waiver) {
      state.sigs.waiver = PCT.createSignaturePad($('sig-waiver'), scheduleAutoSave);
      state.sigs.cust = PCT.createSignaturePad($('sig-cust'), scheduleAutoSave);
      state.sigs.tech = PCT.createSignaturePad($('sig-tech'), scheduleAutoSave);
      state.sigs.survey = PCT.createSignaturePad($('sig-survey'), scheduleAutoSave);
    }

    // Load cached van stock & active draft immediately before network completes
    const curPlate = $('j-plate').value;
    if (curPlate) {
      const cachedVan = await PCT_DB.getCache('van_' + curPlate);
      if (cachedVan && cachedVan.length) {
        state.vanStock = cachedVan;
        state.vanMap = {};
        state.vanStock.forEach(s => { state.vanMap[s.Stock_SKU] = s; });
      }
    }
    refreshLocalizedUI();

    const lastId = localStorage.getItem('pct.v2.activeDraftId');
    if (lastId) {
      const saved = await PCT_DB.getDraft(lastId);
      if (saved) applyDraftToForm(saved);
    }

    // 2. SILENT BACKGROUND REVALIDATION (Catalog + Van Stock + Queue Flush)
    (async () => {
      try {
        const liveBoot = await PCT.api('bootstrap');
        if (liveBoot && liveBoot.ok) {
          await PCT_DB.setCache('bootstrap', liveBoot);
          applyBootstrapToMobileUI(liveBoot, sess);
          renderPackageRef();
          renderCatalog();
          renderCustomerView();
        } else if (!cachedBoot) {
          PCT.toast('โหมดออฟไลน์ — ใช้ตารางราคามาตรฐานในเครื่อง', 'warning');
        }
      } catch (_) {}
      await loadVanStock($('j-plate').value);
      await updateSyncBar();
      flushSyncQueue(false);
    })();
  }

  async function loadVanStock(plate) {
    if (!plate) return;
    const res = await PCT.api('getMyVanStock', { plate });
    if (res.ok) {
      state.vanStock = res.stock || [];
      await PCT_DB.setCache('van_' + plate, state.vanStock);
    } else {
      state.vanStock = (await PCT_DB.getCache('van_' + plate)) || [];
    }
    state.vanMap = {};
    state.vanStock.forEach(s => { state.vanMap[s.Stock_SKU] = s; });
    renderCatalog();
    renderMaterialConfirmation();
  }

  function switchTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
    $('tab-' + tab).classList.remove('hidden');
    document.querySelectorAll('#bottom-nav .nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    if (tab === 'stock') loadVanTab();
    if (tab === 'history') loadMyJobs();
    if (tab === 'kb') initKnowledgeBase();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateSubmitPlateText() {
    const el = $('submit-plate-desc');
    if (el) el.textContent = T('s7.confirm_2', { plate: ($('j-plate') && $('j-plate').value) || '-' });
    const matEl = $('submit-mat-summary');
    if (matEl) {
      const used = buildConfirmedMaterialsPayload();
      if (!state.materialUsageConfirmed) {
        matEl.style.color = '#DC2626';
        matEl.textContent = '⚠️ ยังไม่ได้ติ๊กยืนยันรายการใช้อุปกรณ์หลัก/สายไฟใน Step 6';
      } else if (!used.length) {
        matEl.style.color = '#065F46';
        matEl.textContent = '📦 ยืนยันวัสดุใช้จริงแล้ว: ไม่มีการใช้อุปกรณ์สต็อกรถในเคสนี้ (0 รายการ)';
      } else {
        matEl.style.color = '#065F46';
        matEl.textContent = `📦 ยืนยันตัดสต็อกรถจริง ${used.length} รายการ: ` + used.map(u => `${u.itemName} (${u.actualQty} ${u.unit})`).join(', ');
      }
    }
  }

  function goStep(step) {
    if (step >= 4 && state.step === 3 && $('j-category') && $('j-category').value === 'air' && !state.photos.OLD_UNIT_SPOT) {
      PCT.toast('📷 กรุณาถ่ายรูปจุดแอร์เก่าหน้างานในหน้านี้ก่อนไปขั้นตอนถัดไป', 'warning');
      const box = $('old-unit-cx-box');
      if (box) box.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    state.step = step;
    document.querySelectorAll('.job-step').forEach(el => el.classList.add('hidden'));
    $('job-step-' + step).classList.remove('hidden');
    document.querySelectorAll('#job-stepper .step-pill').forEach(p => {
      const n = Number(p.dataset.step);
      p.classList.toggle('active', n === step);
      p.classList.toggle('done', n < step);
      if (n === step && p.scrollIntoView) {
        try { p.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); } catch (_) {}
      }
    });

    if (step === 2) {
      renderRiskWaiver();
      if ($('rw-enabled').checked && state.sigs.waiver) setTimeout(() => state.sigs.waiver.resize(true), 60);
    }
    if (step === 4) {
      renderCustomerView();
      setTimeout(() => {
        if (state.sigs.cust) state.sigs.cust.resize(true);
        if (state.sigs.tech) state.sigs.tech.resize(true);
      }, 60);
    }
    if (step === 5) {
      renderSurvey();
      updateSurveyLockUI();
      if (state.surveyMode === 'online') renderOnlineSurveyQr();
      else if (!state.surveyLocked && state.sigs.survey) setTimeout(() => state.sigs.survey.resize(true), 60);
    }
    if (step === 6) {
      renderChecklist();
    }
    if (step === 7) {
      const tot = computeTotals();
      $('j-final-total-readonly').value = `฿${PCT.fmtMoney(tot.grandTotal)}`;
      if (!state.serviceChargeCustomPhoto || !state.photos.SERVICE_CHARGE_IMG) {
        state.photos.SERVICE_CHARGE_IMG = buildCustomerStatementDataUrl();
        if (state.preUploadedPhotos) delete state.preUploadedPhotos.SERVICE_CHARGE_IMG;
      }
      if ($('rw-enabled').checked && !state.photos.RISK_WAIVER_IMG) state.photos.RISK_WAIVER_IMG = buildRiskWaiverDataUrl();
      renderPhotoSlots();
    }
    if (step === 8) {
      renderMaterialConfirmation();
      updateSubmitPlateText();
    }
    scheduleAutoSave();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ============================================================
   * STEP 2: RISK WAIVER + PRE-SAVE CASE (LOCAL + CLOUD)
   * ============================================================ */
  function renderRiskWaiver() {
    const pKey = currentProductKey();
    const cfg = RISK_WAIVER_BY_PRODUCT[pKey] || RISK_WAIVER_BY_PRODUCT.air;
    $('rw-product-label').textContent = L(cfg.label);
    $('btn-step2-next').textContent = $('rw-enabled').checked ? T('s2.next') : T('s2.skip_next');
    $('rw-items').innerHTML = cfg.items.map(it => `
      <label class="check-item">
        <input type="checkbox" ${state.riskWaiver[it.id] ? 'checked' : ''} onchange="MobileApp.toggleRisk('${it.id}', this.checked)" />
        <span>${PCT.esc(L(it))}</span>
      </label>`).join('');
  }

  async function preSaveCase() {
    const check = checkOrderInput(true);
    if (!check.valid) { goStep(1); return; }
    const btn = $('btn-presave-draft');
    if (btn) btn.disabled = true;
    try {
      if ($('rw-enabled').checked) {
        state.photos.RISK_WAIVER_IMG = buildRiskWaiverDataUrl();
      }
      const draft = collectCurrentDraft();
      await PCT_DB.saveDraft(draft);
      localStorage.setItem('pct.v2.activeDraftId', state.draftId);

      const mediaList = [];
      if (state.photos.RISK_WAIVER_IMG && state.photos.RISK_WAIVER_IMG.startsWith('data:')) {
        mediaList.push({ tag: 'RISK_WAIVER_IMG', label: 'Risk Waiver', type: 'image', dataUrl: state.photos.RISK_WAIVER_IMG });
      }
      if (draft.sigsData.waiver) {
        mediaList.push({ tag: 'SIG_WAIVER', label: 'Risk Signature', type: 'image', dataUrl: draft.sigsData.waiver });
      }

      const payload = {
        draftId: draft.draftId,
        jobId: state.preSavedJobId || '',
        soNumber: draft.soNumber,
        serviceDate: draft.serviceDate,
        plateNo: draft.plateNo,
        category: draft.category,
        customerName: draft.customerName,
        customerPhone: draft.customerPhone,
        riskWaiverEnabled: draft.riskWaiverEnabled,
        riskWaiverData: {
          product: currentProductKey(),
          customerFullName: draft.rwCustName || draft.customerName,
          items: draft.riskWaiver,
          customRiskNote: draft.customRiskNote
        },
        customRiskNote: draft.customRiskNote
      };

      if (!navigator.onLine) {
        await PCT_DB.enqueueSync({ type: 'PRE_SAVE_DRAFT', soNumber: draft.soNumber, serviceDate: draft.serviceDate, payload, mediaList });
        updateSyncBar();
        return PCT.toast('บันทึกเคสไว้ในเครื่องแล้ว (ออฟไลน์ — จะซิงก์ขึ้นชีทอัตโนมัติเมื่อมีเน็ต)', 'success');
      }

      const up = await PCT.uploadMediaList(mediaList, { soNumber: draft.soNumber, serviceDate: draft.serviceDate });
      if (up.ok) {
        payload.driveFolderId = up.folderId;
        payload.driveFolderUrl = up.folderUrl;
        if (up.results.RISK_WAIVER_IMG) payload.riskWaiverImageUrl = up.results.RISK_WAIVER_IMG.url;
        if (up.results.SIG_WAIVER) payload.riskWaiverSigUrl = up.results.SIG_WAIVER.url;
      }
      const res = await PCT.api('savePreInstallDraft', payload);
      if (res.ok) {
        state.preSavedJobId = res.jobId || state.preSavedJobId;
        draft.preSavedJobId = state.preSavedJobId;
        draft.cloudStatus = 'PRE_INSTALL';
        await PCT_DB.saveDraft(draft);
        PCT.toast(`บันทึกเคส ${draft.soNumber} ลงเครื่องและขึ้นระบบแล้ว! ค้นหาได้ตามวันที่ ${PCT.formatDateDMY(draft.serviceDate)}`, 'success');
      } else {
        await PCT_DB.enqueueSync({ type: 'PRE_SAVE_DRAFT', soNumber: draft.soNumber, serviceDate: draft.serviceDate, payload, mediaList });
        updateSyncBar();
        PCT.toast('บันทึกในเครื่องแล้ว (เก็บลงคิวซิงก์ขึ้นระบบอัตโนมัติ)', 'warning');
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function setJobOutcome(mode) {
    state.jobOutcome = mode || 'NORMAL';
    document.querySelectorAll('#job-outcome-tabs .survey-opt').forEach(b => b.classList.toggle('selected', b.dataset.outcome === state.jobOutcome));
    const isQuick = state.jobOutcome === 'CANCELLED' || state.jobOutcome === 'RESCHEDULED';
    if ($('quick-cancel-box')) $('quick-cancel-box').classList.toggle('hidden', !isQuick);
    if ($('step1-normal-actions')) $('step1-normal-actions').classList.toggle('hidden', isQuick);
  }

  async function onCancelPhotosSelected(input) {
    const files = Array.from(input.files || []);
    if (!files.length) return;
    if (!Array.isArray(state.cancelPhotos)) state.cancelPhotos = [];
    for (const file of files) {
      try {
        const compressed = await PCT.compressImageFile(file, 1100, 0.72, { watermarkTimestamp: true });
        state.cancelPhotos.push({ id: 'CN_' + Date.now() + '_' + state.cancelPhotos.length, dataUrl: compressed });
      } catch (e) { PCT.toast('Image error: ' + e.message, 'error'); }
    }
    input.value = '';
    renderCancelPhotosPreview();
  }

  function removeCancelPhoto(idx) {
    if (!Array.isArray(state.cancelPhotos)) return;
    state.cancelPhotos.splice(idx, 1);
    renderCancelPhotosPreview();
  }

  function renderCancelPhotosPreview() {
    const box = $('cancel-photos-preview');
    if (!box) return;
    box.innerHTML = (state.cancelPhotos || []).map((p, i) => `
      <div style="position:relative;width:82px;height:82px;border-radius:8px;overflow:hidden;border:1px solid #CBD5E1;">
        <img src="${p.dataUrl}" style="width:100%;height:100%;object-fit:cover;" />
        <button type="button" onclick="MobileApp.removeCancelPhoto(${i})" style="position:absolute;top:2px;right:2px;background:#DC2626;color:#fff;border:none;border-radius:99px;width:20px;height:20px;font-size:11px;cursor:pointer;">✕</button>
      </div>`).join('');
  }

  async function submitQuickCancelOrReschedule() {
    const check = checkOrderInput(true);
    if (!check.valid) return;
    const reason = ($('j-cancel-reason') && $('j-cancel-reason').value.trim()) || '';
    if (!reason) return PCT.toast('กรุณาระบุเหตุผลการยกเลิก / เลื่อนนัด', 'error');
    if (!state.cancelPhotos || !state.cancelPhotos.length) {
      return PCT.toast('กรุณาถ่ายหรือแนบรูปหน้างานอย่างน้อย 1 รูป', 'error');
    }
    const btn = $('btn-submit-quick-cancel');
    if (btn) btn.disabled = true;
    try {
      PCT.toast('⏳ กำลังอัปโหลดรูปและบันทึกสถานะงาน...', 'info');
      const mediaList = state.cancelPhotos.map((p, i) => ({
        tag: `CANCEL_PHOTO_${i + 1}`,
        label: `${state.jobOutcome}_${i + 1}`,
        type: 'image',
        fileName: `${state.jobOutcome}_${check.normalized}_${i + 1}.jpg`,
        dataUrl: p.dataUrl
      }));
      const payload = {
        soNumber: check.normalized,
        serviceDate: $('j-date').value || PCT.todayStr(),
        plateNo: $('j-plate').value,
        category: $('j-category').value,
        customerName: $('j-cust-name').value.trim() || '-',
        customerPhone: $('j-cust-phone').value.trim(),
        items: [],
        actualMaterials: [],
        materialUsageConfirmed: false,
        jobOutcome: state.jobOutcome,
        cancelReason: reason,
        customRiskNote: reason,
        oldUnitCx: 'No have',
        surveyCxNotHome: false
      };
      const res = await executeJobUploadAndSubmit(payload, mediaList);
      if (res && res.ok) {
        PCT.toast(`✅ บันทึก${state.jobOutcome === 'CANCELLED' ? 'ยกเลิกงาน' : 'เลื่อนนัด'} ${check.normalized} เรียบร้อยแล้ว!`, 'success');
        startFreshDraft();
      } else {
        PCT.toast('บันทึกไม่สำเร็จ กรุณาลองใหม่', 'error');
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function setOldUnitCx(val) {
    state.oldUnitCx = val || 'No have';
    document.querySelectorAll('#old-unit-opts .survey-opt').forEach(b => b.classList.toggle('selected', b.dataset.oldunit === state.oldUnitCx));
    scheduleAutoSave();
  }

  function renderOldUnitPreview() {
    const prev = $('old-unit-photo-preview');
    const st = $('old-unit-upload-status');
    const hasPhoto = Boolean(state.photos && state.photos.OLD_UNIT_SPOT);
    const uploaded = state.preUploadedPhotos && state.preUploadedPhotos.OLD_UNIT_SPOT;
    if (st) {
      if (uploaded && uploaded.url) {
        st.className = 'badge badge-green';
        st.textContent = '✅ อัปโหลดขึ้น Drive แล้ว';
      } else if (hasPhoto) {
        st.className = 'badge badge-blue';
        st.textContent = '📷 ถ่ายรูปแล้ว (พร้อมส่ง)';
      } else {
        st.className = 'badge badge-amber';
        st.textContent = '⏳ ยังไม่ได้ถ่ายรูปจุดแอร์เก่า';
      }
    }
    if (prev) {
      prev.innerHTML = hasPhoto
        ? `<img src="${state.photos.OLD_UNIT_SPOT}" style="width:100%;max-height:180px;object-fit:contain;border-radius:8px;border:1px solid #CBD5E1;background:#F8FAFC;" />`
        : '';
    }
  }

  async function onOldUnitPhotoSelected(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    const st = $('old-unit-upload-status');
    try {
      const compressed = await PCT.compressImageFile(file, 1100, 0.72, { watermarkTimestamp: true });
      state.photos.OLD_UNIT_SPOT = compressed;
      if (!state.preUploadedPhotos) state.preUploadedPhotos = {};
      delete state.preUploadedPhotos.OLD_UNIT_SPOT;
      saveMediaToPhoneDevice(compressed, 'จุดแอร์เก่า', 'jpg', false);
      renderOldUnitPreview();
      renderPhotoSlots();
      scheduleAutoSave();

      // Upload immediately to Google Drive right from Step 3!
      const soRaw = ($('j-so') && $('j-so').value.trim().toUpperCase()) || 'TEMP';
      if (st) { st.className = 'badge badge-blue'; st.textContent = '⏳ กำลังอัปโหลดขึ้น Drive...'; }
      const up = await PCT.uploadMediaList([{
        tag: 'OLD_UNIT_SPOT',
        label: 'รูปจุดติดตั้ง / จุดแอร์เก่า',
        type: 'image',
        fileName: `จุดแอร์เก่า_${soRaw}.jpg`,
        dataUrl: compressed
      }], {
        soNumber: soRaw,
        serviceDate: ($('j-date') && $('j-date').value) || PCT.todayStr(),
        folderId: state.driveFolderId || '',
        folderUrl: state.driveFolderUrl || ''
      });
      if (up && up.ok && up.results && up.results.OLD_UNIT_SPOT) {
        state.preUploadedPhotos.OLD_UNIT_SPOT = up.results.OLD_UNIT_SPOT;
        if (up.folderId) state.driveFolderId = up.folderId;
        if (up.folderUrl) state.driveFolderUrl = up.folderUrl;
        PCT.toast('✅ อัปโหลดรูปจุดแอร์เก่าขึ้น Drive เรียบร้อยแล้ว!', 'success');
      } else {
        PCT.toast('ถ่ายรูปเก็บในเครื่องแล้ว (จะอัปโหลดอีกครั้งตอนกดปิดงาน)', 'info');
      }
      renderOldUnitPreview();
    } catch (e) {
      PCT.toast('Image error: ' + e.message, 'error');
    }
    input.value = '';
  }

  function renderWmFrontCheck() {
    if ($('old-unit-cx-box')) $('old-unit-cx-box').classList.toggle('hidden', ($('j-category') && $('j-category').value) !== 'air');
    renderOldUnitPreview();
    const box = $('wm-front-checklist-box');
    if (!box) return;
    const isWm = ($('j-category') && $('j-category').value) === 'washer';
    box.classList.toggle('hidden', !isWm);
    if (!isWm) return;
    const chk = state.wmFrontCheck || { wirePlug: 'Yes', waterSystem: 'Yes', inletPipe: 'No', drainPipe: 'No' };
    box.querySelectorAll('.wm-chk-btn').forEach(btn => {
      const k = btn.dataset.wmk;
      const v = btn.dataset.wmv;
      btn.classList.toggle('selected', chk[k] === v);
    });
  }

  function setWmFrontCheck(key, val) {
    if (!state.wmFrontCheck) state.wmFrontCheck = { wirePlug: 'Yes', waterSystem: 'Yes', inletPipe: 'No', drainPipe: 'No' };
    state.wmFrontCheck[key] = val === 'No' ? 'No' : 'Yes';
    renderWmFrontCheck();
    scheduleAutoSave();
  }

  /* ============================================================
   * STEP 3: CATALOG, XIAOMI FREE PACKAGE VISUAL, SELECTED ITEMS & DISCOUNT
   * ============================================================ */
  function renderPackageRef() {
    const cat = $('j-category') ? $('j-category').value : 'air';
    const bannerEl = $('package-visual-banner');
    if (bannerEl) {
      const visualCfg = {
        air: {
          img: 'assets/free-pkg-air.jpg?v=360',
          title: '❄️ แอร์ Xiaomi — ของแถมฟรีมาตรฐาน',
          chips: ['ท่อทองแดง 4 ม.', 'สายไฟ VAF 5 ม.', 'สายดิน THW 5 ม.', 'ท่อน้ำทิ้ง PVC 4 ม.', 'เบรกเกอร์ 20A + กล่อง', 'ขายาง 3" 1 ชุด'],
          footNote: '💡 สายไฟ VAF 5 ม. × 4 เส้น = รวม 20 ม.'
        },
        washer: {
          img: 'assets/free-pkg-washer.jpg?v=360',
          title: '🧼 เครื่องซักผ้า Xiaomi — ของแถมฟรีในแพ็กเกจติดตั้งมาตรฐาน',
          chips: ['ท่อน้ำดี PVC ฟรี 8 ม.', 'สายไฟ VAF 4 ม.', 'สายดิน 4 ม.', 'เบรกเกอร์ 16A + กล่อง', 'ก๊อกสนาม 1/2" 1 ตัว', 'สายน้ำเข้าเครื่อง 120 ซม.']
        },
        fridge: {
          img: 'assets/products/fridge-cross-510l.jpg',
          title: '🧊 ตู้เย็น Xiaomi — บริการติดตั้งและปรับระดับมาตรฐาน',
          chips: ['จัดวางและปรับระดับขาตั้ง', 'ตรวจระยะระบายความร้อน', 'แนะนำการตั้งอุณหภูมิ']
        },
        tv: {
          img: 'assets/products/tv-vesa.jpg',
          title: '📺 ทีวี Xiaomi — บริการติดตั้งขาตั้ง/แขวนผนังมาตรฐาน',
          chips: ['ประกอบขาตั้ง / ยึด VESA', 'ทดสอบภาพ เสียง Wi-Fi', 'จับคู่รีโมท']
        },
        vacuum: {
          img: 'assets/products/vacuum-omni.jpg',
          title: '🧹 หุ่นยนต์ดูดฝุ่น Xiaomi — บริการติดตั้งแท่น Omni มาตรฐาน',
          chips: ['จัดวางแท่น Omni', 'เชื่อม Mi Home 2.4GHz', 'ทดสอบกลับแท่นชาร์จ']
        }
      };
      const v = visualCfg[cat];
      if (v) {
        bannerEl.innerHTML = `
          <div style="background:#fff;border:1px solid #BFDBFE;border-radius:10px;overflow:hidden;">
            <img src="${v.img}" alt="${PCT.esc(v.title)}" style="width:100%;max-height:190px;object-fit:contain;background:#F8FAFC;display:block;cursor:zoom-in;" onclick="MobileApp.openSimpleImageZoom('${v.img}','${PCT.esc(v.title)}')" />
            <div style="padding:10px 12px;border-top:1px solid #EFF6FF;">
              <div style="font-size:12.5px;font-weight:800;color:#0F4C81;margin-bottom:8px;">${PCT.esc(v.title)}</div>
              <div style="display:flex;flex-direction:column;gap:5px;">
                ${v.chips.map(ch => `<div style="display:flex;align-items:center;gap:8px;padding:6px 10px;background:#F0FDF4;border:1px solid #BBF7D0;border-radius:8px;font-size:12.5px;font-weight:700;color:#166534;"><span>✓</span><span>${PCT.esc(ch)}</span></div>`).join('')}
              </div>
              ${v.footNote ? `<div style="margin-top:8px;font-size:12px;font-weight:700;color:#0F4C81;background:#EFF6FF;border:1px solid #BFDBFE;padding:7px 10px;border-radius:8px;">${PCT.esc(v.footNote)}</div>` : ''}
            </div>
          </div>`;
      } else {
        bannerEl.innerHTML = '';
      }
    }
  }

  function renderCatalog() {
    if (!state.boot) return;
    const q = ($('catalog-search').value || '').trim().toLowerCase();
    const list = (state.boot.catalog || []).filter(item => {
      if (item.category !== state.pickerCat) return false;
      if (!q) return true;
      return `${item.nameTh} ${item.nameEn || ''} ${item.nameZh || ''} ${item.id}`.toLowerCase().includes(q);
    });
    $('catalog-list').innerHTML = list.map(item => {
      const van = item.stockSku ? state.vanMap[item.stockSku] : null;
      const stockTag = van
        ? `<span class="badge ${Number(van.Current_On_Van) <= 0 ? 'badge-red' : 'badge-green'}">Van: ${van.Current_On_Van} ${PCT.esc(van.Unit)}</span>`
        : '';
      const priceText = item.pricingMode === 'accessory50' ? '50%' : `฿${PCT.fmtMoney(item.price)}/${PCT.esc(item.unit)}`;
      return `
        <div class="catalog-row" onclick="MobileApp.addItem('${PCT.esc(item.id)}')">
          <div>
            <div class="catalog-name">${PCT.esc(itemName(item))}</div>
            <div class="catalog-meta">${PCT.esc(item.id)} ${stockTag}</div>
          </div>
          <div class="catalog-price">+ ${priceText}</div>
        </div>`;
    }).join('') || '<div style="padding:14px;text-align:center;color:var(--muted);font-size:13px;">No matching items</div>';
  }

  function addItem(itemId) {
    const item = state.boot.catalog.find(c => c.id === itemId);
    if (!item) return;
    if (item.pricingMode === 'accessory50') {
      const base = prompt(`Base accessory price (THB) for "${itemName(item)}":`, '1000');
      if (!base || isNaN(Number(base)) || Number(base) <= 0) return;
      state.selectedItems.push({ itemId, qty: 1, accessoryBasePrice: Number(base) });
    } else {
      const ex = state.selectedItems.find(x => x.itemId === itemId);
      if (ex) ex.qty = PCT.round2(ex.qty + 1);
      else state.selectedItems.push({ itemId, qty: 1, accessoryBasePrice: 0 });
    }
    invalidateAutoServiceChargeImg();
    renderSelectedItems();
    renderTechTotals();
    scheduleAutoSave();
  }

  function openCustomItemModal(targetMode) {
    $('modal-content').innerHTML = `
      <div class="modal-header-bar">
        <h3>➕ ${T('s3.custom_btn')}</h3>
        <button type="button" class="modal-close-btn" onclick="MobileApp.closeModal()">✕ ปิด</button>
      </div>
      <div class="field"><label>${T('s4.col_item')} *</label><input id="ci-name" type="text" /></div>
      <div class="form-grid">
        <div class="field"><label>${T('s4.col_unit')} (฿) *</label><input id="ci-price" type="number" min="0" step="1" /></div>
        <div class="field"><label>${T('s4.col_qty')} *</label><input id="ci-qty" type="number" min="0.1" step="0.5" value="1" /></div>
      </div>
      <div class="field"><label>Unit</label><input id="ci-unit" type="text" value="ชิ้น" /></div>
      <div class="btn-row" style="justify-content:flex-end;margin-top:12px;">
        <button class="btn btn-primary btn-block" onclick="MobileApp.confirmCustomItem('${targetMode}')">✅ ${T('common.add')}</button>
      </div>`;
    $('modal-root').classList.remove('hidden');
  }

  function confirmCustomItem(targetMode) {
    const name = $('ci-name').value.trim();
    const unitPrice = Number($('ci-price').value || 0);
    const qty = Number($('ci-qty').value || 1);
    const unit = $('ci-unit').value.trim() || 'ชิ้น';
    if (!name || unitPrice < 0 || qty <= 0) return PCT.toast('Invalid item details', 'error');
    const obj = { itemId: 'CUSTOM', isCustom: true, customName: name, customUnit: unit, customUnitPrice: unitPrice, qty };
    if (targetMode === 'edit' && state.editDraft) {
      state.editDraft.items.push(obj);
      openEditJobModalFromDraft();
    } else {
      state.selectedItems.push(obj);
      invalidateAutoServiceChargeImg();
      closeModal();
      renderSelectedItems();
      renderTechTotals();
      scheduleAutoSave();
    }
  }

  function computeTotals(itemsOverride, discountPctOverride) {
    const vatRate = Number((state.boot && state.boot.company.vatRate) || 7);
    const srcItems = itemsOverride || state.selectedItems;
    const lines = srcItems.map((sel, idx) => {
      const itemDiscountPct = Math.min(100, Math.max(0, Number(sel.itemDiscountPct || 0)));
      if (sel.isCustom || sel.itemId === 'CUSTOM') {
        const unitPrice = PCT.round2(Number(sel.customUnitPrice || 0));
        const qty = Number(sel.qty || 0);
        const grossTotal = PCT.round2(unitPrice * qty);
        const itemDiscountAmt = PCT.round2(grossTotal * (itemDiscountPct / 100));
        const lineTotal = PCT.round2(Math.max(0, grossTotal - itemDiscountAmt));
        return {
          idx, itemId: 'CUSTOM', isCustom: true,
          name: sel.customName || 'Custom Item',
          unit: sel.customUnit || 'ชิ้น',
          qty, unitPrice, grossTotal, itemDiscountPct, itemDiscountAmt, lineTotal, stockSku: ''
        };
      }
      const c = (state.boot && state.boot.catalog || []).find(x => x.id === sel.itemId);
      if (!c) return null;
      const unitPrice = c.pricingMode === 'accessory50' ? PCT.round2(sel.accessoryBasePrice * 0.5) : Number(c.price || 0);
      const qty = Number(sel.qty || 0);
      const grossTotal = PCT.round2(unitPrice * qty);
      const itemDiscountAmt = PCT.round2(grossTotal * (itemDiscountPct / 100));
      const lineTotal = PCT.round2(Math.max(0, grossTotal - itemDiscountAmt));
      return {
        idx, itemId: c.id, name: itemName(c), unit: c.unit,
        qty, unitPrice, grossTotal, itemDiscountPct, itemDiscountAmt, lineTotal, stockSku: c.stockSku || ''
      };
    }).filter(Boolean);

    const grossSubtotal = PCT.round2(lines.reduce((s, l) => s + l.grossTotal, 0));
    const itemDiscountTotal = PCT.round2(lines.reduce((s, l) => s + l.itemDiscountAmt, 0));
    const subtotal = PCT.round2(lines.reduce((s, l) => s + l.lineTotal, 0));
    const discountPct = discountPctOverride != null
      ? Math.min(100, Math.max(0, Number(discountPctOverride || 0)))
      : Math.min(100, Math.max(0, Number(($('j-discount') && $('j-discount').value) || 0)));
    const discount = PCT.round2(subtotal * (discountPct / 100));
    const beforeVat = PCT.round2(subtotal - discount);
    const vat = PCT.round2(beforeVat * (vatRate / 100));
    const grandTotal = PCT.round2(beforeVat + vat);
    return { lines, grossSubtotal, itemDiscountTotal, subtotal, discountPct, discount, beforeVat, vatRate, vat, grandTotal };
  }

  function renderSelectedItems() {
    const tot = computeTotals();
    $('selected-count').textContent = String(tot.lines.length);
    if (!tot.lines.length) {
      $('selected-items-box').innerHTML = `<p style="color:var(--muted);font-size:13px;text-align:center;margin:10px 0;">-</p>`;
      return;
    }
    $('selected-items-box').innerHTML = tot.lines.map(l => `
      <div class="line-card">
        <div class="line-head">
          <div><strong>${PCT.esc(l.name)}</strong> ${l.isCustom ? '<span class="badge badge-amber">Custom</span>' : ''} ${l.itemDiscountPct > 0 ? `<span class="badge badge-green">ลด ${l.itemDiscountPct}%</span>` : ''}</div>
          <button class="btn btn-ghost btn-sm" style="color:var(--danger);" onclick="MobileApp.removeItem(${l.idx})">✕</button>
        </div>
        <div class="line-controls">
          <span class="locked-price-chip">฿${PCT.fmtMoney(l.unitPrice)} / ${PCT.esc(l.unit)}</span>
          <label style="font-size:12px;">${T('s4.col_qty')}:
            <input type="number" min="0.1" step="0.5" value="${l.qty}" oninput="MobileApp.updateQty(${l.idx}, this.value, true)" />
          </label>
          <span id="sel-line-tot-${l.idx}" style="margin-left:auto;font-weight:800;color:var(--primary);">
            ${l.itemDiscountPct > 0 ? `<span style="text-decoration:line-through;color:var(--muted);font-size:11px;margin-right:4px;">฿${PCT.fmtMoney(l.grossTotal)}</span>` : ''}
            ฿${PCT.fmtMoney(l.lineTotal)}
          </span>
        </div>
        <div style="display:flex;align-items:center;gap:6px;margin-top:8px;padding-top:6px;border-top:1px dashed #E2E8F0;flex-wrap:wrap;">
          <span style="font-size:11px;color:var(--muted);font-weight:600;">ลดเฉพาะชิ้นนี้:</span>
          <button type="button" class="survey-opt ${l.itemDiscountPct === 0 ? 'selected' : ''}" style="padding:3px 9px;font-size:11px;" onclick="MobileApp.setItemDiscount(${l.idx}, 0)">0%</button>
          <button type="button" class="survey-opt ${l.itemDiscountPct === 50 ? 'selected' : ''}" style="padding:3px 9px;font-size:11px;" onclick="MobileApp.setItemDiscount(${l.idx}, 50)">50% (มีของเดิม)</button>
          <input type="number" min="0" max="100" step="1" value="${l.itemDiscountPct || 0}" oninput="MobileApp.setItemDiscount(${l.idx}, this.value, true)" style="width:58px;padding:3px 6px;border:1px solid #CBD5E1;border-radius:6px;font-size:11px;text-align:right;" />
          <span style="font-size:11px;color:var(--muted);">%</span>
        </div>
      </div>`).join('');
  }

  function syncDiscountPresetPills() {
    const cur = Number(($('j-discount') && $('j-discount').value) || 0);
    document.querySelectorAll('#discount-pct-presets .survey-opt').forEach(btn => {
      btn.classList.toggle('selected', Number(btn.textContent.replace('%', '')) === cur);
    });
  }

  function setDiscountPct(pct) {
    $('j-discount').value = pct;
    invalidateAutoServiceChargeImg();
    syncDiscountPresetPills();
    renderTechTotals();
    scheduleAutoSave();
  }

  function renderTechTotals() {
    const t = computeTotals();
    $('tech-totals-preview').innerHTML = `
      <div class="totals-row"><span>${T('s4.subtotal')}</span><strong>฿${PCT.fmtMoney(t.subtotal)}</strong></div>
      ${t.discount > 0 ? `<div class="totals-row" style="color:var(--danger);"><span>${T('s4.discount')} (${t.discountPct}%)</span><strong>-฿${PCT.fmtMoney(t.discount)}</strong></div>` : ''}
      <div class="totals-row"><span>${T('s4.before_vat')}</span><span>฿${PCT.fmtMoney(t.beforeVat)}</span></div>
      <div class="totals-row"><span>VAT ${t.vatRate}%</span><span>฿${PCT.fmtMoney(t.vat)}</span></div>
      <div class="totals-row grand"><span>${T('s4.grand_total')}</span><span>฿${PCT.fmtMoney(t.grandTotal)}</span></div>`;
  }

  /* ============================================================
   * STEP 4: CUSTOMER PRESENTATION VIEW
   * ============================================================ */
  function renderCustomerView() {
    const comp = (state.boot && state.boot.company) || window.PCT_CONFIG.defaultCompany;
    const t = computeTotals();
    $('cust-company-name').textContent = state.lang === 'en' ? comp.nameEn : comp.nameTh;
    $('cust-company-sub').textContent = `${comp.nameEn} | Tax ID: ${comp.taxId}`;
    const dispPhone = PCT.fmtPhone($('j-cust-phone').value);
    $('cust-meta-info').innerHTML = `
      <strong>Order:</strong> ${PCT.esc($('j-so').value.trim() || '-')} &nbsp;|&nbsp;
      <strong>Date:</strong> ${PCT.esc(PCT.formatDateDMY($('j-date').value))}<br/>
      <strong>Customer:</strong> ${PCT.esc($('j-cust-name').value.trim() || '-')} ${dispPhone ? `(${PCT.esc(dispPhone)})` : ''}`;

    $('cust-items-tbody').innerHTML = t.lines.length
      ? t.lines.map(l => `
          <tr>
            <td>${PCT.esc(l.name)}${l.itemDiscountPct > 0 ? `<div style="font-size:11px;color:#059669;font-weight:700;">ส่วนลดเฉพาะชิ้น ${l.itemDiscountPct}% (-฿${PCT.fmtMoney(l.itemDiscountAmt)})</div>` : ''}</td>
            <td class="num">${l.qty} ${PCT.esc(l.unit)}</td>
            <td class="num">${PCT.fmtMoney(l.unitPrice)}</td>
            <td class="num"><strong>${PCT.fmtMoney(l.lineTotal)}</strong></td>
          </tr>`).join('')
      : `<tr><td colspan="4" style="text-align:center;color:var(--muted);">${T('s7.pay_none')}</td></tr>`;

    $('cust-totals-box').innerHTML = `
      <div class="totals-row"><span>${T('s4.subtotal')}</span><span>฿${PCT.fmtMoney(t.subtotal)}</span></div>
      ${t.discount > 0 ? `<div class="totals-row" style="color:var(--success);"><span>${T('s4.discount')}</span><span>-฿${PCT.fmtMoney(t.discount)}</span></div>` : ''}
      <div class="totals-row"><span>${T('s4.before_vat')}</span><span>฿${PCT.fmtMoney(t.beforeVat)}</span></div>
      <div class="totals-row"><span>VAT ${t.vatRate}%</span><span>฿${PCT.fmtMoney(t.vat)}</span></div>
      <div class="totals-row grand"><span>${T('s4.grand_total')}</span><span>฿${PCT.fmtMoney(t.grandTotal)}</span></div>`;

    const noteVal = ($('j-discount-note') ? $('j-discount-note').value.trim() : '');
    const noteBox = $('cust-note-box');
    if (noteBox) {
      if (noteVal) {
        noteBox.innerHTML = `<strong>${T('s4.note_label')}:</strong><br/>${PCT.esc(noteVal).replace(/\n/g, '<br/>')}`;
        noteBox.classList.remove('hidden');
      } else {
        noteBox.classList.add('hidden');
      }
    }

    const ks = PCT.getKShopDisplay(comp);
    $('cust-bank-text').innerHTML = `
      <div style="font-size:14px;font-weight:800;color:#065F46;">${PCT.esc(ks.channel)}</div>
      <div style="font-size:14px;font-weight:700;color:#0F172A;margin:4px 0;">${PCT.esc(T('s4.kshop_merchant'))}</div>
      <div style="font-size:12px;color:#475569;">${PCT.esc(T('s4.kshop_ref'))}</div>`;
  }

  /* ============================================================
   * STEP 5: CUSTOMER SURVEY + PRIVATE FEEDBACK LOCK
   * ============================================================ */
  function renderSurvey() {
    const pKey = ($('j-category') && $('j-category').value) || 'air';
    const cfg = RISK_WAIVER_BY_PRODUCT[pKey] || RISK_WAIVER_BY_PRODUCT.air;
    $('survey-cat-badge').textContent = pKey === 'oow' ? 'งานซ่อม (OOW)' : L(cfg.label);
    const tpl = getSurveyTemplate(pKey);
    const titleTxt = state.lang === 'en' ? (tpl.titleEn || tpl.title) : (state.lang === 'zh' ? (tpl.titleZh || tpl.title) : tpl.title);
    $('survey-container').innerHTML = `
      <div style="font-size:13px;font-weight:800;color:var(--primary);margin-bottom:8px;padding:8px 10px;background:#EFF6FF;border-radius:8px;">
        📋 ${PCT.esc(titleTxt)}
      </div>
      ${tpl.qs.map((q, idx) => {
        const opts = q.type === 'yn' ? ['ใช่', 'ไม่ใช่'] : ['พอใจมาก', 'พอใจ', 'ไม่พอใจ'];
        const qTxt = state.lang === 'en' ? (q.en || q.text) : (state.lang === 'zh' ? (q.zh || q.text) : q.text);
        return `
          <div class="survey-q">
            <div style="font-size:13px;font-weight:600;">${idx + 1}. ${PCT.esc(qTxt)}</div>
            <div class="survey-opts">
              ${opts.map(opt => `
                <button type="button" class="survey-opt ${state.survey[q.id] === opt ? 'selected' : ''}"
                  onclick="MobileApp.pickSurvey('${q.id}', '${PCT.esc(opt)}')">${PCT.esc(opt)}</button>`).join('')}
            </div>
          </div>`;
      }).join('')}`;
  }

  function buildSatisfactionFormDataUrl(cat, answers, sigDataUrl) {
    const tpl = getSurveyTemplate(cat);
    const dateText = PCT.formatDateDMY(($('j-date') && $('j-date').value) || PCT.todayStr());
    const custName = ($('j-cust-name') && $('j-cust-name').value.trim()) || '-';
    const soText = ($('j-so') && $('j-so').value.trim()) || '-';
    const sess = PCT.getSession() || {};
    const techName = sess.name || sess.userId || '-';
    const plateNo = ($('j-plate') && $('j-plate').value) || '';

    const W = 1000;
    const H = 1360;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 1.5;

    // Outer header box
    const M = 46;
    const TW = W - M * 2;
    let y = 44;
    ctx.strokeRect(M, y, TW, 64);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(tpl.title, W / 2, y + 41);
    ctx.textAlign = 'left';

    // Date & Customer Row
    y += 64;
    ctx.strokeRect(M, y, TW, 42);
    const c1 = M + 150, c2 = M + 450, c3 = M + 620;
    ctx.beginPath();
    ctx.moveTo(c1, y); ctx.lineTo(c1, y + 42);
    ctx.moveTo(c2, y); ctx.lineTo(c2, y + 42);
    ctx.moveTo(c3, y); ctx.lineTo(c3, y + 42);
    ctx.stroke();
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(tpl.dateLabel, M + 12, y + 27);
    ctx.font = '16px sans-serif';
    ctx.fillText(`${dateText} (${soText})`, c1 + 12, y + 27);
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('ชื่อผู้รับบริการ', c2 + 12, y + 27);
    ctx.font = '16px sans-serif';
    ctx.fillText(custName.slice(0, 28), c3 + 12, y + 27);

    // Table Header
    y += 62;
    const qColW = Math.round(TW * 0.65);
    const ansColX = M + qColW;
    const ansColW = TW - qColW;
    ctx.fillStyle = '#F1F5F9';
    ctx.fillRect(M, y, TW, 38);
    ctx.strokeRect(M, y, TW, 38);
    ctx.beginPath(); ctx.moveTo(ansColX, y); ctx.lineTo(ansColX, y + 38); ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('คำถาม', M + qColW / 2, y + 25);
    ctx.fillText('คำตอบ', ansColX + ansColW / 2, y + 25);
    ctx.textAlign = 'left';
    y += 38;

    // 9 Question Rows
    tpl.qs.forEach(q => {
      const rowH = 68;
      ctx.strokeRect(M, y, TW, rowH);
      ctx.beginPath(); ctx.moveTo(ansColX, y); ctx.lineTo(ansColX, y + rowH); ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.font = '15px sans-serif';
      const wrapped = wrapCanvasText(ctx, q.text, qColW - 22).slice(0, 2);
      wrapped.forEach((ln, li) => {
        ctx.fillText(ln, M + 12, y + (wrapped.length === 1 ? 39 : 27 + li * 23));
      });

      const opts = q.type === 'yn' ? ['ใช่', 'ไม่ใช่'] : ['พอใจมาก', 'พอใจ', 'ไม่พอใจ'];
      const subW = ansColW / opts.length;
      opts.forEach((opt, oi) => {
        const sx = ansColX + oi * subW;
        if (oi > 0) {
          ctx.beginPath(); ctx.moveTo(sx, y); ctx.lineTo(sx, y + rowH); ctx.stroke();
        }
        const picked = answers && answers[q.id] === opt;
        if (picked) {
          ctx.fillStyle = '#DCFCE7';
          ctx.fillRect(sx + 1, y + 1, subW - 2, rowH - 2);
        }
        ctx.fillStyle = picked ? '#166534' : '#334155';
        ctx.font = picked ? 'bold 15px sans-serif' : '14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(opt, sx + subW / 2, y + 26);
        if (picked) {
          ctx.font = 'bold 22px sans-serif';
          ctx.fillText('✓', sx + subW / 2, y + 54);
        }
        ctx.textAlign = 'left';
      });
      y += rowH;
    });

    // Customer Signature Row
    const sigRowH = 92;
    ctx.strokeRect(M, y, TW, sigRowH);
    ctx.beginPath(); ctx.moveTo(ansColX, y); ctx.lineTo(ansColX, y + sigRowH); ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ลายเซ็นผู้รับบริการ', M + qColW / 2, y + 52);
    ctx.textAlign = 'left';
    const sigCanvas = $('sig-survey');
    if (sigCanvas && state.sigs.survey && !state.sigs.survey.isEmpty()) {
      ctx.drawImage(sigCanvas, ansColX + 18, y + 8, ansColW - 36, sigRowH - 16);
    } else if (sigDataUrl) {
      ctx.fillStyle = '#166534';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText('✓ ลงนามดิจิทัลแล้ว', ansColX + 36, y + 52);
    }
    y += sigRowH;

    // Hotline Box
    const hotH = 74;
    ctx.strokeRect(M, y, TW, hotH);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('หากคุณมีข้อสงสัยหรือพบปัญหาเกี่ยวกับผลิตภัณฑ์ ติดต่อเราได้ที่ : 1800014171', W / 2, y + 30);
    ctx.font = '15px sans-serif';
    ctx.fillText('( จันทร์ - เสาร์ เวลา 09:00-20:00 )', W / 2, y + 56);
    ctx.textAlign = 'left';
    y += hotH + 34;

    // Bottom Installer / Technician Box
    const techSplit = M + Math.round(TW * 0.48);
    const botRows = [
      [tpl.techRows[0] || 'ชื่อผู้ติดตั้ง / ช่างผู้ให้บริการ', techName],
      ['ลายเซ็นช่าง / ผู้ให้บริการ', 'ลงนามดิจิทัลผ่านระบบ PCT'],
      [tpl.techRows[1] || 'ทะเบียนรถ / ทีมช่าง', plateNo ? `${techName} (${plateNo})` : techName],
      ['วันที่บันทึกเอกสาร', `${dateText} • Order: ${soText}`]
    ];
    botRows.forEach(([lbl, val]) => {
      const rh = 38;
      ctx.strokeRect(M, y, TW, rh);
      ctx.beginPath(); ctx.moveTo(techSplit, y); ctx.lineTo(techSplit, y + rh); ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(lbl, M + 12, y + 25);
      ctx.font = '15px sans-serif';
      ctx.fillText(String(val || '-'), techSplit + 12, y + 25);
      y += rh;
    });

    return c.toDataURL('image/png');
  }

  function pickNotHomePreset(text) {
    const el = $('survey-not-home-note');
    if (el) el.value = text;
    state.surveyNotHomeNote = text;
    scheduleAutoSave();
  }

  function buildCxNotHomeSurveyDataUrl(catKey, noteText) {
    const tpl = getSurveyTemplate(catKey);
    const sess = PCT.getSession() || {};
    const so = ($('j-so') && $('j-so').value.trim().toUpperCase()) || '-';
    const cust = ($('j-cust-name') && $('j-cust-name').value.trim()) || '-';
    const plate = ($('j-plate') && $('j-plate').value) || '-';
    const dateStr = PCT.formatDateDMY(($('j-date') && $('j-date').value) || PCT.todayStr());
    const stamp = PCT.formatTimestampDMYHMS(new Date());

    const c = document.createElement('canvas');
    c.width = 900;
    c.height = 680;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, c.width, c.height);

    // Header
    ctx.fillStyle = '#0F4C81';
    ctx.fillRect(0, 0, c.width, 96);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 24px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('ใบประเมินความพึงพอใจลูกค้า (Satisfaction Form)', 32, 42);
    ctx.font = '16px "Segoe UI", Tahoma, sans-serif';
    ctx.fillStyle = '#BAE6FD';
    ctx.fillText(tpl.title || 'Xiaomi Service Satisfaction Form', 32, 72);

    // Status Banner: CX not at home
    ctx.fillStyle = '#FFFBEB';
    ctx.fillRect(32, 120, c.width - 64, 78);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3;
    ctx.strokeRect(32, 120, c.width - 64, 78);
    ctx.lineWidth = 1;
    ctx.fillStyle = '#B45309';
    ctx.font = 'bold 26px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('สถานะ: ลูกค้าไม่อยู่หน้างาน (CX not at home)', 52, 168);

    // Job info block
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(32, 218, c.width - 64, 118);
    ctx.strokeStyle = '#CBD5E1';
    ctx.strokeRect(32, 218, c.width - 64, 118);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 17px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(`เลขที่ใบงาน (Order): ${so}`, 52, 252);
    ctx.fillText(`วันที่บริการ: ${dateStr}`, 560, 252);
    ctx.font = '16px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(`ชื่อลูกค้า: ${cust}`, 52, 286);
    ctx.fillText(`ช่างผู้ให้บริการ: ${sess.fullName || sess.userId || '-'}   |   ทะเบียนรถ: ${plate}`, 52, 318);

    // Explanation Note Box
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(32, 356, c.width - 64, 220);
    ctx.strokeStyle = '#94A3B8';
    ctx.strokeRect(32, 356, c.width - 64, 220);
    ctx.fillStyle = '#0F4C81';
    ctx.font = 'bold 18px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('คำอธิบายกรณีลูกค้าไม่อยู่หน้างาน:', 52, 392);

    ctx.fillStyle = '#1E293B';
    ctx.font = '18px "Segoe UI", Tahoma, sans-serif';
    const raw = String(noteText || '').trim();
    const maxChars = 54;
    const lines = [];
    raw.split(/\r?\n/).forEach(para => {
      let cur = para.trim();
      while (cur.length > maxChars) {
        lines.push(cur.slice(0, maxChars));
        cur = cur.slice(maxChars);
      }
      if (cur) lines.push(cur);
    });
    lines.slice(0, 5).forEach((ln, i) => {
      ctx.fillText(ln, 52, 430 + i * 32);
    });

    // Footer timestamp
    ctx.fillStyle = '#64748B';
    ctx.font = '14px Consolas, "Courier New", monospace';
    ctx.fillText(`บันทึกโดยระบบ PCT Technician | เวลา: ${stamp}`, 32, 620);
    ctx.fillText('หมายเหตุ: ไม่มีการลงลายมือชื่อลูกค้าเนื่องจากลูกค้าไม่อยู่หน้างาน (CX not at home)', 32, 646);

    return c.toDataURL('image/png');
  }

  function confirmCxNotAtHomeSurvey() {
    const note = ($('survey-not-home-note') && $('survey-not-home-note').value.trim()) || '';
    if (!note) {
      PCT.toast('กรุณาแตะเลือกปุ่มลัดหรือพิมพ์คำอธิบายกรณีลูกค้าไม่อยู่หน้างานก่อนครับ', 'warning');
      if ($('survey-not-home-note')) $('survey-not-home-note').focus();
      return;
    }
    state.surveyCxNotHome = true;
    state.surveyNotHomeNote = note;
    state.surveyCompleted = true;
    const catKey = ($('j-category') && $('j-category').value) || 'air';
    try {
      const formImg = buildCxNotHomeSurveyDataUrl(catKey, note);
      state.photos.SURVEY_PHOTO = formImg;
      saveMediaToPhoneDevice(formImg, 'SATISFACTION_CX_NOT_HOME', 'png', true);
      renderPhotoSlots();
    } catch (_) {}
    scheduleAutoSave();
    PCT.toast('✅ สร้างภาพใบประเมิน (ลูกค้าไม่อยู่หน้างาน) พร้อมคำอธิบายแล้ว', 'success');
    showLineOaPostScreen();
  }

  function updateSurveyLockUI() {
    $('survey-locked-view').classList.toggle('hidden', !state.surveyLocked);
    $('survey-device-box').classList.toggle('hidden', state.surveyLocked || state.surveyMode !== 'device');
    $('survey-online-box').classList.toggle('hidden', state.surveyMode !== 'online');
  }

  async function onConfirmDeviceSurvey() {
    if (!state.sigs.survey || state.sigs.survey.isEmpty()) {
      return PCT.toast(T('s5.sig_label'), 'error');
    }
    const so = $('j-so').value.trim().toUpperCase() || 'DRAFT';
    const catKey = ($('j-category') && $('j-category').value) || 'air';
    const privateNote = ($('survey-private-note').value || '').trim();
    const surveyAnswers = Object.assign({}, state.survey);
    const sigUrl = state.sigs.survey.toDataURL();

    // Auto-render official Xiaomi Satisfaction Form PNG (KEEP answers & signature so tech can view/re-edit if misclicked!)
    try {
      const formImg = buildSatisfactionFormDataUrl(catKey, surveyAnswers, sigUrl);
      state.photos.SURVEY_PHOTO = formImg;
      state.surveySigDataUrl = sigUrl;
      saveMediaToPhoneDevice(formImg, 'SATISFACTION_FORM', 'png', true);
    } catch (_) {}

    $('survey-private-note').value = '';
    state.surveyLocked = true;
    state.surveyCompleted = true;
    updateSurveyLockUI();

    const fbPayload = {
      soNumber: so,
      serviceDate: $('j-date').value || PCT.todayStr(),
      plateNo: $('j-plate').value,
      category: catKey,
      lang: state.lang,
      answers: surveyAnswers,
      privateNote,
      signatureDataUrl: sigUrl,
      source: 'DEVICE_LOCKED'
    };

    if (navigator.onLine) {
      const r = await PCT.api('submitPrivateFeedback', fbPayload, { retries: 2 });
      if (!r.ok) {
        await PCT_DB.enqueueSync({ type: 'PRIVATE_FEEDBACK', soNumber: so, serviceDate: fbPayload.serviceDate, payload: fbPayload });
        updateSyncBar();
      }
    } else {
      await PCT_DB.enqueueSync({ type: 'PRIVATE_FEEDBACK', soNumber: so, serviceDate: fbPayload.serviceDate, payload: fbPayload });
      updateSyncBar();
    }

    scheduleAutoSave();
    showLineOaPostScreen();
  }

  function reopenDeviceSurvey() {
    state.surveyLocked = false;
    $('line-oa-post-card').classList.add('hidden');
    $('survey-main-card').classList.remove('hidden');
    renderSurvey();
    updateSurveyLockUI();
    setTimeout(() => {
      if (state.sigs.survey) {
        state.sigs.survey.resize(true);
        if (state.surveySigDataUrl) state.sigs.survey.loadDataURL(state.surveySigDataUrl);
      }
    }, 60);
    PCT.toast('เปิดแบบประเมินให้แก้ไข/เซ็นใหม่ได้แล้วครับ', 'info');
  }

  function previewSurveyImage() {
    const img = state.photos && state.photos.SURVEY_PHOTO;
    if (!img) return PCT.toast('ยังไม่มีภาพใบประเมิน', 'warning');
    openSimpleImageZoom(img, '⭐ ภาพใบประเมินความพึงพอใจลูกค้า');
  }

  function openSimpleImageZoom(srcOrTag, title) {
    const resolvedSrc = (state.photos && state.photos[srcOrTag]) ? state.photos[srcOrTag] : srcOrTag;
    if (!resolvedSrc) return;
    $('qr-lightbox-body').innerHTML = `
      <div class="modal-header-bar" style="margin:-18px -16px 12px;">
        <strong style="font-size:14px;color:var(--primary);text-align:left;">${PCT.esc(title || 'ดูรูปภาพ')}</strong>
        <button type="button" class="modal-close-btn" onclick="MobileApp.closeQrZoom()">✕ ปิด</button>
      </div>
      <img src="${resolvedSrc}" style="width:100%;max-height:76vh;object-fit:contain;border-radius:10px;border:1px solid #E2E8F0;" alt="preview" />`;
    $('qr-lightbox').classList.remove('hidden');
  }

  function buildOnlineSurveyUrl() {
    const base = location.href.split('?')[0].replace(/index\.html$/i, '').replace(/\/?$/, '/') + 'survey.html';
    const so = encodeURIComponent($('j-so').value.trim() || 'SO-PENDING');
    const cat = encodeURIComponent(currentProductKey());
    const api = encodeURIComponent(PCT.getApiUrl());
    const lang = encodeURIComponent(state.lang);
    return `${base}?so=${so}&cat=${cat}&lang=${lang}&api=${api}`;
  }

  function renderOnlineSurveyQr() {
    const url = buildOnlineSurveyUrl();
    $('online-survey-url-text').textContent = url;
    const box = $('online-survey-qr');
    box.innerHTML = '';
    if (window.qrcode) {
      const qr = window.qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      box.innerHTML = qr.createSvgTag(4, 2);
    }
  }

  function showLineOaPostScreen() {
    $('line-oa-so-display').textContent = $('j-so').value.trim() || '-';
    $('survey-main-card').classList.add('hidden');
    $('line-oa-post-card').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ============================================================
   * STEP 6: PRODUCT-SPECIFIC CHECKLIST + ACTUAL MATERIAL CONFIRMATION
   * ============================================================ */
  function renderChecklist() {
    const items = getChecklistItems();
    $('checklist-container').innerHTML = items.map(item => `
      <label class="check-item">
        <input type="checkbox" ${state.checklist[item.id] ? 'checked' : ''} onchange="MobileApp.toggleCheck('${item.id}', this.checked)" />
        <span>${PCT.esc(L(item))}</span>
      </label>`).join('');
  }

  function getBilledQtyBySku() {
    const tot = computeTotals();
    const map = {};
    (tot.lines || []).forEach(l => {
      if (l.stockSku && Number(l.qty) > 0) {
        const sku = String(l.stockSku).trim().toUpperCase();
        map[sku] = PCT.round2((map[sku] || 0) + Number(l.qty || 0));
      }
    });
    return map;
  }

  function getConfirmableMaterialItems() {
    const cat = ($('j-category') && $('j-category').value) || 'air';
    const rules = PCT.CONFIRMABLE_STOCK_RULES || {};
    const seedMap = PCT.getSeedConsumMap ? PCT.getSeedConsumMap() : {};
    const billedBySku = getBilledQtyBySku();
    const extraSet = new Set((state.extraMaterialSkus || []).map(s => String(s).toUpperCase()));
    const skuOrder = [];
    const seen = new Set();

    const addSku = sku => {
      let k = String(sku || '').trim().toUpperCase();
      if (k === 'CM77') k = 'CM11'; // Unify VAF 100m & 90m into one wire SKU (CM11)
      if (!k || seen.has(k)) return;
      seen.add(k);
      skuOrder.push(k);
    };

    // 1. Standard confirmable SKUs (>=200 THB & bulk rolls) matching current job category
    Object.keys(rules).forEach(sku => {
      const r = rules[sku];
      if (cat === 'oow' || (r.categories && r.categories.includes(cat))) addSku(sku);
    });
    // 2. Any SKU billed in Step 3 or already given a quantity in state.materialUsage or manually added
    Object.keys(billedBySku).forEach(addSku);
    Object.keys(state.materialUsage || {}).forEach(sku => {
      if (Number(state.materialUsage[sku] || 0) > 0) addSku(sku);
    });
    extraSet.forEach(addSku);
    // 3. Dynamic Catalog >= 200 THB items with stockSku for this category
    ((state.boot && state.boot.catalog) || []).forEach(c => {
      if (c.stockSku && Number(c.price || 0) >= 200 && (cat === 'oow' || c.category === cat)) {
        addSku(c.stockSku);
      }
    });

    return skuOrder.map(sku => {
      const r = rules[sku] || null;
      const seed = seedMap[sku] || null;
      const van = state.vanMap[sku] || null;
      const catItem = ((state.boot && state.boot.catalog) || []).find(c => String(c.stockSku || '').toUpperCase() === sku);
      const convFactor = Number((r && r.convFactor) || (seed && seed.convFactor) || 1);
      const whUnit = (r && r.whUnit) || (seed && seed.whUnit) || (van && van.Unit) || 'ชิ้น';
      const vanUnit = (van && van.Unit) || (r && r.vanUnit) || (seed && seed.vanUnit) || (catItem && catItem.unit) || 'ชิ้น';
      const group = (r && r.group) || (convFactor > 1 || whUnit === 'ม้วน' || whUnit === 'เส้น' ? 'BULK_ROLL' : 'MAIN_200');
      const freeStd = Number((r && r.freeQuota && r.freeQuota[cat]) || 0);
      const billedQty = Number(billedBySku[sku] || 0);
      // Ensure actualQty defaults to at least billedQty if technician hasn't edited this SKU yet
      let actualQty = state.materialUsage && state.materialUsage[sku] != null
        ? Number(state.materialUsage[sku])
        : billedQty;
      if (actualQty < billedQty) actualQty = billedQty;
      const freeUsed = PCT.round2(Math.max(0, actualQty - billedQty));
      const label = state.lang === 'en'
        ? ((r && r.labelEn) || (catItem && catItem.nameEn) || (van && van.Item_Name) || (seed && seed.nameTh) || sku)
        : (state.lang === 'zh'
          ? ((r && r.labelZh) || (catItem && catItem.nameZh) || (seed && seed.nameZh) || (van && van.Item_Name) || sku)
          : ((r && r.labelTh) || (van && van.Item_Name) || (seed && seed.nameTh) || (catItem && catItem.nameTh) || sku));
      const step = (r && r.step) || (vanUnit === 'm' || vanUnit === 'kg' ? 0.5 : 1);
      const onVan = van ? Number(van.Current_On_Van || 0) : null;
      return {
        sku, group, label, whUnit, convFactor, vanUnit, step,
        freeStd, billedQty, actualQty: PCT.round2(actualQty), freeUsed, onVan
      };
    });
  }

  function buildConfirmedMaterialsPayload() {
    return getConfirmableMaterialItems()
      .filter(it => it.actualQty > 0 || it.billedQty > 0)
      .map(it => ({
        stockSku: it.sku,
        itemName: it.label,
        unit: it.vanUnit,
        group: it.group,
        freePkgQty: it.freeUsed,
        billedQty: it.billedQty,
        actualQty: it.actualQty
      }));
  }

  function renderMaterialConfirmation() {
    const listEl = $('mat-confirm-list');
    if (!listEl) return;
    const plate = ($('j-plate') && $('j-plate').value) || '-';
    if ($('mat-plate-badge')) $('mat-plate-badge').textContent = plate;
    if ($('mat-usage-confirmed')) $('mat-usage-confirmed').checked = Boolean(state.materialUsageConfirmed);

    const items = getConfirmableMaterialItems();
    const mainItems = items.filter(x => x.group === 'MAIN_200');
    const bulkItems = items.filter(x => x.group !== 'MAIN_200');

    const renderGroup = (title, badgeColor, arr) => {
      if (!arr.length) return '';
      return `
        <div style="margin-bottom:10px;">
          <div style="font-size:12px;font-weight:800;color:${badgeColor};margin-bottom:6px;padding:5px 8px;background:#F8FAFC;border-radius:7px;border-left:3px solid ${badgeColor};">${PCT.esc(title)}</div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${arr.map(it => {
              const vanBadge = it.onVan != null
                ? `<span class="badge ${it.onVan <= 0 ? 'badge-red' : 'badge-gray'}" style="font-size:10.5px;">บนรถ: ${PCT.esc(PCT.formatRollBalance(it.onVan, it.convFactor, it.whUnit, it.vanUnit))}</span>`
                : '';
              const freeHint = it.freeStd > 0
                ? `<span class="badge badge-blue" style="font-size:10.5px;">ในเซ็ตฟรี ≤ ${it.freeStd} ${PCT.esc(it.vanUnit)}</span>`
                : '';
              const billedBadge = it.billedQty > 0
                ? `<span class="badge badge-amber" style="font-size:10.5px;">คิดเงิน Step 3: ${it.billedQty} ${PCT.esc(it.vanUnit)}</span>`
                : '';
              const comboPreset = (it.freeStd > 0 && it.billedQty > 0) ? PCT.round2(it.freeStd + it.billedQty) : it.freeStd;
              return `
                <div class="line-card" style="padding:9px 11px;border-color:${it.actualQty > 0 ? '#10B981' : '#E2E8F0'};background:${it.actualQty > 0 ? '#F0FDF4' : '#FFFFFF'};">
                  <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;flex-wrap:wrap;">
                    <div>
                      <strong style="font-size:13px;color:#0F172A;">${PCT.esc(it.label)}</strong>
                      <span style="font-size:11px;color:var(--muted);">(${PCT.esc(it.sku)})</span>
                      <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px;">${vanBadge}${freeHint}${billedBadge}</div>
                    </div>
                    <div style="display:flex;align-items:center;gap:4px;">
                      <button type="button" class="btn btn-outline btn-sm" style="padding:4px 9px;" onclick="MobileApp.bumpMaterialUsageQty('${PCT.esc(it.sku)}', -${it.step})">−</button>
                      <input type="number" min="${it.billedQty}" step="${it.step}" value="${it.actualQty}"
                        oninput="MobileApp.setMaterialUsageQty('${PCT.esc(it.sku)}', this.value, true)"
                        style="width:70px;padding:5px 6px;border:1.5px solid #0F4C81;border-radius:8px;font-weight:800;font-size:14px;text-align:center;background:#fff;" />
                      <span style="font-size:12px;font-weight:700;color:#334155;min-width:22px;">${PCT.esc(it.vanUnit)}</span>
                      <button type="button" class="btn btn-primary btn-sm" style="padding:4px 9px;" onclick="MobileApp.bumpMaterialUsageQty('${PCT.esc(it.sku)}', ${it.step})">+</button>
                    </div>
                  </div>
                  ${comboPreset > 0 ? `
                    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:6px;">
                      <button type="button" class="survey-opt ${it.actualQty === comboPreset ? 'selected' : ''}" style="padding:2px 8px;font-size:11px;" onclick="MobileApp.setMaterialUsageQty('${PCT.esc(it.sku)}', ${comboPreset})">
                        ⚡ ใช้เต็มระยะฟรี${it.billedQty > 0 ? '+ส่วนเกิน' : ''} (${comboPreset} ${PCT.esc(it.vanUnit)})
                      </button>
                      ${it.billedQty === 0 ? `<button type="button" class="survey-opt ${it.actualQty === 0 ? 'selected' : ''}" style="padding:2px 8px;font-size:11px;" onclick="MobileApp.setMaterialUsageQty('${PCT.esc(it.sku)}', 0)">ไม่ได้ใช้ (0)</button>` : ''}
                    </div>` : ''}
                  ${it.actualQty > 0 ? `
                    <div style="margin-top:6px;padding-top:5px;border-top:1px dashed #86EFAC;font-size:11.5px;color:#065F46;font-weight:700;">
                      ✂️ ตัดสต็อกรถรวม: ${it.actualQty} ${PCT.esc(it.vanUnit)} &nbsp;(ในเซ็ตฟรี: ${it.freeUsed} ${PCT.esc(it.vanUnit)} + คิดเงินเพิ่ม: ${it.billedQty} ${PCT.esc(it.vanUnit)})
                    </div>` : ''}
                </div>`;
            }).join('')}
          </div>
        </div>`;
    };

    listEl.innerHTML =
      renderGroup('1. อุปกรณ์หลักงานติดตั้ง (มูลค่า ≥ 200 บาท)', '#0F4C81', mainItems) +
      renderGroup('2. สายไฟ / ท่อทองแดง / วัสดุเบิกจำนวนมาก (กรอกหน่วยที่ใช้จริง)', '#059669', bulkItems) ||
      '<div style="padding:10px;text-align:center;color:var(--muted);font-size:12.5px;">ไม่มีรายการบังคับในหมวดนี้ — กด "+ เพิ่มวัสดุอื่นบนรถ" หากมีการใช้อะไหล่</div>';

    const used = items.filter(x => x.actualQty > 0);
    const sumEl = $('mat-confirm-summary');
    if (sumEl) {
      if (!used.length) {
        sumEl.innerHTML = '📊 <strong>สรุปยอดตัดสต็อกรถคันนี้:</strong> 0 รายการ (ไม่ใช้วัสดุจากสต็อกรถ)';
      } else {
        sumEl.innerHTML = `📊 <strong>สรุปยอดตัดสต็อกรถ ${PCT.esc(plate)} (${used.length} รายการ):</strong><br/>` +
          used.map(u => `• <strong>${PCT.esc(u.label)}</strong>: ใช้จริงรวม <strong>${u.actualQty} ${PCT.esc(u.vanUnit)}</strong> (ฟรีในเซ็ต ${u.freeUsed} + คิดเงิน ${u.billedQty})`).join('<br/>');
      }
    }
    updateSubmitPlateText();
  }

  function setMaterialUsageQty(sku, val, inPlace) {
    const k = String(sku || '').trim().toUpperCase();
    const billed = Number(getBilledQtyBySku()[k] || 0);
    const num = Math.max(billed, PCT.round2(Math.max(0, Number(val || 0))));
    if (!state.materialUsage) state.materialUsage = {};
    state.materialUsage[k] = num;
    if (!inPlace) renderMaterialConfirmation();
    scheduleAutoSave();
  }

  function bumpMaterialUsageQty(sku, delta) {
    const items = getConfirmableMaterialItems();
    const found = items.find(x => x.sku === String(sku || '').toUpperCase());
    const cur = found ? found.actualQty : 0;
    setMaterialUsageQty(sku, PCT.round2(cur + Number(delta || 0)));
  }

  function prefillStandardMaterialUsage() {
    const items = getConfirmableMaterialItems();
    if (!state.materialUsage) state.materialUsage = {};
    items.forEach(it => {
      if (it.freeStd > 0 || it.billedQty > 0) {
        state.materialUsage[it.sku] = PCT.round2(it.freeStd + it.billedQty);
      }
    });
    renderMaterialConfirmation();
    scheduleAutoSave();
    PCT.toast('ดึงค่าเริ่มต้นในเซ็ตฟรี + ส่วนเกินที่คิดเงินแล้ว (ปรับแก้ตัวเลขตามใช้จริงได้เลย)', 'info');
  }

  function resetMaterialUsageZero() {
    const billed = getBilledQtyBySku();
    state.materialUsage = {};
    Object.keys(billed).forEach(k => { state.materialUsage[k] = billed[k]; });
    state.materialUsageConfirmed = false;
    if ($('mat-usage-confirmed')) $('mat-usage-confirmed').checked = false;
    renderMaterialConfirmation();
    scheduleAutoSave();
  }

  function openAddExtraStockSkuModal() {
    const existing = new Set(getConfirmableMaterialItems().map(x => x.sku));
    const seedList = (window.PCT_CATALOG_SEED && window.PCT_CATALOG_SEED.consumItems) || [];
    const pool = state.vanStock && state.vanStock.length
      ? state.vanStock.map(s => ({ sku: s.Stock_SKU, name: s.Item_Name, bal: `${s.Current_On_Van} ${s.Unit}` }))
      : seedList.map(c => ({ sku: c.sku, name: c.nameTh, bal: c.vanUnit }));
    const avail = pool.filter(p => p.sku && !existing.has(String(p.sku).toUpperCase()));
    $('modal-content').innerHTML = `
      <div class="modal-header-bar">
        <h3>➕ เลือกเพิ่มวัสดุจากสต็อกรถ</h3>
        <button type="button" class="modal-close-btn" onclick="MobileApp.closeModal()">✕ ปิด</button>
      </div>
      <div style="max-height:360px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;">
        ${avail.map(p => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:8px;border:1px solid #E2E8F0;border-radius:8px;">
            <div style="font-size:12.5px;"><strong>${PCT.esc(p.name)}</strong> <span style="color:var(--muted);">(${PCT.esc(p.sku)} • ${PCT.esc(p.bal)})</span></div>
            <button type="button" class="btn btn-primary btn-sm" onclick="MobileApp.addExtraStockSku('${PCT.esc(p.sku)}')">เลือก</button>
          </div>`).join('') || '<p style="text-align:center;color:var(--muted);font-size:12.5px;">แสดงครบทุกรายการบนรถแล้ว</p>'}
      </div>`;
    $('modal-root').classList.remove('hidden');
  }

  function addExtraStockSku(sku) {
    const k = String(sku || '').trim().toUpperCase();
    if (!k) return;
    if (!state.extraMaterialSkus) state.extraMaterialSkus = [];
    if (!state.extraMaterialSkus.includes(k)) state.extraMaterialSkus.push(k);
    if (!state.materialUsage) state.materialUsage = {};
    if (!state.materialUsage[k]) state.materialUsage[k] = 1;
    closeModal();
    renderMaterialConfirmation();
    scheduleAutoSave();
  }

  function proceedFromStep6() {
    goStep(7);
  }

  /* ============================================================
   * STEP 7: PRODUCT-SPECIFIC PHOTOS + AUTO-SAVE TO PHONE DEVICE
   * ============================================================ */
  function saveMediaToPhoneDevice(dataUrl, tag, ext, silent) {
    if (!dataUrl || !String(dataUrl).startsWith('data:')) return;
    const so = ($('j-so') && $('j-so').value.trim().replace(/[^\w-]/g, '')) || 'PCT';
    const d = new Date();
    const ts = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`;
    const fileName = `${so}_${tag}_${ts}.${ext || 'jpg'}`;
    const mimeMatch = String(dataUrl).match(/^data:([^;]+);/);
    const mime = (mimeMatch && mimeMatch[1]) || (ext === 'mp4' ? 'video/mp4' : 'image/jpeg');

    // 1. Native Android APK Bridge -> saves straight to Pictures/PCTTech or Movies/PCTTech!
    if (window.AndroidBridge && typeof window.AndroidBridge.saveToGallery === 'function') {
      try {
        window.AndroidBridge.saveToGallery(dataUrl, fileName, mime);
        if (!silent) PCT.toast(`💾 บันทึกลงแกลเลอรีมือถือแล้ว (${fileName})`, 'success');
        return;
      } catch (_) {}
    }

    // 2. Web Browser / PWA -> convert dataUrl to Blob with 60s lifecycle so first click never drops!
    try {
      PCT.downloadDataUrl(dataUrl, fileName, mime);
      if (!silent) PCT.toast(`💾 เซฟรูปพร้อมเวลาลงเครื่องแล้ว (${fileName})`, 'success');
    } catch (_) {}
  }

  let _liveCamStream = null;
  let _liveCamTimer = null;
  let _liveCamHandler = null;

  function openLiveCamera(title, onCapturedDataUrl) {
    _liveCamHandler = onCapturedDataUrl;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const fb = $('live-cam-fallback-input');
      if (fb) fb.click();
      return;
    }
    const modal = $('live-cam-modal');
    const vid = $('live-cam-video');
    const tsEl = $('live-cam-ts');
    if ($('live-cam-title')) $('live-cam-title').textContent = title || '📸 กล้องถ่ายภาพพร้อมเวลา';
    modal.classList.remove('hidden');
    const updateClock = () => { if (tsEl) tsEl.textContent = PCT.formatTimestampDMYHMS(new Date()); };
    updateClock();
    if (_liveCamTimer) clearInterval(_liveCamTimer);
    _liveCamTimer = setInterval(updateClock, 500);

    navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1600 }, height: { ideal: 1200 } },
      audio: false
    }).then(stream => {
      _liveCamStream = stream;
      vid.srcObject = stream;
      vid.play().catch(() => {});
    }).catch(() => {
      closeLiveCamera();
      // Show an immediate 1-tap native file picker modal so browser async gesture block never swallows the click
      $('modal-content').innerHTML = `
        <div class="modal-header-bar">
          <h3 style="margin:0;font-size:15px;">📷 เปิดกล้อง/เลือกรูปจากเครื่อง</h3>
          <button type="button" class="modal-close-btn" onclick="MobileApp.closeModal()">✕ ปิด</button>
        </div>
        <div style="font-size:13px;color:var(--muted);margin-bottom:12px;">อุปกรณ์นี้ไม่รองรับกล้องในเว็บโดยตรง กดปุ่มด้านล่างเพื่อเปิดกล้องหรืออัลบั้มของเครื่องได้ทันที:</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <label class="btn btn-primary" style="flex:1;justify-content:center;cursor:pointer;">
            📷 เปิดกล้องถ่ายรูป
            <input type="file" accept="image/*" capture="environment" class="file-input-hidden" onchange="MobileApp.closeModal();MobileApp.onLiveCamFallbackFile(this)" />
          </label>
          <label class="btn btn-outline" style="flex:1;justify-content:center;cursor:pointer;">
            🖼️ เลือกจากอัลบั้ม
            <input type="file" accept="image/*" class="file-input-hidden" onchange="MobileApp.closeModal();MobileApp.onLiveCamFallbackFile(this)" />
          </label>
        </div>`;
      $('modal-root').classList.remove('hidden');
    });
  }

  function closeLiveCamera() {
    if (_liveCamTimer) { clearInterval(_liveCamTimer); _liveCamTimer = null; }
    if (_liveCamStream) {
      _liveCamStream.getTracks().forEach(t => t.stop());
      _liveCamStream = null;
    }
    const vid = $('live-cam-video');
    if (vid) vid.srcObject = null;
    if ($('live-cam-modal')) $('live-cam-modal').classList.add('hidden');
  }

  function captureLiveCameraFrame() {
    const vid = $('live-cam-video');
    if (!vid || !vid.videoWidth) return PCT.toast('กำลังเตรียมกล้อง รอสักครู่...', 'warning');
    const maxW = 1100;
    const scale = vid.videoWidth > maxW ? (maxW / vid.videoWidth) : 1;
    const c = document.createElement('canvas');
    c.width = Math.round(vid.videoWidth * scale);
    c.height = Math.round(vid.videoHeight * scale);
    const ctx = c.getContext('2d');
    ctx.drawImage(vid, 0, 0, c.width, c.height);

    // Burn live capture timestamp onto photo
    const stamp = PCT.formatTimestampDMYHMS(new Date());
    const fontSize = Math.max(18, Math.round(c.width * 0.028));
    ctx.font = `700 ${fontSize}px Consolas, "Courier New", monospace`;
    const tw = ctx.measureText(stamp).width;
    const padX = Math.round(fontSize * 0.55);
    const padY = Math.round(fontSize * 0.35);
    const boxW = tw + padX * 2;
    const boxH = fontSize + padY * 2;
    const margin = Math.max(12, Math.round(c.width * 0.018));
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(c.width - boxW - margin, c.height - boxH - margin, boxW, boxH);
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(stamp, c.width - boxW - margin + padX, c.height - boxH - margin + boxH / 2 + 1);

    const dataUrl = c.toDataURL('image/jpeg', 0.76);
    const cb = _liveCamHandler;
    closeLiveCamera();
    if (typeof cb === 'function') cb(dataUrl);
  }

  async function onLiveCamFallbackFile(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    const cb = _liveCamHandler;
    closeLiveCamera();
    try {
      const compressed = await PCT.compressImageFile(file, 1100, 0.74, { watermarkTimestamp: true });
      if (typeof cb === 'function') cb(compressed);
    } catch (e) {
      PCT.toast('Image error: ' + e.message, 'error');
    }
    input.value = '';
  }

  function openLiveCameraForSlot(tag) {
    openLiveCamera(`📸 ถ่ายรูป: ${tag}`, (dataUrl) => {
      state.photos[tag] = dataUrl;
      if (tag === 'SERVICE_CHARGE_IMG') state.serviceChargeCustomPhoto = true;
      if (state.preUploadedPhotos && state.preUploadedPhotos[tag]) delete state.preUploadedPhotos[tag];
      if (tag === 'MI_HOME_APP' && state.miHomeWaiver) state.miHomeWaiver.enabled = false;
      saveMediaToPhoneDevice(dataUrl, tag, 'jpg', false);
      renderPhotoSlots();
      scheduleAutoSave();
    });
  }

  function openLiveCameraForOldUnit() {
    openLiveCamera('📸 ถ่ายรูปจุดแอร์เก่า', async (dataUrl) => {
      state.photos.OLD_UNIT_SPOT = dataUrl;
      if (!state.preUploadedPhotos) state.preUploadedPhotos = {};
      delete state.preUploadedPhotos.OLD_UNIT_SPOT;
      saveMediaToPhoneDevice(dataUrl, 'จุดแอร์เก่า', 'jpg', false);
      renderOldUnitPreview();
      renderPhotoSlots();
      scheduleAutoSave();
      const st = $('old-unit-upload-status');
      const soRaw = ($('j-so') && $('j-so').value.trim().toUpperCase()) || 'TEMP';
      if (st) { st.className = 'badge badge-blue'; st.textContent = '⏳ กำลังอัปโหลดขึ้น Drive...'; }
      const up = await PCT.uploadMediaList([{
        tag: 'OLD_UNIT_SPOT', label: 'รูปจุดติดตั้ง / จุดแอร์เก่า', type: 'image',
        fileName: `จุดแอร์เก่า_${soRaw}.jpg`, dataUrl
      }], {
        soNumber: soRaw,
        serviceDate: ($('j-date') && $('j-date').value) || PCT.todayStr(),
        folderId: state.driveFolderId || '',
        folderUrl: state.driveFolderUrl || ''
      });
      if (up && up.ok && up.results && up.results.OLD_UNIT_SPOT) {
        state.preUploadedPhotos.OLD_UNIT_SPOT = up.results.OLD_UNIT_SPOT;
        if (up.folderId) state.driveFolderId = up.folderId;
        if (up.folderUrl) state.driveFolderUrl = up.folderUrl;
        PCT.toast('✅ เซฟลงเครื่อง + อัปโหลดรูปจุดแอร์เก่าขึ้น Drive แล้ว!', 'success');
      }
      renderOldUnitPreview();
    });
  }

  function openLiveCameraForCancel() {
    openLiveCamera('📸 ถ่ายรูปหน้างาน (ยกเลิก/เลื่อนนัด)', (dataUrl) => {
      if (!Array.isArray(state.cancelPhotos)) state.cancelPhotos = [];
      state.cancelPhotos.push({ id: 'CN_' + Date.now() + '_' + state.cancelPhotos.length, dataUrl });
      saveMediaToPhoneDevice(dataUrl, state.jobOutcome || 'CANCEL', 'jpg', false);
      renderCancelPhotosPreview();
    });
  }

  function checkJobDateFreshness() {
    const el = $('j-date');
    const warn = $('j-date-stale-warn');
    if (!el || !warn) return;
    const today = PCT.todayStr();
    warn.classList.toggle('hidden', !el.value || el.value >= today);
  }

  function setJobDateToday() {
    if ($('j-date')) $('j-date').value = PCT.todayStr();
    checkJobDateFreshness();
    scheduleAutoSave();
    PCT.toast('✅ เปลี่ยนวันที่ใบงานเป็นวันนี้แล้ว', 'success');
  }

  function backupAllMediaToPhone() {
    const slots = getActivePhotoSlots();
    let count = 0;
    (state.repairPhotos || []).forEach((rp, idx) => {
      if (rp && rp.dataUrl) {
        count++;
        setTimeout(() => saveMediaToPhoneDevice(rp.dataUrl, `REPAIR_${idx + 1}`, 'jpg', true), count * 220);
      }
    });
    slots.forEach((s) => {
      if (s.kind === 'video' || s.kind === 'media') {
        if (state.cleaningVideo && state.cleaningVideo.dataUrl) {
          count++;
          setTimeout(() => saveMediaToPhoneDevice(state.cleaningVideo.dataUrl, s.tag, state.cleaningVideo.ext || 'mp4', true), count * 220);
        }
      } else if (state.photos[s.tag]) {
        count++;
        setTimeout(() => saveMediaToPhoneDevice(state.photos[s.tag], s.tag, 'jpg', true), count * 220);
      }
    });
    if (!count) return PCT.toast('ยังไม่มีรูปหรือวิดีโอในเคสนี้', 'warning');
    PCT.toast(`💾 กำลังบันทึกรูปและวิดีโอทั้งหมด ${count} ไฟล์ลงเครื่องโทรศัพท์...`, 'success');
  }

  function renderPhotoSlots() {
    const cat = ($('j-category') && $('j-category').value) || 'air';
    const slots = getActivePhotoSlots();
    let repairHtml = '';
    if (cat === 'oow') {
      const rps = state.repairPhotos || [];
      repairHtml = `
        <div class="photo-slot ${rps.length ? 'has-img' : ''}" style="grid-column:1 / -1;border:2px dashed var(--primary);background:#F8FAFC;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <div style="font-size:13px;font-weight:800;color:var(--primary);">🔧 1–4. รูปงานซ่อม (เพิ่มได้ไม่จำกัด — บันทึกลงคอลัมน์ "รูปอื่นๆ")</div>
            <span class="badge badge-blue">${rps.length} รูป</span>
          </div>
          <div style="font-size:11px;color:var(--muted);">แนบรูปอาการเสีย, อะไหล่ที่เปลี่ยน, จุดซ่อม, SN หรือรูปเพิ่มเติมกี่รูปก็ได้ (หัวข้อ 5–11 ด้านล่างคงไว้ครบ)</div>
          ${rps.length ? `
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px;margin:8px 0;">
              ${rps.map((rp, i) => `
                <div style="position:relative;border:1px solid #CBD5E1;border-radius:8px;overflow:hidden;background:#fff;">
                  <img src="${rp.dataUrl}" style="width:100%;height:84px;object-fit:cover;display:block;" alt="repair-${i + 1}" />
                  <button type="button" onclick="MobileApp.removeRepairPhoto(${i})" style="position:absolute;top:2px;right:2px;background:rgba(220,38,38,.9);color:#fff;border:none;border-radius:50%;width:22px;height:22px;font-size:12px;cursor:pointer;">✕</button>
                  <div style="font-size:10px;text-align:center;padding:2px;color:#334155;">รูปที่ ${i + 1}</div>
                </div>`).join('')}
            </div>` : ''}
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
            <label class="btn btn-primary btn-sm" style="cursor:pointer;flex:1;">
              📷 ถ่ายรูปงานซ่อมเพิ่ม
              <input type="file" accept="image/*" capture="environment" class="file-input-hidden" onchange="MobileApp.onRepairPhotosSelected(this)" />
            </label>
            <label class="btn btn-outline btn-sm" style="cursor:pointer;flex:1;">
              🖼️ เลือกหลายรูปจากคลังภาพ
              <input type="file" accept="image/*" multiple class="file-input-hidden" onchange="MobileApp.onRepairPhotosSelected(this)" />
            </label>
          </div>
        </div>`;
    }

    $('photo-slots-grid').innerHTML = repairHtml + slots.map(slot => {
      const label = `${slot.num}. ${L(slot.label)}`;
      if (slot.kind === 'video' || slot.kind === 'media') {
        const vid = state.cleaningVideo;
        const isImg = vid && vid.isImage;
        const preVid = state.preUploadedPhotos && state.preUploadedPhotos.CLEANING_VIDEO;
        const hasCloudVid = Boolean(preVid && preVid.url);
        let vidStatusHtml = '<div style="font-size:11px;color:var(--muted);">รองรับทั้งรูปภาพและวิดีโอ (MP4/MOV/JPG ≤ 35 MB • แนะนำคลิป 10-15 วินาที)</div>';
        if (state.videoReading) {
          vidStatusHtml = '<div style="font-size:11.5px;color:#1D4ED8;font-weight:700;background:#EFF6FF;padding:6px 8px;border-radius:6px;">⏳ กำลังอ่านและเตรียมไฟล์วิดีโอ กรุณารอสักครู่...</div>';
        } else if (vid) {
          const mediaPreview = isImg
            ? `<img src="${vid.dataUrl || preVid.url}" class="photo-thumb" alt="cleaning" />`
            : (vid.dataUrl
              ? `<video src="${vid.dataUrl}" controls playsinline class="photo-thumb" style="background:#000;"></video>`
              : `<div style="background:#0F172A;color:#fff;padding:12px;border-radius:8px;font-size:12px;text-align:center;">🎬 ${PCT.esc(vid.name || 'CLEANING_VIDEO.mp4')} (${vid.sizeMB || '-'} MB)</div>`);
          let cloudBadge = '';
          if (state.videoUploading) {
            cloudBadge = `<div style="font-size:11px;color:#1D4ED8;font-weight:700;margin-top:3px;">☁️ กำลังอัปโหลดขึ้น Google Drive ล่วงหน้า...</div>`;
          } else if (hasCloudVid) {
            cloudBadge = `<div style="font-size:11px;color:#059669;font-weight:700;margin-top:3px;">☁️ อัปโหลดขึ้น Google Drive สำเร็จแล้ว! (พร้อมบันทึกเข้าชีท 100%)</div>`;
          } else if (state.videoUploadError) {
            cloudBadge = `<div style="font-size:11px;color:#DC2626;font-weight:700;margin-top:3px;">⚠️ อัปโหลดล่วงหน้าไม่สำเร็จ (${PCT.esc(state.videoUploadError)}) <button type="button" class="btn btn-outline btn-sm" style="padding:2px 8px;font-size:10.5px;margin-left:4px;" onclick="MobileApp.retryCleaningVideoUpload()">🔄 ลองอัปโหลดใหม่</button></div>`;
          }
          vidStatusHtml = `${mediaPreview}<div style="font-size:11px;color:var(--success);font-weight:600;">✅ ${isImg ? `รูปทำความสะอาด (${vid.sizeMB} MB)` : `วิดีโอ ${vid.sizeMB} MB (${PCT.esc(vid.name)})`} • เซฟลงเครื่องแล้ว</div>${cloudBadge}`;
        }
        return `
          <div class="photo-slot ${vid ? 'has-img' : ''}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <div style="font-size:12px;font-weight:700;">🧹 ${PCT.esc(label)}</div>
              ${hasCloudVid ? '<span class="badge badge-green">☁️ บน Drive แล้ว</span>' : (state.videoUploading ? '<span class="badge badge-blue">⏳ กำลังอัปโหลด</span>' : '')}
            </div>
            ${vidStatusHtml}
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <label class="btn btn-outline btn-sm" style="cursor:pointer;flex:1;">
                📷 ถ่ายรูป
                <input type="file" accept="image/*" capture="environment" class="file-input-hidden" onchange="MobileApp.onVideoSelected(this)" />
              </label>
              <label class="btn btn-outline btn-sm" style="cursor:pointer;flex:1;">
                🎥 ถ่ายวิดีโอ
                <input type="file" accept="video/*" capture="environment" class="file-input-hidden" onchange="MobileApp.onVideoSelected(this)" />
              </label>
              <label class="btn btn-ghost btn-sm" style="cursor:pointer;flex:1;">
                🖼️ คลังภาพ/วิดีโอ
                <input type="file" accept="image/*,video/*" class="file-input-hidden" onchange="MobileApp.onVideoSelected(this)" />
              </label>
            </div>
          </div>`;
      }

      const img = state.photos[slot.tag];
      const autoBtn = slot.autoFrom === 'statement'
        ? `<button type="button" class="btn btn-ghost btn-sm" onclick="MobileApp.regenSystemImage('statement')">🔄</button>`
        : (slot.autoFrom === 'waiver'
          ? `<button type="button" class="btn btn-ghost btn-sm" onclick="MobileApp.regenSystemImage('waiver')">🔄</button>` : '');
      const isMiHomeSlot = slot.tag === 'MI_HOME_APP';
      const mhActive = isMiHomeSlot && state.miHomeWaiver && state.miHomeWaiver.enabled;

      return `
        <div class="photo-slot ${img ? 'has-img' : ''}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <div style="font-size:12px;font-weight:700;">${PCT.esc(label)}</div>
            ${mhActive ? `<span class="badge badge-amber">${state.miHomeWaiver.mode === 'not_home' ? '🏠 ลูกค้าไม่อยู่บ้าน' : '📝 ใบเหตุผลลูกค้า'}</span>` : ''}
          </div>
          ${img ? `<img src="${img}" class="photo-thumb" alt="${slot.tag}" style="cursor:zoom-in;" onclick="MobileApp.openSimpleImageZoom('${slot.tag}')" />` : ''}
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn ${img ? 'btn-ghost' : 'btn-outline'} btn-sm" style="flex:1;" onclick="MobileApp.openLiveCameraForSlot('${slot.tag}')">${T('s7.btn_camera')}</button>
            <label class="btn ${slot.isSlip || slot.isSurveyPhoto ? 'btn-primary' : 'btn-ghost'} btn-sm" style="cursor:pointer;flex:1;position:relative;">
              ${T('s7.btn_gallery')}
              <input type="file" accept="image/*" class="file-input-hidden" onchange="MobileApp.onPhotoSelected('${slot.tag}', this, false)" />
            </label>
            ${autoBtn}
          </div>
          ${isMiHomeSlot ? `
            <div style="margin-top:6px;padding-top:6px;border-top:1px dashed #CBD5E1;display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn ${mhActive ? 'btn-primary' : 'btn-outline'} btn-sm" style="flex:1;font-size:11.5px;border-color:#F59E0B;${mhActive ? '' : 'color:#B45309;background:#FFFBEB;'}" onclick="MobileApp.openMiHomeWaiverModal()">
                ${mhActive ? '✏️ แก้ไขใบเหตุผลไม่เชื่อม Mi Home' : '📝 ไม่สะดวกเชื่อมแอป / ลูกค้าไม่อยู่บ้าน'}
              </button>
              ${mhActive && img ? `<button type="button" class="btn btn-ghost btn-sm" style="font-size:11.5px;" onclick="MobileApp.openSimpleImageZoom('MI_HOME_APP')">👁️ ดูเอกสาร</button>` : ''}
            </div>
          ` : ''}
        </div>`;
    }).join('');
  }

  async function onRepairPhotosSelected(input) {
    const files = Array.from(input.files || []);
    if (!files.length) return;
    if (!Array.isArray(state.repairPhotos)) state.repairPhotos = [];
    for (const file of files) {
      try {
        const compressed = await PCT.compressImageFile(file, 1100, 0.72, { watermarkTimestamp: true });
        const idx = state.repairPhotos.length + 1;
        state.repairPhotos.push({ id: 'RP_' + Date.now() + '_' + idx, dataUrl: compressed, name: file.name || `repair_${idx}.jpg` });
        saveMediaToPhoneDevice(compressed, `REPAIR_${idx}`, 'jpg', true);
      } catch (e) {
        PCT.toast('Image error: ' + e.message, 'error');
      }
    }
    input.value = '';
    renderPhotoSlots();
    scheduleAutoSave();
    PCT.toast(`เพิ่มรูปงานซ่อมแล้ว ${files.length} รูป (รวม ${state.repairPhotos.length} รูป)`, 'success');
  }

  function removeRepairPhoto(idx) {
    if (!Array.isArray(state.repairPhotos)) return;
    state.repairPhotos.splice(idx, 1);
    renderPhotoSlots();
    scheduleAutoSave();
  }

  function stripDataUrlCodecParams(raw) {
    const s = String(raw || '');
    const marker = ';base64,';
    const idx = s.indexOf(marker);
    if (!s.startsWith('data:') || idx < 5) return s;
    const cleanMime = (s.slice(5, idx).split(';')[0] || 'video/mp4').trim();
    return 'data:' + cleanMime + marker + s.slice(idx + marker.length);
  }

  async function preUploadCleaningMediaNow() {
    if (!state.cleaningVideo || !state.cleaningVideo.dataUrl || !navigator.onLine) return;
    const vid = state.cleaningVideo;
    const soRaw = ($('j-so') && $('j-so').value.trim().toUpperCase()) || 'TEMP';
    state.videoUploading = true;
    state.videoUploadError = '';
    renderPhotoSlots();
    try {
      const ext = vid.ext || (vid.isImage ? 'jpg' : 'mp4');
      const up = await PCT.uploadMediaList([{
        tag: 'CLEANING_VIDEO',
        label: 'Video of cleaning the room',
        type: vid.isImage ? 'image' : 'video',
        ext,
        fileName: `CLEANING_VIDEO_${soRaw}.${ext}`,
        dataUrl: vid.dataUrl
      }], {
        soNumber: soRaw,
        serviceDate: ($('j-date') && $('j-date').value) || PCT.todayStr(),
        folderId: state.driveFolderId || '',
        folderUrl: state.driveFolderUrl || ''
      });
      if (up && up.ok && up.results && up.results.CLEANING_VIDEO) {
        if (!state.preUploadedPhotos) state.preUploadedPhotos = {};
        state.preUploadedPhotos.CLEANING_VIDEO = up.results.CLEANING_VIDEO;
        if (up.folderId) state.driveFolderId = up.folderId;
        if (up.folderUrl) state.driveFolderUrl = up.folderUrl;
        state.videoUploadError = '';
        PCT.toast('✅ อัปโหลดวิดีโอทำความสะอาดขึ้น Google Drive สำเร็จแล้ว!', 'success');
      } else {
        state.videoUploadError = (up && up.error) || 'อัปโหลดไม่สำเร็จ';
      }
    } catch (err) {
      state.videoUploadError = (err && err.message) || 'Network error';
    } finally {
      state.videoUploading = false;
      renderPhotoSlots();
      scheduleAutoSave();
    }
  }

  function retryCleaningVideoUpload() {
    if (!state.cleaningVideo || !state.cleaningVideo.dataUrl) {
      return PCT.toast('กรุณาเลือกไฟล์วิดีโอใหม่อีกครั้ง', 'warning');
    }
    preUploadCleaningMediaNow();
  }

  async function onVideoSelected(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    if (!state.preUploadedPhotos) state.preUploadedPhotos = {};
    delete state.preUploadedPhotos.CLEANING_VIDEO;
    state.videoUploadError = '';
    const isImage = String(file.type || '').startsWith('image/');
    if (isImage) {
      try {
        const compressed = await PCT.compressImageFile(file, 1100, 0.75, { watermarkTimestamp: true });
        const sizeMB = PCT.round2((compressed.length * 0.75) / (1024 * 1024));
        state.cleaningVideo = { dataUrl: compressed, ext: 'jpg', sizeMB, name: file.name || 'cleaning.jpg', isImage: true };
        saveMediaToPhoneDevice(compressed, 'CLEANING_PHOTO', 'jpg', false);
        renderPhotoSlots();
        scheduleAutoSave();
        preUploadCleaningMediaNow();
      } catch (e) {
        PCT.toast('Image error: ' + e.message, 'error');
      }
      input.value = '';
      return;
    }
    const sizeMB = PCT.round2(file.size / (1024 * 1024));
    if (sizeMB > 35) {
      input.value = '';
      alert(`⚠️ ไฟล์วิดีโอขนาด ${sizeMB} MB ใหญ่เกินลิมิต 35 MB\nกรุณาถ่ายคลิปทำความสะอาดสั้นลง (ประมาณ 10–15 วินาที) หรือแนบรูปภาพทำความสะอาดแทน เพื่อให้ระบบอัปโหลดเข้าชีทได้ 100% ครับ`);
      return;
    }
    state.videoReading = true;
    renderPhotoSlots();
    const reader = new FileReader();
    reader.onerror = () => {
      state.videoReading = false;
      renderPhotoSlots();
      PCT.toast('ไม่สามารถอ่านไฟล์วิดีโอได้ กรุณาลองถ่ายใหม่', 'error');
    };
    reader.onload = e => {
      state.videoReading = false;
      const ext = ((file.name && file.name.includes('.')) ? file.name.split('.').pop() : 'mp4').toLowerCase();
      const cleanDataUrl = stripDataUrlCodecParams(e.target.result);
      state.cleaningVideo = { dataUrl: cleanDataUrl, ext, sizeMB, name: file.name || ('cleaning.' + ext), isImage: false };
      saveMediaToPhoneDevice(cleanDataUrl, 'CLEANING_VIDEO', ext, false);
      renderPhotoSlots();
      scheduleAutoSave();
      preUploadCleaningMediaNow();
    };
    reader.readAsDataURL(file);
    input.value = '';
  }

  async function onPhotoSelected(tag, input, fromCamera) {
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      const compressed = await PCT.compressImageFile(file, 1100, 0.72, { watermarkTimestamp: true });
      state.photos[tag] = compressed;
      if (tag === 'SERVICE_CHARGE_IMG') state.serviceChargeCustomPhoto = true;
      if (state.preUploadedPhotos && state.preUploadedPhotos[tag]) delete state.preUploadedPhotos[tag];
      if (tag === 'MI_HOME_APP' && state.miHomeWaiver) state.miHomeWaiver.enabled = false;
      // ALWAYS save captured/selected photo to phone storage as safety backup!
      saveMediaToPhoneDevice(compressed, tag, 'jpg', false);
      renderPhotoSlots();
      scheduleAutoSave();
    } catch (e) {
      PCT.toast('Image error: ' + e.message, 'error');
    }
  }

  function regenSystemImage(which) {
    if (which === 'statement') {
      state.serviceChargeCustomPhoto = false;
      if (state.preUploadedPhotos) delete state.preUploadedPhotos.SERVICE_CHARGE_IMG;
      state.photos.SERVICE_CHARGE_IMG = buildCustomerStatementDataUrl();
    }
    else if (which === 'waiver') {
      if (state.preUploadedPhotos) delete state.preUploadedPhotos.RISK_WAIVER_IMG;
      state.photos.RISK_WAIVER_IMG = buildRiskWaiverDataUrl();
    }
    else if (which === 'mihome' && state.miHomeWaiver && state.miHomeWaiver.enabled) {
      if (state.preUploadedPhotos) delete state.preUploadedPhotos.MI_HOME_APP;
      const catKey = ($('j-category') && $('j-category').value) || 'air';
      state.photos.MI_HOME_APP = buildMiHomeWaiverDocDataUrl(catKey, state.miHomeWaiver);
    }
    renderPhotoSlots();
    scheduleAutoSave();
    PCT.toast('สร้างรูปเอกสารระบบใหม่ตามยอดล่าสุดแล้ว!', 'success');
  }

  /* ============================================================
   * XIAOMI HOME NON-CONNECTION WAIVER FORM & DOCUMENT PNG (v3.9.5)
   * Matches official Xiaomi Home Customer Document + adapts by Category
   * ============================================================ */
  const MI_HOME_REASONS = [
    { id: 'no_wish',     col: 0, label: 'ลูกค้าไม่ประสงค์เชื่อมต่อ' },
    { id: 'no_wifi',     col: 1, label: 'สถานที่ติดตั้งไม่มี Wi-Fi' },
    { id: 'no_pwd',      col: 0, label: 'ลูกค้าไม่ทราบรหัสผ่าน Wi-Fi' },
    { id: 'router_err',  col: 1, label: 'อินเทอร์เน็ตหรือเราเตอร์ Wi-Fi มีปัญหา' },
    { id: 'hotspot_err', col: 0, label: 'การเชื่อมต่อผ่านฮอตสปอตมือถือมีปัญหา' },
    { id: 'other_tech',  col: 1, label: 'ปัญหาทางเทคนิคอื่น ๆ (โปรดระบุ)' }
  ];

  const MI_HOME_DOC_TEMPLATES = {
    air: {
      title: 'การเชื่อมต่อเครื่องปรับอากาศกับแอป Xiaomi Home',
      step3Title: '3 เพิ่มเครื่องปรับอากาศ',
      step3Desc: ['เปิดแอป กดเครื่องหมาย "+"', 'ที่มุมขวาบน แล้วทำตาม', 'คำแนะนำในแอป Mi Home'],
      resetTitle: '2. รีเซ็ต Wi-Fi ของเครื่องปรับอากาศ',
      resetDesc: 'ที่รีโมท กดปุ่ม Sleep + Light พร้อมกันค้างไว้ 3 วินาที จนมีเสียงดังติ๊ด',
      benefitsLeft: [
        ['เปิดเครื่องปรับอากาศล่วงหน้าจากระยะไกล', 'ให้บ้านเย็นสบายก่อนเดินทางกลับ'],
        ['แชร์การควบคุมให้ครอบครัว', 'ให้สมาชิกช่วยควบคุมเครื่องได้สะดวก'],
        ['ใช้มือถือแทนรีโมท', 'ปรับการทำงานผ่านแอปได้ทุกที่'],
        ['ติดตามการใช้พลังงาน', 'ตรวจสอบการใช้พลังงานแบบเรียลไทม์']
      ],
      benefitsRight: [
        ['เตือนทำความสะอาดแผ่นกรอง', 'แจ้งเตือนเมื่อถึงเวลาทำความสะอาดตามที่กำหนด'],
        ['แจ้งเตือนความผิดปกติ', 'รับการแจ้งเตือนเมื่อระบบตรวจพบปัญหา'],
        ['ปรับการทำงานให้เหมาะกับคุณ', 'ตั้งค่าการป้องกันน้ำหยด เสียง และการทำความเย็น'],
        ['อัปเดตเฟิร์มแวร์ผ่าน OTA', 'ปรับปรุงการทำงานผ่านระบบออนไลน์']
      ]
    },
    washer: {
      title: 'การเชื่อมต่อเครื่องซักผ้ากับแอป Xiaomi Home',
      step3Title: '3 เพิ่มเครื่องซักผ้า',
      step3Desc: ['เปิดแอป กดเครื่องหมาย "+"', 'ที่มุมขวาบน แล้วทำตาม', 'คำแนะนำในแอป Mi Home'],
      resetTitle: '2. รีเซ็ต Wi-Fi ของเครื่องซักผ้า',
      resetDesc: 'กดปุ่มรีเซ็ต Wi-Fi บนแผงควบคุมค้างไว้ 3–5 วินาที จนไอคอน Wi-Fi กะพริบ',
      benefitsLeft: [
        ['สั่งงานและตั้งเวลาซักล่วงหน้าจากระยะไกล', 'ผ้าสะอาดพร้อมตากเมื่อเดินทางถึงบ้าน'],
        ['แชร์การควบคุมให้ครอบครัว', 'ให้สมาชิกในบ้านช่วยสั่งงานได้สะดวก'],
        ['เลือกโปรแกรมซักพิเศษผ่านมือถือ', 'รองรับโหมดถนอมผ้าเฉพาะทางในแอป'],
        ['แจ้งเตือนทันทีเมื่อซักผ้าเสร็จ', 'ป้องกันผ้าอับชื้นค้างในถังซัก']
      ],
      benefitsRight: [
        ['เตือนทำความสะอาดถังซักอัตโนมัติ', 'แจ้งเตือนเมื่อครบรอบล้างถังซักตามกำหนด'],
        ['แจ้งเตือนความผิดปกติ', 'รับการแจ้งเตือนเมื่อระบบตรวจพบปัญหา'],
        ['ปรับรอบปั่นและอุณหภูมิน้ำได้ละเอียด', 'ตั้งค่าการซักให้เหมาะกับเนื้อผ้าแต่ละชนิด'],
        ['อัปเดตเฟิร์มแวร์ผ่าน OTA', 'ปรับปรุงการทำงานผ่านระบบออนไลน์']
      ]
    },
    fridge: {
      title: 'การเชื่อมต่อตู้เย็นกับแอป Xiaomi Home',
      step3Title: '3 เพิ่มตู้เย็น',
      step3Desc: ['เปิดแอป กดเครื่องหมาย "+"', 'ที่มุมขวาบน แล้วทำตาม', 'คำแนะนำในแอป Mi Home'],
      resetTitle: '2. รีเซ็ต Wi-Fi ของตู้เย็น',
      resetDesc: 'กดปุ่ม Wi-Fi / โหมดบนแผงควบคุมค้างไว้ 3–5 วินาที จนสัญลักษณ์ Wi-Fi กะพริบ',
      benefitsLeft: [
        ['ปรับอุณหภูมิจากระยะไกลได้ทุกที่', 'ควบคุมช่องแช่เย็นและช่องแช่แข็งผ่านแอป'],
        ['แชร์การควบคุมให้ครอบครัว', 'ให้สมาชิกช่วยตรวจสอบและปรับตั้งค่าได้'],
        ['โหมดทำความเย็นด่วนและประหยัดไฟ', 'สลับโหมดการทำงานให้เหมาะกับการใช้งาน'],
        ['ตรวจสอบสถานะเครื่องแบบเรียลไทม์', 'ดูอุณหภูมิปัจจุบันได้ตลอดเวลาผ่านมือถือ']
      ],
      benefitsRight: [
        ['แจ้งเตือนเมื่อลืมปิดประตูตู้เย็น', 'ช่วยรักษาความเย็นและประหยัดพลังงาน'],
        ['แจ้งเตือนความผิดปกติ', 'รับการแจ้งเตือนเมื่ออุณหภูมิผิดปกติหรือพบปัญหา'],
        ['ปรับโหมดถนอมอาหารให้เหมาะกับคุณ', 'ตั้งค่าโซนอุณหภูมิแยกตามประเภทวัตถุดิบ'],
        ['อัปเดตเฟิร์มแวร์ผ่าน OTA', 'ปรับปรุงการทำงานผ่านระบบออนไลน์']
      ]
    },
    vacuum: {
      title: 'การเชื่อมต่อหุ่นยนต์ดูดฝุ่นกับแอป Xiaomi Home',
      step3Title: '3 เพิ่มหุ่นยนต์ดูดฝุ่น',
      step3Desc: ['เปิดแอป กดเครื่องหมาย "+"', 'ที่มุมขวาบน แล้วทำตาม', 'คำแนะนำในแอป Mi Home'],
      resetTitle: '2. รีเซ็ต Wi-Fi ของหุ่นยนต์ดูดฝุ่น',
      resetDesc: 'กดปุ่มบนตัวเครื่องตามคู่มือรุ่นนั้นค้างไว้ 3–7 วินาที จนมีเสียงแจ้งรีเซ็ต Wi-Fi',
      benefitsLeft: [
        ['สั่งทำความสะอาดล่วงหน้าจากระยะไกล', 'บ้านสะอาดเรียบร้อยแม้ไม่อยู่บ้าน'],
        ['สร้างแผนที่บ้านและเลือกทำความสะอาดรายห้อง', 'กำหนดโซนห้ามเข้า (Virtual Wall) ได้แม่นยำ'],
        ['แชร์การควบคุมให้ครอบครัว', 'ให้สมาชิกช่วยสั่งงานผ่านแอปได้สะดวก'],
        ['ตั้งเวลาดูดฝุ่นและถูพื้นอัตโนมัติ', 'ทำงานตามตารางเวลาที่ต้องการทุกวัน']
      ],
      benefitsRight: [
        ['เตือนอายุการใช้งานแปรงและไส้กรอง', 'แจ้งเตือนเมื่อถึงเวลาทำความสะอาดหรือเปลี่ยนอะไหล่'],
        ['แจ้งเตือนความผิดปกติ', 'รับการแจ้งเตือนเมื่อเครื่องติดขัดหรือน้ำหมด'],
        ['ปรับแรงดูดและระดับน้ำได้ตามพื้นผิว', 'ตั้งค่าแยกแต่ละห้องให้เหมาะกับพื้นบ้าน'],
        ['อัปเดตเฟิร์มแวร์ผ่าน OTA', 'ปรับปรุงระบบนำทางและการทำงานออนไลน์']
      ]
    },
    general: {
      title: 'การเชื่อมต่อผลิตภัณฑ์กับแอป Xiaomi Home',
      step3Title: '3 เพิ่มอุปกรณ์ในแอป',
      step3Desc: ['เปิดแอป กดเครื่องหมาย "+"', 'ที่มุมขวาบน แล้วทำตาม', 'คำแนะนำในแอป Mi Home'],
      resetTitle: '2. รีเซ็ต Wi-Fi ของอุปกรณ์',
      resetDesc: 'รีเซ็ตการตั้งค่าเครือข่าย Wi-Fi บนตัวเครื่องหรือรีโมทตามคู่มือ จนไฟสถานะกะพริบ',
      benefitsLeft: [
        ['สั่งงานและควบคุมล่วงหน้าจากระยะไกล', 'ใช้งานสะดวกผ่านสมาร์ตโฟนได้ทุกที่'],
        ['แชร์การควบคุมให้ครอบครัว', 'ให้สมาชิกช่วยควบคุมอุปกรณ์ได้สะดวก'],
        ['ใช้มือถือปรับตั้งค่าการทำงานได้ครบถ้วน', 'เข้าถึงฟีเจอร์อัจฉริยะผ่านแอป Xiaomi Home'],
        ['ตรวจสอบสถานะการทำงานแบบเรียลไทม์', 'ดูสถานะอุปกรณ์ออนไลน์ได้ตลอดเวลา']
      ],
      benefitsRight: [
        ['แจ้งเตือนการบำรุงรักษาตามกำหนด', 'ช่วยดูแลรักษาอุปกรณ์ให้ทำงานเต็มประสิทธิภาพ'],
        ['แจ้งเตือนความผิดปกติ', 'รับการแจ้งเตือนเมื่อระบบตรวจพบปัญหา'],
        ['ปรับการทำงานให้เหมาะกับคุณ', 'ตั้งค่าโหมดอัจฉริยะตามไลฟ์สไตล์การใช้งาน'],
        ['อัปเดตเฟิร์มแวร์ผ่าน OTA', 'ปรับปรุงการทำงานผ่านระบบออนไลน์']
      ]
    }
  };

  function getMiHomeDocTemplate(catKey) {
    const k = String(catKey || 'air').toLowerCase();
    return MI_HOME_DOC_TEMPLATES[k] || MI_HOME_DOC_TEMPLATES.general;
  }

  function drawQrOnCanvas(ctx, url, x, y, boxSize) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, boxSize, boxSize);
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, boxSize, boxSize);
    if (typeof window.qrcode !== 'function') return;
    try {
      const qr = window.qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      const count = qr.getModuleCount();
      const pad = 6;
      const cell = (boxSize - pad * 2) / count;
      ctx.fillStyle = '#0F172A';
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (qr.isDark(r, c)) {
            ctx.fillRect(x + pad + c * cell, y + pad + r * cell, Math.ceil(cell), Math.ceil(cell));
          }
        }
      }
    } catch (_) {}
  }

  function buildMiHomeWaiverDocDataUrl(catKey, waiverData) {
    const tpl = getMiHomeDocTemplate(catKey);
    const wv = waiverData || state.miHomeWaiver || {};
    const reasons = wv.reasons || {};
    const detail = String(wv.detail || '').trim();
    const isNotHome = wv.mode === 'not_home';
    const so = ($('j-so') && $('j-so').value.trim().toUpperCase()) || '-';
    const custName = ($('j-cust-name') && $('j-cust-name').value.trim()) || '-';
    const dateDmy = PCT.formatDateDMY(($('j-date') && $('j-date').value) || PCT.todayStr());
    const dateParts = dateDmy.split('/');
    const sess = PCT.getSession() || {};
    const techName = sess.fullName || sess.userId || '-';

    const W = 1000;
    const H = 1420;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');

    // Clean Paper Background
    ctx.fillStyle = '#FAFAFA';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.strokeRect(16, 16, W - 32, H - 32);

    const M = 52;
    const CW = W - M * 2;

    // Header + Xiaomi MI Logo
    ctx.fillStyle = '#1E293B';
    ctx.font = 'bold 17px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('เอกสารสำหรับลูกค้า', M, 56);
    ctx.fillStyle = '#64748B';
    ctx.font = '14px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(`Order: ${so}  |  ลูกค้า: ${custName}`, M + 175, 56);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 30px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(tpl.title, M, 95);

    // Xiaomi Rounded Square Logo (Top-Right)
    const lx = W - M - 52, ly = 42, ls = 52;
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.moveTo(lx + 12, ly);
    ctx.arcTo(lx + ls, ly, lx + ls, ly + ls, 12);
    ctx.arcTo(lx + ls, ly + ls, lx, ly + ls, 12);
    ctx.arcTo(lx, ly + ls, lx, ly, 12);
    ctx.arcTo(lx, ly, lx + ls, ly, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MI', lx + ls / 2, ly + 35);
    ctx.textAlign = 'left';

    function drawSectionBanner(yPos, titleText) {
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(M, yPos, CW, 38);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 19px "Segoe UI", Tahoma, sans-serif';
      ctx.fillText(titleText, M + 16, yPos + 26);
      return yPos + 54;
    }

    // SECTION 1: ประโยชน์ที่ลูกค้าจะได้รับ
    let y = drawSectionBanner(116, 'ประโยชน์ที่ลูกค้าจะได้รับ');
    const colW = Math.floor(CW / 2) - 10;
    for (let i = 0; i < 4; i++) {
      const rowY = y + i * 50;
      const bL = tpl.benefitsLeft[i];
      const bR = tpl.benefitsRight[i];
      if (bL) {
        ctx.fillStyle = '#0F172A';
        ctx.font = 'bold 16px "Segoe UI", Tahoma, sans-serif';
        ctx.fillText('• ' + bL[0], M + 4, rowY);
        ctx.fillStyle = '#334155';
        ctx.font = '14.5px "Segoe UI", Tahoma, sans-serif';
        ctx.fillText(bL[1], M + 18, rowY + 21);
      }
      if (bR) {
        const rx = M + colW + 24;
        ctx.fillStyle = '#0F172A';
        ctx.font = 'bold 16px "Segoe UI", Tahoma, sans-serif';
        ctx.fillText('• ' + bR[0], rx, rowY);
        ctx.fillStyle = '#334155';
        ctx.font = '14.5px "Segoe UI", Tahoma, sans-serif';
        ctx.fillText(bR[1], rx + 14, rowY + 21);
      }
    }

    // SECTION 2: เชื่อมต่อง่ายใน 3 ขั้นตอน
    y = drawSectionBanner(y + 206, 'เชื่อมต่อง่ายใน 3 ขั้นตอน');
    const s1x = M + 4;
    const s2x = M + 345;
    const s3x = M + 635;

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 17px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('1 ดาวน์โหลดแอปและเข้าสู่ระบบ', s1x, y);
    ctx.fillStyle = '#334155';
    ctx.font = '14px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('ค้นหา "Mi Home" หรือ "Xiaomi Home"', s1x, y + 23);
    ctx.fillText('ลงทะเบียน Xiaomi Account แล้วเข้าสู่ระบบ', s1x, y + 43);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 14.5px "Segoe UI", Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('iOS', s1x + 56, y + 66);
    ctx.fillText('Android', s1x + 196, y + 66);
    ctx.textAlign = 'left';
    drawQrOnCanvas(ctx, 'https://apps.apple.com/app/mi-home-xiaomi-smart-home/id957323480', s1x + 6, y + 74, 100);
    drawQrOnCanvas(ctx, 'https://play.google.com/store/apps/details?id=com.xiaomi.smarthome', s1x + 146, y + 74, 100);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 17px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('2 เชื่อมต่อ Wi-Fi 2.4 GHz', s2x, y);
    ctx.fillStyle = '#334155';
    ctx.font = '14.5px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('ใช้โทรศัพท์เชื่อมต่อเครือข่าย', s2x, y + 25);
    ctx.fillText('2.4 GHz และใส่รหัสผ่าน', s2x, y + 47);
    ctx.fillText('ให้ถูกต้อง', s2x, y + 69);
    ctx.fillText('(ไม่รองรับ 5 GHz)', s2x, y + 91);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 17px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(tpl.step3Title, s3x, y);
    ctx.fillStyle = '#334155';
    ctx.font = '14.5px "Segoe UI", Tahoma, sans-serif';
    (tpl.step3Desc || []).forEach((ln, idx) => {
      ctx.fillText(ln, s3x, y + 25 + idx * 22);
    });

    // SECTION 3: เชื่อมต่อ Wi-Fi ไม่สำเร็จ? ลองตรวจสอบตามนี้
    y = drawSectionBanner(y + 192, 'เชื่อมต่อ Wi-Fi ไม่สำเร็จ? ลองตรวจสอบตามนี้');
    const troubleRows = [
      ['1. รีสตาร์ตเครื่องและเราเตอร์', 'ตัดไฟเครื่องและปิดเราเตอร์ 30 วินาที แล้วเปิดใหม่'],
      [tpl.resetTitle, tpl.resetDesc],
      ['3. ตรวจสอบเครือข่ายและรหัสผ่าน', 'เลือกย่าน 2.4 GHz และหลีกเลี่ยงอักขระพิเศษในชื่อ Wi-Fi และรหัสผ่าน'],
      ['4. ตรวจสอบภูมิภาคในแอป', 'ตั้งค่าให้ตรงกับประเทศที่ใช้งาน'],
      ['5. อัปเดตแอป', 'อัปเดตเป็นเวอร์ชันล่าสุด หากยังไม่ได้ ให้ติดตั้งแอปใหม่แล้วลองอีกครั้ง']
    ];
    troubleRows.forEach((tr, i) => {
      const ty = y + i * 36;
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 15.5px "Segoe UI", Tahoma, sans-serif';
      ctx.fillText(tr[0], M + 4, ty);
      ctx.fillStyle = '#334155';
      ctx.font = '15px "Segoe UI", Tahoma, sans-serif';
      ctx.fillText(tr[1], M + 310, ty);
      if (i < troubleRows.length - 1) {
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.setLineDash([2, 3]);
        ctx.moveTo(M, ty + 13);
        ctx.lineTo(M + CW, ty + 13);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    });

    // SECTION 4: แบบสอบถามเหตุผลที่ไม่สามารถเชื่อมต่อ Wi-Fi
    y = drawSectionBanner(y + 190, 'แบบสอบถามเหตุผลที่ไม่สามารถเชื่อมต่อ Wi-Fi');
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 16.5px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('โปรดเลือก X ตามเหตุผลที่ตรงกับกรณีของท่าน', M + 4, y);
    y += 18;

    const leftReasons = MI_HOME_REASONS.filter(r => r.col === 0);
    const rightReasons = MI_HOME_REASONS.filter(r => r.col === 1);
    for (let i = 0; i < 3; i++) {
      const cy = y + i * 34;
      [ [leftReasons[i], M + 8], [rightReasons[i], M + 468] ].forEach(([item, bx]) => {
        if (!item) return;
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, cy, 20, 20);
        if (reasons[item.id]) {
          ctx.fillStyle = '#DC2626';
          ctx.font = 'bold 19px "Segoe UI", Tahoma, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('X', bx + 10, cy + 17);
          ctx.textAlign = 'left';
        }
        ctx.fillStyle = '#0F172A';
        ctx.font = '16px "Segoe UI", Tahoma, sans-serif';
        ctx.fillText(item.label, bx + 32, cy + 16);
      });
    }

    y += 126;
    // รายละเอียด line
    ctx.fillStyle = '#0F172A';
    ctx.font = '16px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('รายละเอียด', M + 4, y);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(M + 95, y + 4);
    ctx.lineTo(M + CW, y + 4);
    ctx.stroke();

    const fullDetail = isNotHome
      ? (`[ลูกค้าไม่อยู่บ้าน / CX not at home] ${detail || '-'}`)
      : (detail || '-');
    ctx.fillStyle = '#0F4C81';
    ctx.font = 'bold 15.5px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText(fullDetail.slice(0, 86), M + 104, y - 1);

    // Bottom Divider + Confirmation Signature Block
    y += 28;
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(M, y);
    ctx.lineTo(M + CW, y);
    ctx.stroke();

    y += 32;
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 18px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('ยืนยันเหตุผลที่ไม่สามารถติดตั้งแอปหรือเชื่อมต่อ Wi-Fi ได้', M + 4, y);

    y += 58;
    ctx.fillStyle = '#0F172A';
    ctx.font = '17px "Segoe UI", Tahoma, sans-serif';
    ctx.fillText('ลงชื่อลูกค้า ........................................................................', M + 4, y);
    ctx.fillText(`วันที่  ${dateParts[0] || '..'}  /  ${dateParts[1] || '..'}  /  ${dateParts[2] || '....'}`, M + 560, y);

    if (isNotHome) {
      ctx.fillStyle = '#B45309';
      ctx.font = 'bold 16px "Segoe UI", Tahoma, sans-serif';
      ctx.fillText('ลูกค้าไม่อยู่หน้างาน (CX not at home)', M + 110, y - 10);
      ctx.fillStyle = '#475569';
      ctx.font = '13.5px "Segoe UI", Tahoma, sans-serif';
      ctx.fillText(`บันทึกโดยช่าง: ${techName}  |  เวลา: ${PCT.formatTimestampDMYHMS ? PCT.formatTimestampDMYHMS(new Date()) : dateDmy}`, M + 4, y + 26);
    } else {
      const sigCanvas = $('mh-sig-canvas');
      if (sigCanvas && _miHomeSigPad && !_miHomeSigPad.isEmpty()) {
        ctx.drawImage(sigCanvas, M + 115, y - 54, 300, 66);
      } else if (wv.sigDataUrl) {
        ctx.fillStyle = '#0F4C81';
        ctx.font = 'bold 15.5px "Segoe UI", Tahoma, sans-serif';
        ctx.fillText(`✓ ลงนามโดย ${custName}`, M + 130, y - 8);
      }
      ctx.fillStyle = '#64748B';
      ctx.font = '13px "Segoe UI", Tahoma, sans-serif';
      ctx.fillText(`ผู้รับบริการ: ${custName}  |  ช่างผู้ให้บริการ: ${techName}`, M + 4, y + 26);
    }

    return c.toDataURL('image/png');
  }

  let _miHomeSigPad = null;

  function openMiHomeWaiverModal() {
    const catKey = ($('j-category') && $('j-category').value) || 'air';
    const tpl = getMiHomeDocTemplate(catKey);
    const cur = state.miHomeWaiver || { enabled: false, mode: 'customer', reasons: {}, detail: '', sigDataUrl: '' };
    state._mhDraft = {
      mode: cur.mode || 'customer',
      reasons: Object.assign({}, cur.reasons || {}),
      detail: cur.detail || '',
      sigDataUrl: cur.sigDataUrl || ''
    };
    renderMiHomeWaiverModalBody(tpl);
    $('modal-root').classList.remove('hidden');
  }

  function renderMiHomeWaiverModalBody(tplOverride) {
    const catKey = ($('j-category') && $('j-category').value) || 'air';
    const tpl = tplOverride || getMiHomeDocTemplate(catKey);
    const d = state._mhDraft || { mode: 'customer', reasons: {}, detail: '' };
    const isNotHome = d.mode === 'not_home';

    $('modal-content').innerHTML = `
      <div class="modal-header-bar">
        <h3 style="font-size:15px;">📝 แบบสอบถามไม่เชื่อมต่อแอป Xiaomi Home</h3>
        <button type="button" class="modal-close-btn" onclick="MobileApp.closeModal()">✕ ปิด</button>
      </div>
      <div style="font-size:12px;color:#0F4C81;background:#EFF6FF;border:1px solid #BFDBFE;border-radius:8px;padding:7px 10px;margin-bottom:10px;font-weight:700;">
        📄 ระบบจะสร้างรูปภาพ "${PCT.esc(tpl.title)}" แนบเข้าช่อง Connected to Mi Home App อัตโนมัติ
      </div>

      <div class="cat-tabs" style="margin-bottom:10px;">
        <button type="button" class="cat-tab ${!isNotHome ? 'active' : ''}" onclick="MobileApp.setMiHomeWaiverMode('customer')">✍️ ลูกค้ากรอก & เซ็นเอง</button>
        <button type="button" class="cat-tab ${isNotHome ? 'active' : ''}" onclick="MobileApp.setMiHomeWaiverMode('not_home')">🏠 ลูกค้าไม่อยู่บ้าน</button>
      </div>

      <div style="font-size:12.5px;font-weight:700;color:#0F172A;margin-bottom:6px;">
        โปรดเลือกเหตุผลที่ไม่สามารถเชื่อมต่อ Wi-Fi (เลือกได้มากกว่า 1 ข้อ) *
      </div>
      <div style="display:grid;grid-template-columns:1fr;gap:6px;margin-bottom:10px;">
        ${MI_HOME_REASONS.map(r => `
          <label class="check-item" style="margin:0;padding:8px 10px;background:${d.reasons[r.id] ? '#FEF2F2' : '#F8FAFC'};border-color:${d.reasons[r.id] ? '#DC2626' : '#E2E8F0'};">
            <input type="checkbox" ${d.reasons[r.id] ? 'checked' : ''} onchange="MobileApp.toggleMiHomeReason('${r.id}', this.checked)" />
            <span style="font-size:13px;font-weight:${d.reasons[r.id] ? '700' : '500'};">${PCT.esc(r.label)}</span>
          </label>
        `).join('')}
      </div>

      ${isNotHome ? `
        <div style="background:#FFFBEB;border:1px solid #F59E0B;border-radius:10px;padding:10px;margin-bottom:10px;">
          <div style="font-size:12px;font-weight:800;color:#92400E;margin-bottom:6px;">🏠 ปุ่มลัดกรณีลูกค้าไม่อยู่บ้าน (แตะเพื่อกรอกรายละเอียด):</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" style="background:#fff;font-size:11px;" onclick="MobileApp.pickMiHomeNotHomePreset('no_pwd', 'ลูกค้าไม่อยู่บ้าน ญาติ/ผู้รับงานแทนไม่ทราบรหัสผ่าน Wi-Fi แนะนำวิธีเชื่อมเองตามคู่มือแล้ว')">👨‍👩‍👧 คนรับแทนไม่ทราบรหัส Wi-Fi</button>
            <button type="button" class="btn btn-outline btn-sm" style="background:#fff;font-size:11px;" onclick="MobileApp.pickMiHomeNotHomePreset('no_wifi', 'ลูกค้าไม่อยู่บ้าน และสถานที่ติดตั้งยังไม่มีสัญญาณ Wi-Fi')">📡 บ้านลูกค้ายังไม่มี Wi-Fi</button>
            <button type="button" class="btn btn-outline btn-sm" style="background:#fff;font-size:11px;" onclick="MobileApp.pickMiHomeNotHomePreset('no_wish', 'ลูกค้าไม่อยู่บ้าน แจ้งทางโทรศัพท์/LINE ให้ลูกค้าเชื่อมต่อแอปเองภายหลัง')">📞 แจ้งลูกค้าเชื่อมเองภายหลัง</button>
          </div>
        </div>
      ` : ''}

      <div class="field" style="margin-bottom:10px;">
        <label style="font-size:12.5px;font-weight:700;">รายละเอียดเพิ่มเติม ${isNotHome || d.reasons.other_tech ? '<span style="color:var(--danger);">*</span>' : '(ถ้ามี)'}</label>
        <textarea id="mh-detail-inp" rows="2" placeholder="${isNotHome ? 'ระบุว่าใครรับงานแทน / แจ้งลูกค้าช่องทางใด...' : 'ระบุรายละเอียดเพิ่มเติม (กรณีปัญหาทางเทคนิคอื่นๆ หรือหมายเหตุ)...'}" oninput="MobileApp.syncMiHomeDetailInput(this.value)">${PCT.esc(d.detail || '')}</textarea>
      </div>

      ${!isNotHome ? `
        <div class="field" style="margin-bottom:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <label style="margin:0;color:var(--danger);font-size:12.5px;font-weight:700;">✍️ ลายเซ็นลูกค้ายืนยันเหตุผล *</label>
            <button type="button" class="btn btn-ghost btn-sm" onclick="MobileApp.clearMiHomeWaiverSig()">ล้างลายเซ็น</button>
          </div>
          <div class="sig-wrap" style="border-color:var(--primary);height:120px;">
            <canvas id="mh-sig-canvas" class="sig-canvas" style="height:120px;"></canvas>
          </div>
        </div>
      ` : ''}

      <div class="btn-row" style="justify-content:space-between;margin-top:12px;">
        ${state.miHomeWaiver && state.miHomeWaiver.enabled
          ? `<button type="button" class="btn btn-ghost btn-sm" style="color:var(--danger);" onclick="MobileApp.clearMiHomeWaiver()">🗑️ ลบใบเหตุผล</button>`
          : `<span></span>`}
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn btn-ghost" onclick="MobileApp.closeModal()">ยกเลิก</button>
          <button type="button" class="btn btn-success" onclick="MobileApp.confirmMiHomeWaiverModal()">✅ บันทึกเป็นรูปภาพเอกสาร</button>
        </div>
      </div>`;

    _miHomeSigPad = null;
    if (!isNotHome && $('mh-sig-canvas')) {
      setTimeout(() => {
        if ($('mh-sig-canvas')) {
          _miHomeSigPad = PCT.createSignaturePad($('mh-sig-canvas'));
          if (d.sigDataUrl && _miHomeSigPad.loadDataURL) {
            _miHomeSigPad.loadDataURL(d.sigDataUrl);
          }
        }
      }, 40);
    }
  }

  function syncMiHomeDetailInput(val) {
    if (state._mhDraft) state._mhDraft.detail = val;
  }

  function setMiHomeWaiverMode(mode) {
    if (!state._mhDraft) return;
    if ($('mh-detail-inp')) state._mhDraft.detail = $('mh-detail-inp').value;
    if (_miHomeSigPad && !_miHomeSigPad.isEmpty()) state._mhDraft.sigDataUrl = _miHomeSigPad.toDataURL();
    state._mhDraft.mode = mode;
    renderMiHomeWaiverModalBody();
  }

  function toggleMiHomeReason(id, checked) {
    if (!state._mhDraft) return;
    if ($('mh-detail-inp')) state._mhDraft.detail = $('mh-detail-inp').value;
    if (_miHomeSigPad && !_miHomeSigPad.isEmpty()) state._mhDraft.sigDataUrl = _miHomeSigPad.toDataURL();
    state._mhDraft.reasons[id] = Boolean(checked);
    renderMiHomeWaiverModalBody();
  }

  function pickMiHomeNotHomePreset(reasonId, text) {
    if (!state._mhDraft) return;
    state._mhDraft.reasons[reasonId] = true;
    state._mhDraft.detail = text;
    renderMiHomeWaiverModalBody();
  }

  function clearMiHomeWaiverSig() {
    if (_miHomeSigPad) _miHomeSigPad.clear();
    if (state._mhDraft) state._mhDraft.sigDataUrl = '';
  }

  function clearMiHomeWaiver() {
    state.miHomeWaiver = { enabled: false, mode: 'customer', reasons: {}, detail: '', sigDataUrl: '' };
    delete state.photos.MI_HOME_APP;
    closeModal();
    renderPhotoSlots();
    scheduleAutoSave();
    PCT.toast('ลบใบเหตุผล Mi Home แล้ว (สามารถถ่ายรูปแอป Mi Home ตามปกติได้)', 'info');
  }

  function confirmMiHomeWaiverModal() {
    const d = state._mhDraft;
    if (!d) return;
    if ($('mh-detail-inp')) d.detail = $('mh-detail-inp').value.trim();
    const pickedIds = Object.keys(d.reasons || {}).filter(k => d.reasons[k]);
    if (!pickedIds.length) {
      return PCT.toast('กรุณาติ๊กเลือกเหตุผลอย่างน้อย 1 ข้อ', 'warning');
    }
    if (d.reasons.other_tech && !d.detail) {
      if ($('mh-detail-inp')) $('mh-detail-inp').focus();
      return PCT.toast('กรณีเลือก "ปัญหาทางเทคนิคอื่น ๆ" กรุณาระบุรายละเอียดด้วยครับ', 'warning');
    }
    if (d.mode === 'not_home' && !d.detail) {
      if ($('mh-detail-inp')) $('mh-detail-inp').focus();
      return PCT.toast('กรณีลูกค้าไม่อยู่บ้าน กรุณาแตะปุ่มลัดหรือระบุรายละเอียดก่อนครับ', 'warning');
    }
    if (d.mode === 'customer') {
      const hasPadSig = _miHomeSigPad && !_miHomeSigPad.isEmpty();
      if (!hasPadSig && !d.sigDataUrl) {
        return PCT.toast('กรุณาให้ลูกค้าลงลายมือชื่อยืนยันก่อนบันทึกครับ', 'warning');
      }
      if (hasPadSig) d.sigDataUrl = _miHomeSigPad.toDataURL();
    }

    state.miHomeWaiver = {
      enabled: true,
      mode: d.mode,
      reasons: Object.assign({}, d.reasons),
      detail: d.detail,
      sigDataUrl: d.mode === 'customer' ? (d.sigDataUrl || '') : ''
    };

    const catKey = ($('j-category') && $('j-category').value) || 'air';
    const docImg = buildMiHomeWaiverDocDataUrl(catKey, state.miHomeWaiver);
    state.photos.MI_HOME_APP = docImg;
    // Clear any stale preUploaded MI_HOME_APP so the newly generated form uploads cleanly
    if (state.preUploadedPhotos && state.preUploadedPhotos.MI_HOME_APP) {
      delete state.preUploadedPhotos.MI_HOME_APP;
    }
    saveMediaToPhoneDevice(docImg, 'XIAOMI_HOME_FORM', 'png', false);
    closeModal();
    renderPhotoSlots();
    scheduleAutoSave();
    PCT.toast('✅ สร้างภาพเอกสาร Xiaomi Home แนบเข้าช่อง Connected to Mi Home App แล้ว!', 'success');
  }

  /* ============================================================
   * SYSTEM PNG GENERATORS (MULTILINGUAL + CUSTOM RISK NOTES)
   * ============================================================ */
  function buildRiskWaiverDataUrl() {
    const pKey = currentProductKey();
    const cfg = RISK_WAIVER_BY_PRODUCT[pKey] || RISK_WAIVER_BY_PRODUCT.air;
    const checked = cfg.items.filter(it => state.riskWaiver[it.id]);
    const customNote = ($('rw-custom-note') ? $('rw-custom-note').value.trim() : '');
    const c = document.createElement('canvas');
    c.width = 960;
    c.height = 680 + checked.length * 46 + (customNote ? 100 : 0);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#DC2626'; ctx.fillRect(0, 0, c.width, 96);
    ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 26px sans-serif';
    ctx.fillText(T('s2.title'), 32, 46);
    ctx.font = '16px sans-serif';
    ctx.fillText(`${L(cfg.label)} | Order: ${$('j-so').value.trim() || '-'} | Date: ${PCT.formatDateDMY($('j-date').value)}`, 32, 76);

    let y = 136;
    ctx.fillStyle = '#0F172A'; ctx.font = 'bold 18px sans-serif';
    ctx.fillText(`Customer: ${$('rw-cust-name').value.trim() || $('j-cust-name').value.trim() || '-'}`, 32, y);
    y += 38;
    ctx.font = '16px sans-serif';
    checked.forEach((it, i) => {
      ctx.fillText(`☑ ${i + 1}. ${L(it).slice(0, 72)}`, 32, y);
      y += 40;
    });
    if (customNote) {
      ctx.fillStyle = '#FFFBEB';
      ctx.fillRect(28, y - 14, c.width - 56, 84);
      ctx.strokeStyle = '#F59E0B';
      ctx.strokeRect(28, y - 14, c.width - 56, 84);
      ctx.fillStyle = '#92400E'; ctx.font = 'bold 15px sans-serif';
      ctx.fillText('Other Risk Notes:', 42, y + 12);
      ctx.fillStyle = '#0F172A'; ctx.font = '15px sans-serif';
      ctx.fillText(customNote.slice(0, 88), 42, y + 40);
      if (customNote.length > 88) ctx.fillText(customNote.slice(88, 176), 42, y + 62);
      y += 100;
    }
    const sigCanvas = $('sig-waiver');
    if (sigCanvas && state.sigs.waiver && !state.sigs.waiver.isEmpty()) {
      ctx.fillStyle = '#475569'; ctx.font = 'bold 15px sans-serif';
      ctx.fillText(T('s2.sig_label'), 32, y + 20);
      ctx.drawImage(sigCanvas, 32, y + 30, 360, 120);
    }
    return c.toDataURL('image/jpeg', 0.85);
  }

  function wrapCanvasText(ctx, text, maxWidth) {
    const lines = [];
    String(text || '').split(/\r?\n/).forEach(para => {
      let cur = '';
      for (const ch of para) {
        if (ctx.measureText(cur + ch).width > maxWidth && cur) {
          lines.push(cur);
          cur = ch;
        } else {
          cur += ch;
        }
      }
      if (cur) lines.push(cur);
    });
    return lines;
  }

  function buildCustomerStatementDataUrl(override) {
    const comp = (state.boot && state.boot.company) || window.PCT_CONFIG.defaultCompany;
    const t = override ? computeTotals(override.items, override.discountPct) : computeTotals();
    const soText = override ? override.soNumber : ($('j-so').value.trim() || '-');
    const dateText = override ? PCT.formatDateDMY(override.serviceDate) : PCT.formatDateDMY($('j-date').value);
    const custName = override ? override.customerName : ($('j-cust-name').value.trim() || '-');
    const custPhone = PCT.fmtPhone(override ? override.customerPhone : ($('j-cust-phone').value.trim() || ''));
    const rawNote = override ? (override.discountNote || '') : ($('j-discount-note') ? $('j-discount-note').value.trim() : '');
    const cleanNote = String(rawNote || '').replace(/^\[ลด\s*[\d.]+%\]\s*/, '').trim();

    const W = 1000;
    const rowH = 44;
    const tmpC = document.createElement('canvas');
    const tmpCtx = tmpC.getContext('2d');
    tmpCtx.font = '15px sans-serif';
    const noteLines = cleanNote ? wrapCanvasText(tmpCtx, cleanNote, W - 110).slice(0, 6) : [];
    const noteBoxH = noteLines.length ? (44 + noteLines.length * 24) : 0;

    const H = 810 + Math.max(1, t.lines.length) * rowH + (noteBoxH ? noteBoxH + 18 : 0);
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#0F4C81'; ctx.fillRect(0, 0, W, 126);
    ctx.fillStyle = '#00A8E8'; ctx.fillRect(0, 126, W, 6);

    ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 26px sans-serif';
    ctx.fillText(state.lang === 'en' ? comp.nameEn : comp.nameTh, 36, 48);
    ctx.font = '15px sans-serif'; ctx.fillStyle = '#BAE6FD';
    ctx.fillText(`${comp.nameEn} | Tax ID: ${comp.taxId}`, 36, 78);
    ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 18px sans-serif';
    ctx.fillText(T('s4.doc_title'), 36, 110);

    let y = 166;
    ctx.fillStyle = '#0F172A'; ctx.font = 'bold 17px sans-serif';
    ctx.fillText(`Order: ${soText}   |   Date: ${dateText}`, 36, y); y += 28;
    ctx.font = '16px sans-serif';
    ctx.fillText(`Customer: ${custName} ${custPhone ? '(' + custPhone + ')' : ''}`, 36, y); y += 34;

    ctx.fillStyle = '#EFF6FF'; ctx.fillRect(32, y - 22, W - 64, 34);
    ctx.fillStyle = '#0F4C81'; ctx.font = 'bold 15px sans-serif';
    ctx.fillText(T('s4.col_item'), 44, y);
    ctx.textAlign = 'right';
    ctx.fillText(T('s4.col_qty'), 680, y);
    ctx.fillText(T('s4.col_unit'), 810, y);
    ctx.fillText(T('s4.col_total'), W - 44, y);
    ctx.textAlign = 'left';
    y += 32;

    ctx.fillStyle = '#0F172A'; ctx.font = '15px sans-serif';
    t.lines.forEach(l => {
      const nameDisp = l.itemDiscountPct > 0 ? `${String(l.name).slice(0, 34)} (-${l.itemDiscountPct}%)` : String(l.name).slice(0, 44);
      ctx.fillText(nameDisp, 44, y);
      ctx.textAlign = 'right';
      ctx.fillText(`${l.qty} ${l.unit}`, 680, y);
      ctx.fillText(PCT.fmtMoney(l.unitPrice), 810, y);
      ctx.fillText(PCT.fmtMoney(l.lineTotal), W - 44, y);
      ctx.textAlign = 'left';
      ctx.strokeStyle = '#E2E8F0'; ctx.beginPath(); ctx.moveTo(32, y + 12); ctx.lineTo(W - 32, y + 12); ctx.stroke();
      y += rowH;
    });

    y += 16;
    ctx.fillStyle = '#F8FAFC'; ctx.fillRect(32, y - 10, W - 64, 150);
    ctx.fillStyle = '#0F172A'; ctx.font = '16px sans-serif';
    ctx.fillText(T('s4.subtotal'), 52, y + 20); ctx.textAlign = 'right'; ctx.fillText(`฿${PCT.fmtMoney(t.subtotal)}`, W - 52, y + 20); ctx.textAlign = 'left';
    if (t.discount > 0) {
      ctx.fillStyle = '#059669';
      ctx.fillText(T('s4.discount'), 52, y + 48); ctx.textAlign = 'right'; ctx.fillText(`-฿${PCT.fmtMoney(t.discount)}`, W - 52, y + 48); ctx.textAlign = 'left';
      ctx.fillStyle = '#0F172A';
    }
    ctx.fillText(`VAT ${t.vatRate}%`, 52, y + 76); ctx.textAlign = 'right'; ctx.fillText(`฿${PCT.fmtMoney(t.vat)}`, W - 52, y + 76); ctx.textAlign = 'left';
    ctx.fillStyle = '#0F4C81'; ctx.font = 'bold 24px sans-serif';
    ctx.fillText(T('s4.grand_total'), 52, y + 120); ctx.textAlign = 'right'; ctx.fillText(`฿${PCT.fmtMoney(t.grandTotal)}`, W - 52, y + 120); ctx.textAlign = 'left';

    y += 156;
    if (noteLines.length) {
      ctx.fillStyle = '#FFFBEB';
      ctx.fillRect(32, y, W - 64, noteBoxH);
      ctx.strokeStyle = '#F59E0B';
      ctx.strokeRect(32, y, W - 64, noteBoxH);
      ctx.fillStyle = '#92400E'; ctx.font = 'bold 15px sans-serif';
      ctx.fillText(T('s4.note_label') + ':', 48, y + 24);
      ctx.fillStyle = '#0F172A'; ctx.font = '15px sans-serif';
      noteLines.forEach((ln, idx) => {
        ctx.fillText(ln, 48, y + 48 + idx * 24);
      });
      y += noteBoxH + 22;
    } else {
      y += 20;
    }

    const ks = PCT.getKShopDisplay(comp);
    ctx.fillStyle = '#F0FDF4';
    ctx.fillRect(32, y - 8, W - 64, 210);
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(32, y - 8, W - 64, 210);

    const qrDomImg = $('img-qr-payment-step4');
    const qrSrc = (kshopQrCanvasImg && kshopQrCanvasImg.complete && kshopQrCanvasImg.naturalWidth > 0)
      ? kshopQrCanvasImg
      : ((qrDomImg && qrDomImg.complete && qrDomImg.naturalWidth > 0) ? qrDomImg : null);
    if (qrSrc) {
      try { ctx.drawImage(qrSrc, W - 216, y + 4, 168, 186); } catch (_) {}
    }

    ctx.fillStyle = '#065F46'; ctx.font = 'bold 17px sans-serif';
    ctx.fillText(ks.channel, 48, y + 24);
    ctx.fillStyle = '#0F172A'; ctx.font = 'bold 15px sans-serif';
    ctx.fillText(T('s4.kshop_merchant'), 48, y + 50);
    ctx.fillStyle = '#475569'; ctx.font = '14px sans-serif';
    ctx.fillText(T('s4.kshop_ref'), 48, y + 74);

    if (!override && state.sigs.cust && !state.sigs.cust.isEmpty()) {
      ctx.fillStyle = '#334155'; ctx.font = 'bold 13px sans-serif';
      ctx.fillText('Customer Signature:', 48, y + 100);
      ctx.drawImage($('sig-cust'), 48, y + 106, 280, 88);
    }
    return c.toDataURL('image/png');
  }

  function exportCustomerPng(override) {
    const url = buildCustomerStatementDataUrl(override);
    PCT.downloadDataUrl(url, `PCT_Summary_${(override ? override.soNumber : $('j-so').value.trim()) || 'ORDER'}.png`, 'image/png');
    PCT.toast('Saved summary image!', 'success');
  }

  function downloadCurrentQuotation(override) {
    const tot = override ? computeTotals(override.items, override.discountPct) : computeTotals();
    const comp = (state.boot && state.boot.company) || window.PCT_CONFIG.defaultCompany;
    PCT.downloadQuotationPng({
      soNumber: (override ? override.soNumber : $('j-so').value.trim()) || 'QUOTATION',
      serviceDate: (override ? override.serviceDate : $('j-date').value) || PCT.todayStr(),
      customerName: (override ? override.customerName : $('j-cust-name').value.trim()) || '-',
      customerPhone: (override ? override.customerPhone : $('j-cust-phone').value.trim()) || '-',
      plateNo: ($('j-plate') && $('j-plate').value) || '-',
      note: (override ? override.discountNote : $('j-discount-note').value.trim()) || '',
      lines: tot.lines,
      subtotal: tot.subtotal,
      discount: tot.discount,
      vat: tot.vat,
      vatRate: tot.vatRate,
      grandTotal: tot.grandTotal
    }, comp);
  }

  async function executeJobUploadAndSubmit(payload, mediaList, onProgress) {
    let finalPayload = Object.assign({}, payload);
    const preUp = state.preUploadedPhotos || {};
    const pendingMedia = (mediaList || []).filter(m => !(m && m.tag && preUp[m.tag] && preUp[m.tag].url));
    const up = await PCT.uploadMediaList(pendingMedia, {
      soNumber: payload.soNumber,
      serviceDate: payload.serviceDate,
      folderId: state.driveFolderId || '',
      folderUrl: state.driveFolderUrl || ''
    }, onProgress);

    if (up.ok) {
      const mergedResults = Object.assign({}, preUp, up.results || {});
      finalPayload.driveFolderId = up.folderId || state.driveFolderId || '';
      finalPayload.driveFolderUrl = up.folderUrl || state.driveFolderUrl || '';
      finalPayload.uploadedPhotos = Object.values(mergedResults).filter(r => r && r.tag && !r.tag.startsWith('SIG_'));
      if (mergedResults.SLIP) finalPayload.slipDriveUrl = mergedResults.SLIP.url;
      if (mergedResults.SURVEY_PHOTO) finalPayload.surveyPhotoUrl = mergedResults.SURVEY_PHOTO.url;
      if (mergedResults.SIG_CUST) finalPayload.sigCustUrl = mergedResults.SIG_CUST.url;
      if (mergedResults.SIG_TECH) finalPayload.sigTechUrl = mergedResults.SIG_TECH.url;
      if (mergedResults.SIG_WAIVER) finalPayload.sigWaiverUrl = mergedResults.SIG_WAIVER.url;
    } else if (up.unsupported) {
      // Backwards-compatible fallback for v1 GAS script
      finalPayload.photos = mediaList.filter(m => !m.tag.startsWith('SIG_')).map(m => ({ tag: m.tag, label: m.label, type: m.type, dataUrl: m.dataUrl }));
      const slip = mediaList.find(m => m.tag === 'SLIP');
      if (slip) finalPayload.slipDataUrl = slip.dataUrl;
    } else {
      PCT.toast(`⚠️ อัปโหลดไฟล์ ${up.failedTag || ''} ไม่สำเร็จ: ${up.error || 'Network error'}`, 'error');
      return false;
    }

    const res = await PCT.api('submitJob', finalPayload, { retries: 2 });
    return res.ok ? res : false;
  }

  async function submitJob() {
    const check = checkOrderInput(true);
    if (!check.valid) { goStep(1); return; }
    const so = check.normalized;
    const plate = $('j-plate').value;
    const custName = $('j-cust-name').value.trim();
    if (!custName) { goStep(1); return PCT.toast('Please enter customer name', 'error'); }
    if ($('j-category').value === 'air' && !state.photos.OLD_UNIT_SPOT) {
      goStep(7);
      return PCT.toast('📷 บังคับถ่ายรูป "จุดติดตั้ง / จุดแอร์เก่า" ทุกงานแอร์ก่อนปิดงาน', 'warning');
    }
    if (state.videoReading) {
      goStep(7);
      return PCT.toast('⏳ กรุณารอสักครู่ ระบบกำลังอ่านไฟล์วิดีโอทำความสะอาด...', 'warning');
    }
    if (state.videoUploading) {
      PCT.toast('⏳ กำลังรออัปโหลดวิดีโอทำความสะอาดให้เสร็จสิ้น...', 'info');
      let waited = 0;
      while (state.videoUploading && waited < 45000) {
        await new Promise(r => setTimeout(r, 400));
        waited += 400;
      }
    }
    if (!state.materialUsageConfirmed) {
      goStep(8);
      setTimeout(() => {
        const wrap = $('mat-confirm-check-wrap');
        if (wrap) wrap.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 120);
      return PCT.toast(T('s6.mat_must_confirm'), 'warning');
    }

    const tot = computeTotals();
    const confirmedMats = buildConfirmedMaterialsPayload();
    if (tot.grandTotal <= 0 && confirmedMats.length) {
      const unbilledExtras = confirmedMats.filter(m => Number(m.actualQty || 0) > Number(m.freePkgQty || 0));
      if (unbilledExtras.length) {
        const listText = unbilledExtras
          .map(m => `• ${m.itemName} (ใช้จริง ${m.actualQty} ${m.unit}, ฟรี ${m.freePkgQty} ${m.unit})`)
          .join('\n');
        const goBackToBilling = confirm(
          `⚠️ แจ้งเตือนกันลืมคิดเงินลูกค้า!\n\n` +
          `ตรวจพบวัสดุที่ใช้เกินเซ็ตฟรี:\n${listText}\n\n` +
          `แต่ยอดคิดเงินลูกค้าใน Step 3 ยังเป็น 0.00 บาท (รูปใบสรุปราคาจะเป็น 0 บาท)\n\n` +
          `• กด "ตกลง (OK)" เพื่อกลับไป Step 3 เพิ่มรายการคิดเงิน\n` +
          `• กด "ยกเลิก (Cancel)" หากยืนยันว่าเคสนี้ไม่คิดเงินลูกค้า (0 บาท)`
        );
        if (goBackToBilling) {
          goStep(3);
          return PCT.toast('กรุณาเพิ่มรายการอุปกรณ์ส่วนเกินใน Step 3 ก่อนปิดงานครับ', 'warning');
        }
      }
    }

    // ALWAYS regenerate SERVICE_CHARGE_IMG from final items & totals (unless tech shot a custom photo) so it NEVER stays stuck at 0.00 Baht!
    if (!state.serviceChargeCustomPhoto || !state.photos.SERVICE_CHARGE_IMG) {
      state.photos.SERVICE_CHARGE_IMG = buildCustomerStatementDataUrl();
      if (state.preUploadedPhotos) delete state.preUploadedPhotos.SERVICE_CHARGE_IMG;
    }
    if ($('rw-enabled').checked && !state.photos.RISK_WAIVER_IMG) state.photos.RISK_WAIVER_IMG = buildRiskWaiverDataUrl();

    const discNote = (tot.discountPct > 0 ? `[ลด ${tot.discountPct}%] ` : '') + ($('j-discount-note').value.trim() || '');
    const mediaList = [];
    // Include unlimited repair photos (tagged REPAIR_EXTRA_1..N -> lands in "รูปอื่นๆ")
    (state.repairPhotos || []).forEach((rp, idx) => {
      if (rp && rp.dataUrl) {
        mediaList.push({ tag: `REPAIR_EXTRA_${idx + 1}`, label: `รูปงานซ่อม #${idx + 1}`, type: 'image', dataUrl: rp.dataUrl });
      }
    });
    getActivePhotoSlots().forEach(s => {
      if (s.kind === 'video' || s.kind === 'media') {
        const preVid = state.preUploadedPhotos && state.preUploadedPhotos.CLEANING_VIDEO;
        if (state.cleaningVideo && state.cleaningVideo.dataUrl) {
          mediaList.push({
            tag: s.tag,
            label: L(s.label),
            type: state.cleaningVideo.isImage ? 'image' : 'video',
            ext: state.cleaningVideo.ext || (state.cleaningVideo.isImage ? 'jpg' : 'mp4'),
            dataUrl: state.cleaningVideo.dataUrl
          });
        } else if (preVid && preVid.url) {
          // Already pre-uploaded and restored from draft
          preVid.tag = s.tag;
          preVid.label = preVid.label || L(s.label);
        }
      } else if (state.photos[s.tag]) {
        const customName = s.filePrefix ? `${s.filePrefix}_${so}.jpg` : undefined;
        mediaList.push({ tag: s.tag, label: L(s.label), type: 'image', fileName: customName, dataUrl: state.photos[s.tag] });
      }
    });
    if (state.sigs.cust && !state.sigs.cust.isEmpty()) mediaList.push({ tag: 'SIG_CUST', label: 'Cust Sig', type: 'image', dataUrl: state.sigs.cust.toDataURL() });
    if (state.sigs.tech && !state.sigs.tech.isEmpty()) mediaList.push({ tag: 'SIG_TECH', label: 'Tech Sig', type: 'image', dataUrl: state.sigs.tech.toDataURL() });
    if (state.sigs.waiver && !state.sigs.waiver.isEmpty()) mediaList.push({ tag: 'SIG_WAIVER', label: 'Waiver Sig', type: 'image', dataUrl: state.sigs.waiver.toDataURL() });

    const payload = {
      draftId: state.draftId,
      preSavedJobId: state.preSavedJobId || '',
      soNumber: so,
      serviceDate: $('j-date').value || PCT.todayStr(),
      plateNo: plate,
      category: $('j-category').value,
      customerName: custName,
      customerPhone: PCT.fmtPhone($('j-cust-phone').value.trim()),
      customerTaxId: $('j-need-tax').checked ? $('j-cust-taxid').value.trim() : '',
      customerBranch: $('j-need-tax').checked ? $('j-cust-branch').value.trim() : '',
      customerAddress: $('j-need-tax').checked ? $('j-cust-addr').value.trim() : '',
      items: state.selectedItems,
      materialUsageConfirmed: true,
      actualMaterials: buildConfirmedMaterialsPayload(),
      extraDiscount: tot.discount,
      discountNote: discNote,
      paymentMethod: $('j-pay-method').value,
      riskWaiverEnabled: $('rw-enabled').checked,
      riskWaiverData: {
        product: currentProductKey(),
        customerFullName: $('rw-cust-name').value.trim() || custName,
        items: state.riskWaiver,
        customRiskNote: $('rw-custom-note').value.trim()
      },
      customRiskNote: $('rw-custom-note').value.trim(),
      checklistData: state.checklist,
      checklistPassed: getChecklistItems().every(c => state.checklist[c.id]),
      wmWirePlug: ($('j-category').value === 'washer') ? ((state.wmFrontCheck && state.wmFrontCheck.wirePlug) || 'Yes') : '',
      wmWaterSystem: ($('j-category').value === 'washer') ? ((state.wmFrontCheck && state.wmFrontCheck.waterSystem) || 'Yes') : '',
      wmInletPipe: ($('j-category').value === 'washer') ? ((state.wmFrontCheck && state.wmFrontCheck.inletPipe) || 'No') : '',
      wmDrainPipe: ($('j-category').value === 'washer') ? ((state.wmFrontCheck && state.wmFrontCheck.drainPipe) || 'No') : '',
      oldUnitCx: ($('j-category').value === 'air') ? (state.oldUnitCx || 'No have') : 'No have',
      surveyCxNotHome: Boolean(state.surveyCxNotHome || state.surveyMode === 'not_home'),
      surveyNotHomeNote: state.surveyNotHomeNote || (($('survey-not-home-note') && $('survey-not-home-note').value.trim()) || ''),
      miHomeWaiver: (state.miHomeWaiver && state.miHomeWaiver.enabled) ? {
        enabled: true,
        mode: state.miHomeWaiver.mode,
        reasons: state.miHomeWaiver.reasons,
        detail: state.miHomeWaiver.detail
      } : null,
      jobOutcome: 'NORMAL',
      surveyCategory: ($('j-category') && $('j-category').value) || 'air',
      surveyMode: state.surveyMode
    };

    const btn = $('btn-submit-job');
    const progBox = $('upload-progress-box');
    const progLbl = $('upload-progress-label');
    const progFill = $('upload-progress-fill');
    btn.disabled = true;
    progBox.classList.remove('hidden');

    try {
      if (!navigator.onLine) {
        await PCT_DB.enqueueSync({ type: 'SUBMIT_JOB', soNumber: so, serviceDate: payload.serviceDate, payload, mediaList });
        await PCT_DB.deleteDraft(state.draftId);
        resetJobForm();
        updateSyncBar();
        PCT.toast('ออฟไลน์: เก็บใบงานลงคิวซิงก์แล้ว จะส่งอัตโนมัติทันทีที่มีสัญญาณ!', 'warning');
        return;
      }

      const res = await executeJobUploadAndSubmit(payload, mediaList, (cur, total, lbl) => {
        const pct = Math.round((cur / Math.max(1, total)) * 85);
        progFill.style.width = pct + '%';
        progLbl.textContent = `กำลังอัปโหลดไฟล์ ${cur}/${total}: ${lbl}...`;
      });

      if (!res) {
        await PCT_DB.enqueueSync({ type: 'SUBMIT_JOB', soNumber: so, serviceDate: payload.serviceDate, payload, mediaList });
        updateSyncBar();
        PCT.toast('สัญญาณไม่เสถียร: บันทึกงานเข้าคิวซิงก์อัตโนมัติเรียบร้อย (ข้อมูลไม่สูญหาย)', 'warning');
        return;
      }

      progFill.style.width = '100%';
      progLbl.textContent = '✅ บันทึกปิดงานสำเร็จ!';
      await PCT_DB.deleteDraft(state.draftId);
      localStorage.removeItem('pct.v2.activeDraftId');
      PCT.toast(`ปิดงาน ${so} (${res.jobId || 'OK'}) สำเร็จ!`, 'success');
      resetJobForm();
      await loadVanStock(plate);
      switchTab('history');
      state.historyMode = 'submitted';
      document.querySelectorAll('#history-mode-tabs .cat-tab').forEach(x => x.classList.toggle('active', x.dataset.hmode === 'submitted'));
      loadMyJobs();
    } finally {
      btn.disabled = false;
      setTimeout(() => progBox.classList.add('hidden'), 1200);
    }
  }

  function startFreshDraft() {
    if (!confirm('เริ่มสร้างใบงานใหม่? (ใบงานที่กำลังทำจะถูกเก็บไว้ในแท็บ "เคสค้าง" อัตโนมัติ)')) return;
    resetJobForm();
    PCT.toast('พร้อมเริ่มใบงานใหม่แล้ว', 'info');
  }

  function resetJobForm() {
    state.draftId = 'DRAFT-' + Date.now();
    state.preSavedJobId = '';
    state.selectedItems = [];
    state.materialUsage = {};
    state.extraMaterialSkus = [];
    state.materialUsageConfirmed = false;
    state.wmFrontCheck = { wirePlug: 'Yes', waterSystem: 'Yes', inletPipe: 'No', drainPipe: 'No' };
    state.oldUnitCx = 'No have';
    state.surveyCxNotHome = false;
    state.surveyNotHomeNote = '';
    if ($('survey-not-home-note')) $('survey-not-home-note').value = '';
    state.miHomeWaiver = { enabled: false, mode: 'customer', reasons: {}, detail: '', sigDataUrl: '' };
    state.jobOutcome = 'NORMAL';
    state.cancelPhotos = [];
    state.preUploadedPhotos = {};
    state.driveFolderId = '';
    state.driveFolderUrl = '';
    renderOldUnitPreview();
    if ($('mat-usage-confirmed')) $('mat-usage-confirmed').checked = false;
    state.checklist = {};
    state.riskWaiver = {};
    state.survey = {};
    state.surveySigDataUrl = '';
    state.surveyLocked = false;
    state.surveyCompleted = false;
    state.photos = {};
    state.serviceChargeCustomPhoto = false;
    state.repairPhotos = [];
    state.cleaningVideo = null;
    state.videoReading = false;
    state.videoUploading = false;
    state.videoUploadError = '';
    ['j-so', 'j-cust-name', 'j-cust-phone', 'j-cust-taxid', 'j-cust-addr', 'rw-custom-note', 'rw-cust-name', 'j-discount-note', 'survey-private-note'].forEach(id => {
      if ($(id)) $(id).value = '';
    });
    $('j-date').value = PCT.todayStr();
    $('j-discount').value = 0;
    $('j-need-tax').checked = false;
    $('j-tax-box').classList.add('hidden');
    $('rw-enabled').checked = false;
    $('rw-body').classList.add('hidden');
    $('rw-no-risk-box').classList.remove('hidden');
    $('line-oa-post-card').classList.add('hidden');
    $('survey-main-card').classList.remove('hidden');
    Object.values(state.sigs).forEach(s => s && s.clear());
    localStorage.removeItem('pct.v2.activeDraftId');
    syncDiscountPresetPills();
    refreshLocalizedUI();
    goStep(1);
  }

  function applyDraftToForm(d) {
    state.draftId = d.draftId || ('DRAFT-' + Date.now());
    state.preSavedJobId = d.preSavedJobId || d.Job_ID || '';
    const soVal = d.soNumber || d.SO_Number || '';
    $('j-so').value = soVal;
    // If restored draft is empty (no SO number yet), ALWAYS default to TODAY so yesterday's date never lingers!
    const savedIso = PCT.toBangkokDateStr(d.serviceDate || d.Service_Date);
    $('j-date').value = soVal ? (savedIso || PCT.todayStr()) : PCT.todayStr();
    checkJobDateFreshness();
    if ((d.plateNo || d.Plate_No) && !$('j-plate').disabled) $('j-plate').value = d.plateNo || d.Plate_No;
    $('job-plate-badge').textContent = $('j-plate').value;
    if (d.category || d.Category) $('j-category').value = d.category || d.Category;
    $('j-cust-name').value = d.customerName || d.Customer_Name || '';
    $('j-cust-phone').value = PCT.fmtPhone(d.customerPhone || d.Customer_Phone || '');
    $('j-need-tax').checked = Boolean(d.needTax);
    $('j-tax-box').classList.toggle('hidden', !d.needTax);
    $('j-cust-taxid').value = d.customerTaxId || '';
    $('j-cust-branch').value = d.customerBranch || 'สำนักงานใหญ่';
    $('j-cust-addr').value = d.customerAddress || '';
    $('rw-enabled').checked = Boolean(d.riskWaiverEnabled);
    $('rw-body').classList.toggle('hidden', !d.riskWaiverEnabled);
    $('rw-no-risk-box').classList.toggle('hidden', Boolean(d.riskWaiverEnabled));
    $('rw-custom-note').value = d.customRiskNote || '';
    $('rw-cust-name').value = d.rwCustName || d.customerName || '';
    state.riskWaiver = Object.assign({}, d.riskWaiver || {});
    state.selectedItems = JSON.parse(JSON.stringify(d.selectedItems || []));
    state.materialUsage = Object.assign({}, d.materialUsage || {});
    state.extraMaterialSkus = Array.isArray(d.extraMaterialSkus) ? d.extraMaterialSkus.slice() : [];
    state.materialUsageConfirmed = Boolean(d.materialUsageConfirmed);
    state.wmFrontCheck = Object.assign({ wirePlug: 'Yes', waterSystem: 'Yes', inletPipe: 'No', drainPipe: 'No' }, d.wmFrontCheck || {});
    if ($('mat-usage-confirmed')) $('mat-usage-confirmed').checked = state.materialUsageConfirmed;
    $('j-discount').value = Number(d.discountPct || 0);
    $('j-discount-note').value = d.discountNote || '';
    state.checklist = Object.assign({}, d.checklist || {});
    state.survey = Object.assign({}, d.survey || {});
    state.surveySigDataUrl = d.surveySigDataUrl || '';
    state.surveyLocked = Boolean(d.surveyLocked);
    state.surveyCompleted = Boolean(d.surveyCompleted);
    state.miHomeWaiver = Object.assign({ enabled: false, mode: 'customer', reasons: {}, detail: '', sigDataUrl: '' }, d.miHomeWaiver || {});
    state.photos = Object.assign({}, d.photos || {});
    state.serviceChargeCustomPhoto = Boolean(d.serviceChargeCustomPhoto);
    state.preUploadedPhotos = Object.assign({}, d.preUploadedPhotos || {});
    state.driveFolderId = d.driveFolderId || '';
    state.driveFolderUrl = d.driveFolderUrl || '';
    state.repairPhotos = Array.isArray(d.repairPhotos) ? d.repairPhotos.slice() : [];
    state.cleaningVideo = d.cleaningVideo || null;
    state.videoReading = false;
    state.videoUploading = false;
    state.videoUploadError = '';
    if (d.paymentMethod) $('j-pay-method').value = d.paymentMethod;
    if (d.sigsData) {
      if (d.sigsData.waiver && state.sigs.waiver) state.sigs.waiver.loadDataURL(d.sigsData.waiver);
      if (d.sigsData.cust && state.sigs.cust) state.sigs.cust.loadDataURL(d.sigsData.cust);
      if (d.sigsData.tech && state.sigs.tech) state.sigs.tech.loadDataURL(d.sigsData.tech);
    }
    syncDiscountPresetPills();
    refreshLocalizedUI();
    goStep(d.step || 2);
  }

  /* ============================================================
   * TAB 2: VAN STOCK & TRANSFERS
   * ============================================================ */
  async function loadVanTab() {
    const plate = $('j-plate').value;
    $('van-title-plate').textContent = plate;
    await loadVanStock(plate);
    const res = await PCT.api('getTransfers', { plate });
    state.transfers = res.ok ? (res.transfers || []) : [];
    renderVanStockList();
    renderVanTransfers();
  }

  function renderVanStockList() {
    const q = ($('van-search').value || '').trim().toLowerCase();
    const seedMap = PCT.getSeedConsumMap ? PCT.getSeedConsumMap() : {};
    const rules = PCT.CONFIRMABLE_STOCK_RULES || {};
    const list = state.vanStock.filter(s => !q || `${s.Stock_SKU} ${s.Item_Name}`.toLowerCase().includes(q));
    $('van-stock-list').innerHTML = list.map(s => {
      const cur = Number(s.Current_On_Van || 0);
      const cap = Math.max(1, Number(s.Max_Cap || 1));
      const pct = Math.min(100, Math.round((cur / cap) * 100));
      const cls = cur <= 0 ? 'zero' : (pct < 30 ? 'low' : '');
      const skuKey = String(s.Stock_SKU || '').toUpperCase();
      const conv = Number((rules[skuKey] && rules[skuKey].convFactor) || (seedMap[skuKey] && seedMap[skuKey].convFactor) || 1);
      const whUnit = (rules[skuKey] && rules[skuKey].whUnit) || (seedMap[skuKey] && seedMap[skuKey].whUnit) || s.Unit;
      const rollTxt = conv > 1 ? `<div style="font-size:11.5px;color:#059669;font-weight:700;margin-top:2px;">📦 ${PCT.esc(PCT.formatRollBalance(cur, conv, whUnit, s.Unit))}</div>` : '';
      return `
        <div class="line-card">
          <div class="line-head">
            <div><strong>${PCT.esc(s.Item_Name)}</strong> <span style="font-size:11px;color:var(--muted);">(${PCT.esc(s.Stock_SKU)})</span>${rollTxt}</div>
            <strong>${cur} / ${cap} ${PCT.esc(s.Unit)}</strong>
          </div>
          <div class="stock-bar-bg"><div class="stock-bar-fill ${cls}" style="width:${pct}%"></div></div>
        </div>`;
    }).join('') || '<p style="text-align:center;color:var(--muted);font-size:13px;">No stock items</p>';
  }

  function renderVanTransfers() {
    $('van-transfers-list').innerHTML = state.transfers.map(t => `
      <div class="line-card">
        <div class="line-head">
          <div><strong>${PCT.esc(t.TF_No)}</strong> (${PCT.esc(t.Type)})<br/><span style="font-size:11px;color:var(--muted);">${PCT.esc(t.Date)}</span></div>
          <span class="badge ${t.Status === 'RECEIVED' ? 'badge-green' : 'badge-amber'}">${PCT.esc(t.Status)}</span>
        </div>
        ${t.Status === 'APPROVED' ? `<button class="btn btn-success btn-sm" style="margin-top:8px;" onclick="MobileApp.confirmReceipt('${PCT.esc(t.TF_No)}')">✅ Confirm Receipt</button>` : ''}
      </div>`).join('') || '<p style="text-align:center;color:var(--muted);font-size:13px;">-</p>';
  }

  function openTransferModal(mode) {
    const plate = $('j-plate').value;
    const rows = state.vanStock.map(s => {
      const maxVal = mode === 'REQUEST' ? Math.max(0, Number(s.Available_To_Request || 0)) : Math.max(0, Number(s.Current_On_Van || 0));
      return `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid #F1F5F9;font-size:12.5px;">
          <div style="flex:1;"><strong>${PCT.esc(s.Item_Name)}</strong><br/><span style="color:var(--muted);">Max: ${maxVal} ${PCT.esc(s.Unit)}</span></div>
          <input type="number" class="tf-qty-inp" data-sku="${PCT.esc(s.Stock_SKU)}" min="0" max="${maxVal}" placeholder="0" style="width:78px;padding:6px;border:1px solid #CBD5E1;border-radius:8px;" />
        </div>`;
    }).join('');
    $('modal-content').innerHTML = `
      <h3 style="margin:0 0 8px;">${mode === 'REQUEST' ? T('stock.req_btn') : T('stock.ret_btn')} (${PCT.esc(plate)})</h3>
      <div style="max-height:300px;overflow-y:auto;">${rows}</div>
      <div class="field" style="margin-top:10px;"><label>Note</label><input id="tf-note" /></div>
      <div class="btn-row" style="justify-content:flex-end;">
        <button class="btn btn-ghost" onclick="MobileApp.closeModal()">${T('common.cancel')}</button>
        <button class="btn btn-primary" onclick="MobileApp.submitTransfer('${mode}')">${T('common.save')}</button>
      </div>`;
    $('modal-root').classList.remove('hidden');
  }

  async function submitTransfer(mode) {
    const items = [];
    document.querySelectorAll('.tf-qty-inp').forEach(inp => {
      const q = Number(inp.value || 0);
      if (q > 0) items.push({ sku: inp.dataset.sku, qty: q });
    });
    if (!items.length) return PCT.toast('Select at least 1 item', 'error');
    const res = await PCT.api('requestTransfer', {
      type: mode, plate: $('j-plate').value, items, note: $('tf-note').value.trim()
    });
    if (!res.ok) return PCT.toast(res.error || 'Failed', 'error');
    closeModal();
    PCT.toast('Transfer request sent!', 'success');
    loadVanTab();
  }

  async function confirmReceipt(tfNo) {
    const res = await PCT.api('confirmTransferReceipt', { tfNo });
    if (!res.ok) return PCT.toast(res.error || 'Failed', 'error');
    PCT.toast('Stock received!', 'success');
    loadVanTab();
  }

  /* ============================================================
   * TAB 3: DATE-GROUPED DRAFTS & SUBMITTED HISTORY + EDIT PREVIEW
   * ============================================================ */
  async function loadMyJobs() {
    state.localDrafts = await PCT_DB.listDrafts();
    const plate = PCT.isManager() ? '' : $('j-plate').value;
    const [jobsRes, draftsRes] = await Promise.all([
      PCT.api('getMyJobs', { plate }),
      PCT.api('getMyDrafts', { plate })
    ]);
    state.myJobs = jobsRes.ok ? (jobsRes.jobs || []) : [];
    state.cloudDrafts = draftsRes.ok ? (draftsRes.drafts || []) : [];
    renderHistoryCurrentTab();
  }

  function groupByDate(list, dateGetter) {
    const map = {};
    list.forEach(item => {
      const d = PCT.toBangkokDateStr(dateGetter(item)) || PCT.todayStr();
      if (!map[d]) map[d] = [];
      map[d].push(item);
    });
    return Object.keys(map).sort((a, b) => b.localeCompare(a)).map(date => ({ date, items: map[date] }));
  }

  function renderHistoryCurrentTab() {
    const q = ($('hist-search') ? $('hist-search').value.trim().toLowerCase() : '');
    const dFilter = ($('hist-date-filter') ? $('hist-date-filter').value : '');
    const isDrafts = state.historyMode === 'drafts';
    $('my-drafts-list').classList.toggle('hidden', !isDrafts);
    $('my-jobs-list').classList.toggle('hidden', isDrafts);

    if (isDrafts) {
      // Merge local IndexedDB drafts + cloud PRE_INSTALL drafts (dedup by soNumber/draftId)
      const merged = [...state.localDrafts.map(d => Object.assign({ _src: 'LOCAL' }, d))];
      const seenSo = new Set(merged.map(x => x.soNumber).filter(Boolean));
      state.cloudDrafts.forEach(cd => {
        if (!cd.SO_Number || !seenSo.has(cd.SO_Number)) {
          merged.push({
            _src: 'CLOUD',
            draftId: cd.Job_ID,
            preSavedJobId: cd.Job_ID,
            soNumber: cd.SO_Number,
            serviceDate: PCT.toBangkokDateStr(cd.Service_Date) || PCT.todayStr(),
            plateNo: cd.Plate_No,
            category: cd.Category,
            customerName: cd.Customer_Name,
            customerPhone: cd.Customer_Phone,
            riskWaiverEnabled: true,
            customRiskNote: cd.Custom_Risk_Note || ''
          });
        }
      });

      const filtered = merged.filter(d => {
        if (dFilter && PCT.toBangkokDateStr(d.serviceDate) !== dFilter) return false;
        if (q && !`${d.soNumber} ${d.customerName} ${d.plateNo}`.toLowerCase().includes(q)) return false;
        return true;
      });

      const groups = groupByDate(filtered, d => d.serviceDate);
      $('my-drafts-list').innerHTML = groups.map(g => `
        <div class="date-group-head">
          <span>📅 ${PCT.formatDateDMY(g.date)}</span>
          <span>${g.items.length} case(s)</span>
        </div>
        ${g.items.map(d => `
          <div class="line-card">
            <div class="line-head">
              <div>
                <strong>${PCT.esc(d.soNumber || '(No Order No.)')}</strong>
                <span class="badge ${d._src === 'CLOUD' ? 'badge-blue' : 'badge-purple'}">${d._src === 'CLOUD' ? '☁️ Pre-Saved Cloud' : '📱 Device Draft'}</span><br/>
                <span style="font-size:12px;color:var(--muted);">${PCT.esc(d.customerName || '-')} • ${PCT.esc(d.plateNo || '-')} ${d.riskWaiverEnabled ? '• ⚠️ Risk Waiver' : ''}</span>
              </div>
            </div>
            <div class="btn-row" style="margin-top:8px;justify-content:flex-end;">
              <button class="btn btn-ghost btn-sm" onclick="MobileApp.viewDraftTextDetail('${PCT.esc(d.draftId)}', '${d._src}')">📄 ดูข้อความ</button>
              ${d._src === 'LOCAL' ? `<button class="btn btn-ghost btn-sm" style="color:var(--danger);" onclick="MobileApp.removeLocalDraft('${PCT.esc(d.draftId)}')">🗑️</button>` : ''}
              <button class="btn btn-primary btn-sm" onclick="MobileApp.resumeDraft('${PCT.esc(d.draftId)}', '${d._src}')">${T('hist.resume')}</button>
            </div>
          </div>`).join('')}
      `).join('') || '<p style="text-align:center;color:var(--muted);font-size:13px;padding:16px 0;">ไม่มีเคสที่บันทึกค้างไว้</p>';
      return;
    }

    // Submitted jobs grouped by Date
    const filteredJobs = state.myJobs.filter(j => {
      if (j.Review_Status === 'PRE_INSTALL') return false;
      if (dFilter && PCT.toBangkokDateStr(j.Service_Date) !== dFilter) return false;
      if (q && !`${j.SO_Number} ${j.Job_ID} ${j.Customer_Name} ${j.Plate_No}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const stMap = {
      PENDING_REVIEW: ['badge-amber', 'PENDING_REVIEW'],
      APPROVED: ['badge-blue', 'APPROVED'],
      INVOICED: ['badge-green', 'INVOICED'],
      QA_NOT_PASS: ['badge-red', '❌ ไม่ผ่าน QA'],
      CANCELLED: ['badge-red', '🚫 ยกเลิกงาน'],
      RESCHEDULED: ['badge-amber', '📅 เลื่อนนัด'],
      VOID: ['badge-red', 'VOID']
    };
    const groups = groupByDate(filteredJobs, j => j.Service_Date);
    $('my-jobs-list').innerHTML = groups.map(g => `
      <div class="date-group-head">
        <span>📅 ${PCT.formatDateDMY(g.date)}</span>
        <span>${g.items.length} job(s)</span>
      </div>
      ${g.items.map(j => {
        const realIdx = state.myJobs.indexOf(j);
        const st = stMap[j.Review_Status] || ['badge-gray', j.Review_Status];
        const canEdit = j.Review_Status === 'PENDING_REVIEW' || j.Review_Status === 'APPROVED';
        const isQaFail = j.Review_Status === 'QA_NOT_PASS' || String(j.QA_Result || '') === 'Not Pass';
        const isQaPass = String(j.QA_Result || '') === 'Pass' || j.Review_Status === 'APPROVED' || j.Review_Status === 'INVOICED';
        return `
          <div class="line-card" ${isQaFail ? 'style="border:1.5px solid #EF4444;background:#FEF2F2;"' : ''}>
            <div class="line-head">
              <div>
                <strong>${PCT.esc(j.SO_Number)}</strong> <span style="font-size:11px;color:var(--muted);">(${PCT.esc(j.Job_ID)})</span><br/>
                <span style="font-size:12px;">${PCT.esc(j.Customer_Name || '-')} • ${PCT.esc(j.Plate_No)}</span>
              </div>
              <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;">
                ${isQaPass && !isQaFail ? '<span class="badge badge-green">✅ QA Pass</span>' : ''}
                <span class="badge ${st[0]}">${st[1]}</span>
              </div>
            </div>
            ${isQaFail ? `
              <div style="margin-top:8px;background:#FEE2E2;border:1px solid #FCA5A5;border-radius:8px;padding:8px 10px;font-size:12px;color:#991B1B;">
                <strong>❌ ไม่ผ่าน QA (แจ้งเพื่อปรับปรุงในเคสถัดไป):</strong> ${PCT.esc(j.QA_Not_Pass_Reason || 'กรุณาตรวจสอบมาตรฐานงานกับหัวหน้าทีม')}
              </div>` : ''}
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:13px;">
              <span>${(j.items || []).length} items ${j.Linked_Doc_No ? `• <strong>${PCT.esc(j.Linked_Doc_No)}</strong>` : ''}</span>
              <strong style="color:var(--primary);font-size:15px;">฿${PCT.fmtMoney(j.Grand_Total)}</strong>
            </div>
            <div class="btn-row" style="margin-top:8px;justify-content:flex-end;flex-wrap:wrap;">
              <button type="button" class="btn btn-ghost btn-sm" onclick="MobileApp.viewSubmittedJobTextDetail(${realIdx})">📄 ดูข้อความ</button>
              <button type="button" class="btn btn-ghost btn-sm" onclick="MobileApp.previewSubmittedJobSummary(${realIdx})">${T('hist.show_cust')}</button>
              ${j.Review_Status !== 'VOID' && j.Review_Status !== 'INVOICED' ? `<button type="button" class="btn btn-outline btn-sm" onclick="MobileApp.openTechDateEditModal(${realIdx})">📅 แก้วันที่</button>` : ''}
              ${canEdit ? `<button type="button" class="btn btn-outline btn-sm" onclick="MobileApp.openEditJobModal(${realIdx})">${T('hist.edit_btn')}</button>` : ''}
            </div>
          </div>`;
      }).join('')}
    `).join('') || '<p style="text-align:center;color:var(--muted);font-size:13px;padding:16px 0;">ยังไม่มีประวัติงานตามเงื่อนไข</p>';
  }

  async function resumeDraft(draftId, src) {
    let found = null;
    if (src === 'LOCAL') found = await PCT_DB.getDraft(draftId);
    else found = state.cloudDrafts.find(x => x.Job_ID === draftId);
    if (!found) return PCT.toast('Draft not found', 'error');
    applyDraftToForm(found);
    switchTab('job');
    PCT.toast('Loaded saved case!', 'success');
  }

  async function removeLocalDraft(draftId) {
    if (!confirm('ลบเคสที่บันทึกค้างในเครื่องนี้?')) return;
    await PCT_DB.deleteDraft(draftId);
    loadMyJobs();
  }

  /* ============================================================
   * TEXT-ONLY STRUCTURED DETAIL VIEW FOR HISTORY & DRAFTS (Req #4)
   * Zero heavy image rendering -> lightweight & fast inspection
   * ============================================================ */
  function openTextDetailModal(title, sections) {
    const plainLines = [title, '================================'];
    sections.forEach(sec => {
      plainLines.push(`\n[${sec.heading}]`);
      sec.lines.forEach(ln => plainLines.push(ln));
    });
    window.__pctLastDetailText = plainLines.join('\n');

    $('modal-content').innerHTML = `
      <div class="modal-header-bar">
        <h3>📄 ${PCT.esc(title)}</h3>
        <button type="button" class="modal-close-btn" onclick="MobileApp.closeModal()">✕ ปิด</button>
      </div>
      <div style="max-height:65vh;overflow-y:auto;display:flex;flex-direction:column;gap:10px;">
        ${sections.map(sec => `
          <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:10px 12px;">
            <div style="font-size:12px;font-weight:800;color:var(--primary);margin-bottom:6px;border-bottom:1px solid #E2E8F0;padding-bottom:4px;">${PCT.esc(sec.heading)}</div>
            <div style="font-size:12.5px;line-height:1.65;color:#1E293B;white-space:pre-wrap;word-break:break-word;">${sec.lines.map(l => PCT.esc(l)).join('<br/>')}</div>
          </div>`).join('')}
      </div>
      <div class="btn-row" style="margin-top:12px;">
        <button type="button" class="btn btn-outline btn-block" onclick="MobileApp.copyDetailText()">📋 คัดลอกข้อความทั้งหมด</button>
      </div>`;
    $('modal-root').classList.remove('hidden');
  }

  function copyDetailText() {
    const txt = window.__pctLastDetailText || '';
    if (!txt) return;
    navigator.clipboard.writeText(txt).then(
      () => PCT.toast('คัดลอกข้อความทั้งหมดแล้ว', 'success'),
      () => PCT.toast('คัดลอกไม่สำเร็จ', 'error')
    );
  }

  async function viewDraftTextDetail(draftId, src) {
    const d = src === 'LOCAL'
      ? await PCT_DB.getDraft(draftId)
      : state.cloudDrafts.find(x => x.Job_ID === draftId);
    if (!d) return PCT.toast('Draft not found', 'error');

    const tot = computeTotals(d.selectedItems || [], d.discountPct || 0);
    const riskNote = String(d.customRiskNote || '').trim();
    const checkedRisks = Object.keys(d.riskWaiver || {}).filter(k => d.riskWaiver[k]);
    const checkedCk = Object.keys(d.checklist || {}).filter(k => d.checklist[k]);
    const photoKeys = Object.keys(d.photos || {}).filter(k => Boolean(d.photos[k]));
    const repairCount = Array.isArray(d.repairPhotos) ? d.repairPhotos.length : 0;

    const sections = [
      {
        heading: '1. ข้อมูลใบงาน & ลูกค้า',
        lines: [
          `แหล่งเก็บ: ${src === 'LOCAL' ? 'บันทึกในเครื่อง (Device Draft)' : 'บันทึกค้างบน Cloud (PRE_INSTALL)'}`,
          `เลข Order: ${d.soNumber || d.SO_Number || '-'}`,
          `วันที่ให้บริการ: ${PCT.formatDateDMY(d.serviceDate || d.Service_Date)}`,
          `หมวดสินค้า: ${d.category || d.Category || '-'} | ทะเบียนรถ: ${d.plateNo || d.Plate_No || '-'}`,
          `ชื่อลูกค้า: ${d.customerName || d.Customer_Name || '-'}`,
          `เบอร์โทร: ${PCT.fmtPhone(d.customerPhone || d.Customer_Phone) || '-'}`,
          `ออกใบกำกับภาษี: ${d.needTax ? 'ต้องการ' : 'ไม่ระบุ'}${d.customerTaxId ? ' | Tax ID: ' + d.customerTaxId : ''}${d.customerAddress ? '\nที่อยู่: ' + d.customerAddress : ''}`
        ]
      },
      {
        heading: '2. ความเสี่ยง / Problem Description',
        lines: [
          `สถานะใบความเสี่ยง: ${d.riskWaiverEnabled ? 'พบความเสี่ยงหน้างาน' : 'ไม่พบความเสี่ยง'}`,
          `หัวข้อที่ติ๊ก: ${checkedRisks.length ? checkedRisks.join(', ') : '-'}`,
          `Problem description: ${riskNote || 'No'}`
        ]
      },
      {
        heading: '3. รายการอุปกรณ์ & ยอดเงิน',
        lines: tot.lines.length
          ? [
              ...tot.lines.map((l, i) => `${i + 1}. ${l.name} — ${l.qty} ${l.unit} × ฿${PCT.fmtMoney(l.unitPrice)}${l.itemDiscountPct > 0 ? ` (ลดเฉพาะชิ้น ${l.itemDiscountPct}%)` : ''} = ฿${PCT.fmtMoney(l.lineTotal)}`),
              `รวมก่อนลดท้ายบิล: ฿${PCT.fmtMoney(tot.subtotal)}`,
              `ส่วนลดท้ายบิล: ${tot.discountPct}% (-฿${PCT.fmtMoney(tot.discount)})`,
              `หมายเหตุราคา/ส่วนลด: ${d.discountNote || '-'}`,
              `VAT ${tot.vatRate}%: ฿${PCT.fmtMoney(tot.vat)}`,
              `ยอดชำระสุทธิ: ฿${PCT.fmtMoney(tot.grandTotal)}`
            ]
          : ['ไม่มีค่าอุปกรณ์ส่วนเกิน (0.00 บาท)']
      },
      {
        heading: '4. สถานะแบบประเมิน, Checklist & รูปหลักฐาน (ข้อความ)',
        lines: [
          `แบบประเมินความพึงพอใจ: ${d.surveyCompleted ? '✅ ทำแล้ว' : '⬜ ยังไม่ทำ'} (${d.surveyMode || 'device'})`,
          `Checklist ตรวจงาน: ติ๊กแล้ว ${checkedCk.length} ข้อ`,
          `รูปหลักฐานที่แนบไว้: ${photoKeys.length ? photoKeys.join(', ') : 'ยังไม่มี'}`,
          `รูปงานซ่อมเพิ่มเติม: ${repairCount} รูป`,
          `สื่อทำความสะอาด: ${d.cleaningVideo ? (d.cleaningVideo.isImage ? '✅ แนบรูปภาพแล้ว' : '✅ แนบวิดีโอแล้ว') : '⬜ ยังไม่ได้แนบ'}`
        ]
      }
    ];
    openTextDetailModal(`รายละเอียดเคสค้าง: ${d.soNumber || d.SO_Number || draftId}`, sections);
  }

  function viewSubmittedJobTextDetail(idx) {
    const j = state.myJobs[idx];
    if (!j) return;
    const items = j.items || [];
    const fs = j.formSummary || {};
    const sections = [
      {
        heading: '1. ข้อมูลใบงาน & ลูกค้า',
        lines: [
          `Job ID: ${j.Job_ID || '-'} | สถานะ: ${j.Review_Status || '-'}`,
          `เลข Order: ${j.SO_Number || '-'}`,
          `วันที่ให้บริการ: ${PCT.formatDateDMY(j.Service_Date)}`,
          `หมวดสินค้า: ${j.Category || '-'} | ทะเบียนรถ: ${j.Plate_No || '-'}`,
          `ช่างผู้ให้บริการ: ${j.Tech_Name || j.Tech_ID || '-'}`,
          `ชื่อลูกค้า: ${j.Customer_Name || '-'}`,
          `เบอร์โทร: ${PCT.fmtPhone(j.Customer_Phone) || '-'}`,
          `Tax ID: ${String(j.Customer_Tax_ID || '-').replace(/^'/, '')} (${j.Customer_Branch || 'สำนักงานใหญ่'})`,
          `ที่อยู่: ${j.Customer_Address || '-'}`,
          `เอกสารบัญชีที่ออกแล้ว: ${j.Linked_Doc_No || '-'}`
        ]
      },
      {
        heading: '2. ความเสี่ยง / Problem Description',
        lines: [
          `Problem description: ${fs.problemDescription || j.Problem_Description || 'No'}`,
          `ใบความเสี่ยง: ${fs.riskWaiverEnabled || '-'}`
        ]
      },
      {
        heading: '3. รายการอุปกรณ์ & การคิดเงิน',
        lines: [
          ...(items.length
            ? items.map((it, i) => {
                const discPct = Number(it.Item_Discount_Pct || 0);
                return `${i + 1}. ${it.Item_Name || it.Item_ID} — ${it.Qty} ${it.Unit || ''} × ฿${PCT.fmtMoney(it.Locked_Unit_Price)}${discPct > 0 ? ` (ลด ${discPct}%)` : ''} = ฿${PCT.fmtMoney(it.Line_Total)}`;
              })
            : ['ไม่มีค่าอุปกรณ์ส่วนเกิน (0.00 บาท)']),
          `รวมค่าอุปกรณ์/บริการ: ฿${PCT.fmtMoney(j.Subtotal)}`,
          `ส่วนลดท้ายบิล: -฿${PCT.fmtMoney(j.Discount_Amount)} (${j.Discount_Note || '-'})`,
          `ก่อน VAT: ฿${PCT.fmtMoney(j.Before_VAT)} | VAT ${j.VAT_Rate || 7}%: ฿${PCT.fmtMoney(j.VAT_Amount)}`,
          `ยอดชำระสุทธิ: ฿${PCT.fmtMoney(j.Grand_Total)} | วิธีชำระ: ${j.Payment_Method || '-'}`
        ]
      },
      {
        heading: '4. สถานะหลักฐาน & ลิงก์ (Text-Only)',
        lines: [
          `Checklist: ${fs.checklistPassed || '-'}`,
          `จำนวนไฟล์หลักฐานที่ส่งแล้ว: ${fs.photoCount != null ? fs.photoCount + ' ไฟล์' : '-'}`,
          `หัวข้อรูปที่บันทึกแล้ว: ${(fs.photoTags && fs.photoTags.length) ? fs.photoTags.join(', ') : '-'}`,
          `สลิปโอนเงิน: ${j.Slip_Drive_URL ? '✅ อัปโหลดแล้ว' : '⬜ ไม่มี'}`,
          `โฟลเดอร์ Drive: ${j.Drive_Folder_URL || '-'}`
        ]
      }
    ];
    openTextDetailModal(`ประวัติงาน: ${j.SO_Number || j.Job_ID}`, sections);
  }

  /* ============================================================
   * EDIT JOB MODAL + SHOW UPDATED CUSTOMER PRICE SUMMARY (Tech #3)
   * ============================================================ */
  function openTechDateEditModal(idx) {
    const j = state.myJobs[idx];
    if (!j) return;
    const curIso = PCT.toBangkokDateStr(j.Service_Date) || PCT.todayStr();
    $('modal-content').innerHTML = `
      <div class="modal-header-bar">
        <h3 style="margin:0;font-size:15px;">📅 แก้ไขวันที่ให้บริการ: ${PCT.esc(j.SO_Number)}</h3>
        <button type="button" class="modal-close-btn" onclick="MobileApp.closeModal()">✕ ปิด</button>
      </div>
      <div style="font-size:12.5px;color:var(--muted);margin-bottom:10px;">
        ลูกค้า: <strong>${PCT.esc(j.Customer_Name || '-')}</strong> • รถ ${PCT.esc(j.Plate_No || '-')}<br/>
        เปลี่ยนวันที่ได้ทันทีโดยไม่ต้องใช้รหัส 6 หลัก
      </div>
      <div class="field">
        <label>วันที่ให้บริการใหม่ *</label>
        <input id="tech-ed-date" type="date" value="${PCT.esc(curIso)}" style="font-size:16px;font-weight:700;" />
      </div>
      <div class="btn-row" style="justify-content:space-between;margin-top:12px;">
        <button type="button" class="btn btn-outline btn-sm" onclick="if(document.getElementById('tech-ed-date'))document.getElementById('tech-ed-date').value=PCT.todayStr();">📅 ใช้วันนี้ (${PCT.formatDateDMY(PCT.todayStr())})</button>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-ghost btn-sm" onclick="MobileApp.closeModal()">${T('common.cancel')}</button>
          <button type="button" id="btn-save-tech-date" class="btn btn-primary btn-sm" onclick="MobileApp.submitTechDateEdit('${PCT.esc(j.Job_ID)}')">💾 บันทึกวันที่</button>
        </div>
      </div>`;
    $('modal-root').classList.remove('hidden');
  }

  async function submitTechDateEdit(jobId) {
    const newDate = $('tech-ed-date') ? $('tech-ed-date').value : '';
    if (!newDate) return PCT.toast('กรุณาเลือกวันที่ให้บริการ', 'error');
    const btn = $('btn-save-tech-date');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ กำลังบันทึก...'; }
    const res = await PCT.api('techUpdateJobDate', { jobId, serviceDate: newDate });
    if (!res.ok) {
      if (btn) { btn.disabled = false; btn.textContent = '💾 บันทึกวันที่'; }
      if (String(res.error || '').toLowerCase().includes('unknown action')) {
        return PCT.toast('กรุณาอัปเดต Apps Script (Code.gs v3.9.3) ก่อนใช้งานปุ่มแก้วันที่ฝั่งช่าง', 'warning');
      }
      return PCT.toast(res.error || 'บันทึกวันที่ไม่สำเร็จ', 'error');
    }
    closeModal();
    PCT.toast(`✅ อัปเดตวันที่ให้บริการเป็น ${PCT.formatDateDMY(newDate)} เรียบร้อยแล้ว!`, 'success');
    loadMyJobs();
  }

  function openEditJobModal(idx) {
    const j = state.myJobs[idx];
    if (!j) return;
    state.editDraft = {
      jobId: j.Job_ID,
      soNumber: j.SO_Number,
      serviceDate: PCT.toBangkokDateStr(j.Service_Date) || PCT.todayStr(),
      customerName: j.Customer_Name || '',
      customerPhone: PCT.fmtPhone(j.Customer_Phone || ''),
      discountPct: Number(j.Subtotal) > 0 ? PCT.round2((Number(j.Discount_Amount || 0) / Number(j.Subtotal)) * 100) : 0,
      discountNote: String(j.Discount_Note || '').replace(/^\[ลด\s*[\d.]+%\]\s*/, ''),
      editCode: '',
      items: (j.items || []).map(it => {
        const isCust = String(it.Item_ID) === 'CUSTOM';
        return {
          itemId: it.Item_ID,
          isCustom: isCust,
          customName: isCust ? it.Item_Name : '',
          customUnit: isCust ? it.Unit : '',
          customUnitPrice: isCust ? Number(it.Locked_Unit_Price || 0) : 0,
          qty: Number(it.Qty || 1),
          itemDiscountPct: Number(it.Item_Discount_Pct || 0),
          accessoryBasePrice: it.Item_ID === 'air-48' || it.Item_ID === 'washer-44' ? Number(it.Locked_Unit_Price || 0) * 2 : 0
        };
      })
    };
    openEditJobModalFromDraft();
  }

  function openEditJobModalFromDraft() {
    const d = state.editDraft;
    if (!d) return;
    const catOpts = (state.boot.catalog || []).map(c =>
      `<option value="${PCT.esc(c.id)}">[${PCT.esc(c.category)}] ${PCT.esc(itemName(c))} (฿${c.price != null ? PCT.fmtMoney(c.price) : '50%'}/${PCT.esc(c.unit)})</option>`
    ).join('');

    const isMgr = PCT.isManager();
    $('modal-content').innerHTML = `
      <div class="modal-header-bar">
        <h3 style="margin:0;font-size:15px;">🔑 ${T('hist.edit_btn')}: ${PCT.esc(d.soNumber)}</h3>
        <button type="button" class="modal-close-btn" onclick="MobileApp.closeModal()">✕ ปิด</button>
      </div>
      ${isMgr
        ? `<div class="badge badge-green" style="margin-bottom:10px;padding:6px 10px;">✅ สิทธิ์ Manager — แก้ไขได้เลยไม่ต้องกรอกรหัส 6 หลัก</div><input id="ed-code" type="hidden" value="MANAGER_BYPASS" />`
        : `<div class="field"><label style="color:var(--danger);">6-Digit Admin Edit Code *</label><input id="ed-code" type="text" inputmode="numeric" maxlength="6" value="${PCT.esc(d.editCode || '')}" oninput="MobileApp.syncEditMeta()" placeholder="กรอกรหัส 6 หลักจากแอดมิน" style="font-size:18px;font-weight:700;letter-spacing:3px;text-align:center;" /></div>`}
      <div class="form-grid">
        <div class="field"><label>วันที่ให้บริการ</label><input id="ed-date" type="date" value="${PCT.esc(PCT.toBangkokDateStr(d.serviceDate) || PCT.todayStr())}" oninput="MobileApp.syncEditMeta()" /></div>
        <div class="field"><label>${T('s1.cust_name')}</label><input id="ed-cname" value="${PCT.esc(d.customerName)}" oninput="MobileApp.syncEditMeta()" /></div>
        <div class="field"><label>${T('s1.cust_phone')}</label><input id="ed-cphone" value="${PCT.esc(d.customerPhone)}" oninput="MobileApp.syncEditMeta()" /></div>
      </div>
      <div style="display:flex;gap:6px;margin-bottom:6px;">
        <select id="ed-add-select" style="flex:1;padding:8px;border:1px solid #CBD5E1;border-radius:8px;font-size:12px;">
          <option value="">-- Select Catalog Item --</option>${catOpts}
        </select>
        <button type="button" class="btn btn-outline btn-sm" onclick="MobileApp.addEditItem()">➕</button>
      </div>
      <button type="button" class="btn btn-ghost btn-sm btn-block" style="margin-bottom:8px;" onclick="MobileApp.openCustomItemModal('edit')">${T('s3.custom_btn')}</button>
      <div id="ed-items-list" style="max-height:190px;overflow-y:auto;border:1px solid var(--border);border-radius:8px;padding:6px;"></div>
      <div class="form-grid" style="margin-top:8px;">
        <div class="field"><label>${T('s3.discount_pct')}</label><input id="ed-disc" type="number" min="0" max="100" step="0.5" value="${d.discountPct}" oninput="MobileApp.syncEditMeta();MobileApp.renderEditItems()" /></div>
        <div class="field"><label>${T('s3.discount_note')}</label><input id="ed-dnote" value="${PCT.esc(d.discountNote)}" oninput="MobileApp.syncEditMeta()" /></div>
      </div>
      <div id="ed-totals-preview" style="background:#EFF6FF;border-radius:8px;padding:10px;font-size:12.5px;text-align:right;margin-bottom:10px;"></div>
      <div class="btn-row" style="justify-content:space-between;">
        <button type="button" class="btn btn-accent btn-sm" onclick="MobileApp.previewEditCustomerSummary()">${T('hist.show_cust')}</button>
        <div style="display:flex;gap:6px;">
          <button class="btn btn-ghost btn-sm" onclick="MobileApp.closeModal()">${T('common.cancel')}</button>
          <button class="btn btn-primary btn-sm" onclick="MobileApp.submitEditJob('${PCT.esc(d.jobId)}')">🔓 ${T('common.save')}</button>
        </div>
      </div>`;
    renderEditItems();
    $('modal-root').classList.remove('hidden');
  }

  function showCustomerSummaryOverlay(dataObj) {
    const comp = (state.boot && state.boot.company) || window.PCT_CONFIG.defaultCompany;
    const tot = computeTotals(dataObj.items, dataObj.discountPct);
    window.__pctLastPreviewObj = dataObj;
    $('qr-lightbox-body').innerHTML = `
      <div style="text-align:left;">
        <div style="background:linear-gradient(135deg,#0D2B4E,#0F4C81);color:#fff;padding:12px 14px;border-radius:12px;margin-bottom:10px;">
          <div style="font-weight:800;font-size:14px;">${PCT.esc(state.lang === 'en' ? comp.nameEn : comp.nameTh)}</div>
          <div style="font-size:11.5px;color:#BAE6FD;">${T('s4.doc_title')}</div>
          <div style="font-size:12px;margin-top:4px;">Order: <strong>${PCT.esc(dataObj.soNumber)}</strong> • ${PCT.formatDateDMY(dataObj.serviceDate)}</div>
        </div>
        <table class="customer-table" style="font-size:12px;">
          <thead><tr><th>${T('s4.col_item')}</th><th class="num">${T('s4.col_qty')}</th><th class="num">${T('s4.col_total')}</th></tr></thead>
          <tbody>
            ${tot.lines.map(l => `<tr><td>${PCT.esc(l.name)}</td><td class="num">${l.qty} ${PCT.esc(l.unit)}</td><td class="num">฿${PCT.fmtMoney(l.lineTotal)}</td></tr>`).join('') || '<tr><td colspan="3" style="text-align:center;">-</td></tr>'}
          </tbody>
        </table>
        <div class="totals-box" style="font-size:13px;">
          <div class="totals-row"><span>${T('s4.subtotal')}</span><span>฿${PCT.fmtMoney(tot.subtotal)}</span></div>
          ${tot.discount > 0 ? `<div class="totals-row" style="color:var(--success);"><span>${T('s4.discount')}</span><span>-฿${PCT.fmtMoney(tot.discount)}</span></div>` : ''}
          <div class="totals-row"><span>VAT ${tot.vatRate}%</span><span>฿${PCT.fmtMoney(tot.vat)}</span></div>
          <div class="totals-row grand"><span>${T('s4.grand_total')}</span><span>฿${PCT.fmtMoney(tot.grandTotal)}</span></div>
        </div>
        ${(dataObj.discountNote && String(dataObj.discountNote).replace(/^\[ลด\s*[\d.]+%\]\s*/, '').trim()) ? `
          <div style="margin-top:8px;background:#FFFBEB;border:1px solid #FDE68A;border-radius:8px;padding:8px 10px;font-size:12px;color:#78350F;">
            <strong>${T('s4.note_label')}:</strong> ${PCT.esc(String(dataObj.discountNote).replace(/^\[ลด\s*[\d.]+%\]\s*/, '').trim())}
          </div>` : ''}
        <div style="text-align:center;margin-top:10px;background:#F0FDF4;border:1px solid #10B981;border-radius:10px;padding:10px;">
          <img src="assets/qr-payment.jpg?v=4" style="max-width:200px;border-radius:10px;border:1.5px solid #10B981;" alt="K SHOP QR" />
          <div style="font-size:12px;font-weight:800;color:#065F46;margin-top:4px;">${PCT.esc(PCT.getKShopDisplay(comp).channel)}</div>
          <div style="font-size:11.5px;color:#0F172A;font-weight:700;">${PCT.esc(T('s4.kshop_merchant'))}</div>
          <div style="font-size:11px;color:#475569;">${PCT.esc(T('s4.kshop_ref'))}</div>
        </div>
        <div class="btn-row" style="justify-content:space-between;margin-top:12px;">
          <button class="btn btn-outline btn-sm" onclick="MobileApp.exportCustomerPng(window.__pctLastPreviewObj)">${T('s4.export_png')}</button>
          <button class="btn btn-primary btn-sm" onclick="MobileApp.closeQrZoom()">${T('common.close')}</button>
        </div>
      </div>`;
    $('qr-lightbox').classList.remove('hidden');
  }

  function previewEditCustomerSummary() {
    syncEditMeta();
    if (state.editDraft) showCustomerSummaryOverlay(state.editDraft);
  }

  function previewSubmittedJobSummary(idx) {
    const j = state.myJobs[idx];
    if (!j) return;
    showCustomerSummaryOverlay({
      soNumber: j.SO_Number,
      serviceDate: j.Service_Date,
      customerName: j.Customer_Name,
      customerPhone: PCT.fmtPhone(j.Customer_Phone),
      discountNote: String(j.Discount_Note || '').replace(/^\[ลด\s*[\d.]+%\]\s*/, ''),
      discountPct: Number(j.Subtotal) > 0 ? PCT.round2((Number(j.Discount_Amount || 0) / Number(j.Subtotal)) * 100) : 0,
      items: (j.items || []).map(it => ({
        itemId: it.Item_ID,
        isCustom: String(it.Item_ID) === 'CUSTOM',
        customName: it.Item_Name,
        customUnit: it.Unit,
        customUnitPrice: Number(it.Locked_Unit_Price || 0),
        qty: Number(it.Qty || 1),
        itemDiscountPct: Number(it.Item_Discount_Pct || 0),
        accessoryBasePrice: it.Item_ID === 'air-48' || it.Item_ID === 'washer-44' ? Number(it.Locked_Unit_Price || 0) * 2 : 0
      }))
    });
  }

  function syncEditMeta() {
    if (!state.editDraft) return;
    if ($('ed-code')) state.editDraft.editCode = $('ed-code').value;
    if ($('ed-date')) state.editDraft.serviceDate = $('ed-date').value;
    if ($('ed-cname')) state.editDraft.customerName = $('ed-cname').value;
    if ($('ed-cphone')) state.editDraft.customerPhone = $('ed-cphone').value;
    if ($('ed-disc')) state.editDraft.discountPct = Math.min(100, Math.max(0, Number($('ed-disc').value || 0)));
    if ($('ed-dnote')) state.editDraft.discountNote = $('ed-dnote').value;
  }

  function renderEditItems() {
    if (!state.editDraft) return;
    const tot = computeTotals(state.editDraft.items, state.editDraft.discountPct);
    state.editDraft.computedDiscountAmt = tot.discount;
    $('ed-items-list').innerHTML = tot.lines.map(l => `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:6px 2px;border-bottom:1px solid #F1F5F9;font-size:12px;flex-wrap:wrap;">
        <div style="flex:1;min-width:140px;"><strong>${PCT.esc(l.name)}</strong>${l.itemDiscountPct > 0 ? ` <span class="badge badge-green">-${l.itemDiscountPct}%</span>` : ''}<br/><span style="color:var(--muted);">฿${PCT.fmtMoney(l.unitPrice)}/${PCT.esc(l.unit)} = <strong>฿${PCT.fmtMoney(l.lineTotal)}</strong></span></div>
        <input type="number" min="0.1" step="0.5" value="${l.qty}" oninput="MobileApp.updateEditQty(${l.idx}, this.value, true)" style="width:58px;padding:5px;border:1px solid #CBD5E1;border-radius:6px;text-align:right;" title="จำนวน" />
        <button type="button" class="btn btn-ghost btn-sm" style="padding:4px 6px;font-size:11px;${l.itemDiscountPct === 50 ? 'background:#DCFCE7;color:#166534;font-weight:700;' : ''}" onclick="MobileApp.setEditItemDiscount(${l.idx}, ${l.itemDiscountPct === 50 ? 0 : 50})">50%</button>
        <button type="button" class="btn btn-ghost btn-sm" style="color:var(--danger);padding:4px 8px;" onclick="MobileApp.removeEditItem(${l.idx})">✕</button>
      </div>`).join('') || '<p style="text-align:center;color:var(--muted);font-size:12px;">-</p>';
    $('ed-totals-preview').innerHTML = `${T('s4.subtotal')} ฿${PCT.fmtMoney(tot.subtotal)} | VAT ${tot.vatRate}% ฿${PCT.fmtMoney(tot.vat)}<br/><strong style="font-size:15px;color:var(--primary);">${T('s4.grand_total')}: ฿${PCT.fmtMoney(tot.grandTotal)}</strong>`;
  }

  function addEditItem() {
    const id = $('ed-add-select').value;
    if (!id || !state.editDraft) return;
    const c = state.boot.catalog.find(x => x.id === id);
    if (!c) return;
    const ex = state.editDraft.items.find(x => x.itemId === id);
    if (ex) ex.qty = PCT.round2(ex.qty + 1);
    else state.editDraft.items.push({ itemId: id, qty: 1, accessoryBasePrice: 0 });
    $('ed-add-select').value = '';
    renderEditItems();
  }

  async function submitEditJob(jobId) {
    const editCode = $('ed-code') ? $('ed-code').value.trim() : '';
    if (!PCT.isManager() && !editCode) return PCT.toast('Enter 6-digit edit code', 'error');
    syncEditMeta();
    const items = (state.editDraft ? state.editDraft.items : []).filter(i => Number(i.qty) > 0);
    const discPct = Math.min(100, Math.max(0, Number($('ed-disc').value || 0)));
    const discAmt = state.editDraft ? Number(state.editDraft.computedDiscountAmt || 0) : 0;

    // Regenerate & upload updated Service Charge Summary image so case photo never stays 0 Baht!
    let serviceChargeImgUrl = '';
    try {
      if (state.editDraft) {
        const stmtDataUrl = buildCustomerStatementDataUrl(state.editDraft);
        const up = await PCT.uploadMediaList([{
          tag: 'SERVICE_CHARGE_IMG',
          label: 'Service Charge Form',
          type: 'image',
          fileName: `ServiceCharge_${state.editDraft.soNumber || jobId}_Edited.png`,
          dataUrl: stmtDataUrl
        }], {
          soNumber: state.editDraft.soNumber || jobId,
          serviceDate: ($('ed-date') && $('ed-date').value) || state.editDraft.serviceDate || PCT.todayStr()
        });
        if (up && up.ok && up.results && up.results.SERVICE_CHARGE_IMG) {
          serviceChargeImgUrl = up.results.SERVICE_CHARGE_IMG.url || '';
        }
      }
    } catch (_) {}

    const res = await PCT.api('verifyAndEditJob', {
      jobId, editCode,
      serviceDate: ($('ed-date') && $('ed-date').value) || '',
      customerName: $('ed-cname').value.trim(),
      customerPhone: $('ed-cphone').value.trim(),
      items,
      extraDiscount: discAmt,
      discountNote: (discPct > 0 ? `[ลด ${discPct}%] ` : '') + $('ed-dnote').value.trim(),
      serviceChargeImgUrl
    });
    if (!res.ok) return PCT.toast(res.error || 'Invalid edit code', 'error');
    closeModal();
    PCT.toast('Case updated & van stock adjusted!', 'success');
    await loadVanStock($('j-plate').value);
    loadMyJobs();
  }

  /* ============================================================
   * TAB 5: KNOWLEDGE BASE + XIAOMI PRODUCT DIMENSIONS (5 CATEGORIES)
   * ============================================================ */
  function mergeSpecPhotos(specsList) {
    const seed = window.PCT_PRODUCT_SPECS_SEED || [];
    const byId = {};
    const catImg = {
      ac: './assets/products/ac-pro-eco.jpg',
      fridge: './assets/products/fridge-cross-510l.jpg',
      washer: './assets/products/washer-front.jpg',
      tv: './assets/products/tv-vesa.jpg',
      vacuum: './assets/products/vacuum-omni.jpg'
    };
    seed.forEach(s => { if (s.id) byId[s.id] = s.imageUrl; });
    return (specsList || []).map(sp => {
      const img = sp.imageUrl || byId[sp.id] || catImg[sp.category] || './assets/products/ac-pro-eco.jpg';
      return Object.assign({}, sp, { imageUrl: img });
    });
  }

  let _kbSeedsPromise = null;
  function loadScriptOnce(src) {
    return new Promise(resolve => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }
  function ensureKbSeedsLoaded() {
    if (window.PCT_KB_SEED && window.PCT_PRODUCT_SPECS_SEED) return Promise.resolve();
    if (!_kbSeedsPromise) {
      _kbSeedsPromise = Promise.all([
        window.PCT_KB_SEED ? Promise.resolve() : loadScriptOnce('./knowledge-seed.js?v=400'),
        window.PCT_PRODUCT_SPECS_SEED ? Promise.resolve() : loadScriptOnce('./product-specs-seed.js?v=400')
      ]);
    }
    return _kbSeedsPromise;
  }

  async function initKnowledgeBase() {
    if (!window.PCT_KB_SEED || !window.PCT_PRODUCT_SPECS_SEED) {
      if ($('kb-results') && !(state.kb.specs && state.kb.specs.length)) {
        $('kb-results').innerHTML = '<p style="text-align:center;color:var(--muted);padding:18px;">⏳ กำลังเปิดคู่มือและขนาดสินค้า...</p>';
      }
      await ensureKbSeedsLoaded();
    }
    try {
      const cached = JSON.parse(localStorage.getItem('pct.v2.kbCache') || 'null');
      const seed = window.PCT_KB_SEED || { errors: [], articles: [] };
      const specSeed = window.PCT_PRODUCT_SPECS_SEED || [];
      state.kb.errors = (cached && cached.errors && cached.errors.length) ? cached.errors : (seed.errors || []);
      state.kb.articles = (cached && cached.articles && cached.articles.length) ? cached.articles : (seed.articles || []);
      state.kb.specs = mergeSpecPhotos((cached && cached.specs && cached.specs.length) ? cached.specs : specSeed);
    } catch (e) {
      state.kb.errors = (window.PCT_KB_SEED && window.PCT_KB_SEED.errors) || [];
      state.kb.articles = (window.PCT_KB_SEED && window.PCT_KB_SEED.articles) || [];
      state.kb.specs = mergeSpecPhotos(window.PCT_PRODUCT_SPECS_SEED || []);
    }
    renderKb();
    if (!state.kb.loadedLive && navigator.onLine && PCT.isLiveMode()) {
      syncKnowledgeFromSheet(false);
    }
  }

  async function syncKnowledgeFromSheet(showToast) {
    const res = await PCT.api('getKnowledgeBase');
    if (res.ok) {
      state.kb.loadedLive = true;
      if (res.errors && res.errors.length) state.kb.errors = res.errors;
      if (res.articles && res.articles.length) state.kb.articles = res.articles;
      if (res.productSpecs && res.productSpecs.length) state.kb.specs = mergeSpecPhotos(res.productSpecs);
      localStorage.setItem('pct.v2.kbCache', JSON.stringify({ errors: state.kb.errors, articles: state.kb.articles, specs: state.kb.specs }));
      renderKb();
      if (showToast) PCT.toast('Knowledge Base & Product Specs synced!', 'success');
    } else if (showToast) {
      PCT.toast(res.error || 'Sync failed', 'error');
    }
  }

  function fmtCm(mm) {
    const n = Number(mm || 0);
    if (!n) return '-';
    const cm = Math.round(n) / 10;
    return (Number.isInteger(cm) ? cm.toFixed(0) : cm.toFixed(1)) + ' ซม.';
  }

  function buildPhotoDimOverlaySvg(sp) {
    const uid = String(sp.id || 'x').replace(/[^a-z0-9]/gi, '');
    const cat = sp.category;
    const lbl = (x, y, text, bg = '#0F4C81') => {
      const w = Math.max(76, text.length * 8.2 + 18);
      return `
        <rect x="${x - w / 2}" y="${y - 13}" width="${w}" height="24" rx="12" fill="${bg}" fill-opacity="0.94" stroke="#FFFFFF" stroke-width="1.5"/>
        <text x="${x}" y="${y + 4}" text-anchor="middle" font-size="13" font-weight="800" fill="#FFFFFF" font-family="sans-serif">${PCT.esc(text)}</text>`;
    };
    const arrow = (x1, y1, x2, y2, color = '#0F4C81') => `
      <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="2.6" marker-start="url(#as-${uid})" marker-end="url(#ae-${uid})"/>`;

    let body = '';
    if (cat === 'ac') {
      // Left: IDU (Indoor Unit) | Right: ODU (Outdoor Unit)
      body = `
        ${arrow(64, 108, 412, 108, '#0F4C81')}
        ${lbl(238, 88, 'กว้าง ' + fmtCm(sp.w), '#0F4C81')}
        ${arrow(44, 140, 44, 314, '#0F4C81')}
        ${lbl(94, 344, 'สูง ' + fmtCm(sp.h), '#0369A1')}
        ${arrow(376, 336, 424, 304, '#0284C7')}
        ${lbl(338, 366, 'ลึก ' + fmtCm(sp.d), '#0284C7')}

        ${arrow(468, 92, 742, 92, '#1E293B')}
        ${lbl(605, 70, 'ODU กว้าง ' + fmtCm(sp.subW || 860), '#1E293B')}
        ${arrow(758, 122, 758, 348, '#1E293B')}
        ${lbl(710, 382, 'สูง ' + fmtCm(sp.subH || 551), '#334155')}
        ${arrow(468, 362, 542, 362, '#475569')}
        ${lbl(524, 392, 'ลึก ' + fmtCm(sp.subD || 331), '#475569')}`;
    } else if (cat === 'fridge') {
      body = `
        ${arrow(270, 42, 520, 42, '#0F4C81')}
        ${lbl(395, 22, 'กว้าง ' + fmtCm(sp.w), '#0F4C81')}
        ${arrow(238, 66, 238, 412, '#0F4C81')}
        ${lbl(154, 240, 'สูง ' + fmtCm(sp.h), '#0369A1')}
        ${arrow(536, 398, 622, 368, '#0284C7')}
        ${lbl(646, 392, 'ลึก ' + fmtCm(sp.d), '#0284C7')}`;
    } else if (cat === 'washer') {
      body = `
        ${arrow(248, 56, 542, 56, '#0F4C81')}
        ${lbl(395, 34, 'กว้าง ' + fmtCm(sp.w), '#0F4C81')}
        ${arrow(222, 82, 222, 396, '#0F4C81')}
        ${lbl(140, 240, 'สูง ' + fmtCm(sp.h), '#0369A1')}
        ${arrow(556, 384, 636, 354, '#0284C7')}
        ${lbl(656, 382, 'ลึก ' + fmtCm(sp.d), '#0284C7')}`;
    } else if (cat === 'tv') {
      const vesaCm = sp.vesa ? sp.vesa.replace(/(\d+)\s*[×x]\s*(\d+)\s*มม\.?/gi, (_, a, b) => `${Number(a)/10}×${Number(b)/10} ซม.`) : '';
      body = `
        ${arrow(46, 98, 386, 98, '#0F4C81')}
        ${lbl(216, 76, 'กว้าง ' + fmtCm(sp.w), '#0F4C81')}
        ${arrow(30, 122, 30, 326, '#0F4C81')}
        ${lbl(94, 362, 'สูง ' + fmtCm(sp.h), '#0369A1')}
        ${lbl(276, 362, 'หนา ' + fmtCm(sp.d), '#0284C7')}

        <rect x="546" y="198" width="96" height="80" rx="6" fill="rgba(14,165,233,0.16)" stroke="#0EA5E9" stroke-width="2.5" stroke-dasharray="6 4"/>
        ${lbl(594, 314, 'VESA ' + (vesaCm || sp.vesa || '-'), '#0284C7')}`;
    } else {
      // Vacuum + Omni Base Station
      body = `
        ${arrow(156, 392, 412, 392, '#0F4C81')}
        ${lbl(284, 422, 'หุ่นยนต์ Ø ' + fmtCm(sp.w) + ' • สูง ' + fmtCm(sp.h), '#0F4C81')}
        ${arrow(320, 48, 560, 48, '#1E293B')}
        ${lbl(440, 26, 'แท่น กว้าง ' + fmtCm(sp.subW || 340), '#1E293B')}
        ${arrow(594, 72, 594, 344, '#334155')}
        ${lbl(684, 206, 'แท่นสูง ' + fmtCm(sp.subH || 586), '#334155')}
        ${arrow(554, 360, 646, 330, '#475569')}
        ${lbl(670, 362, 'ลึก ' + fmtCm(sp.subD || 427), '#475569')}`;
    }

    return `
      <svg class="spec-dim-svg" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid meet">
        <defs>
          <marker id="as-${uid}" viewBox="0 0 10 10" refX="2" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 10 1 L 0 5 L 10 9 z" fill="#0F4C81"/>
          </marker>
          <marker id="ae-${uid}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#0F4C81"/>
          </marker>
        </defs>
        ${body}
      </svg>`;
  }

  function openSpecPhotoZoom(specId) {
    const sp = (state.kb.specs || []).find(x => x.id === specId);
    if (!sp) return;
    const title = state.lang === 'en' ? (sp.nameEn || sp.nameTh) : (state.lang === 'zh' ? (sp.nameZh || sp.nameTh) : sp.nameTh);
    const clr = state.lang === 'en' ? (sp.clearanceEn || sp.clearanceTh) : (state.lang === 'zh' ? (sp.clearanceZh || sp.clearanceTh) : sp.clearanceTh);
    $('qr-lightbox-body').innerHTML = `
      <h3 style="margin:0 0 8px;color:var(--primary);font-size:15px;">${PCT.esc(title)}</h3>
      <div class="spec-photo-stage" style="cursor:default;margin:0 0 10px;">
        <img src="${PCT.esc(sp.imageUrl)}" class="spec-photo-img" alt="${PCT.esc(sp.modelCode)}" />
        ${buildPhotoDimOverlaySvg(sp)}
      </div>
      <div class="spec-grid" style="text-align:left;">
        <div class="spec-kv"><strong>📏 ขนาดตัวเครื่อง (มม.)</strong>${PCT.esc(sp.mainDims)}</div>
        <div class="spec-kv"><strong>📦 ขนาดเสริม / ODU / VESA</strong>${PCT.esc(sp.subDims || '-')}</div>
      </div>
      <div style="text-align:left;background:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;padding:10px;font-size:12px;color:#78350F;margin-top:8px;">
        <strong>🔧 ข้อควรเช็กก่อนติดตั้ง:</strong><br/>${PCT.esc(clr || '-')}
      </div>
      <button class="btn btn-primary btn-block" style="margin-top:12px;" onclick="MobileApp.closeQrZoom()">${T('common.close')}</button>`;
    $('qr-lightbox').classList.remove('hidden');
  }

  function renderKb() {
    const q = ($('kb-search') ? $('kb-search').value.trim().toLowerCase() : '');
    const prod = state.kb.prod;
    const type = state.kb.type;

    if (type === 'specs') {
      const list = (state.kb.specs || []).filter(sp => {
        if (prod !== 'all' && sp.category !== prod) return false;
        if (!q) return true;
        return `${sp.modelCode} ${sp.nameTh} ${sp.nameEn} ${sp.nameZh} ${sp.mainDims} ${sp.subDims} ${sp.keywords || ''}`.toLowerCase().includes(q);
      });
      $('kb-stats').textContent = `📐 ${list.length} รุ่นสินค้า Xiaomi (พร้อมเส้นวัด ซม. บนภาพจริง • อ้างอิง mi.com/th)`;
      $('kb-results').innerHTML = list.map(sp => {
        const title = state.lang === 'en' ? (sp.nameEn || sp.nameTh) : (state.lang === 'zh' ? (sp.nameZh || sp.nameTh) : sp.nameTh);
        const clr = state.lang === 'en' ? (sp.clearanceEn || sp.clearanceTh) : (state.lang === 'zh' ? (sp.clearanceZh || sp.clearanceTh) : sp.clearanceTh);
        return `
          <div class="spec-card">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
              <div>
                <div style="font-weight:800;font-size:14px;color:var(--primary);">${PCT.esc(title)}</div>
                <div style="font-size:11.5px;color:var(--muted);">${PCT.esc(sp.modelCode)}</div>
              </div>
              <span class="badge badge-blue">${PCT.esc(sp.category.toUpperCase())}</span>
            </div>
            <div class="spec-photo-stage" onclick="MobileApp.openSpecPhotoZoom('${PCT.esc(sp.id)}')">
              <span class="spec-zoom-tag">🔍 แตะขยาย</span>
              <img src="${PCT.esc(sp.imageUrl)}" class="spec-photo-img" alt="${PCT.esc(sp.modelCode)}" loading="lazy" />
              ${buildPhotoDimOverlaySvg(sp)}
            </div>
            <div class="spec-grid">
              <div class="spec-kv"><strong>📏 ขนาดตัวเครื่อง (มม.)</strong>${PCT.esc(sp.mainDims)}</div>
              <div class="spec-kv"><strong>📦 ขนาดเสริม / ODU / แท่น / VESA</strong>${PCT.esc(sp.subDims || '-')}</div>
            </div>
            <div style="margin-top:8px;background:#FFFBEB;border:1px solid #FDE68A;border-radius:8px;padding:8px 10px;font-size:12px;line-height:1.5;color:#78350F;">
              <strong>🔧 ระยะเผื่อ & ข้อควรเช็กก่อนติดตั้ง:</strong><br/>${PCT.esc(clr || '-')}
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:11.5px;">
              <span style="color:var(--muted);">⚖️ ${PCT.esc(sp.weight || '-')}</span>
              <a href="${PCT.esc(sp.refUrl || 'https://www.mi.com/th/smart-home/')}" target="_blank" class="btn btn-outline btn-sm" style="text-decoration:none;">🔗 mi.com/th</a>
            </div>
          </div>`;
      }).join('') || '<p style="text-align:center;color:var(--muted);font-size:13px;">ไม่พบรุ่นสินค้าที่ค้นหา</p>';
      return;
    }

    if (type === 'error') {
      const list = (state.kb.errors || []).filter(e => {
        if (prod !== 'all' && e.product !== prod) return false;
        if (!q) return true;
        return `${e.code} ${e.meaning} ${e.rootCause} ${e.steps} ${e.keywords || ''}`.toLowerCase().includes(q);
      });
      $('kb-stats').textContent = `🧰 ${list.length} Error Codes`;
      $('kb-results').innerHTML = list.slice(0, 60).map(e => `
        <details class="line-card" style="cursor:pointer;">
          <summary style="font-weight:700;font-size:13.5px;">
            <span class="badge ${e.severity === 'warning' ? 'badge-red' : 'badge-blue'}">${PCT.esc(e.code)}</span>
            ${PCT.esc(e.meaning)}
          </summary>
          <div style="margin-top:8px;font-size:12.5px;line-height:1.6;white-space:pre-line;">
            ${e.rootCause ? `<strong>สาเหตุ:</strong> ${PCT.esc(e.rootCause)}\n` : ''}
            ${e.steps ? `<strong>วิธีแก้:</strong>\n${PCT.esc(e.steps)}` : ''}
          </div>
        </details>`).join('') || '<p style="text-align:center;color:var(--muted);">ไม่พบรหัส Error ที่ค้นหา</p>';
      return;
    }

    // Unified Guide & Q&A tab
    const list = (state.kb.articles || []).filter(a => {
      if (prod !== 'all' && a.product !== prod) return false;
      if (!q) return true;
      return `${a.title} ${a.content} ${a.type || ''}`.toLowerCase().includes(q);
    });
    $('kb-stats').textContent = `📋 ${list.length} คู่มือ & Q&A`;
    $('kb-results').innerHTML = list.slice(0, 80).map(a => `
      <details class="line-card" style="cursor:pointer;">
        <summary style="font-weight:700;font-size:13px;">
          <span class="badge ${a.type === 'Q&A' ? 'badge-purple' : 'badge-blue'}" style="margin-right:6px;">${PCT.esc(a.type || 'คู่มือ')}</span>
          ${PCT.esc(a.title)}
        </summary>
        <div style="margin-top:8px;font-size:12.5px;line-height:1.6;white-space:pre-line;">${PCT.esc(a.content)}</div>
      </details>`).join('') || '<p style="text-align:center;color:var(--muted);">ไม่พบคู่มือหรือคำถามที่ค้นหา</p>';
  }

  /* ============================================================
   * QR ZOOM & API CONFIG MODAL
   * ============================================================ */
  function openApiConfigModal() {
    const curr = PCT.getApiUrl();
    $('modal-content').innerHTML = `
      <div class="modal-header-bar">
        <h3>🔗 Google Apps Script URL</h3>
        <button type="button" class="modal-close-btn" onclick="MobileApp.closeModal()">✕ ปิด</button>
      </div>
      <div class="field"><label>Web App URL (/exec)</label><input id="cfg-api-url" type="url" value="${PCT.esc(curr)}" /></div>
      <div class="btn-row" style="margin-top:12px;">
        <button class="btn btn-primary btn-block" onclick="MobileApp.saveApiUrl()">💾 ${T('common.save')}</button>
      </div>`;
    $('modal-root').classList.remove('hidden');
  }

  function saveApiUrl() { PCT.setApiUrl($('cfg-api-url').value.trim()); PCT.setSession(null); location.reload(); }

  function openQrZoom(kind) {
    const comp = (state.boot && state.boot.company) || window.PCT_CONFIG.defaultCompany;
    let html = '';
    if (kind === 'payment' || kind === 'payment_svc') {
      const ks = PCT.getKShopDisplay(comp);
      html = `
        <div class="modal-header-bar">
          <h3 style="color:#065F46;">${T('s4.qr_title')}</h3>
          <button type="button" class="modal-close-btn" onclick="MobileApp.closeQrZoom()">✕ ปิด</button>
        </div>
        <img src="assets/qr-payment.jpg?v=4" class="qr-lightbox-img" alt="K SHOP QR" />
        <div style="font-weight:800;color:#065F46;margin-top:4px;">${PCT.esc(ks.channel)}</div>
        <div style="font-size:14px;font-weight:700;color:#0F172A;">${PCT.esc(T('s4.kshop_merchant'))}</div>
        <div style="font-size:12px;color:#475569;">${PCT.esc(T('s4.kshop_ref'))}</div>`;
    } else if (kind === 'line') {
      html = `
        <div class="modal-header-bar">
          <h3 style="color:#06C755;">LINE OA: @703mukgs</h3>
          <button type="button" class="modal-close-btn" onclick="MobileApp.closeQrZoom()">✕ ปิด</button>
        </div>
        <img src="assets/qr-line-oa.png?v=2" class="qr-lightbox-img" alt="LINE" />`;
    } else if (kind === 'survey') {
      const svg = $('online-survey-qr') ? $('online-survey-qr').innerHTML : '';
      html = `
        <div class="modal-header-bar">
          <h3 style="color:var(--primary);">${T('s5.title')}</h3>
          <button type="button" class="modal-close-btn" onclick="MobileApp.closeQrZoom()">✕ ปิด</button>
        </div>
        <div class="qr-lightbox-svg">${svg}</div>`;
    }
    $('qr-lightbox-body').innerHTML = html;
    $('qr-lightbox').classList.remove('hidden');
  }

  function closeQrZoom() { $('qr-lightbox').classList.add('hidden'); }
  function closeModal() { $('modal-root').classList.add('hidden'); }

  window.MobileApp = {
    goStep, proceedFromStep6, setWmFrontCheck, setJobOutcome, onCancelPhotosSelected, removeCancelPhoto, submitQuickCancelOrReschedule, setOldUnitCx, onOldUnitPhotoSelected,
    openLiveCamera, closeLiveCamera, captureLiveCameraFrame, onLiveCamFallbackFile, openLiveCameraForSlot, openLiveCameraForOldUnit, openLiveCameraForCancel, setJobDateToday, pickNotHomePreset, confirmCxNotAtHomeSurvey, reopenDeviceSurvey, previewSurveyImage, openSimpleImageZoom, downloadCurrentQuotation,
    openMiHomeWaiverModal, setMiHomeWaiverMode, toggleMiHomeReason, pickMiHomeNotHomePreset, syncMiHomeDetailInput, clearMiHomeWaiverSig, clearMiHomeWaiver, confirmMiHomeWaiverModal,
    startFreshDraft, preSaveCase, addItem, openCustomItemModal, confirmCustomItem, setDiscountPct,
    setMaterialUsageQty, bumpMaterialUsageQty, prefillStandardMaterialUsage, resetMaterialUsageZero, openAddExtraStockSkuModal, addExtraStockSku,
    updateQty(idx, val, inPlace) {
      if (state.selectedItems[idx]) state.selectedItems[idx].qty = Math.max(0.1, Number(val || 1));
      invalidateAutoServiceChargeImg();
      if (inPlace) {
        const tot = computeTotals();
        const line = tot.lines.find(x => x.idx === idx);
        const el = $('sel-line-tot-' + idx);
        if (el && line) {
          el.innerHTML = `${line.itemDiscountPct > 0 ? `<span style="text-decoration:line-through;color:var(--muted);font-size:11px;margin-right:4px;">฿${PCT.fmtMoney(line.grossTotal)}</span>` : ''}฿${PCT.fmtMoney(line.lineTotal)}`;
        }
        renderTechTotals();
        scheduleAutoSave();
      } else {
        renderSelectedItems(); renderTechTotals(); renderMaterialConfirmation(); scheduleAutoSave();
      }
    },
    setItemDiscount(idx, pct, inPlace) {
      if (state.selectedItems[idx]) state.selectedItems[idx].itemDiscountPct = Math.min(100, Math.max(0, Number(pct || 0)));
      invalidateAutoServiceChargeImg();
      if (inPlace) {
        const tot = computeTotals();
        const line = tot.lines.find(x => x.idx === idx);
        const el = $('sel-line-tot-' + idx);
        if (el && line) {
          el.innerHTML = `${line.itemDiscountPct > 0 ? `<span style="text-decoration:line-through;color:var(--muted);font-size:11px;margin-right:4px;">฿${PCT.fmtMoney(line.grossTotal)}</span>` : ''}฿${PCT.fmtMoney(line.lineTotal)}`;
        }
        renderTechTotals();
        scheduleAutoSave();
      } else {
        renderSelectedItems(); renderTechTotals(); scheduleAutoSave();
      }
    },
    removeItem(idx) { state.selectedItems.splice(idx, 1); invalidateAutoServiceChargeImg(); renderSelectedItems(); renderTechTotals(); renderMaterialConfirmation(); scheduleAutoSave(); },
    toggleRisk(id, checked) { state.riskWaiver[id] = checked; scheduleAutoSave(); },
    toggleCheck(id, checked) { state.checklist[id] = checked; scheduleAutoSave(); },
    pickSurvey(qid, val) { state.survey[qid] = val; renderSurvey(); scheduleAutoSave(); },
    showLineOaPostScreen,
    clearSig(k) { if (state.sigs[k]) state.sigs[k].clear(); },
    onPhotoSelected, onVideoSelected, retryCleaningVideoUpload, onRepairPhotosSelected, removeRepairPhoto, backupAllMediaToPhone, regenSystemImage, exportCustomerPng,
    submitTransfer, confirmReceipt,
    resumeDraft, removeLocalDraft, viewDraftTextDetail, viewSubmittedJobTextDetail, copyDetailText,
    openEditJobModal, openTechDateEditModal, submitTechDateEdit, syncEditMeta, renderEditItems, addEditItem, submitEditJob,
    previewEditCustomerSummary, previewSubmittedJobSummary,
    updateEditQty(idx, val, inPlace) {
      if (state.editDraft && state.editDraft.items[idx]) state.editDraft.items[idx].qty = Math.max(0.1, Number(val || 1));
      if (inPlace) {
        const tot = computeTotals(state.editDraft.items, state.editDraft.discountPct);
        state.editDraft.computedDiscountAmt = tot.discount;
        if ($('ed-totals-preview')) $('ed-totals-preview').innerHTML = `${T('s4.subtotal')} ฿${PCT.fmtMoney(tot.subtotal)} | VAT ${tot.vatRate}% ฿${PCT.fmtMoney(tot.vat)}<br/><strong style="font-size:15px;color:var(--primary);">${T('s4.grand_total')}: ฿${PCT.fmtMoney(tot.grandTotal)}</strong>`;
      } else {
        renderEditItems();
      }
    },
    setEditItemDiscount(idx, pct) { if (state.editDraft && state.editDraft.items[idx]) state.editDraft.items[idx].itemDiscountPct = Math.min(100, Math.max(0, Number(pct || 0))); renderEditItems(); },
    removeEditItem(idx) { if (state.editDraft) { state.editDraft.items.splice(idx, 1); renderEditItems(); } },
    saveApiUrl, openQrZoom, openSpecPhotoZoom, closeQrZoom, closeModal
  };

  document.addEventListener('DOMContentLoaded', init);
})();
