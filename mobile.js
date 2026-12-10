/**
 * PCT Technician Mobile Paperless PWA Controller (v4.1)
 * - Separated Technician-Only SO Checklist (Step 5)
 * - Full Risk Waiver Text for AC, Washer, Fridge, TV (Customer Full Name, NO ID card)
 * - Mandatory Signature Survey OR Online Private Survey QR + Post-Survey LINE OA + Copy Order No
 * - Controlled History Editing via Admin-only One-Time Random 6-Digit Case Code
 */
(function () {
  'use strict';

  const CHECKLIST_SECTIONS = [
    {
      title: '1. ตัวเครื่องภายใน / ตำแหน่งติดตั้ง (Indoor / Unit)',
      items: [
        { id: 'in_level', label: 'ติดตั้งตัวเครื่องได้ระดับเรียบร้อย แข็งแรง มั่นคง' },
        { id: 'in_gap', label: 'ระยะห่างด้านบน > 15 ซม. (หาก 8-15 ซม. ให้ลูกค้าเซ็น Risk Waiver)' },
        { id: 'in_ground', label: 'ระบบสายไฟมีสายดินถูกต้อง (หากมี 3 เส้นไม่มีสายดิน ให้ลูกค้าเซ็น Risk Waiver)' },
        { id: 'in_clean', label: 'ตัวเครื่องสะอาด ไม่มีรอยขีดข่วน ไม่เห็นสายไฟโผล่' },
        { id: 'in_pump', label: 'ติดตั้งปั๊มน้ำทิ้ง/ท่อน้ำเข้า-ออกเรียบร้อย ไม่มีรอยรั่ว (ถ้ามี)' }
      ]
    },
    {
      title: '2. คอยล์ร้อน / ระบบท่อและไฟฟ้า (Outdoor / Piping)',
      items: [
        { id: 'out_level', label: 'ติดตั้งคอยล์ร้อนได้ระดับ มั่นคง ไม่สั่นสะเทือนรุนแรง' },
        { id: 'out_leak', label: 'ท่อทองแดงไม่มีรอยรั่ว และวัดแรงดัน/แวคคั่มตามมาตรฐาน (-30, 15 นาที)' },
        { id: 'out_wrap', label: 'พันท่อและสายไฟเรียบร้อย ท่อน้ำทิ้งไม่รั่วและระบายราบรื่น' },
        { id: 'out_vent', label: 'ระบายอากาศได้ดี ไม่มีสิ่งกีดขวาง (หากไม่ผ่าน ให้ลูกค้าเซ็น Risk Waiver)' },
        { id: 'out_seal', label: 'อุดรูเจาะผนังด้วยซิลิโคน/ปูนเรียบร้อย' }
      ]
    },
    {
      title: '3. การทดสอบและความสะอาด',
      items: [
        { id: 'test_on', label: 'เปิดเครื่องทดสอบทำงานปกติ ไม่มีเสียง สั่นสะเทือน หรือกลิ่นผิดปกติ' },
        { id: 'test_app', label: 'เชื่อมต่อและแนะนำการใช้งานแอป Mi Home / รีโมท เรียบร้อย' },
        { id: 'test_clean', label: 'ทำความสะอาดพื้นที่ติดตั้ง เก็บเศษวัสดุและเครื่องมือครบถ้วน' }
      ]
    },
    {
      title: '4. เอกสารและการชำระเงิน',
      items: [
        { id: 'doc_charge', label: 'แจ้งรายละเอียดค่าบริการส่วนเกินให้ลูกค้าทราบชัดเจนและรับชำระแล้ว' },
        { id: 'doc_sign', label: 'ลูกค้าลงนามรับทราบในแอป, แบบสำรวจ และ Risk Waiver (ถ้ามี) เรียบร้อย' }
      ]
    }
  ];

  // Full Risk Waiver clauses for Air Conditioner, Washing Machine, Refrigerator, and TV
  const RISK_WAIVER_BY_PRODUCT = {
    air: {
      label: 'เครื่องปรับอากาศ (Air Conditioner)',
      sections: [
        {
          id: 'ac_elec_3wire',
          title: '1. ความเสี่ยงด้านการเชื่อมต่อระบบไฟฟ้า (สายไฟไม่เพียงพอ / ไม่มีสายดิน)',
          detail: 'สายไฟเดิมที่โครงการเตรียมไว้มีเพียง 3 เส้น จึงต้องนำสายดินมาใช้เป็นสายสัญญาณ ทำให้คอยล์ร้อนไม่มีการเชื่อมต่อสายดินที่เหมาะสม เพิ่มความเสี่ยงต่อไฟฟ้าลัดวงจร เครื่องทำงานผิดปกติ หรืออันตรายจากไฟฟ้าเมื่อสัมผัสเครื่องภายนอก'
        },
        {
          id: 'ac_pipe_old',
          title: '2. ความเสี่ยงด้านการเชื่อมต่อท่อทองแดงเดิมฝังผนัง',
          detail: 'ท่อทองแดงเดิมที่ฝังในผนังไม่สามารถเปลี่ยนใหม่ได้ทั้งหมด การเชื่อมต่อกับท่อเดิมอาจส่งผลให้เสียงการไหลของน้ำยาแอร์ดังขึ้น เสี่ยงต่อการรั่วไหลของน้ำยาแอร์เมื่อเวลาผ่านไป และทำให้ประสิทธิภาพการทำความเย็นลดลง'
        },
        {
          id: 'ac_gap_15',
          title: '3. ข้อกำหนดพื้นที่ในการติดตั้ง (ระยะห่างจากเพดานน้อยกว่า 15 ซม.)',
          detail: 'พื้นที่ติดตั้งตัวเครื่องภายในมีระยะห่างจากเพดานน้อยกว่า 15 ซม. ซึ่งอาจทำให้การหมุนเวียนอากาศไม่สมบูรณ์ ประสิทธิภาพการทำความเย็นลดลงอย่างมาก และอาจเกิดน้ำหยดหรือความเย็นไม่ทั่วถึง'
        },
        {
          id: 'ac_struct_vent',
          title: '4. ความเสี่ยงด้านโครงสร้างผนัง / การระบายอากาศคอยล์ร้อน / สิ่งแวดล้อม',
          detail: 'โครงสร้างผนังไม่แข็งแรงเพียงพอ, ตำแหน่งคอยล์ร้อนระบายอากาศไม่สะดวกหรือมีสิ่งปิดบัง, การขาดระบบระบายน้ำทิ้งที่เหมาะสม หรืออุปสรรคที่ซ่อนอยู่ภายในผนัง (สายไฟ/ท่อซ่อน) ซึ่งอาจทำให้เกิดเสียงดัง น้ำรั่วซึม หรือความเสียหายต่อโครงสร้างเดิม'
        }
      ]
    },
    washer: {
      label: 'เครื่องซักผ้า (Washing Machine)',
      sections: [
        {
          id: 'wm_elec_ground',
          title: '1. ความเสี่ยงด้านระบบไฟฟ้าและสายดิน',
          detail: 'จุดจ่ายไฟเดิมไม่มีสายดินหรือเต้ารับไม่ได้มาตรฐาน/อยู่ใกล้บริเวณเปียกชื้น ซึ่งอาจเพิ่มความเสี่ยงต่อไฟฟ้ารั่ว ไฟฟ้าลัดวงจร หรือเครื่องหยุดทำงานผิดปกติระหว่างซัก/อบผ้า'
        },
        {
          id: 'wm_water_pressure',
          title: '2. ความเสี่ยงด้านแรงดันน้ำ / ก๊อกน้ำ / ท่อน้ำเข้าเดิม',
          detail: 'ก๊อกน้ำหรือท่อประปาเดิมชำรุด สึกหรอ หรือแรงดันน้ำต่ำ/สูงเกินมาตรฐาน อาจทำให้เกิดการรั่วซึมบริเวณข้อต่อ หรือเครื่องเติมน้ำช้ากว่าปกติและแจ้งเตือน Error'
        },
        {
          id: 'wm_drain_height',
          title: '3. ความเสี่ยงด้านท่อน้ำทิ้งและระดับพื้นติดตั้ง',
          detail: 'พื้นพื้นที่ติดตั้งไม่เรียบเอียง พื้นไม้/พื้นลอยตัว หรือท่อระบายน้ำทิ้งอุดตัน/ระดับไม่เหมาะสม อาจทำให้เครื่องสั่นสะเทือนเสียงดังขณะปั่นหมาด หรือเกิดน้ำไหลย้อน/รั่วซึมลงพื้น'
        },
        {
          id: 'wm_space_vent',
          title: '4. ข้อจำกัดพื้นที่บิวท์อินและการระบายความร้อน',
          detail: 'ช่องวางเครื่องแคบเกินมาตรฐาน (สำหรับเครื่องซัก-อบ) ทำให้ระบายความร้อนไม่เพียงพอ เสี่ยงต่อความร้อนสะสมและทำให้การบำรุงรักษาในอนาคตทำได้ยาก'
        }
      ]
    },
    fridge: {
      label: 'ตู้เย็น (Refrigerator)',
      sections: [
        {
          id: 'fr_vent_space',
          title: '1. ข้อจำกัดระยะห่างระบายความร้อนรอบตัวตู้เย็น',
          detail: 'พื้นที่ติดตั้งชิดผนังหรืออยู่ในช่องบิวท์อินที่แคบกว่ามาตรฐาน (< 5-10 ซม.) ทำให้คอมเพรสเซอร์ระบายความร้อนได้ไม่เต็มที่ กินไฟสูงขึ้น ตัวเครื่องร้อนผิดปกติ และอายุการใช้งานลดลง'
        },
        {
          id: 'fr_elec_ground',
          title: '2. ความเสี่ยงด้านระบบไฟฟ้าและปลั๊กพ่วง',
          detail: 'จุดจ่ายไฟไม่มีสายดิน หรือลูกค้าใช้งานผ่านปลั๊กพ่วงร่วมกับเครื่องใช้ไฟฟ้าอื่น ซึ่งเสี่ยงต่อไฟตก คอมเพรสเซอร์เสียหาย หรือไฟฟ้าลัดวงจร'
        },
        {
          id: 'fr_floor_move',
          title: '3. ความเสี่ยงด้านพื้นผิว เส้นทางขนย้าย และระดับพื้น',
          detail: 'พื้นที่ไม่เรียบทำให้ประตูปิดไม่สนิท/เกิดหยดน้ำ หรือเส้นทางขนย้ายแคบ/บันไดวนที่ลูกค้ายืนยันให้ดำเนินการ ซึ่งอาจมีความเสี่ยงต่อรอยขีดข่วนกับผนังหรือพื้นผิวเดิมของสถานที่'
        }
      ]
    },
    tv: {
      label: 'ทีวี (TV)',
      sections: [
        {
          id: 'tv_wall_struct',
          title: '1. ความเสี่ยงด้านโครงสร้างผนังสำหรับการแขวนทีวี',
          detail: 'ผนังเป็นผนังเบา ยิปซั่ม อิฐมวลเบา ไม้บิวท์อิน หรือหินอ่อน/กระเบื้องที่อาจแตกร้าวขณะเจาะยึดพุก ซึ่งอาจไม่สามารถรับน้ำหนักขาแขวนและตัวเครื่องได้เต็มประสิทธิภาพ หรือเกิดรอยร้าวบนผิววัสดุเดิม'
        },
        {
          id: 'tv_hidden_pipe',
          title: '2. ความเสี่ยงจากสายไฟหรือท่อน้ำที่ซ่อนอยู่ภายในผนัง',
          detail: 'กรณีลูกค้าไม่มีแบบแปลนแนวสายไฟและท่อประปาภายในผนัง การเจาะผนังตามตำแหน่งที่ลูกค้าระบุอาจมีความเสี่ยงเจาะโดนสายไฟหรือท่อที่ซ่อนอยู่'
        },
        {
          id: 'tv_cust_bracket',
          title: '3. การใช้งานขาแขวนหรืออุปกรณ์เสริมที่ลูกค้าจัดหามาเอง',
          detail: 'กรณีลูกค้าใช้ขาแขวน น็อต หรือรางปลั๊กที่จัดหามาเองซึ่งไม่ได้มาตรฐานของทางบริษัท ผู้ให้บริการไม่รับผิดชอบต่อความเสียหายที่เกิดจากการชำรุดหรือการรับน้ำหนักของอุปกรณ์ดังกล่าว'
        }
      ]
    }
  };

  const SURVEY_QUESTIONS = {
    air: [
      { id: 'q1', text: 'เครื่องปรับอากาศได้รับการติดตั้งในตำแหน่งที่ตกลงไว้ถูกต้องหรือไม่?', opts: ['ใช่', 'ไม่ใช่'] },
      { id: 'q2', text: 'เจ้าหน้าที่ได้ทดสอบเครื่องปรับอากาศหลังการติดตั้งหรือไม่?', opts: ['ใช่', 'ไม่ใช่'] },
      { id: 'q3', text: 'ยืนยันว่าไม่มีเสียงผิดปกติ การสั่นสะเทือน หรือการรั่วไหลใดๆ?', opts: ['ใช่', 'ไม่ใช่'] },
      { id: 'q4', text: 'คุณเข้าใจรายละเอียดค่าใช้จ่ายอย่างชัดเจนและสมเหตุสมผลหรือไม่?', opts: ['ใช่', 'ไม่ใช่'] },
      { id: 'q5', text: 'พึงพอใจความเรียบร้อยของการติดตั้ง (ท่อ/สายไฟ/ตำแหน่ง)?', opts: ['ใช่', 'ไม่ใช่'] },
      { id: 'q6', text: 'ความสะอาดของผลิตภัณฑ์หลังติดตั้ง (ไม่มีรอยนิ้วมือ/สิ่งสกปรก)', opts: ['พอใจมาก', 'พอใจ', 'ไม่พอใจ'] },
      { id: 'q7', text: 'ความสะอาดของพื้นที่ทำงานหลังติดตั้งเสร็จสิ้น', opts: ['พอใจมาก', 'พอใจ', 'ไม่พอใจ'] },
      { id: 'q8', text: 'ประสิทธิภาพการทำความเย็นของเครื่องปรับอากาศ', opts: ['พอใจมาก', 'พอใจ', 'ไม่พอใจ'] },
      { id: 'q9', text: 'ความพึงพอใจต่อบริการติดตั้งโดยรวม', opts: ['พอใจมาก', 'พอใจ', 'ไม่พอใจ'] }
    ],
    washer: [
      { id: 'q1', text: 'เครื่องซักผ้าได้รับการติดตั้งในตำแหน่งที่ตกลงไว้ถูกต้องหรือไม่?', opts: ['ใช่', 'ไม่ใช่'] },
      { id: 'q2', text: 'เจ้าหน้าที่ได้ทดสอบเครื่องซักผ้าหลังการติดตั้งหรือไม่?', opts: ['ใช่', 'ไม่ใช่'] },
      { id: 'q3', text: 'ยืนยันว่าไม่มีเสียงผิดปกติ การสั่นสะเทือน หรือการรั่วไหลใดๆ?', opts: ['ใช่', 'ไม่ใช่'] },
      { id: 'q4', text: 'คุณเข้าใจรายละเอียดค่าใช้จ่ายอย่างชัดเจนและสมเหตุสมผลหรือไม่?', opts: ['ใช่', 'ไม่ใช่'] },
      { id: 'q5', text: 'พึงพอใจความเรียบร้อยของการติดตั้ง (ท่อ/สายไฟ/ตำแหน่ง)?', opts: ['ใช่', 'ไม่ใช่'] },
      { id: 'q6', text: 'ความสะอาดของผลิตภัณฑ์หลังติดตั้ง', opts: ['พอใจมาก', 'พอใจ', 'ไม่พอใจ'] },
      { id: 'q7', text: 'ความสะอาดของพื้นที่ทำงานหลังติดตั้งเสร็จสิ้น', opts: ['พอใจมาก', 'พอใจ', 'ไม่พอใจ'] },
      { id: 'q8', text: 'ประสิทธิภาพการซักของเครื่องซักผ้า', opts: ['พอใจมาก', 'พอใจ', 'ไม่พอใจ'] },
      { id: 'q9', text: 'ความพึงพอใจต่อบริการติดตั้งโดยรวม', opts: ['พอใจมาก', 'พอใจ', 'ไม่พอใจ'] }
    ],
    fridge: [
      { id: 'q1', text: 'ตู้เย็นได้รับการติดตั้งในตำแหน่งที่ตกลงไว้ถูกต้องหรือไม่?', opts: ['ใช่', 'ไม่ใช่'] },
      { id: 'q2', text: 'เจ้าหน้าที่ได้ตรวจสอบระดับและแนะนำการใช้งานเรียบร้อยหรือไม่?', opts: ['ใช่', 'ไม่ใช่'] },
      { id: 'q3', text: 'คุณเข้าใจรายละเอียดค่าใช้จ่ายอย่างชัดเจนและสมเหตุสมผลหรือไม่?', opts: ['ใช่', 'ไม่ใช่'] },
      { id: 'q4', text: 'ความสะอาดของผลิตภัณฑ์และพื้นที่ทำงานหลังติดตั้ง', opts: ['พอใจมาก', 'พอใจ', 'ไม่พอใจ'] },
      { id: 'q5', text: 'ความพึงพอใจต่อบริการติดตั้งโดยรวม', opts: ['พอใจมาก', 'พอใจ', 'ไม่พอใจ'] }
    ],
    tv: [
      { id: 'q1', text: 'ทีวีได้รับการติดตั้งในตำแหน่งและระดับที่ตกลงไว้ถูกต้องหรือไม่?', opts: ['ใช่', 'ไม่ใช่'] },
      { id: 'q2', text: 'เจ้าหน้าที่ได้ทดสอบเปิดภาพ/เสียงและเชื่อมต่อเบื้องต้นเรียบร้อยหรือไม่?', opts: ['ใช่', 'ไม่ใช่'] },
      { id: 'q3', text: 'คุณเข้าใจรายละเอียดค่าใช้จ่ายอย่างชัดเจนและสมเหตุสมผลหรือไม่?', opts: ['ใช่', 'ไม่ใช่'] },
      { id: 'q4', text: 'ความสะอาดของผลิตภัณฑ์และพื้นที่ทำงานหลังติดตั้ง', opts: ['พอใจมาก', 'พอใจ', 'ไม่พอใจ'] },
      { id: 'q5', text: 'ความพึงพอใจต่อบริการติดตั้งโดยรวม', opts: ['พอใจมาก', 'พอใจ', 'ไม่พอใจ'] }
    ]
  };

  const PHOTO_SLOTS = [
    { tag: 'IDU_16C', label: '1. รูปคอยล์เย็น (IDU) ภาพกว้างทั้งแอร์ 16องศา/สายไฟ/ท่อ', kind: 'image' },
    { tag: 'ODU_WIDE', label: '2. รูปคอยล์ร้อน (ODU) ภาพกว้างทั้งแอร์/สายไฟ/ท่อ', kind: 'image' },
    { tag: 'VACUUM_APP', label: '3. ภาพแวคคั่มสำเร็จผ่านแอป', kind: 'image' },
    { tag: 'REMOTE_SN', label: '4. SN บนรีโมทที่แสดงทั้ง IDU/ODU', kind: 'image' },
    { tag: 'RISK_WAIVER_IMG', label: '5. ภาพใบความเสี่ยง ที่ได้จากระบบ', kind: 'image', autoFrom: 'waiver' },
    { tag: 'CLEANING_VIDEO', label: '6. วีดีโอทำความสะอาด (ไม่เกิน 20 MB)', kind: 'video' },
    { tag: 'SERVICE_CHARGE_IMG', label: '7. ภาพใบ Service charge ที่ได้จากระบบ', kind: 'image', autoFrom: 'statement' },
    { tag: 'SLIP', label: '8. สลิปโอนเงิน', kind: 'image', isSlip: true }
  ];

  const state = {
    lang: localStorage.getItem('pct.v4.lang') || 'th',
    boot: null,
    vanStock: [],
    vanMap: {},
    transfers: [],
    myJobs: [],
    step: 1,
    pickerCat: 'air',
    surveyMode: 'device', // 'device' | 'online'
    surveyCompleted: false,
    selectedItems: [],
    checklist: {},
    riskWaiver: {},
    survey: {},
    photos: {},
    cleaningVideo: null, // { dataUrl, ext, sizeMB, name }
    editDraft: null,     // { jobId, soNumber, items: [{ itemId, qty, accessoryBasePrice }] }
    kb: { errors: [], articles: [], prod: 'all', type: 'error', sev: 'all', loadedLive: false },
    sigs: {}
  };

  const $ = id => document.getElementById(id);

  function itemName(item) {
    if (state.lang === 'en') return item.nameEn || item.nameTh;
    if (state.lang === 'zh') return item.nameZh || item.nameEn || item.nameTh;
    return item.nameTh;
  }

  function currentProductKey() {
    const c = $('j-category').value;
    if (c === 'washer' || c === 'fridge' || c === 'tv') return c;
    return 'air';
  }

  function updateModeBadge() {
    const pill = $('mode-pill');
    if (PCT.isLiveMode()) {
      pill.textContent = 'LIVE';
      pill.className = 'mode-pill live';
    } else {
      pill.textContent = 'ตั้งค่า API';
      pill.className = 'mode-pill demo';
    }
  }

  async function init() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
    updateModeBadge();
    $('lang-select').value = state.lang;
    $('lang-select').addEventListener('change', e => {
      state.lang = e.target.value;
      localStorage.setItem('pct.v4.lang', state.lang);
      renderCatalog();
      renderSelectedItems();
    });

    $('btn-login').addEventListener('click', doLogin);
    $('login-pin').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
    $('btn-config-api-login').addEventListener('click', openApiConfigModal);
    $('btn-config-api').addEventListener('click', openApiConfigModal);
    $('btn-logout').addEventListener('click', () => { PCT.setSession(null); location.reload(); });

    document.querySelectorAll('#bottom-nav .nav-btn').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    document.querySelectorAll('#job-stepper .step-pill').forEach(btn => {
      btn.addEventListener('click', () => goStep(Number(btn.dataset.step)));
    });

    $('j-need-tax').addEventListener('change', e => {
      $('j-tax-box').classList.toggle('hidden', !e.target.checked);
    });

    document.querySelectorAll('#picker-cat-tabs .cat-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#picker-cat-tabs .cat-tab').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.pickerCat = btn.dataset.cat;
        renderCatalog();
      });
    });
    $('catalog-search').addEventListener('input', renderCatalog);
    $('j-discount').addEventListener('input', renderTechTotals);
    $('j-category').addEventListener('change', () => {
      renderPackageRef();
      renderRiskWaiver();
      renderSurvey();
    });
    $('j-plate').addEventListener('change', async () => {
      await loadVanStock($('j-plate').value);
      renderCatalog();
    });

    // Risk Waiver toggle (pre-fill customer full name, NO ID card!)
    $('rw-enabled').addEventListener('change', e => {
      $('rw-body').classList.toggle('hidden', !e.target.checked);
      if (e.target.checked) {
        if (!$('rw-cust-name').value.trim()) $('rw-cust-name').value = $('j-cust-name').value.trim();
        renderRiskWaiver();
        if (state.sigs.waiver) setTimeout(() => state.sigs.waiver.resize(), 60);
      }
    });

    // Survey mode switcher (On-Device vs Online Private QR)
    document.querySelectorAll('#survey-mode-tabs .cat-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#survey-mode-tabs .cat-tab').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.surveyMode = btn.dataset.smode;
        $('survey-device-box').classList.toggle('hidden', state.surveyMode !== 'device');
        $('survey-online-box').classList.toggle('hidden', state.surveyMode !== 'online');
        if (state.surveyMode === 'online') renderOnlineSurveyQr();
        else if (state.sigs.survey) setTimeout(() => state.sigs.survey.resize(), 60);
      });
    });

    // Mandatory signature check on Device Survey -> LINE OA screen!
    $('btn-confirm-survey').addEventListener('click', () => {
      if (!state.sigs.survey || state.sigs.survey.isEmpty()) {
        return PCT.toast('กรุณาให้ลูกค้าลงลายมือชื่อในแบบสำรวจก่อน จึงจะไปหน้าต่อไปได้', 'error');
      }
      state.surveyCompleted = true;
      showLineOaPostScreen();
    });

    $('btn-online-survey-done').addEventListener('click', () => {
      state.surveyCompleted = true;
      showLineOaPostScreen();
    });

    $('btn-back-to-survey').addEventListener('click', () => {
      $('line-oa-post-card').classList.add('hidden');
      $('survey-main-card').classList.remove('hidden');
    });

    $('btn-copy-survey-link').addEventListener('click', () => {
      const url = buildOnlineSurveyUrl();
      navigator.clipboard && navigator.clipboard.writeText(url);
      PCT.toast('คัดลอกลิงก์แบบสำรวจออนไลน์แล้ว', 'success');
    });

    $('btn-copy-so-order').addEventListener('click', () => {
      const so = $('j-so').value.trim();
      const cname = $('j-cust-name').value.trim();
      const txt = cname ? `เลข Order: ${so} (${cname})` : `เลข Order: ${so}`;
      navigator.clipboard && navigator.clipboard.writeText(txt);
      PCT.toast('คัดลอก "' + txt + '" แล้ว! วางส่งใน LINE OA ได้เลย', 'success');
    });

    $('btn-tick-all-check').addEventListener('click', () => {
      CHECKLIST_SECTIONS.forEach(sec => sec.items.forEach(it => { state.checklist[it.id] = true; }));
      renderChecklist();
    });

    const copyBank = () => {
      const acc = (state.boot && state.boot.company.bankAccountNo) || '216-8-17329-9';
      navigator.clipboard && navigator.clipboard.writeText(acc);
      PCT.toast('คัดลอกเลขบัญชี ' + acc + ' แล้ว', 'success');
    };
    $('btn-copy-bank').addEventListener('click', copyBank);
    if ($('btn-copy-bank-svc')) $('btn-copy-bank-svc').addEventListener('click', copyBank);

    $('btn-export-png').addEventListener('click', exportCustomerPng);
    $('btn-submit-job').addEventListener('click', submitJob);

    $('btn-refresh-van').addEventListener('click', () => loadVanTab());
    $('van-search').addEventListener('input', renderVanStockList);
    $('btn-open-request-tf').addEventListener('click', () => openTransferModal('ISSUE'));
    $('btn-open-return-tf').addEventListener('click', () => openTransferModal('RETURN'));
    $('btn-refresh-jobs').addEventListener('click', loadMyJobs);

    // Knowledge Base & Error Code Search (Guest shortcut + Logged-in Tab 5 + Offline Cache)
    initKnowledgeBase();

    const sess = PCT.getSession();
    if (sess && sess.token) await enterApp();
  }

  function initKnowledgeBase() {
    // Load immediately from localStorage cache or offline seed
    try {
      const cached = JSON.parse(localStorage.getItem('pct.v1.kbCache') || 'null');
      if (cached && Array.isArray(cached.errors)) {
        state.kb.errors = cached.errors;
        state.kb.articles = cached.articles || [];
      } else if (window.PCT_KB_SEED) {
        state.kb.errors = window.PCT_KB_SEED.errors || [];
        state.kb.articles = window.PCT_KB_SEED.articles || [];
      }
    } catch (e) {}

    if ($('btn-open-kb-guest')) {
      $('btn-open-kb-guest').addEventListener('click', () => {
        $('login-view').classList.add('hidden');
        $('app-view').classList.remove('hidden');
        document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
        $('tab-kb').classList.remove('hidden');
        $('btn-kb-back-login').classList.remove('hidden');
        renderKb();
        syncKnowledgeFromSheet(false);
      });
    }
    if ($('btn-kb-back-login')) {
      $('btn-kb-back-login').addEventListener('click', () => {
        $('app-view').classList.add('hidden');
        $('login-view').classList.remove('hidden');
        $('btn-kb-back-login').classList.add('hidden');
      });
    }
    if ($('btn-kb-sync')) {
      $('btn-kb-sync').addEventListener('click', () => syncKnowledgeFromSheet(true));
    }
    if ($('kb-search')) $('kb-search').addEventListener('input', renderKb);

    document.querySelectorAll('#kb-prod-tabs .cat-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#kb-prod-tabs .cat-tab').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.kb.prod = btn.dataset.prod;
        renderKb();
      });
    });
    document.querySelectorAll('#kb-type-tabs .cat-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#kb-type-tabs .cat-tab').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.kb.type = btn.dataset.kbtype;
        $('kb-sev-row').classList.toggle('hidden', state.kb.type !== 'error');
        renderKb();
      });
    });
    document.querySelectorAll('#kb-sev-row .survey-opt').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#kb-sev-row .survey-opt').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        state.kb.sev = btn.dataset.sev;
        renderKb();
      });
    });
  }

  async function syncKnowledgeFromSheet(showToast) {
    if (!PCT.isLiveMode()) return;
    try {
      const res = await PCT.api('getKnowledgeBase', {});
      if (res && res.ok && Array.isArray(res.errors)) {
        state.kb.errors = res.errors;
        state.kb.articles = res.articles || [];
        state.kb.loadedLive = true;
        localStorage.setItem('pct.v1.kbCache', JSON.stringify({ errors: res.errors, articles: res.articles, updatedAt: res.updatedAt }));
        renderKb();
        if (showToast) PCT.toast(`อัปเดตคลังความรู้จาก Google Sheet แล้ว (${res.errors.length} Error / ${res.articles.length} หัวข้อ)`, 'success');
      }
    } catch (e) {
      if (showToast) PCT.toast('ใช้ข้อมูลแคชออฟไลน์ชั่วคราว (ไม่สามารถเชื่อมต่อชีทได้)', 'info');
    }
  }

  function renderKb() {
    const q = ($('kb-search') ? $('kb-search').value : '').trim().toLowerCase();
    const prod = state.kb.prod;
    const type = state.kb.type;
    const sev = state.kb.sev;
    const prodLabels = { ac: '❄️ แอร์', washer: '🧼 เครื่องซักผ้า', fridge: '🧊 ตู้เย็น', tv: '📺 ทีวี' };
    const sevBadges = {
      warning: '<span class="badge badge-amber">⚠️ ระวัง</span>',
      standard: '<span class="badge badge-blue">🔧 ตรวจสอบ</span>',
      info: '<span class="badge badge-gray">ℹ️ ข้อมูล</span>'
    };

    if (type === 'error') {
      const list = state.kb.errors.filter(r => {
        if (prod !== 'all' && r.product !== prod) return false;
        if (sev !== 'all' && r.severity !== sev) return false;
        if (!q) return true;
        return `${r.code} ${r.meaning} ${r.rootCause} ${r.steps} ${r.parts} ${r.keywords}`.toLowerCase().includes(q);
      });
      $('kb-stats').textContent = `พบ Error Code ${list.length} รายการ (จากทั้งหมด ${state.kb.errors.length} รายการ${state.kb.loadedLive ? ' • ซิงก์จากชีทล่าสุด' : ' • พร้อมใช้ออฟไลน์'})`;
      $('kb-results').innerHTML = list.slice(0, 80).map((r, i) => `
        <details class="line-card" ${q && list.length <= 5 ? 'open' : ''}>
          <summary style="cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div>
              <span class="badge badge-blue" style="font-size:13px;font-weight:800;margin-right:6px;">${PCT.esc(r.code)}</span>
              <strong style="font-size:13.5px;">${PCT.esc(r.meaning)}</strong>
              <div style="font-size:11px;color:var(--muted);margin-top:3px;">${prodLabels[r.product] || r.product}</div>
            </div>
            ${sevBadges[r.severity] || sevBadges.standard}
          </summary>
          <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border);font-size:12.5px;line-height:1.65;">
            ${r.rootCause ? `<div style="margin-bottom:6px;"><strong>สาเหตุที่เป็นไปได้:</strong> ${PCT.esc(r.rootCause)}</div>` : ''}
            ${r.safetyWarnings ? `<div style="background:#FEF2F2;border-left:3px solid var(--danger);padding:8px;border-radius:6px;margin-bottom:8px;color:#991B1B;"><strong>⚠️ ข้อควรระวัง:</strong><br/>${PCT.esc(r.safetyWarnings).replace(/\n/g, '<br/>')}</div>` : ''}
            ${r.steps ? `<div style="margin-bottom:8px;"><strong>ขั้นตอนตรวจสอบและแก้ไข:</strong><br/>${PCT.esc(r.steps).replace(/\n/g, '<br/>')}</div>` : ''}
            ${r.parts ? `<div style="background:#EFF6FF;padding:8px;border-radius:6px;margin-bottom:8px;"><strong>🔩 อะไหล่/วัสดุที่แนะนำ:</strong> ${PCT.esc(r.parts)}</div>` : ''}
            <button type="button" class="btn btn-outline btn-sm" onclick="MobileApp.copyKbText(${i}, 'error')">📋 คัดลอกแนวทางแก้ไข</button>
          </div>
        </details>`).join('') || '<p style="text-align:center;color:var(--muted);font-size:13px;padding:16px 0;">ไม่พบรหัส Error ที่ค้นหา</p>';
      state.kb.lastRendered = list.slice(0, 80);
    } else {
      const targetType = type === 'info' ? 'ข้อมูลทั่วไป' : 'Q&A';
      const list = state.kb.articles.filter(a => {
        if (a.type !== targetType) return false;
        if (prod !== 'all' && a.product !== prod) return false;
        if (!q) return true;
        return `${a.title} ${a.body}`.toLowerCase().includes(q);
      });
      $('kb-stats').textContent = `พบ ${targetType} ${list.length} รายการ`;
      $('kb-results').innerHTML = list.slice(0, 60).map((a, i) => `
        <details class="line-card" ${q && list.length <= 5 ? 'open' : ''}>
          <summary style="cursor:pointer;list-style:none;">
            <span class="badge badge-gray" style="margin-right:6px;">${prodLabels[a.product] || a.product}</span>
            <strong style="font-size:13px;">${PCT.esc(a.title)}</strong>
          </summary>
          <div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border);font-size:12.5px;line-height:1.65;white-space:pre-line;">
            ${PCT.esc(a.body)}
            <div style="margin-top:8px;">
              <button type="button" class="btn btn-outline btn-sm" onclick="MobileApp.copyKbText(${i}, 'article')">📋 คัดลอกข้อความ</button>
            </div>
          </div>
        </details>`).join('') || '<p style="text-align:center;color:var(--muted);font-size:13px;padding:16px 0;">ไม่พบข้อมูลที่ค้นหา</p>';
      state.kb.lastRendered = list.slice(0, 60);
    }
  }

  function copyKbText(idx, kind) {
    const it = state.kb.lastRendered && state.kb.lastRendered[idx];
    if (!it) return;
    const txt = kind === 'error'
      ? `[Error ${it.code}] ${it.meaning}\nสาเหตุ: ${it.rootCause}\nวิธีแก้:\n${it.steps}${it.parts ? '\nอะไหล่แนะนำ: ' + it.parts : ''}`
      : `${it.title}\n${it.body}`;
    navigator.clipboard && navigator.clipboard.writeText(txt);
    PCT.toast('คัดลอกข้อมูลเรียบร้อยแล้ว', 'success');
  }

  function buildOnlineSurveyUrl() {
    const base = location.href.replace(/[^/]*(\?.*)?$/, '') + 'survey.html';
    const so = encodeURIComponent($('j-so').value.trim() || 'SO');
    const cat = encodeURIComponent(currentProductKey());
    const api = PCT.getApiUrl() ? '&api=' + encodeURIComponent(PCT.getApiUrl()) : '';
    return `${base}?so=${so}&cat=${cat}${api}`;
  }

  function renderOnlineSurveyQr() {
    const url = buildOnlineSurveyUrl();
    $('online-survey-url-text').textContent = url;
    const box = $('online-survey-qr');
    if (typeof window.qrcode === 'function') {
      const qr = window.qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      box.innerHTML = qr.createSvgTag(5, 2);
    } else {
      box.innerHTML = `<a href="${PCT.esc(url)}" target="_blank">เปิดลิงก์แบบสำรวจออนไลน์</a>`;
    }
  }

  function showLineOaPostScreen() {
    $('line-oa-so-display').textContent = $('j-so').value.trim() || '-';
    $('survey-main-card').classList.add('hidden');
    $('line-oa-post-card').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function doLogin() {
    const userId = $('login-uid').value.trim();
    const pin = $('login-pin').value.trim();
    if (!userId || !pin) return PCT.toast('กรุณากรอกรหัสพนักงานและ PIN', 'error');
    $('btn-login').disabled = true;
    try {
      const res = await PCT.api('login', { userId, pin });
      if (!res.ok) return PCT.toast(res.error || 'เข้าสู่ระบบไม่สำเร็จ', 'error');
      PCT.setSession({ token: res.token, user: res.user });
      await enterApp();
    } catch (e) {
      PCT.toast('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ: ' + e.message, 'error');
    } finally {
      $('btn-login').disabled = false;
    }
  }

  async function enterApp() {
    const res = await PCT.api('bootstrap');
    if (!res.ok) { PCT.setSession(null); return PCT.toast(res.error || 'เซสชันหมดอายุ', 'error'); }
    state.boot = res;
    $('login-view').classList.add('hidden');
    $('app-view').classList.remove('hidden');
    $('bottom-nav').classList.remove('hidden');
    $('topbar-user').textContent = `${res.user.fullName} (${res.user.userId})`;

    const sel = $('j-plate');
    sel.innerHTML = res.vehicles.map(v => `<option value="${PCT.esc(v.Plate_No)}">${PCT.esc(v.Plate_No)} — ${PCT.esc(v.Site)}</option>`).join('');
    if (res.user.defaultPlate) sel.value = res.user.defaultPlate;
    $('j-date').value = PCT.todayStr();
    $('job-plate-badge').textContent = 'รถ ' + sel.value;

    $('cust-company-name').textContent = res.company.nameTh;
    if ($('cust-company-sub')) {
      $('cust-company-sub').textContent = `ทะเบียนนิติบุคคล ${res.company.taxId} • ${res.company.address}`;
    }
    const bankBlockHtml = `
      <div style="font-size:13px;font-weight:700;color:#334155;">${PCT.esc(res.company.bankName)}</div>
      <div style="font-size:18px;font-weight:900;color:var(--primary);letter-spacing:.5px;margin:2px 0;">เลขบัญชี: ${PCT.esc(res.company.bankAccountNo)}</div>
      <div style="font-size:12px;color:var(--muted);">ชื่อบัญชี: ${PCT.esc(res.company.bankAccountName)}</div>
    `;
    $('cust-bank-text').innerHTML = bankBlockHtml;
    $('svc-bank-info').innerHTML = bankBlockHtml;
    $('svc-user-info').innerHTML = `
      <strong>ผู้ใช้:</strong> ${PCT.esc(res.user.fullName)} (${PCT.esc(res.user.userId)})<br/>
      <strong>สิทธิ์:</strong> ${PCT.esc(res.user.role)} | <strong>รถประจำ:</strong> ${PCT.esc(res.user.defaultPlate || '-')}<br/>
      <strong>ฐานข้อมูล:</strong> 🟢 ระบบจริง (Google Sheets)
    `;

    state.sigs.cust = PCT.createSignaturePad($('sig-cust'));
    state.sigs.tech = PCT.createSignaturePad($('sig-tech'));
    state.sigs.waiver = PCT.createSignaturePad($('sig-waiver'));
    state.sigs.survey = PCT.createSignaturePad($('sig-survey'));

    await loadVanStock(sel.value);
    renderPackageRef();
    renderCatalog();
    renderSelectedItems();
    renderChecklist();
    renderRiskWaiver();
    renderSurvey();
    renderPhotoSlots();
  }

  async function loadVanStock(plate) {
    $('job-plate-badge').textContent = 'รถ ' + plate;
    $('van-title-plate').textContent = plate;
    const res = await PCT.api('getMyVanStock', { plate });
    if (res.ok) {
      state.vanStock = res.items || [];
      state.vanMap = {};
      state.vanStock.forEach(i => { state.vanMap[i.sku] = i; });
    }
  }

  function switchTab(tab) {
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
    document.querySelectorAll('#bottom-nav .nav-btn').forEach(b => b.classList.remove('active'));
    $('tab-' + tab).classList.remove('hidden');
    document.querySelector(`#bottom-nav .nav-btn[data-tab="${tab}"]`).classList.add('active');
    if (tab === 'stock') loadVanTab();
    if (tab === 'history') loadMyJobs();
    if (tab === 'kb') {
      $('btn-kb-back-login').classList.add('hidden');
      renderKb();
      if (!state.kb.loadedLive) syncKnowledgeFromSheet(false);
    }
  }

  function goStep(step) {
    if (step >= 3 && !$('j-so').value.trim()) {
      PCT.toast('กรุณากรอกเลข SO / Order Number ในขั้นตอนที่ 1 ก่อน', 'error');
      step = 1;
    }
    // Enforce mandatory signature on Step 4 before advancing to Step 5 or 6!
    if (step >= 5 && !state.surveyCompleted) {
      if (state.surveyMode === 'device' && (!state.sigs.survey || state.sigs.survey.isEmpty())) {
        PCT.toast('ต้องให้ลูกค้าเซ็นชื่อในแบบสำรวจ (หรือเลือกโหมดประเมินออนไลน์) ก่อนจึงจะไปหน้า Checklist ช่างได้', 'error');
        step = 4;
      }
    }
    state.step = step;
    document.querySelectorAll('.job-step').forEach(el => el.classList.add('hidden'));
    $('job-step-' + step).classList.remove('hidden');
    document.querySelectorAll('#job-stepper .step-pill').forEach(btn => {
      const s = Number(btn.dataset.step);
      btn.classList.toggle('active', s === step);
      btn.classList.toggle('done', s < step);
    });
    if (step === 3) {
      renderCustomerView();
      renderRiskWaiver();
      setTimeout(() => {
        state.sigs.cust.resize(); state.sigs.tech.resize();
        if ($('rw-enabled').checked) state.sigs.waiver.resize();
      }, 60);
    }
    if (step === 4) {
      if (state.surveyMode === 'online') renderOnlineSurveyQr();
      setTimeout(() => { state.sigs.survey.resize(); }, 60);
    }
    if (step === 6) {
      const calc = computeTotals();
      $('j-final-total-readonly').value = PCT.fmtMoney(calc.grandTotal) + ' บาท';
      $('submit-plate-label').textContent = $('j-plate').value;
      // Auto-generate system images for Service Charge & Risk Waiver into Step 6 slots!
      if (!state.photos.SERVICE_CHARGE_IMG) {
        state.photos.SERVICE_CHARGE_IMG = buildCustomerStatementDataUrl();
      }
      if ($('rw-enabled').checked && !state.photos.RISK_WAIVER_IMG) {
        state.photos.RISK_WAIVER_IMG = buildRiskWaiverDataUrl();
      }
      renderPhotoSlots();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderPackageRef() {
    const cat = $('j-category').value;
    const list = (state.boot.packages || []).filter(p => p.category === cat);
    $('package-ref-list').innerHTML = list.length
      ? list.map(p => `• <strong>${PCT.esc(p.label)}</strong>: ${PCT.esc(p.qty)} ${PCT.esc(p.unit)}`).join('<br/>')
      : 'ไม่มีรายการแพ็กเกจฟรีในหมวดนี้';
  }

  function renderCatalog() {
    const q = $('catalog-search').value.trim().toLowerCase();
    const items = (state.boot.catalog || []).filter(c => {
      if (c.category !== state.pickerCat) return false;
      if (!q) return true;
      return `${c.id} ${c.nameTh} ${c.nameEn} ${c.nameZh} ${c.stockSku}`.toLowerCase().includes(q);
    });
    $('catalog-list').innerHTML = items.map(c => {
      const v = c.trackStock ? state.vanMap[c.stockSku] : null;
      const stockChip = v
        ? `<span class="badge ${v.onVan <= 0 ? 'badge-red' : 'badge-green'}">บนรถ: ${v.onVan} ${PCT.esc(v.unit)}</span>`
        : `<span class="badge badge-gray">บริการ/ไม่ตัดสต็อก</span>`;
      const priceLabel = c.pricingMode === 'accessory50' ? '50% ของอุปกรณ์' : `฿${PCT.fmtMoney(c.price)} / ${c.unit}`;
      return `
        <div class="catalog-row" onclick="MobileApp.addItem('${PCT.esc(c.id)}')">
          <div>
            <div class="catalog-name">${PCT.esc(itemName(c))}</div>
            <div class="catalog-meta">${stockChip} <span style="margin-left:4px;">${PCT.esc(c.id)}</span></div>
          </div>
          <div class="catalog-price">${priceLabel} ➕</div>
        </div>`;
    }).join('') || '<div style="padding:14px;text-align:center;color:var(--muted);">ไม่พบรายการ</div>';
  }

  function addItem(itemId) {
    const cat = state.boot.catalog.find(c => c.id === itemId);
    if (!cat) return;
    if (cat.pricingMode === 'accessory50') {
      const base = prompt(`ระบุราคาฐานอุปกรณ์ที่ลูกค้าซื้อมาเอง (บาท) สำหรับ "${cat.nameTh}" (ระบบจะคิดค่าแรง 50% อัตโนมัติ):`, '1000');
      if (!base || Number(base) <= 0) return;
      state.selectedItems.push({ itemId, qty: 1, accessoryBasePrice: Number(base) });
    } else {
      const existing = state.selectedItems.find(x => x.itemId === itemId);
      if (existing) existing.qty = PCT.round2(existing.qty + 1);
      else state.selectedItems.push({ itemId, qty: 1, accessoryBasePrice: 0 });
    }
    renderSelectedItems();
    PCT.toast('เพิ่ม ' + cat.nameTh, 'success');
  }

  function openCustomItemModal(targetMode) {
    $('modal-content').innerHTML = `
      <h3 style="margin:0 0 6px;">✏️ เพิ่มรายการอื่นๆ (พิมพ์เอง)</h3>
      <p style="font-size:12px;color:var(--muted);margin:0 0 12px;">
        สำหรับสินค้าหรือค่าบริการที่ไม่มีในตารางราคากลาง (ราคาที่กรอกเป็นราคายังไม่รวม VAT 7%)
      </p>
      <div class="field">
        <label>ชื่อรายการสินค้า / บริการ *</label>
        <input id="ci-name" type="text" placeholder="เช่น สายไฟพิเศษ / ค่าเจาะผนังปูนหนา / อะไหล่เสริม..." />
      </div>
      <div class="form-grid">
        <div class="field">
          <label>ราคาต่อหน่วย (บาท, ก่อน VAT) *</label>
          <input id="ci-price" type="number" min="0" step="1" placeholder="เช่น 350" />
        </div>
        <div class="field">
          <label>จำนวน *</label>
          <input id="ci-qty" type="number" min="0.1" step="0.5" value="1" />
        </div>
      </div>
      <div class="field">
        <label>หน่วย</label>
        <input id="ci-unit" type="text" value="ชิ้น" placeholder="ชิ้น / เมตร / ชุด / งาน" />
      </div>
      <div class="btn-row" style="justify-content:flex-end;margin-top:12px;">
        <button type="button" class="btn btn-ghost" onclick="MobileApp.closeModal()">ยกเลิก</button>
        <button type="button" class="btn btn-primary" onclick="MobileApp.confirmCustomItem('${targetMode}')">➕ เพิ่มรายการนี้</button>
      </div>`;
    $('modal-root').classList.remove('hidden');
  }

  function confirmCustomItem(targetMode) {
    const name = $('ci-name').value.trim();
    const price = Number($('ci-price').value || 0);
    const qty = Number($('ci-qty').value || 0);
    const unit = $('ci-unit').value.trim() || 'ชิ้น';
    if (!name) return PCT.toast('กรุณากรอกชื่อรายการ', 'error');
    if (price < 0 || qty <= 0) return PCT.toast('กรุณากรอกราคาและจำนวนให้ถูกต้อง', 'error');

    const obj = { itemId: 'CUSTOM', isCustom: true, customName: name, customUnit: unit, customUnitPrice: PCT.round2(price), qty: PCT.round2(qty), accessoryBasePrice: 0 };
    if (targetMode === 'edit' && state.editDraft) {
      state.editDraft.items.push(obj);
      closeModal();
      openEditJobModalFromDraft();
    } else {
      state.selectedItems.push(obj);
      closeModal();
      renderSelectedItems();
    }
    PCT.toast('เพิ่มรายการ ' + name + ' แล้ว', 'success');
  }

  function computeTotals() {
    const vatRate = Number((state.boot && state.boot.company.vatRate) || 7);
    let subtotal = 0;
    const lines = state.selectedItems.map(sel => {
      if (sel.isCustom || sel.itemId === 'CUSTOM') {
        const unitPrice = PCT.round2(Number(sel.customUnitPrice || 0));
        const lineTotal = PCT.round2(unitPrice * Number(sel.qty || 0));
        subtotal = PCT.round2(subtotal + lineTotal);
        return {
          sel,
          c: { id: 'CUSTOM', nameTh: sel.customName, nameEn: sel.customName, nameZh: sel.customName, unit: sel.customUnit || 'ชิ้น', trackStock: false, stockSku: '' },
          unitPrice, lineTotal, isCustom: true
        };
      }
      const c = state.boot.catalog.find(x => x.id === sel.itemId);
      if (!c) return null;
      const unitPrice = c.pricingMode === 'accessory50' ? PCT.round2(sel.accessoryBasePrice * 0.5) : Number(c.price || 0);
      const lineTotal = PCT.round2(unitPrice * Number(sel.qty || 0));
      subtotal = PCT.round2(subtotal + lineTotal);
      return { sel, c, unitPrice, lineTotal, isCustom: false };
    }).filter(Boolean);

    const discountPct = Math.min(100, Math.max(0, Number($('j-discount').value || 0)));
    const discount = PCT.round2(subtotal * (discountPct / 100));
    const beforeVat = PCT.round2(subtotal - discount);
    const vatAmount = PCT.round2(beforeVat * (vatRate / 100));
    const grandTotal = PCT.round2(beforeVat + vatAmount);
    return { lines, subtotal, discountPct, discount, beforeVat, vatRate, vatAmount, grandTotal };
  }

  function renderSelectedItems() {
    const calc = computeTotals();
    $('selected-count').textContent = `${calc.lines.length} รายการ`;
    if (!calc.lines.length) {
      $('selected-items-box').innerHTML = '<p style="color:var(--muted);font-size:13px;text-align:center;margin:12px 0;">ยังไม่ได้เลือกอุปกรณ์ (แตะรายการด้านบนเพื่อเพิ่ม)</p>';
    } else {
      $('selected-items-box').innerHTML = calc.lines.map((l, idx) => {
        const v = l.c.trackStock ? state.vanMap[l.c.stockSku] : null;
        const warn = (v && l.sel.qty > v.onVan)
          ? `<div style="color:var(--danger);font-size:11px;margin-top:4px;">⚠️ จำนวนเกินสต็อกบนรถ (บนรถเหลือ ${v.onVan} ${v.unit})</div>` : '';
        return `
          <div class="line-card">
            <div class="line-head">
              <div>
                <div style="font-weight:700;font-size:13px;">${PCT.esc(itemName(l.c))}</div>
                ${l.isCustom
                  ? `<span class="badge badge-amber">✏️ พิมพ์เอง • ฿${PCT.fmtMoney(l.unitPrice)} / ${PCT.esc(l.c.unit)}</span>`
                  : `<span class="locked-price-chip">🔒 ฿${PCT.fmtMoney(l.unitPrice)} / ${PCT.esc(l.c.unit)}</span>`}
              </div>
              <button class="btn btn-ghost btn-sm" style="color:var(--danger);" onclick="MobileApp.removeItem(${idx})">✕</button>
            </div>
            <div class="line-controls">
              <label style="font-size:12px;">จำนวน:</label>
              <input type="number" min="0.1" step="0.5" value="${l.sel.qty}" onchange="MobileApp.updateQty(${idx}, this.value)" />
              <span style="font-size:12px;color:var(--muted);">${PCT.esc(l.c.unit)}</span>
              <span style="margin-left:auto;font-weight:700;color:var(--primary);">฿${PCT.fmtMoney(l.lineTotal)}</span>
            </div>
            ${warn}
          </div>`;
      }).join('');
    }
    renderTechTotals();
  }

  function renderTechTotals() {
    const calc = computeTotals();
    $('tech-totals-preview').innerHTML = `
      <div class="totals-row"><span>รวมค่าอุปกรณ์/บริการ</span><span>฿${PCT.fmtMoney(calc.subtotal)}</span></div>
      ${calc.discount > 0 ? `<div class="totals-row" style="color:var(--danger);"><span>ส่วนลด (${calc.discountPct}%)</span><span>-฿${PCT.fmtMoney(calc.discount)}</span></div>` : ''}
      <div class="totals-row"><span>ยอดก่อนภาษีมูลค่าเพิ่ม</span><span>฿${PCT.fmtMoney(calc.beforeVat)}</span></div>
      <div class="totals-row"><span>ภาษีมูลค่าเพิ่ม VAT ${calc.vatRate}%</span><span>฿${PCT.fmtMoney(calc.vatAmount)}</span></div>
      <div class="totals-row grand"><span>ยอดสุทธิที่ลูกค้าต้องชำระ</span><span>฿${PCT.fmtMoney(calc.grandTotal)}</span></div>
    `;
  }

  function renderCustomerView() {
    const calc = computeTotals();
    $('cust-meta-info').innerHTML = `
      <strong>เลขที่งาน (SO):</strong> ${PCT.esc($('j-so').value)} &nbsp;|&nbsp; <strong>วันที่:</strong> ${PCT.esc($('j-date').value)}<br/>
      <strong>ลูกค้า:</strong> ${PCT.esc($('j-cust-name').value || '-')} ${$('j-cust-phone').value ? '(' + PCT.esc($('j-cust-phone').value) + ')' : ''}<br/>
      <strong>ช่างผู้ดูแล:</strong> ${PCT.esc(state.boot.user.fullName)} (รถ ${PCT.esc($('j-plate').value)})
    `;
    $('cust-items-tbody').innerHTML = calc.lines.length
      ? calc.lines.map(l => `
          <tr>
            <td>${PCT.esc(itemName(l.c))}</td>
            <td class="num">${l.sel.qty} ${PCT.esc(l.c.unit)}</td>
            <td class="num">${PCT.fmtMoney(l.unitPrice)}</td>
            <td class="num">${PCT.fmtMoney(l.lineTotal)}</td>
          </tr>`).join('')
      : '<tr><td colspan="4" style="text-align:center;color:var(--muted);">ไม่มีค่าอุปกรณ์ส่วนเกิน (ติดตั้งตามแพ็กเกจมาตรฐาน)</td></tr>';

    $('cust-totals-box').innerHTML = `
      <div class="totals-row"><span>รวมเป็นเงิน</span><span>฿${PCT.fmtMoney(calc.subtotal)}</span></div>
      ${calc.discount > 0 ? `<div class="totals-row"><span>ส่วนลด</span><span>-฿${PCT.fmtMoney(calc.discount)}</span></div>` : ''}
      <div class="totals-row"><span>มูลค่าหลังหักส่วนลด</span><span>฿${PCT.fmtMoney(calc.beforeVat)}</span></div>
      <div class="totals-row"><span>ภาษีมูลค่าเพิ่ม VAT ${calc.vatRate}%</span><span>฿${PCT.fmtMoney(calc.vatAmount)}</span></div>
      <div class="totals-row grand"><span>รวมชำระทั้งสิ้น</span><span>฿${PCT.fmtMoney(calc.grandTotal)}</span></div>
      <div style="text-align:right;font-size:12px;color:var(--muted);margin-top:4px;">(${PCT.thaiBahtText(calc.grandTotal)})</div>
    `;
  }

  function renderRiskWaiver() {
    const pKey = currentProductKey();
    const cfg = RISK_WAIVER_BY_PRODUCT[pKey] || RISK_WAIVER_BY_PRODUCT.air;
    $('rw-product-label').textContent = cfg.label;
    $('rw-items').innerHTML = cfg.sections.map(sec => `
      <label class="check-item" style="align-items:flex-start;">
        <input type="checkbox" ${state.riskWaiver[sec.id] ? 'checked' : ''} onchange="MobileApp.toggleRisk('${sec.id}', this.checked)" />
        <div>
          <div style="font-weight:700;color:#0F172A;">${PCT.esc(sec.title)}</div>
          <div style="font-size:12px;color:#475569;margin-top:2px;line-height:1.5;">${PCT.esc(sec.detail)}</div>
        </div>
      </label>`).join('');
  }

  function renderChecklist() {
    $('checklist-container').innerHTML = CHECKLIST_SECTIONS.map(sec => `
      <div style="margin-bottom:10px;">
        <div style="font-weight:700;font-size:13px;color:var(--primary);margin-bottom:4px;">${PCT.esc(sec.title)}</div>
        ${sec.items.map(it => `
          <label class="check-item">
            <input type="checkbox" ${state.checklist[it.id] ? 'checked' : ''} onchange="MobileApp.toggleCheck('${it.id}', this.checked)" />
            <span>${PCT.esc(it.label)}</span>
          </label>`).join('')}
      </div>`).join('');
  }

  function renderSurvey() {
    const pKey = currentProductKey();
    const labels = { air: 'เครื่องปรับอากาศ', washer: 'เครื่องซักผ้า', fridge: 'ตู้เย็น', tv: 'ทีวี' };
    $('survey-cat-badge').textContent = labels[pKey] || 'เครื่องปรับอากาศ';
    const qs = SURVEY_QUESTIONS[pKey] || SURVEY_QUESTIONS.air;
    $('survey-container').innerHTML = qs.map((q, idx) => `
      <div class="survey-q">
        <div style="font-size:13px;font-weight:600;">${idx + 1}. ${PCT.esc(q.text)}</div>
        <div class="survey-opts">
          ${q.opts.map(opt => `
            <button type="button" class="survey-opt ${state.survey[q.id] === opt ? 'selected' : ''}"
              onclick="MobileApp.pickSurvey('${q.id}', '${opt}')">${opt}</button>`).join('')}
        </div>
      </div>`).join('');
  }

  function renderPhotoSlots() {
    $('photo-slots-grid').innerHTML = PHOTO_SLOTS.map(slot => {
      if (slot.kind === 'video') {
        const vid = state.cleaningVideo;
        return `
          <div class="photo-slot ${vid ? 'has-img' : ''}">
            <div style="font-size:12px;font-weight:700;">🎬 ${slot.label}</div>
            ${vid ? `
              <video src="${vid.dataUrl}" controls playsinline class="photo-thumb" style="background:#000;"></video>
              <div style="font-size:11px;color:var(--success);font-weight:600;">ขนาดไฟล์: ${vid.sizeMB} MB (${PCT.esc(vid.name)})</div>
            ` : '<div style="font-size:11px;color:var(--muted);">รองรับ MP4/MOV ขนาดไม่เกิน 20 MB (แอดมินลบรายวันหลังส่ง Lark ได้)</div>'}
            <label class="btn ${vid ? 'btn-ghost' : 'btn-outline'} btn-sm" style="cursor:pointer;">
              ${vid ? '🔄 เปลี่ยนวิดีโอ' : '🎥 อัด/เลือกวีดีโอทำความสะอาด'}
              <input type="file" accept="video/*" capture="environment" style="display:none;" onchange="MobileApp.onVideoSelected(this)" />
            </label>
          </div>`;
      }
      const img = state.photos[slot.tag];
      const autoBtn = slot.autoFrom === 'statement'
        ? `<button type="button" class="btn btn-ghost btn-sm" onclick="MobileApp.regenSystemImage('statement')">🔄 สร้างจากใบสรุปยอดใหม่</button>`
        : (slot.autoFrom === 'waiver'
          ? `<button type="button" class="btn btn-ghost btn-sm" onclick="MobileApp.regenSystemImage('waiver')">🔄 สร้างจากใบความเสี่ยงใหม่</button>` : '');
      return `
        <div class="photo-slot ${img ? 'has-img' : ''}">
          <div style="font-size:12px;font-weight:700;">${slot.label}</div>
          ${img ? `<img src="${img}" class="photo-thumb" alt="${slot.tag}" />` : ''}
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <label class="btn ${img ? 'btn-ghost' : 'btn-outline'} btn-sm" style="cursor:pointer;flex:1;">
              ${img ? '📷 เปลี่ยนรูป' : '📷 ถ่ายรูป / เลือกรูป'}
              <input type="file" accept="image/*" capture="environment" style="display:none;" onchange="MobileApp.onPhotoSelected('${slot.tag}', this)" />
            </label>
            ${autoBtn}
          </div>
        </div>`;
    }).join('');
  }

  function onVideoSelected(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    const sizeMB = PCT.round2(file.size / (1024 * 1024));
    if (sizeMB > 20) {
      input.value = '';
      return PCT.toast(`ไฟล์วิดีโอใหญ่เกินกำหนด (${sizeMB} MB) — กรุณาอัดไม่เกิน 20 MB (~15-30 วินาที)`, 'error');
    }
    const reader = new FileReader();
    reader.onload = e => {
      const ext = (file.name.split('.').pop() || 'mp4').toLowerCase();
      state.cleaningVideo = { dataUrl: e.target.result, ext, sizeMB, name: file.name };
      renderPhotoSlots();
      PCT.toast(`แนบวีดีโอทำความสะอาดเรียบร้อย (${sizeMB} MB)`, 'success');
    };
    reader.onerror = () => PCT.toast('ไม่สามารถอ่านไฟล์วิดีโอได้', 'error');
    reader.readAsDataURL(file);
  }

  function regenSystemImage(which) {
    if (which === 'statement') {
      state.photos.SERVICE_CHARGE_IMG = buildCustomerStatementDataUrl();
      PCT.toast('อัปเดตภาพใบ Service charge จากระบบแล้ว', 'success');
    } else if (which === 'waiver') {
      state.photos.RISK_WAIVER_IMG = buildRiskWaiverDataUrl();
      PCT.toast('อัปเดตภาพใบความเสี่ยงจากระบบแล้ว', 'success');
    }
    renderPhotoSlots();
  }

  function buildRiskWaiverDataUrl() {
    const pKey = currentProductKey();
    const cfg = RISK_WAIVER_BY_PRODUCT[pKey] || RISK_WAIVER_BY_PRODUCT.air;
    const checked = cfg.sections.filter(s => state.riskWaiver[s.id]);
    const c = document.createElement('canvas');
    c.width = 900; c.height = Math.max(540, 320 + checked.length * 64);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#B91C1C'; ctx.fillRect(0, 0, c.width, 86);
    ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 24px sans-serif';
    ctx.fillText('หนังสือสละสิทธิ์ความรับผิดชอบในการติดตั้ง (Risk Waiver)', 32, 40);
    ctx.font = '16px sans-serif';
    ctx.fillText(`ประเภทสินค้า: ${cfg.label}   |   SO: ${$('j-so').value}   |   วันที่: ${PCT.formatDateDMY($('j-date').value)}`, 32, 68);

    ctx.fillStyle = '#0F172A'; ctx.font = '17px sans-serif';
    let y = 124;
    ctx.fillText(`ผู้รับบริการ (ลูกค้า): ${$('rw-cust-name').value || $('j-cust-name').value || '-'}`, 32, y); y += 34;
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText('ความเสี่ยงที่ลูกค้าได้รับทราบและยอมรับ:', 32, y); y += 28;
    ctx.font = '15px sans-serif';
    if (!checked.length) {
      ctx.fillText('- ไม่ได้ติ๊กรายการความเสี่ยงเพิ่มเติม', 42, y); y += 30;
    } else {
      checked.forEach(sec => {
        ctx.fillText('☑ ' + sec.title, 40, y); y += 26;
        ctx.fillStyle = '#475569';
        ctx.fillText(sec.detail.slice(0, 88), 58, y); y += 32;
        ctx.fillStyle = '#0F172A';
      });
    }
    y += 16;
    ctx.fillText('ลายมือชื่อลูกค้ายอมรับความเสี่ยง:', 32, y);
    if (state.sigs.waiver && !state.sigs.waiver.isEmpty()) {
      ctx.drawImage($('sig-waiver'), 32, y + 10, 280, 95);
    }
    return c.toDataURL('image/png');
  }

  async function onPhotoSelected(tag, input) {
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      const dataUrl = await PCT.compressImageFile(file, 1000, 0.72);
      state.photos[tag] = dataUrl;
      renderPhotoSlots();
      PCT.toast('บีบอัดและแนบรูปเรียบร้อย', 'success');
    } catch (e) {
      PCT.toast('ไม่สามารถอ่านรูปได้', 'error');
    }
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function buildCustomerStatementDataUrl() {
    const calc = computeTotals();
    const comp = state.boot.company;
    const rowH = 42;
    const tableH = 46 + Math.max(1, calc.lines.length) * rowH;
    const totalH = Math.max(1060, 740 + tableH);

    const c = document.createElement('canvas');
    c.width = 960; c.height = totalH;
    const ctx = c.getContext('2d');

    // Outer light background & crisp white receipt card
    ctx.fillStyle = '#F1F5F9'; ctx.fillRect(0, 0, c.width, c.height);
    roundRectPath(ctx, 20, 20, c.width - 40, c.height - 40, 22);
    ctx.fillStyle = '#FFFFFF'; ctx.fill();
    ctx.strokeStyle = '#CBD5E1'; ctx.lineWidth = 2; ctx.stroke();

    // Corporate Blue Gradient Header
    const grad = ctx.createLinearGradient(20, 20, c.width - 20, 175);
    grad.addColorStop(0, '#0D2B4E');
    grad.addColorStop(1, '#0F4C81');
    ctx.save();
    roundRectPath(ctx, 20, 20, c.width - 40, 152, 22);
    ctx.clip();
    ctx.fillStyle = grad; ctx.fillRect(20, 20, c.width - 40, 152);
    ctx.fillStyle = '#00A8E8'; ctx.fillRect(20, 165, c.width - 40, 7);
    ctx.restore();

    // PCT + Wrench Logo in Header
    const logoEl = $('img-pct-logo');
    let hx = 52;
    if (logoEl && logoEl.complete && logoEl.naturalWidth > 0) {
      ctx.save();
      roundRectPath(ctx, 48, 44, 96, 96, 20);
      ctx.clip();
      ctx.drawImage(logoEl, 48, 44, 96, 96);
      ctx.restore();
      hx = 164;
    }

    ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 26px "Segoe UI", "Sarabun", sans-serif';
    ctx.fillText(comp.nameTh, hx, 74);
    ctx.fillStyle = '#BAE6FD'; ctx.font = '15px "Segoe UI", "Sarabun", sans-serif';
    ctx.fillText(`ทะเบียนนิติบุคคลเลขที่ ${comp.taxId} (${comp.branch})`, hx, 102);
    ctx.fillStyle = '#E2E8F0'; ctx.font = '14px "Segoe UI", "Sarabun", sans-serif';
    ctx.fillText(comp.address.slice(0, 88), hx, 126);
    ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 16px "Segoe UI", "Sarabun", sans-serif';
    ctx.fillText('ใบสรุปค่าอุปกรณ์ส่วนเกินและค่าบริการ (Service Charge Receipt Summary)', hx, 152);

    // Info Card (SO / Date / Customer / Tech)
    let y = 194;
    roundRectPath(ctx, 44, y, c.width - 88, 96, 12);
    ctx.fillStyle = '#F8FAFC'; ctx.fill();
    ctx.strokeStyle = '#E2E8F0'; ctx.lineWidth = 1.5; ctx.stroke();

    ctx.fillStyle = '#0F172A'; ctx.font = 'bold 16px "Segoe UI", "Sarabun", sans-serif';
    ctx.fillText(`เลขที่งาน (SO): ${$('j-so').value || '-'}`, 64, y + 32);
    ctx.fillText(`วันที่บริการ: ${PCT.formatDateDMY($('j-date').value)}`, 520, y + 32);
    ctx.font = '15px "Segoe UI", "Sarabun", sans-serif';
    ctx.fillStyle = '#334155';
    ctx.fillText(`ลูกค้า: ${$('j-cust-name').value || '-'}  ${$('j-cust-phone').value ? '(' + $('j-cust-phone').value + ')' : ''}`, 64, y + 66);
    ctx.fillText(`ช่างผู้ดูแล: ${state.boot.user.fullName} • รถ ${$('j-plate').value}`, 520, y + 66);

    // Itemized Table
    y += 116;
    roundRectPath(ctx, 44, y, c.width - 88, 44, 10);
    ctx.fillStyle = '#EFF6FF'; ctx.fill();
    ctx.fillStyle = '#0F4C81'; ctx.font = 'bold 16px "Segoe UI", "Sarabun", sans-serif';
    ctx.fillText('ลำดับ / รายการอุปกรณ์และบริการ', 62, y + 28);
    ctx.textAlign = 'right';
    ctx.fillText('จำนวน', 635, y + 28);
    ctx.fillText('ราคา/หน่วย', 760, y + 28);
    ctx.fillText('รวม (฿)', 896, y + 28);
    ctx.textAlign = 'left';
    y += 46;

    if (!calc.lines.length) {
      ctx.fillStyle = '#64748B'; ctx.font = '15px "Segoe UI", "Sarabun", sans-serif';
      ctx.fillText('ไม่มีค่าอุปกรณ์ส่วนเกิน (ติดตั้งตามแพ็กเกจมาตรฐาน)', 62, y + 28);
      y += rowH;
    } else {
      calc.lines.forEach((l, idx) => {
        if (idx % 2 === 1) {
          ctx.fillStyle = '#FAFCFF';
          ctx.fillRect(44, y, c.width - 88, rowH);
        }
        ctx.fillStyle = '#0F172A'; ctx.font = '15.5px "Segoe UI", "Sarabun", sans-serif';
        ctx.fillText(`${idx + 1}. ${itemName(l.c).slice(0, 44)}`, 62, y + 27);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#334155';
        ctx.fillText(`${l.sel.qty} ${l.c.unit}`, 635, y + 27);
        ctx.fillText(PCT.fmtMoney(l.unitPrice), 760, y + 27);
        ctx.fillStyle = '#0F4C81'; ctx.font = 'bold 15.5px "Segoe UI", "Sarabun", sans-serif';
        ctx.fillText(PCT.fmtMoney(l.lineTotal), 896, y + 27);
        ctx.textAlign = 'left';
        ctx.strokeStyle = '#EEF2F6'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(44, y + rowH); ctx.lineTo(c.width - 44, y + rowH); ctx.stroke();
        y += rowH;
      });
    }

    // Summary & Grand Total Box
    y += 16;
    const sumX = 480, sumW = c.width - 44 - sumX;
    roundRectPath(ctx, sumX, y, sumW, calc.discount > 0 ? 196 : 168, 14);
    ctx.fillStyle = '#F8FAFC'; ctx.fill();
    ctx.strokeStyle = '#CBD5E1'; ctx.lineWidth = 1.5; ctx.stroke();

    let sy = y + 30;
    const drawSumRow = (lbl, val, color = '#334155') => {
      ctx.fillStyle = color; ctx.font = '15.5px "Segoe UI", "Sarabun", sans-serif';
      ctx.fillText(lbl, sumX + 18, sy);
      ctx.textAlign = 'right';
      ctx.fillText(val, sumX + sumW - 18, sy);
      ctx.textAlign = 'left';
      sy += 28;
    };
    drawSumRow('รวมเป็นเงิน (Subtotal)', `฿${PCT.fmtMoney(calc.subtotal)}`);
    if (calc.discount > 0) drawSumRow('ส่วนลด (Discount)', `-฿${PCT.fmtMoney(calc.discount)}`, '#DC2626');
    drawSumRow('มูลค่าก่อนภาษีมูลค่าเพิ่ม', `฿${PCT.fmtMoney(calc.beforeVat)}`);
    drawSumRow(`ภาษีมูลค่าเพิ่ม VAT ${calc.vatRate}%`, `฿${PCT.fmtMoney(calc.vatAmount)}`);

    // Prominent Corporate Blue Grand Total Strip
    roundRectPath(ctx, sumX + 10, sy - 6, sumW - 20, 56, 10);
    ctx.fillStyle = '#0F4C81'; ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 20px "Segoe UI", "Sarabun", sans-serif';
    ctx.fillText('ยอดชำระสุทธิ', sumX + 24, sy + 24);
    ctx.textAlign = 'right'; ctx.font = 'bold 24px "Segoe UI", "Sarabun", sans-serif';
    ctx.fillText(`฿${PCT.fmtMoney(calc.grandTotal)}`, sumX + sumW - 24, sy + 25);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#BAE6FD'; ctx.font = '12.5px "Segoe UI", "Sarabun", sans-serif';
    ctx.fillText(`(${PCT.thaiBahtText(calc.grandTotal)})`, sumX + 24, sy + 44);

    // Clean Corporate QR Payment Card on the Left (aligned with summary!)
    const qrEl = $('img-qr-payment-step3');
    const qrBoxY = y;
    roundRectPath(ctx, 44, qrBoxY, 412, 232, 14);
    ctx.fillStyle = '#FFFFFF'; ctx.fill();
    ctx.strokeStyle = '#CBD5E1'; ctx.lineWidth = 1.5; ctx.stroke();

    if (qrEl && qrEl.complete && qrEl.naturalWidth > 0) {
      const qrH = 208;
      const qrW = Math.round(qrH * (qrEl.naturalWidth / qrEl.naturalHeight));
      ctx.drawImage(qrEl, 56, qrBoxY + 12, qrW, qrH);
      const tx = 68 + qrW;
      ctx.fillStyle = '#0F4C81'; ctx.font = 'bold 16px "Segoe UI", "Sarabun", sans-serif';
      ctx.fillText('สแกน QR ชำระเงิน', tx, qrBoxY + 46);
      ctx.fillStyle = '#334155'; ctx.font = '14px "Segoe UI", "Sarabun", sans-serif';
      ctx.fillText(comp.bankName, tx, qrBoxY + 80);
      ctx.fillStyle = '#0F4C81'; ctx.font = 'bold 18px "Segoe UI", "Sarabun", sans-serif';
      ctx.fillText('เลขบัญชี:', tx, qrBoxY + 114);
      ctx.fillText(comp.bankAccountNo, tx, qrBoxY + 140);
      ctx.fillStyle = '#64748B'; ctx.font = '12px "Segoe UI", "Sarabun", sans-serif';
      ctx.fillText('บจก. พรีซิชั่น คอมมิวนิเคชั่นฯ', tx, qrBoxY + 174);
    }

    // Crisp Signature Cards at Bottom
    const sigY = Math.max(qrBoxY + 252, sy + 72);
    const sigW = (c.width - 108) / 2;
    [
      { x: 44, title: 'ลายมือชื่อลูกค้า (รับทราบยอดชำระ)', pad: state.sigs.cust, el: $('sig-cust') },
      { x: 64 + sigW, title: 'ลายมือชื่อช่างผู้ให้บริการ', pad: state.sigs.tech, el: $('sig-tech') }
    ].forEach(b => {
      roundRectPath(ctx, b.x, sigY, sigW, 118, 12);
      ctx.fillStyle = '#FAFCFF'; ctx.fill();
      ctx.strokeStyle = '#CBD5E1'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = '#475569'; ctx.font = 'bold 13.5px "Segoe UI", "Sarabun", sans-serif';
      ctx.fillText(b.title, b.x + 14, sigY + 24);
      if (b.pad && !b.pad.isEmpty() && b.el) {
        ctx.drawImage(b.el, b.x + 20, sigY + 32, sigW - 40, 76);
      }
    });

    return c.toDataURL('image/png');
  }

  function exportCustomerPng() {
    const dataUrl = buildCustomerStatementDataUrl();
    state.photos.SERVICE_CHARGE_IMG = dataUrl;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `ServiceCharge_${$('j-so').value || 'PCT'}.png`;
    a.click();
    PCT.toast('บันทึกภาพใบ Service charge แล้ว', 'success');
  }

  async function submitJob() {
    const so = $('j-so').value.trim();
    if (!so) { goStep(1); return PCT.toast('กรุณากรอกเลข SO Number', 'error'); }
    if (!state.surveyCompleted && state.surveyMode === 'device' && (!state.sigs.survey || state.sigs.survey.isEmpty())) {
      goStep(4);
      return PCT.toast('ต้องให้ลูกค้าเซ็นชื่อในแบบสำรวจก่อนปิดงาน', 'error');
    }
    const calc = computeTotals();
    if (calc.grandTotal > 0 && $('j-pay-method').value === 'TRANSFER' && !state.photos.SLIP) {
      if (!confirm('ยังไม่ได้แนบรูปสลิปโอนเงิน ยืนยันส่งใบงานต่อหรือไม่?')) return;
    }

    const btn = $('btn-submit-job');
    btn.disabled = true; btn.textContent = '⏳ กำลังบันทึกและตัดสต็อก...';
    try {
      const photosArr = PHOTO_SLOTS
        .filter(s => s.kind === 'image' && !s.isSlip && state.photos[s.tag])
        .map(s => ({ tag: s.tag, label: s.label, dataUrl: state.photos[s.tag] }));

      const payload = {
        soNumber: so,
        serviceDate: $('j-date').value || PCT.todayStr(),
        plate: $('j-plate').value,
        category: $('j-category').value,
        customerName: $('j-cust-name').value.trim(),
        customerPhone: $('j-cust-phone').value.trim(),
        customerTaxId: $('j-need-tax').checked ? $('j-cust-taxid').value.trim() : '',
        customerBranch: $('j-need-tax').checked ? $('j-cust-branch').value.trim() : '',
        customerAddress: $('j-need-tax').checked ? $('j-cust-addr').value.trim() : '',
        items: state.selectedItems,
        extraDiscount: calc.discount,
        discountNote: (calc.discountPct > 0 ? `[ลด ${calc.discountPct}%] ` : '') + $('j-discount-note').value.trim(),
        paymentMethod: $('j-pay-method').value,
        slipImage: state.photos.SLIP || '',
        cleaningVideo: state.cleaningVideo ? { dataUrl: state.cleaningVideo.dataUrl, ext: state.cleaningVideo.ext } : null,
        sigCustomer: state.sigs.cust.toDataURL(),
        sigTech: state.sigs.tech.toDataURL(),
        waiverSig: $('rw-enabled').checked ? state.sigs.waiver.toDataURL() : '',
        surveySig: state.surveyMode === 'device' ? state.sigs.survey.toDataURL() : '',
        photos: photosArr,
        digitalForms: {
          riskWaiverEnabled: $('rw-enabled').checked,
          riskWaiver: { product: currentProductKey(), customerFullName: $('rw-cust-name').value.trim(), items: state.riskWaiver },
          checklist: state.checklist,
          checklistPassed: Object.values(state.checklist).filter(Boolean).length >= 10,
          surveyCategory: currentProductKey(),
          surveyMode: state.surveyMode,
          survey: state.survey
        }
      };

      const res = await PCT.api('submitJob', payload);
      if (!res.ok) return PCT.toast(res.error || 'บันทึกไม่สำเร็จ', 'error');

      PCT.toast(`✅ บันทึกใบงาน ${res.jobId} และตัดสต็อกรถแล้ว!`, 'success');
      resetJobForm();
      await loadVanStock($('j-plate').value);
      switchTab('history');
    } catch (e) {
      PCT.toast('เกิดข้อผิดพลาด: ' + e.message, 'error');
    } finally {
      btn.disabled = false; btn.textContent = '✅ บันทึกปิดงาน & ตัดสต็อกรถ';
    }
  }

  function resetJobForm() {
    $('j-so').value = '';
    $('j-cust-name').value = '';
    $('j-cust-phone').value = '';
    $('j-cust-taxid').value = '';
    $('j-cust-addr').value = '';
    $('j-need-tax').checked = false;
    $('j-tax-box').classList.add('hidden');
    $('j-discount').value = '0';
    $('j-discount-note').value = '';
    $('rw-enabled').checked = false;
    $('rw-body').classList.add('hidden');
    $('rw-cust-name').value = '';
    $('line-oa-post-card').classList.add('hidden');
    $('survey-main-card').classList.remove('hidden');
    state.surveyCompleted = false;
    state.selectedItems = [];
    state.checklist = {};
    state.riskWaiver = {};
    state.survey = {};
    state.photos = {};
    state.cleaningVideo = null;
    Object.values(state.sigs).forEach(s => s && s.clear());
    renderSelectedItems();
    renderChecklist();
    renderRiskWaiver();
    renderSurvey();
    renderPhotoSlots();
    goStep(1);
  }

  /* ============================================================
   * TAB 2: VAN STOCK & PAR-LEVEL TRANSFERS
   * ============================================================ */
  async function loadVanTab() {
    const plate = $('j-plate').value;
    await loadVanStock(plate);
    renderVanStockList();
    const tRes = await PCT.api('getTransfers', { plate });
    state.transfers = tRes.ok ? (tRes.transfers || []) : [];
    renderVanTransfers();
  }

  function renderVanStockList() {
    const q = $('van-search').value.trim().toLowerCase();
    const list = state.vanStock.filter(i => !q || `${i.sku} ${i.name}`.toLowerCase().includes(q));
    $('van-stock-list').innerHTML = list.map(i => {
      const pct = i.maxCap > 0 ? Math.min(100, Math.max(0, Math.round((i.onVan / i.maxCap) * 100))) : 0;
      const cls = i.onVan <= 0 ? 'zero' : (pct < 35 ? 'low' : '');
      return `
        <div style="padding:10px 0;border-bottom:1px solid #F1F5F9;">
          <div style="display:flex;justify-content:space-between;gap:8px;">
            <div>
              <div style="font-size:13px;font-weight:700;">${PCT.esc(i.name)}</div>
              <div style="font-size:11px;color:var(--muted);">${PCT.esc(i.sku)} | เพดานรถ: ${i.maxCap} ${PCT.esc(i.unit)} | เบิกเพิ่มได้อีกสูงสุด: <strong>${i.availableToRequest}</strong></div>
            </div>
            <div style="text-align:right;white-space:nowrap;">
              <div style="font-weight:800;font-size:15px;color:${i.onVan <= 0 ? 'var(--danger)' : 'var(--primary)'};">${i.onVan} ${PCT.esc(i.unit)}</div>
              <span class="badge ${i.onVan < 0 ? 'badge-red' : 'badge-gray'}">${PCT.esc(i.status)}</span>
            </div>
          </div>
          <div class="stock-bar-bg"><div class="stock-bar-fill ${cls}" style="width:${pct}%"></div></div>
        </div>`;
    }).join('');
  }

  function renderVanTransfers() {
    if (!state.transfers.length) {
      $('van-transfers-list').innerHTML = '<p style="color:var(--muted);font-size:13px;">ยังไม่มีประวัติใบเบิก/คืนของ</p>';
      return;
    }
    const statusMap = {
      REQUESTED: ['badge-amber', 'รออนุมัติจากคลัง'],
      APPROVED: ['badge-blue', 'คลังอนุมัติแล้ว — รอช่างกดรับของ'],
      RECEIVED: ['badge-green', 'รับของเรียบร้อย'],
      REJECTED: ['badge-red', 'ไม่อนุมัติ']
    };
    $('van-transfers-list').innerHTML = state.transfers.map(t => {
      const st = statusMap[t.Status] || ['badge-gray', t.Status];
      const typeTxt = t.Type === 'RETURN_TO_WH' ? '↩️ คืนคลัง' : '📦 เบิกขึ้นรถ';
      const linesHtml = (t.items || []).map(it => `• ${PCT.esc(it.name)}: <strong>${it.qty} ${PCT.esc(it.unit)}</strong>`).join('<br/>');
      return `
        <div class="line-card">
          <div class="line-head">
            <div><strong>${PCT.esc(t.TF_No)}</strong> (${typeTxt})<br/><span style="font-size:11px;color:var(--muted);">${PCT.esc(t.Date)}</span></div>
            <span class="badge ${st[0]}">${st[1]}</span>
          </div>
          <div style="font-size:12px;margin-top:8px;line-height:1.5;">${linesHtml}</div>
          ${t.Status === 'APPROVED' && t.Type === 'ISSUE_TO_VAN' ? `
            <button class="btn btn-success btn-sm btn-block" style="margin-top:8px;" onclick="MobileApp.confirmReceipt('${PCT.esc(t.TF_No)}')">
              ✅ ตรวจนับของจริงแล้ว — ยืนยันรับของขึ้นรถ
            </button>` : ''}
        </div>`;
    }).join('');
  }

  function openTransferModal(mode) {
    const isIssue = mode === 'ISSUE';
    const eligible = state.vanStock.filter(i => {
      const conv = Math.max(1, Number(i.convFactor || 1));
      const maxWhAllow = Math.min(Math.floor(i.availableToRequest / conv), i.whOnHand);
      return isIssue ? (maxWhAllow > 0) : (i.onVan > 0);
    });
    $('modal-content').innerHTML = `
      <h3 style="margin:0 0 6px;">${isIssue ? '📦 สร้างใบขอเบิกของขึ้นรถ (รหัส Consum CM)' : '↩️ ส่งคืนอุปกรณ์เข้าคลังกลาง'}</h3>
      <p style="font-size:12px;color:var(--muted);margin:0 0 12px;">
        ${isIssue ? 'เบิกเป็นหน่วยคลัง (ม้วน/เส้น/ถัง/ชิ้น) ระบบแปลงเป็นหน่วยใช้งานบนรถ (เมตร/กก.) และคุมไม่เกินเพดานรถอัตโนมัติ' : 'ระบุจำนวนอุปกรณ์ที่ต้องการส่งคืนจากรถเข้าคลังกลาง'}
      </p>
      <div style="max-height:50vh;overflow-y:auto;border:1px solid var(--border);border-radius:10px;padding:8px;">
        ${eligible.map(i => {
          const conv = Math.max(1, Number(i.convFactor || 1));
          const maxAllow = isIssue ? Math.min(Math.floor(i.availableToRequest / conv), i.whOnHand) : i.onVan;
          const unitLabel = isIssue ? (i.whUnit || i.unit) : i.unit;
          const convHint = (isIssue && conv > 1) ? ` (1 ${unitLabel} = ${conv} ${i.unit})` : '';
          return `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 4px;border-bottom:1px solid #F1F5F9;">
              <div style="font-size:12px;">
                <strong>[${PCT.esc(i.sku)}] ${PCT.esc(i.name)}</strong><br/>
                <span style="color:var(--muted);">บนรถ: ${i.onVan} ${PCT.esc(i.unit)} | เบิกได้สูงสุด: <strong>${maxAllow} ${PCT.esc(unitLabel)}</strong>${PCT.esc(convHint)}</span>
              </div>
              <input type="number" class="tf-qty-inp" data-sku="${PCT.esc(i.sku)}" min="0" max="${maxAllow}" step="1" placeholder="0"
                style="width:76px;padding:6px;border:1px solid #CBD5E1;border-radius:8px;text-align:right;" />
            </div>`;
        }).join('') || '<p style="text-align:center;color:var(--muted);font-size:13px;">สต็อกบนรถเต็มเพดานทุกรายการแล้ว</p>'}
      </div>
      <div class="field" style="margin-top:10px;"><label>หมายเหตุถึงคลัง</label><input id="tf-note" type="text" placeholder="ระบุหมายเหตุ (ถ้ามี)" /></div>
      <div class="btn-row" style="justify-content:flex-end;">
        <button class="btn btn-ghost" onclick="MobileApp.closeModal()">ยกเลิก</button>
        <button class="btn btn-primary" onclick="MobileApp.submitTransfer('${mode}')">ส่งคำขอ</button>
      </div>`;
    $('modal-root').classList.remove('hidden');
  }

  async function submitTransfer(mode) {
    const items = [];
    document.querySelectorAll('.tf-qty-inp').forEach(inp => {
      const q = Number(inp.value || 0);
      if (q > 0) items.push({ sku: inp.dataset.sku, qty: q });
    });
    if (!items.length) return PCT.toast('กรุณากรอกจำนวนอย่างน้อย 1 รายการ', 'error');
    const action = mode === 'ISSUE' ? 'requestTransfer' : 'returnToWarehouse';
    const res = await PCT.api(action, { plate: $('j-plate').value, items, note: $('tf-note').value.trim() });
    if (!res.ok) return PCT.toast(res.error || 'ทำรายการไม่สำเร็จ', 'error');
    closeModal();
    PCT.toast(`ส่งเอกสาร ${res.tfNo} เรียบร้อยแล้ว`, 'success');
    loadVanTab();
  }

  async function confirmReceipt(tfNo) {
    if (!confirm(`ยืนยันได้รับของตามใบเบิก ${tfNo} ขึ้นรถครบถ้วนแล้ว?`)) return;
    const res = await PCT.api('confirmTransferReceipt', { tfNo });
    if (!res.ok) return PCT.toast(res.error, 'error');
    PCT.toast('รับของขึ้นรถและอัปเดตสต็อกเรียบร้อย!', 'success');
    loadVanTab();
  }

  /* ============================================================
   * TAB 3: MY JOBS HISTORY + ADMIN RANDOM EDIT CODE UNLOCK
   * ============================================================ */
  async function loadMyJobs() {
    const res = await PCT.api('getMyJobs', { plate: $('j-plate').value });
    state.myJobs = res.ok ? (res.jobs || []) : [];
    const stMap = {
      PENDING_REVIEW: ['badge-amber', 'รอหลังบ้านตรวจสลิป'],
      APPROVED: ['badge-blue', 'ตรวจแล้ว'],
      INVOICED: ['badge-green', 'ออกใบกำกับภาษีแล้ว'],
      VOID: ['badge-red', 'ยกเลิก']
    };
    $('my-jobs-list').innerHTML = state.myJobs.map((j, idx) => {
      const st = stMap[j.Review_Status] || ['badge-gray', j.Review_Status];
      const canEdit = j.Review_Status === 'PENDING_REVIEW' || j.Review_Status === 'APPROVED';
      return `
        <div class="line-card">
          <div class="line-head">
            <div>
              <strong>SO: ${PCT.esc(j.SO_Number)}</strong> <span style="font-size:11px;color:var(--muted);">(${PCT.esc(j.Job_ID)})</span><br/>
              <span style="font-size:12px;">${PCT.esc(j.Customer_Name || 'ลูกค้าทั่วไป')} • ${PCT.esc(j.Service_Date)} • รถ ${PCT.esc(j.Plate_No)}</span>
            </div>
            <span class="badge ${st[0]}">${st[1]}</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:13px;gap:8px;flex-wrap:wrap;">
            <span>${(j.items || []).length} รายการ ${j.Linked_Doc_No ? `• เลขบิล <strong>${PCT.esc(j.Linked_Doc_No)}</strong>` : ''}</span>
            <strong style="color:var(--primary);font-size:15px;">฿${PCT.fmtMoney(j.Grand_Total)}</strong>
          </div>
          ${canEdit ? `
            <div style="margin-top:8px;text-align:right;">
              <button class="btn btn-outline btn-sm" onclick="MobileApp.openEditJobModal(${idx})">🔑 แก้ไขเคส (ต้องใส่รหัสสุ่มจากหลังบ้าน)</button>
            </div>` : ''}
        </div>`;
    }).join('') || '<p style="text-align:center;color:var(--muted);font-size:13px;">ยังไม่มีประวัติงานที่ส่ง</p>';
  }

  function openEditJobModal(idx) {
    const j = state.myJobs[idx];
    if (!j) return;
    state.editDraft = {
      jobId: j.Job_ID,
      soNumber: j.SO_Number,
      customerName: j.Customer_Name || '',
      customerPhone: j.Customer_Phone || '',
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
      `<option value="${PCT.esc(c.id)}">[${PCT.esc(c.category)}] ${PCT.esc(c.nameTh)} (฿${c.price != null ? PCT.fmtMoney(c.price) : '50%'}/${PCT.esc(c.unit)})</option>`
    ).join('');

    $('modal-content').innerHTML = `
      <h3 style="margin:0 0 6px;">🔑 แก้ไขเคส SO: ${PCT.esc(d.soNumber)}</h3>
      <p style="font-size:12px;color:var(--muted);margin:0 0 10px;">
        แจ้งเลข <strong>${PCT.esc(d.jobId)} / ${PCT.esc(d.soNumber)}</strong> ให้แอดมินเพื่อขอรับ <strong>รหัสสุ่ม 6 หลัก</strong> (สามารถเพิ่ม/ลบ/แก้จำนวน หรือเพิ่มรายการพิมพ์เองได้ทั้งหมด)
      </p>
      <div class="field">
        <label style="color:var(--danger);">รหัสสุ่ม 6 หลักจากหลังบ้าน (บังคับ) *</label>
        <input id="ed-code" type="text" inputmode="numeric" maxlength="6" value="${PCT.esc(d.editCode || '')}" oninput="MobileApp.syncEditMeta()" placeholder="กรอกรหัส 6 หลัก เช่น 482910" style="font-size:18px;font-weight:700;letter-spacing:4px;text-align:center;" />
      </div>
      <div class="form-grid">
        <div class="field"><label>ชื่อลูกค้า</label><input id="ed-cname" value="${PCT.esc(d.customerName)}" oninput="MobileApp.syncEditMeta()" /></div>
        <div class="field"><label>เบอร์โทร</label><input id="ed-cphone" value="${PCT.esc(d.customerPhone)}" oninput="MobileApp.syncEditMeta()" /></div>
      </div>

      <div style="font-size:12px;font-weight:700;margin:8px 0 4px;">เพิ่มรายการสินค้าใหม่ (ราคากลาง หรือ พิมพ์เอง):</div>
      <div style="display:flex;gap:6px;margin-bottom:6px;">
        <select id="ed-add-select" style="flex:1;padding:8px;border:1px solid #CBD5E1;border-radius:8px;font-size:12px;">
          <option value="">-- เลือกจากราคากลาง --</option>
          ${catOpts}
        </select>
        <button type="button" class="btn btn-outline btn-sm" onclick="MobileApp.addEditItem()">➕ เพิ่ม</button>
      </div>
      <button type="button" class="btn btn-ghost btn-sm btn-block" style="margin-bottom:8px;" onclick="MobileApp.openCustomItemModal('edit')">
        ✏️ เพิ่มรายการอื่นๆ (พิมพ์ชื่อและราคาเอง)
      </button>

      <div id="ed-items-list" style="max-height:200px;overflow-y:auto;border:1px solid var(--border);border-radius:8px;padding:6px;"></div>

      <div class="form-grid" style="margin-top:8px;">
        <div class="field"><label>ส่วนลดท้ายบิล (%)</label><input id="ed-disc" type="number" min="0" max="100" step="0.5" value="${d.discountPct}" oninput="MobileApp.syncEditMeta();MobileApp.renderEditItems()" /></div>
        <div class="field"><label>หมายเหตุส่วนลด/การแก้ไข</label><input id="ed-dnote" value="${PCT.esc(d.discountNote)}" oninput="MobileApp.syncEditMeta()" /></div>
      </div>
      <div id="ed-totals-preview" style="background:#EFF6FF;border-radius:8px;padding:10px;font-size:12.5px;text-align:right;margin-bottom:10px;"></div>
      <div class="btn-row" style="justify-content:flex-end;">
        <button class="btn btn-ghost" onclick="MobileApp.closeModal()">ยกเลิก</button>
        <button class="btn btn-primary" onclick="MobileApp.submitEditJob('${PCT.esc(d.jobId)}')">🔓 ยืนยันรหัส & บันทึกการแก้ไข</button>
      </div>`;
    renderEditItems();
    $('modal-root').classList.remove('hidden');
  }

  function syncEditMeta() {
    if (!state.editDraft) return;
    if ($('ed-code')) state.editDraft.editCode = $('ed-code').value;
    if ($('ed-cname')) state.editDraft.customerName = $('ed-cname').value;
    if ($('ed-cphone')) state.editDraft.customerPhone = $('ed-cphone').value;
    if ($('ed-disc')) state.editDraft.discountPct = Math.min(100, Math.max(0, Number($('ed-disc').value || 0)));
    if ($('ed-dnote')) state.editDraft.discountNote = $('ed-dnote').value;
  }

  function renderEditItems() {
    if (!state.editDraft) return;
    const vatRate = Number((state.boot && state.boot.company.vatRate) || 7);
    let sub = 0;
    const html = state.editDraft.items.map((it, idx) => {
      let name = '', unit = '', unitPrice = 0, badge = '🔒';
      if (it.isCustom || it.itemId === 'CUSTOM') {
        name = it.customName || 'รายการเพิ่มเติม';
        unit = it.customUnit || 'ชิ้น';
        unitPrice = PCT.round2(Number(it.customUnitPrice || 0));
        badge = '✏️ พิมพ์เอง';
      } else {
        const c = state.boot.catalog.find(x => x.id === it.itemId);
        if (!c) return '';
        name = c.nameTh; unit = c.unit;
        unitPrice = c.pricingMode === 'accessory50' ? PCT.round2(it.accessoryBasePrice * 0.5) : Number(c.price || 0);
      }
      const total = PCT.round2(unitPrice * Number(it.qty || 0));
      sub = PCT.round2(sub + total);
      return `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:6px 2px;border-bottom:1px solid #F1F5F9;font-size:12px;">
          <div style="flex:1;">
            <strong>${PCT.esc(name)}</strong><br/>
            <span style="color:var(--muted);">${badge} ฿${PCT.fmtMoney(unitPrice)}/${PCT.esc(unit)} = <strong>฿${PCT.fmtMoney(total)}</strong></span>
          </div>
          <input type="number" min="0.1" step="0.5" value="${it.qty}" onchange="MobileApp.updateEditQty(${idx}, this.value)"
            style="width:66px;padding:5px;border:1px solid #CBD5E1;border-radius:6px;text-align:right;" />
          <button type="button" class="btn btn-ghost btn-sm" style="color:var(--danger);padding:4px 8px;" onclick="MobileApp.removeEditItem(${idx})">✕</button>
        </div>`;
    }).join('');
    $('ed-items-list').innerHTML = html || '<p style="text-align:center;color:var(--muted);font-size:12px;margin:8px 0;">ไม่มีรายการอุปกรณ์ (กดเพิ่มจากด้านบนได้)</p>';

    const discPct = Math.min(100, Math.max(0, Number(($('ed-disc') && $('ed-disc').value) || 0)));
    const disc = PCT.round2(sub * (discPct / 100));
    const beforeVat = PCT.round2(sub - disc);
    const vat = PCT.round2(beforeVat * (vatRate / 100));
    const grand = PCT.round2(beforeVat + vat);
    if (state.editDraft) state.editDraft.computedDiscountAmt = disc;
    $('ed-totals-preview').innerHTML = `รวม ฿${PCT.fmtMoney(sub)} | ส่วนลด (${discPct}%) -฿${PCT.fmtMoney(disc)} | VAT ${vatRate}% ฿${PCT.fmtMoney(vat)}<br/><strong style="font-size:15px;color:var(--primary);">ยอดสุทธิใหม่: ฿${PCT.fmtMoney(grand)}</strong>`;
  }

  function addEditItem() {
    const id = $('ed-add-select').value;
    if (!id || !state.editDraft) return;
    const c = state.boot.catalog.find(x => x.id === id);
    if (!c) return;
    if (c.pricingMode === 'accessory50') {
      const base = prompt(`ระบุราคาฐานอุปกรณ์ลูกค้า (บาท) สำหรับ "${c.nameTh}":`, '1000');
      if (!base || Number(base) <= 0) return;
      state.editDraft.items.push({ itemId: id, qty: 1, accessoryBasePrice: Number(base) });
    } else {
      const ex = state.editDraft.items.find(x => x.itemId === id);
      if (ex) ex.qty = PCT.round2(ex.qty + 1);
      else state.editDraft.items.push({ itemId: id, qty: 1, accessoryBasePrice: 0 });
    }
    $('ed-add-select').value = '';
    renderEditItems();
  }

  async function submitEditJob(jobId) {
    const editCode = $('ed-code').value.trim();
    if (!editCode) return PCT.toast('กรุณากรอกรหัสสุ่ม 6 หลักที่ได้รับจากหลังบ้าน', 'error');
    const items = (state.editDraft ? state.editDraft.items : []).filter(i => Number(i.qty) > 0);
    const discPct = Math.min(100, Math.max(0, Number($('ed-disc').value || 0)));
    const discAmt = state.editDraft ? Number(state.editDraft.computedDiscountAmt || 0) : 0;
    const rawNote = $('ed-dnote').value.trim();
    const res = await PCT.api('verifyAndEditJob', {
      jobId, editCode,
      customerName: $('ed-cname').value.trim(),
      customerPhone: $('ed-cphone').value.trim(),
      items,
      extraDiscount: discAmt,
      discountNote: (discPct > 0 ? `[ลด ${discPct}%] ` : '') + rawNote
    });
    if (!res.ok) return PCT.toast(res.error || 'รหัสแก้ไขไม่ถูกต้อง', 'error');
    closeModal();
    PCT.toast('แก้ไขเคสและปรับสต็อกรถเรียบร้อยแล้ว! (รหัสเดิมถูกยกเลิกอัตโนมัติ)', 'success');
    await loadVanStock($('j-plate').value);
    loadMyJobs();
  }

  function openApiConfigModal() {
    const curr = PCT.getApiUrl();
    $('modal-content').innerHTML = `
      <h3 style="margin:0 0 8px;">🔗 เชื่อมต่อ Google Apps Script Web App</h3>
      <p style="font-size:12px;color:var(--muted);margin:0 0 12px;">
        นำ URL ที่ได้จากการ Deploy ไฟล์ <code>Code.gs</code> (ลงท้ายด้วย <code>/exec</code>) มาวางที่นี่
      </p>
      <div class="field"><label>Apps Script Web App URL</label><input id="cfg-api-url" type="url" value="${PCT.esc(curr)}" placeholder="https://script.google.com/macros/s/.../exec" /></div>
      <div class="btn-row" style="justify-content:flex-end;">
        <button class="btn btn-ghost" onclick="MobileApp.closeModal()">ยกเลิก</button>
        <button class="btn btn-primary" onclick="MobileApp.saveApiUrl()">บันทึกและรีโหลด</button>
      </div>`;
    $('modal-root').classList.remove('hidden');
  }

  function saveApiUrl() { PCT.setApiUrl($('cfg-api-url').value.trim()); PCT.setSession(null); location.reload(); }
  function openQrZoom(kind) {
    const comp = (state.boot && state.boot.company) || window.PCT_CONFIG.defaultCompany;
    let html = '';
    if (kind === 'payment' || kind === 'payment_svc') {
      const calc = kind === 'payment' ? computeTotals() : { grandTotal: 0 };
      const amtHtml = calc.grandTotal > 0
        ? `<div style="background:#EFF6FF;border:1.5px solid #0F4C81;border-radius:12px;padding:10px;margin:8px 0;">
             <div style="font-size:12px;color:#334155;font-weight:600;">ยอดชำระสุทธิ (รวม VAT ${calc.vatRate}%)</div>
             <div style="font-size:26px;font-weight:900;color:#0F4C81;">฿${PCT.fmtMoney(calc.grandTotal)}</div>
           </div>` : '';
      html = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <strong style="font-size:16px;color:#0D2B4E;">💳 สแกน QR ชำระเงิน</strong>
          <button type="button" class="btn btn-ghost btn-sm" onclick="MobileApp.closeQrZoom()">✕ ปิด</button>
        </div>
        ${amtHtml}
        <img src="assets/qr-payment.jpg?v=3" onerror="this.onerror=null;this.src='https://thadaaaaaaa.github.io/PCT-Technician888/assets/qr-payment.jpg?v=3';" alt="Payment QR" class="qr-lightbox-img" />
        <div style="margin-top:8px;line-height:1.6;">
          <div style="font-size:13px;font-weight:700;color:#334155;">${PCT.esc(comp.bankName)}</div>
          <div style="font-size:20px;font-weight:900;color:#0F4C81;letter-spacing:.5px;">เลขบัญชี: ${PCT.esc(comp.bankAccountNo)}</div>
          <div style="font-size:12px;color:#64748B;">${PCT.esc(comp.nameTh)}</div>
        </div>
        <div class="btn-row" style="justify-content:center;margin-top:12px;">
          <button type="button" class="btn btn-primary btn-sm" onclick="MobileApp.copyBankAcc()">📋 คัดลอกเลขบัญชี</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="MobileApp.closeQrZoom()">ปิดหน้าต่าง</button>
        </div>`;
    } else if (kind === 'line') {
      html = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <strong style="font-size:16px;color:#06C755;">💬 สแกนแอด LINE OA ศูนย์บริการ</strong>
          <button type="button" class="btn btn-ghost btn-sm" onclick="MobileApp.closeQrZoom()">✕ ปิด</button>
        </div>
        <img src="assets/qr-line-oa.png?v=2" onerror="this.onerror=null;this.src='https://thadaaaaaaa.github.io/PCT-Technician888/assets/qr-line-oa.png';" alt="LINE OA" class="qr-lightbox-img" />
        <div style="font-size:15px;font-weight:800;color:#06C755;margin-top:6px;">LINE ID: @703mukgs</div>
        <button type="button" class="btn btn-ghost btn-sm" style="margin-top:10px;" onclick="MobileApp.closeQrZoom()">ปิดหน้าต่าง</button>`;
    } else if (kind === 'survey') {
      const svg = $('online-survey-qr') ? $('online-survey-qr').innerHTML : '';
      html = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <strong style="font-size:16px;color:#0F4C81;">⭐ สแกนประเมินความพึงพอใจ</strong>
          <button type="button" class="btn btn-ghost btn-sm" onclick="MobileApp.closeQrZoom()">✕ ปิด</button>
        </div>
        <div style="font-size:13px;color:#334155;">เลขที่งาน (SO): <strong>${PCT.esc($('j-so').value || '-')}</strong></div>
        <div class="qr-lightbox-svg">${svg}</div>
        <button type="button" class="btn btn-ghost btn-sm" style="margin-top:10px;" onclick="MobileApp.closeQrZoom()">ปิดหน้าต่าง</button>`;
    }
    $('qr-lightbox-body').innerHTML = html;
    $('qr-lightbox').classList.remove('hidden');
  }

  function closeQrZoom() { $('qr-lightbox').classList.add('hidden'); }

  function copyBankAcc() {
    const acc = (state.boot && state.boot.company.bankAccountNo) || '216-8-17329-9';
    navigator.clipboard && navigator.clipboard.writeText(acc);
    PCT.toast('คัดลอกเลขบัญชี ' + acc + ' แล้ว', 'success');
  }

  function closeModal() { $('modal-root').classList.add('hidden'); }

  function setDiscountPct(pct) {
    $('j-discount').value = pct;
    document.querySelectorAll('#discount-pct-presets .survey-opt').forEach(b => {
      b.classList.toggle('selected', b.textContent.trim() === `${pct}%`);
    });
    renderTechTotals();
  }

  window.MobileApp = {
    goStep, addItem, closeModal, saveApiUrl, submitTransfer, confirmReceipt, onPhotoSelected, onVideoSelected, regenSystemImage,
    openQrZoom, closeQrZoom, copyBankAcc, openCustomItemModal, confirmCustomItem, syncEditMeta, copyKbText, setDiscountPct,
    openEditJobModal, renderEditItems, addEditItem, submitEditJob,
    updateEditQty(idx, val) { const q = Number(val); if (state.editDraft && q > 0) { state.editDraft.items[idx].qty = q; renderEditItems(); } },
    removeEditItem(idx) { if (state.editDraft) { state.editDraft.items.splice(idx, 1); renderEditItems(); } },
    removeItem(idx) { state.selectedItems.splice(idx, 1); renderSelectedItems(); },
    updateQty(idx, val) { const q = Number(val); if (q > 0) state.selectedItems[idx].qty = q; renderSelectedItems(); },
    clearSig(k) { state.sigs[k] && state.sigs[k].clear(); },
    toggleCheck(id, val) { state.checklist[id] = val; },
    toggleRisk(id, val) { state.riskWaiver[id] = val; },
    pickSurvey(qid, opt) { state.survey[qid] = opt; renderSurvey(); }
  };

  document.addEventListener('DOMContentLoaded', init);
})();
