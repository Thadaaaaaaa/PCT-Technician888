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
   * MULTILINGUAL CHECKLIST, RISK WAIVER, SURVEY & PHOTO SLOTS
   * ============================================================ */
  const SO_CHECKLIST_ITEMS = [
    { id: 'in_level',   th: 'ตัวเครื่องติดตั้งได้ระดับน้ำ ไม่เอียง', en: 'Unit installed level (spirit level verified)', zh: '机身安装水平无倾斜' },
    { id: 'in_gap',     th: 'เว้นระยะห่างรอบตัวเครื่อง/เพดานตามมาตรฐาน', en: 'Clearance around unit/ceiling meets standard', zh: '机身周围及顶部预留间距达标' },
    { id: 'in_ground',  th: 'ต่อสายดินและเบรกเกอร์/ปลั๊กปลอดภัยแน่นหนา', en: 'Ground wire & breaker/plug secured safely', zh: '接地线与空开/插座连接牢固安全' },
    { id: 'out_vacuum', th: 'แวคคั่มระบบ / ตรวจการรั่วซึม (น้ำ/น้ำยา) เรียบร้อย', en: 'Vacuumed / leak check (water/refrigerant) passed', zh: '抽真空/检漏（水路/冷媒）通过' },
    { id: 'test_run',   th: 'ทดสอบเดินเครื่องจริง เย็น/ซัก/ภาพเสียงปกติ ไม่มีเสียงดังผิดปกติ', en: 'Full test run passed without abnormal noise/vibration', zh: '试机运行正常，无异常噪音或震动' },
    { id: 'clean_area', th: 'เก็บขยะ ทำความสะอาดพื้นที่ และแนะนำการใช้งานลูกค้าเรียบร้อย', en: 'Area cleaned and operation explained to customer', zh: '现场清理干净并已向客户演示操作' }
  ];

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

  const SURVEY_QS = {
    th: [
      { id: 'q1', text: 'สินค้าได้รับการติดตั้งในตำแหน่งที่ตกลงไว้ถูกต้องหรือไม่?', opts: ['ใช่', 'ไม่ใช่'] },
      { id: 'q2', text: 'เจ้าหน้าที่ได้ทดสอบการทำงานของสินค้าหลังการติดตั้งหรือไม่?', opts: ['ใช่', 'ไม่ใช่'] },
      { id: 'q3', text: 'ยืนยันว่าไม่มีเสียงผิดปกติ การสั่นสะเทือน หรือการรั่วไหลใดๆ?', opts: ['ใช่', 'ไม่ใช่'] },
      { id: 'q4', text: 'คุณเข้าใจรายละเอียดค่าใช้จ่ายอย่างชัดเจนและสมเหตุสมผลหรือไม่?', opts: ['ใช่', 'ไม่ใช่'] },
      { id: 'q5', text: 'ความสะอาดของผลิตภัณฑ์และพื้นที่ทำงานหลังติดตั้งเสร็จสิ้น', opts: ['พอใจมาก', 'พอใจ', 'ไม่พอใจ'] },
      { id: 'q6', text: 'ความพึงพอใจต่อบริการติดตั้งโดยรวม', opts: ['พอใจมาก', 'พอใจ', 'ไม่พอใจ'] }
    ],
    en: [
      { id: 'q1', text: 'Was the appliance installed in the agreed location correctly?', opts: ['Yes', 'No'] },
      { id: 'q2', text: 'Did the technician test the appliance thoroughly after installation?', opts: ['Yes', 'No'] },
      { id: 'q3', text: 'Confirmed no abnormal noise, vibration, or leakage?', opts: ['Yes', 'No'] },
      { id: 'q4', text: 'Were all extra charges clearly explained and transparent?', opts: ['Yes', 'No'] },
      { id: 'q5', text: 'Cleanliness of product & work area after installation', opts: ['Very Satisfied', 'Satisfied', 'Unsatisfied'] },
      { id: 'q6', text: 'Overall satisfaction with the installation service', opts: ['Very Satisfied', 'Satisfied', 'Unsatisfied'] }
    ],
    zh: [
      { id: 'q1', text: '设备是否按约定位置正确安装？', opts: ['是', '否'] },
      { id: 'q2', text: '安装完成后工程师是否进行了试机检测？', opts: ['是', '否'] },
      { id: 'q3', text: '是否确认无异常噪音、震动或漏水？', opts: ['是', '否'] },
      { id: 'q4', text: '费用明细是否清晰合理？', opts: ['是', '否'] },
      { id: 'q5', text: '安装后产品及现场整洁度', opts: ['非常满意', '满意', '不满意'] },
      { id: 'q6', text: '对本次安装服务的总体满意度', opts: ['非常满意', '满意', '不满意'] }
    ]
  };

  const PHOTO_SLOTS = [
    { tag: 'IDU_16C',            kind: 'image', label: { th: '1. รูปตัวเครื่อง/คอยล์เย็น (IDU) ภาพกว้าง', en: '1. Indoor Unit / Main Appliance Wide Shot', zh: '1. 室内机/主机全景照' } },
    { tag: 'ODU_WIDE',           kind: 'image', label: { th: '2. รูปคอยล์ร้อน (ODU) / ด้านหลังการติดตั้ง', en: '2. Outdoor Unit / Rear Installation Shot', zh: '2. 室外机/背面安装照' } },
    { tag: 'VACUUM_APP',         kind: 'image', label: { th: '3. ภาพแวคคั่ม / ผลทดสอบการทำงาน', en: '3. Vacuum / Test Run Proof', zh: '3. 抽真空/试机检测照' } },
    { tag: 'REMOTE_SN',          kind: 'image', label: { th: '4. ภาพ Serial Number (SN) เครื่อง/รีโมท', en: '4. Product Serial Number (SN)', zh: '4. 机身/遥控器 SN 序列号' } },
    { tag: 'RISK_WAIVER_IMG',    kind: 'image', autoFrom: 'waiver', label: { th: '5. ภาพใบความเสี่ยง (จากระบบ)', en: '5. Signed Risk Waiver (System)', zh: '5. 风险确认书图片（系统生成）' } },
    { tag: 'CLEANING_VIDEO',     kind: 'video', label: { th: '6. วีดีโอทำความสะอาด (ไม่เกิน 20 MB)', en: '6. Area Cleaning Video (Max 20 MB)', zh: '6. 现场清理视频（≤20MB）' } },
    { tag: 'SERVICE_CHARGE_IMG', kind: 'image', autoFrom: 'statement', label: { th: '7. ภาพใบสรุปราคา (Service Charge)', en: '7. Service Charge Summary (System)', zh: '7. 费用汇总单图片（系统生成）' } },
    { tag: 'SLIP',               kind: 'image', isSlip: true, label: { th: '8. สลิปโอนเงิน (ถ่ายรูปหรืออัปจากคลังภาพ)', en: '8. Payment Slip (Camera or Gallery)', zh: '8. 转账凭证（拍照或相册上传）' } },
    { tag: 'SURVEY_PHOTO',       kind: 'image', isSurveyPhoto: true, label: { th: '9. รูปใบประเมินความพึงพอใจ (ถ้ามี — ถ่าย/อัปโหลด)', en: '9. Satisfaction Survey Photo (Optional)', zh: '9. 满意度评价表照片（选填/相册上传）' } }
  ];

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
    checklist: {},
    riskWaiver: {},
    survey: {},
    photos: {},
    cleaningVideo: null,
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
  function collectCurrentDraft() {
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
      discountPct: Number(($('j-discount') && $('j-discount').value) || 0),
      discountNote: ($('j-discount-note') ? $('j-discount-note').value : ''),
      checklist: Object.assign({}, state.checklist),
      surveyMode: state.surveyMode,
      surveyLocked: state.surveyLocked,
      surveyCompleted: state.surveyCompleted,
      survey: state.surveyLocked ? {} : Object.assign({}, state.survey),
      paymentMethod: ($('j-pay-method') ? $('j-pay-method').value : 'TRANSFER'),
      photos: Object.assign({}, state.photos),
      cleaningVideo: state.cleaningVideo,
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
    const savedUid = PCT.getSavedLoginId();
    if (savedUid && $('login-uid')) $('login-uid').value = savedUid;
    initBackButtonGuard();

    $('btn-login').addEventListener('click', doLogin);
    $('login-pin').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
    $('btn-logout').addEventListener('click', () => { PCT.setSession(null); location.reload(); });
    $('btn-config-api').addEventListener('click', openApiConfigModal);
    $('btn-config-api-login').addEventListener('click', openApiConfigModal);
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
        scheduleAutoSave();
      });
    });
    $('j-need-tax').addEventListener('change', e => {
      $('j-tax-box').classList.toggle('hidden', !e.target.checked);
      scheduleAutoSave();
    });
    $('j-plate').addEventListener('change', e => {
      $('job-plate-badge').textContent = e.target.value;
      loadVanStock(e.target.value);
      scheduleAutoSave();
    });
    $('j-category').addEventListener('change', () => {
      renderRiskWaiver();
      renderSurvey();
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
        $('survey-device-box').classList.toggle('hidden', state.surveyMode !== 'device' || state.surveyLocked);
        $('survey-online-box').classList.toggle('hidden', state.surveyMode !== 'online');
        if (state.surveyMode === 'online') renderOnlineSurveyQr();
        else if (!state.surveyLocked && state.sigs.survey) setTimeout(() => state.sigs.survey.resize(true), 60);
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
      SO_CHECKLIST_ITEMS.forEach(c => { state.checklist[c.id] = true; });
      renderChecklist();
      scheduleAutoSave();
    });
    $('btn-export-png').addEventListener('click', () => exportCustomerPng());
    $('btn-copy-bank').addEventListener('click', copyBankNo);
    $('btn-copy-bank-svc').addEventListener('click', copyBankNo);
    $('btn-submit-job').addEventListener('click', submitJob);

    // Van Stock & History Controls
    $('btn-refresh-van').addEventListener('click', loadVanTab);
    $('van-search').addEventListener('input', renderVanStockList);
    $('btn-open-request-tf').addEventListener('click', () => openTransferModal('REQUEST'));
    $('btn-open-return-tf').addEventListener('click', () => openTransferModal('RETURN'));
    $('btn-refresh-jobs').addEventListener('click', loadMyJobs);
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
    renderCatalog();
    renderSelectedItems();
    renderTechTotals();
    renderRiskWaiver();
    renderCustomerView();
    renderSurvey();
    renderChecklist();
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
    if (!uid || !pin) return PCT.toast('Please enter Employee ID and PIN', 'error');
    const btn = $('btn-login');
    btn.disabled = true;
    try {
      const res = await PCT.api('login', { userId: uid, pin });
      if (!res.ok) return PCT.toast(res.error || 'Login failed', 'error');
      PCT.setSession(res.session);
      await enterApp();
    } catch (e) {
      PCT.toast('Connection error: ' + e.message, 'error');
    } finally {
      btn.disabled = false;
    }
  }

  async function enterApp() {
    const sess = PCT.getSession();
    if (!sess) return;
    let boot = await PCT.api('bootstrap');
    if (boot.ok) {
      await PCT_DB.setCache('bootstrap', boot);
    } else {
      const cached = await PCT_DB.getCache('bootstrap');
      if (cached) {
        boot = cached;
        PCT.toast('Offline mode — loaded cached catalog & vehicles', 'warning');
      } else {
        PCT.toast(boot.error || 'Bootstrap failed', 'error');
        return;
      }
    }
    state.boot = boot;

    $('login-view').classList.add('hidden');
    $('app-view').classList.remove('hidden');
    $('bottom-nav').classList.remove('hidden');
    $('btn-kb-back-login').classList.add('hidden');
    $('topbar-user').textContent = `${sess.fullName} (${sess.defaultPlate || PCT.normalizeRole(sess)})`;

    const vehicles = (boot.vehicles && boot.vehicles.length)
      ? boot.vehicles.map(v => v.Plate_No)
      : window.PCT_CONFIG.defaultVehicles;
    $('j-plate').innerHTML = vehicles.map(p => `<option value="${PCT.esc(p)}">${PCT.esc(p)}</option>`).join('');
    if (sess.defaultPlate && vehicles.includes(sess.defaultPlate)) $('j-plate').value = sess.defaultPlate;
    $('job-plate-badge').textContent = $('j-plate').value;

    const comp = boot.company || window.PCT_CONFIG.defaultCompany;
    $('svc-bank-info').innerHTML = `
      <div style="font-size:15px;font-weight:800;color:var(--primary);">${PCT.esc(comp.bankName)}</div>
      <div style="font-size:20px;font-weight:900;letter-spacing:1px;color:#0F172A;margin:4px 0;">${PCT.esc(comp.bankAccountNo)}</div>
      <div style="font-size:13px;color:#334155;">${PCT.esc(comp.bankAccountName || comp.nameTh)}</div>`;
    $('svc-user-info').innerHTML = `
      <strong>${PCT.esc(sess.fullName)}</strong> (${PCT.esc(sess.userId)}) • <span class="badge badge-blue">${PCT.esc(PCT.normalizeRole(sess))}</span><br/>
      Vehicle: <strong>${PCT.esc(sess.defaultPlate || '-')}</strong>`;

    // Initialize Signature Pads with auto-save hook
    state.sigs.waiver = PCT.createSignaturePad($('sig-waiver'), scheduleAutoSave);
    state.sigs.cust = PCT.createSignaturePad($('sig-cust'), scheduleAutoSave);
    state.sigs.tech = PCT.createSignaturePad($('sig-tech'), scheduleAutoSave);
    state.sigs.survey = PCT.createSignaturePad($('sig-survey'), scheduleAutoSave);

    await loadVanStock($('j-plate').value);
    initKnowledgeBase();
    refreshLocalizedUI();

    // Auto-restore last active draft from IndexedDB if available!
    const lastId = localStorage.getItem('pct.v2.activeDraftId');
    if (lastId) {
      const saved = await PCT_DB.getDraft(lastId);
      if (saved) {
        applyDraftToForm(saved);
        PCT.toast(`Restored saved draft: ${saved.soNumber || saved.draftId}`, 'info');
      }
    }
    await updateSyncBar();
    flushSyncQueue(false);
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
  }

  function goStep(step) {
    state.step = step;
    document.querySelectorAll('.job-step').forEach(el => el.classList.add('hidden'));
    $('job-step-' + step).classList.remove('hidden');
    document.querySelectorAll('#job-stepper .step-pill').forEach(p => {
      const n = Number(p.dataset.step);
      p.classList.toggle('active', n === step);
      p.classList.toggle('done', n < step);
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
    if (step === 6) renderChecklist();
    if (step === 7) {
      const tot = computeTotals();
      $('j-final-total-readonly').value = `฿${PCT.fmtMoney(tot.grandTotal)}`;
      updateSubmitPlateText();
      if (!state.photos.SERVICE_CHARGE_IMG) state.photos.SERVICE_CHARGE_IMG = buildCustomerStatementDataUrl();
      if ($('rw-enabled').checked && !state.photos.RISK_WAIVER_IMG) state.photos.RISK_WAIVER_IMG = buildRiskWaiverDataUrl();
      renderPhotoSlots();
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
    btn.disabled = true;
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
      btn.disabled = false;
    }
  }

  /* ============================================================
   * STEP 3: CATALOG, SELECTED ITEMS & DISCOUNT
   * ============================================================ */
  function renderPackageRef() {
    const cat = $('j-category') ? $('j-category').value : 'air';
    const pkgs = ((state.boot && state.boot.packages) || []).filter(p => p.category === cat);
    $('package-ref-list').innerHTML = pkgs.length
      ? pkgs.map(p => `• ${PCT.esc(p.name)} — <strong>${p.includedQty} ${PCT.esc(p.unit)}</strong>`).join('<br/>')
      : '<span style="color:var(--muted);">-</span>';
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
    renderSelectedItems();
    renderTechTotals();
    scheduleAutoSave();
  }

  function openCustomItemModal(targetMode) {
    $('modal-content').innerHTML = `
      <h3 style="margin:0 0 8px;">➕ ${T('s3.custom_btn')}</h3>
      <div class="field"><label>${T('s4.col_item')} *</label><input id="ci-name" type="text" /></div>
      <div class="form-grid">
        <div class="field"><label>${T('s4.col_unit')} (฿) *</label><input id="ci-price" type="number" min="0" step="1" /></div>
        <div class="field"><label>${T('s4.col_qty')} *</label><input id="ci-qty" type="number" min="0.1" step="0.5" value="1" /></div>
      </div>
      <div class="field"><label>Unit</label><input id="ci-unit" type="text" value="ชิ้น" /></div>
      <div class="btn-row" style="justify-content:flex-end;margin-top:12px;">
        <button class="btn btn-ghost" onclick="MobileApp.closeModal()">${T('common.cancel')}</button>
        <button class="btn btn-primary" onclick="MobileApp.confirmCustomItem('${targetMode}')">${T('common.add')}</button>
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
      if (sel.isCustom || sel.itemId === 'CUSTOM') {
        const unitPrice = PCT.round2(Number(sel.customUnitPrice || 0));
        const qty = Number(sel.qty || 0);
        return {
          idx, itemId: 'CUSTOM', isCustom: true,
          name: sel.customName || 'Custom Item',
          unit: sel.customUnit || 'ชิ้น',
          qty, unitPrice, lineTotal: PCT.round2(unitPrice * qty), stockSku: ''
        };
      }
      const c = (state.boot && state.boot.catalog || []).find(x => x.id === sel.itemId);
      if (!c) return null;
      const unitPrice = c.pricingMode === 'accessory50' ? PCT.round2(sel.accessoryBasePrice * 0.5) : Number(c.price || 0);
      const qty = Number(sel.qty || 0);
      return {
        idx, itemId: c.id, name: itemName(c), unit: c.unit,
        qty, unitPrice, lineTotal: PCT.round2(unitPrice * qty), stockSku: c.stockSku || ''
      };
    }).filter(Boolean);

    const subtotal = PCT.round2(lines.reduce((s, l) => s + l.lineTotal, 0));
    const discountPct = discountPctOverride != null
      ? Math.min(100, Math.max(0, Number(discountPctOverride || 0)))
      : Math.min(100, Math.max(0, Number(($('j-discount') && $('j-discount').value) || 0)));
    const discount = PCT.round2(subtotal * (discountPct / 100));
    const beforeVat = PCT.round2(subtotal - discount);
    const vat = PCT.round2(beforeVat * (vatRate / 100));
    const grandTotal = PCT.round2(beforeVat + vat);
    return { lines, subtotal, discountPct, discount, beforeVat, vatRate, vat, grandTotal };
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
          <div><strong>${PCT.esc(l.name)}</strong> ${l.isCustom ? '<span class="badge badge-amber">Custom</span>' : ''}</div>
          <button class="btn btn-ghost btn-sm" style="color:var(--danger);" onclick="MobileApp.removeItem(${l.idx})">✕</button>
        </div>
        <div class="line-controls">
          <span class="locked-price-chip">฿${PCT.fmtMoney(l.unitPrice)} / ${PCT.esc(l.unit)}</span>
          <label style="font-size:12px;">${T('s4.col_qty')}:
            <input type="number" min="0.1" step="0.5" value="${l.qty}" onchange="MobileApp.updateQty(${l.idx}, this.value)" />
          </label>
          <span style="margin-left:auto;font-weight:800;color:var(--primary);">฿${PCT.fmtMoney(l.lineTotal)}</span>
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
    $('cust-meta-info').innerHTML = `
      <strong>Order:</strong> ${PCT.esc($('j-so').value.trim() || '-')} &nbsp;|&nbsp;
      <strong>Date:</strong> ${PCT.esc(PCT.formatDateDMY($('j-date').value))}<br/>
      <strong>Customer:</strong> ${PCT.esc($('j-cust-name').value.trim() || '-')} ${$('j-cust-phone').value ? `(${PCT.esc($('j-cust-phone').value)})` : ''}`;

    $('cust-items-tbody').innerHTML = t.lines.length
      ? t.lines.map(l => `
          <tr>
            <td>${PCT.esc(l.name)}</td>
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

    $('cust-bank-text').innerHTML = `
      <div style="font-size:15px;font-weight:800;color:var(--primary);">${PCT.esc(comp.bankName)}</div>
      <div style="font-size:20px;font-weight:900;letter-spacing:1px;color:#0F172A;margin:4px 0;">${PCT.esc(comp.bankAccountNo)}</div>
      <div style="font-size:13px;color:#334155;">${PCT.esc(comp.bankAccountName || comp.nameTh)}</div>`;
  }

  /* ============================================================
   * STEP 5: CUSTOMER SURVEY + PRIVATE FEEDBACK LOCK
   * ============================================================ */
  function renderSurvey() {
    const pKey = currentProductKey();
    const cfg = RISK_WAIVER_BY_PRODUCT[pKey] || RISK_WAIVER_BY_PRODUCT.air;
    $('survey-cat-badge').textContent = L(cfg.label);
    const qs = SURVEY_QS[state.lang] || SURVEY_QS.th;
    $('survey-container').innerHTML = qs.map((q, idx) => `
      <div class="survey-q">
        <div style="font-size:13px;font-weight:600;">${idx + 1}. ${PCT.esc(q.text)}</div>
        <div class="survey-opts">
          ${q.opts.map(opt => `
            <button type="button" class="survey-opt ${state.survey[q.id] === opt ? 'selected' : ''}"
              onclick="MobileApp.pickSurvey('${q.id}', '${PCT.esc(opt)}')">${PCT.esc(opt)}</button>`).join('')}
        </div>
      </div>`).join('');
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
    const privateNote = ($('survey-private-note').value || '').trim();
    const surveyAnswers = Object.assign({}, state.survey);
    const sigUrl = state.sigs.survey.toDataURL();

    // Immediately lock & clear private feedback from technician UI!
    $('survey-private-note').value = '';
    state.surveyLocked = true;
    state.surveyCompleted = true;
    state.survey = {}; // Clear from visible tech state
    state.sigs.survey.clear();
    updateSurveyLockUI();

    const fbPayload = {
      soNumber: so,
      serviceDate: $('j-date').value || PCT.todayStr(),
      plateNo: $('j-plate').value,
      category: currentProductKey(),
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
   * STEP 6: CHECKLIST
   * ============================================================ */
  function renderChecklist() {
    $('checklist-container').innerHTML = SO_CHECKLIST_ITEMS.map(item => `
      <label class="check-item">
        <input type="checkbox" ${state.checklist[item.id] ? 'checked' : ''} onchange="MobileApp.toggleCheck('${item.id}', this.checked)" />
        <span>${PCT.esc(L(item))}</span>
      </label>`).join('');
  }

  /* ============================================================
   * STEP 7: DUAL CAMERA + GALLERY UPLOAD & LOCK-FREE SUBMIT
   * ============================================================ */
  function renderPhotoSlots() {
    $('photo-slots-grid').innerHTML = PHOTO_SLOTS.map(slot => {
      const label = L(slot.label);
      if (slot.kind === 'video') {
        const vid = state.cleaningVideo;
        return `
          <div class="photo-slot ${vid ? 'has-img' : ''}">
            <div style="font-size:12px;font-weight:700;">🎬 ${PCT.esc(label)}</div>
            ${vid ? `
              <video src="${vid.dataUrl}" controls playsinline class="photo-thumb" style="background:#000;"></video>
              <div style="font-size:11px;color:var(--success);font-weight:600;">${vid.sizeMB} MB (${PCT.esc(vid.name)})</div>
            ` : '<div style="font-size:11px;color:var(--muted);">MP4 / MOV ≤ 20 MB</div>'}
            <div style="display:flex;gap:6px;">
              <label class="btn btn-outline btn-sm" style="cursor:pointer;flex:1;">
                🎥 ${T('s7.btn_camera')}
                <input type="file" accept="video/*" capture="environment" style="display:none;" onchange="MobileApp.onVideoSelected(this)" />
              </label>
              <label class="btn btn-ghost btn-sm" style="cursor:pointer;flex:1;">
                🖼️ ${T('s7.btn_gallery')}
                <input type="file" accept="video/*" style="display:none;" onchange="MobileApp.onVideoSelected(this)" />
              </label>
            </div>
          </div>`;
      }

      const img = state.photos[slot.tag];
      const autoBtn = slot.autoFrom === 'statement'
        ? `<button type="button" class="btn btn-ghost btn-sm" onclick="MobileApp.regenSystemImage('statement')">🔄</button>`
        : (slot.autoFrom === 'waiver'
          ? `<button type="button" class="btn btn-ghost btn-sm" onclick="MobileApp.regenSystemImage('waiver')">🔄</button>` : '');

      return `
        <div class="photo-slot ${img ? 'has-img' : ''}">
          <div style="font-size:12px;font-weight:700;">${PCT.esc(label)}</div>
          ${img ? `<img src="${img}" class="photo-thumb" alt="${slot.tag}" />` : ''}
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <label class="btn ${img ? 'btn-ghost' : 'btn-outline'} btn-sm" style="cursor:pointer;flex:1;">
              ${T('s7.btn_camera')}
              <input type="file" accept="image/*" capture="environment" style="display:none;" onchange="MobileApp.onPhotoSelected('${slot.tag}', this)" />
            </label>
            <label class="btn ${slot.isSlip || slot.isSurveyPhoto ? 'btn-primary' : 'btn-ghost'} btn-sm" style="cursor:pointer;flex:1;">
              ${T('s7.btn_gallery')}
              <input type="file" accept="image/*" style="display:none;" onchange="MobileApp.onPhotoSelected('${slot.tag}', this)" />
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
      return PCT.toast(`Video too large (${sizeMB} MB > 20 MB)`, 'error');
    }
    const reader = new FileReader();
    reader.onload = e => {
      const ext = (file.name.split('.').pop() || 'mp4').toLowerCase();
      state.cleaningVideo = { dataUrl: e.target.result, ext, sizeMB, name: file.name };
      renderPhotoSlots();
      scheduleAutoSave();
    };
    reader.readAsDataURL(file);
  }

  async function onPhotoSelected(tag, input) {
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      state.photos[tag] = await PCT.compressImageFile(file, 1100, 0.72);
      renderPhotoSlots();
      scheduleAutoSave();
    } catch (e) {
      PCT.toast('Image error: ' + e.message, 'error');
    }
  }

  function regenSystemImage(which) {
    if (which === 'statement') state.photos.SERVICE_CHARGE_IMG = buildCustomerStatementDataUrl();
    else if (which === 'waiver') state.photos.RISK_WAIVER_IMG = buildRiskWaiverDataUrl();
    renderPhotoSlots();
    scheduleAutoSave();
    PCT.toast('Regenerated system image!', 'success');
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
    const custPhone = override ? override.customerPhone : ($('j-cust-phone').value.trim() || '');
    const rawNote = override ? (override.discountNote || '') : ($('j-discount-note') ? $('j-discount-note').value.trim() : '');
    const cleanNote = String(rawNote || '').replace(/^\[ลด\s*[\d.]+%\]\s*/, '').trim();

    const W = 1000;
    const rowH = 44;
    const tmpC = document.createElement('canvas');
    const tmpCtx = tmpC.getContext('2d');
    tmpCtx.font = '15px sans-serif';
    const noteLines = cleanNote ? wrapCanvasText(tmpCtx, cleanNote, W - 110).slice(0, 6) : [];
    const noteBoxH = noteLines.length ? (44 + noteLines.length * 24) : 0;

    const H = 680 + Math.max(1, t.lines.length) * rowH + (noteBoxH ? noteBoxH + 18 : 0);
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
      ctx.fillText(String(l.name).slice(0, 44), 44, y);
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

    ctx.fillStyle = '#334155'; ctx.font = 'bold 16px sans-serif';
    ctx.fillText(`${comp.bankName} — ${comp.bankAccountNo} (${comp.bankAccountName || comp.nameTh})`, 36, y);

    if (!override && state.sigs.cust && !state.sigs.cust.isEmpty()) {
      ctx.drawImage($('sig-cust'), 36, y + 20, 300, 100);
    }
    return c.toDataURL('image/png');
  }

  function exportCustomerPng(override) {
    const url = buildCustomerStatementDataUrl(override);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PCT_Summary_${(override ? override.soNumber : $('j-so').value.trim()) || 'ORDER'}.png`;
    a.click();
    PCT.toast('Saved summary image!', 'success');
  }

  async function executeJobUploadAndSubmit(payload, mediaList, onProgress) {
    let finalPayload = Object.assign({}, payload);
    const up = await PCT.uploadMediaList(mediaList, {
      soNumber: payload.soNumber,
      serviceDate: payload.serviceDate
    }, onProgress);

    if (up.ok) {
      finalPayload.driveFolderId = up.folderId;
      finalPayload.driveFolderUrl = up.folderUrl;
      finalPayload.uploadedPhotos = Object.values(up.results).filter(r => !r.tag.startsWith('SIG_'));
      if (up.results.SLIP) finalPayload.slipDriveUrl = up.results.SLIP.url;
      if (up.results.SURVEY_PHOTO) finalPayload.surveyPhotoUrl = up.results.SURVEY_PHOTO.url;
      if (up.results.SIG_CUST) finalPayload.sigCustUrl = up.results.SIG_CUST.url;
      if (up.results.SIG_TECH) finalPayload.sigTechUrl = up.results.SIG_TECH.url;
      if (up.results.SIG_WAIVER) finalPayload.sigWaiverUrl = up.results.SIG_WAIVER.url;
    } else if (up.unsupported) {
      // Backwards-compatible fallback for v1 GAS script
      finalPayload.photos = mediaList.filter(m => !m.tag.startsWith('SIG_')).map(m => ({ tag: m.tag, label: m.label, type: m.type, dataUrl: m.dataUrl }));
      const slip = mediaList.find(m => m.tag === 'SLIP');
      if (slip) finalPayload.slipDataUrl = slip.dataUrl;
    } else {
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

    if (!state.photos.SERVICE_CHARGE_IMG) state.photos.SERVICE_CHARGE_IMG = buildCustomerStatementDataUrl();
    if ($('rw-enabled').checked && !state.photos.RISK_WAIVER_IMG) state.photos.RISK_WAIVER_IMG = buildRiskWaiverDataUrl();

    const tot = computeTotals();
    const discNote = (tot.discountPct > 0 ? `[ลด ${tot.discountPct}%] ` : '') + ($('j-discount-note').value.trim() || '');
    const mediaList = [];
    PHOTO_SLOTS.forEach(s => {
      if (s.kind === 'video') {
        if (state.cleaningVideo) {
          mediaList.push({ tag: s.tag, label: L(s.label), type: 'video', ext: state.cleaningVideo.ext, dataUrl: state.cleaningVideo.dataUrl });
        }
      } else if (state.photos[s.tag]) {
        mediaList.push({ tag: s.tag, label: L(s.label), type: 'image', dataUrl: state.photos[s.tag] });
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
      customerPhone: $('j-cust-phone').value.trim(),
      customerTaxId: $('j-need-tax').checked ? $('j-cust-taxid').value.trim() : '',
      customerBranch: $('j-need-tax').checked ? $('j-cust-branch').value.trim() : '',
      customerAddress: $('j-need-tax').checked ? $('j-cust-addr').value.trim() : '',
      items: state.selectedItems,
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
      checklistPassed: SO_CHECKLIST_ITEMS.every(c => state.checklist[c.id]),
      surveyCategory: currentProductKey(),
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
    state.checklist = {};
    state.riskWaiver = {};
    state.survey = {};
    state.surveyLocked = false;
    state.surveyCompleted = false;
    state.photos = {};
    state.cleaningVideo = null;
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
    $('j-so').value = d.soNumber || d.SO_Number || '';
    $('j-date').value = d.serviceDate || d.Service_Date || PCT.todayStr();
    if (d.plateNo || d.Plate_No) $('j-plate').value = d.plateNo || d.Plate_No;
    $('job-plate-badge').textContent = $('j-plate').value;
    if (d.category || d.Category) $('j-category').value = d.category || d.Category;
    $('j-cust-name').value = d.customerName || d.Customer_Name || '';
    $('j-cust-phone').value = d.customerPhone || d.Customer_Phone || '';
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
    $('j-discount').value = Number(d.discountPct || 0);
    $('j-discount-note').value = d.discountNote || '';
    state.checklist = Object.assign({}, d.checklist || {});
    state.surveyLocked = Boolean(d.surveyLocked);
    state.surveyCompleted = Boolean(d.surveyCompleted);
    state.photos = Object.assign({}, d.photos || {});
    state.cleaningVideo = d.cleaningVideo || null;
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
    const list = state.vanStock.filter(s => !q || `${s.Stock_SKU} ${s.Item_Name}`.toLowerCase().includes(q));
    $('van-stock-list').innerHTML = list.map(s => {
      const cur = Number(s.Current_On_Van || 0);
      const cap = Math.max(1, Number(s.Max_Cap || 1));
      const pct = Math.min(100, Math.round((cur / cap) * 100));
      const cls = cur <= 0 ? 'zero' : (pct < 30 ? 'low' : '');
      return `
        <div class="line-card">
          <div class="line-head">
            <div><strong>${PCT.esc(s.Item_Name)}</strong> <span style="font-size:11px;color:var(--muted);">(${PCT.esc(s.Stock_SKU)})</span></div>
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
    const plate = $('j-plate').value;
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
      const d = String(dateGetter(item) || PCT.todayStr()).slice(0, 10);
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
            serviceDate: cd.Service_Date,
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
        if (dFilter && String(d.serviceDate || '').slice(0, 10) !== dFilter) return false;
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
      if (dFilter && String(j.Service_Date || '').slice(0, 10) !== dFilter) return false;
      if (q && !`${j.SO_Number} ${j.Job_ID} ${j.Customer_Name} ${j.Plate_No}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const stMap = {
      PENDING_REVIEW: ['badge-amber', 'PENDING_REVIEW'],
      APPROVED: ['badge-blue', 'APPROVED'],
      INVOICED: ['badge-green', 'INVOICED'],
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
        return `
          <div class="line-card">
            <div class="line-head">
              <div>
                <strong>${PCT.esc(j.SO_Number)}</strong> <span style="font-size:11px;color:var(--muted);">(${PCT.esc(j.Job_ID)})</span><br/>
                <span style="font-size:12px;">${PCT.esc(j.Customer_Name || '-')} • ${PCT.esc(j.Plate_No)}</span>
              </div>
              <span class="badge ${st[0]}">${st[1]}</span>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:13px;">
              <span>${(j.items || []).length} items ${j.Linked_Doc_No ? `• <strong>${PCT.esc(j.Linked_Doc_No)}</strong>` : ''}</span>
              <strong style="color:var(--primary);font-size:15px;">฿${PCT.fmtMoney(j.Grand_Total)}</strong>
            </div>
            <div class="btn-row" style="margin-top:8px;justify-content:flex-end;">
              <button class="btn btn-ghost btn-sm" onclick="MobileApp.previewSubmittedJobSummary(${realIdx})">${T('hist.show_cust')}</button>
              ${canEdit ? `<button class="btn btn-outline btn-sm" onclick="MobileApp.openEditJobModal(${realIdx})">${T('hist.edit_btn')}</button>` : ''}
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
   * EDIT JOB MODAL + SHOW UPDATED CUSTOMER PRICE SUMMARY (Tech #3)
   * ============================================================ */
  function openEditJobModal(idx) {
    const j = state.myJobs[idx];
    if (!j) return;
    state.editDraft = {
      jobId: j.Job_ID,
      soNumber: j.SO_Number,
      serviceDate: j.Service_Date,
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
      `<option value="${PCT.esc(c.id)}">[${PCT.esc(c.category)}] ${PCT.esc(itemName(c))} (฿${c.price != null ? PCT.fmtMoney(c.price) : '50%'}/${PCT.esc(c.unit)})</option>`
    ).join('');

    $('modal-content').innerHTML = `
      <h3 style="margin:0 0 6px;">🔑 ${T('hist.edit_btn')}: ${PCT.esc(d.soNumber)}</h3>
      <div class="field">
        <label style="color:var(--danger);">6-Digit Admin Edit Code *</label>
        <input id="ed-code" type="text" inputmode="numeric" maxlength="6" value="${PCT.esc(d.editCode || '')}" oninput="MobileApp.syncEditMeta()" placeholder="482910" style="font-size:18px;font-weight:700;letter-spacing:4px;text-align:center;" />
      </div>
      <div class="form-grid">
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
        <div style="text-align:center;margin-top:10px;">
          <img src="assets/qr-payment.jpg?v=3" style="max-width:190px;border-radius:10px;border:1px solid #E2E8F0;" alt="QR" />
          <div style="font-size:12px;font-weight:700;color:var(--primary);margin-top:4px;">${PCT.esc(comp.bankName)} • ${PCT.esc(comp.bankAccountNo)}</div>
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
      customerPhone: j.Customer_Phone,
      discountNote: String(j.Discount_Note || '').replace(/^\[ลด\s*[\d.]+%\]\s*/, ''),
      discountPct: Number(j.Subtotal) > 0 ? PCT.round2((Number(j.Discount_Amount || 0) / Number(j.Subtotal)) * 100) : 0,
      items: (j.items || []).map(it => ({
        itemId: it.Item_ID,
        isCustom: String(it.Item_ID) === 'CUSTOM',
        customName: it.Item_Name,
        customUnit: it.Unit,
        customUnitPrice: Number(it.Locked_Unit_Price || 0),
        qty: Number(it.Qty || 1),
        accessoryBasePrice: it.Item_ID === 'air-48' || it.Item_ID === 'washer-44' ? Number(it.Locked_Unit_Price || 0) * 2 : 0
      }))
    });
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
    const tot = computeTotals(state.editDraft.items, state.editDraft.discountPct);
    state.editDraft.computedDiscountAmt = tot.discount;
    $('ed-items-list').innerHTML = tot.lines.map(l => `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:6px 2px;border-bottom:1px solid #F1F5F9;font-size:12px;">
        <div style="flex:1;"><strong>${PCT.esc(l.name)}</strong><br/><span style="color:var(--muted);">฿${PCT.fmtMoney(l.unitPrice)}/${PCT.esc(l.unit)} = <strong>฿${PCT.fmtMoney(l.lineTotal)}</strong></span></div>
        <input type="number" min="0.1" step="0.5" value="${l.qty}" onchange="MobileApp.updateEditQty(${l.idx}, this.value)" style="width:66px;padding:5px;border:1px solid #CBD5E1;border-radius:6px;text-align:right;" />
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
    const editCode = $('ed-code').value.trim();
    if (!editCode) return PCT.toast('Enter 6-digit edit code', 'error');
    const items = (state.editDraft ? state.editDraft.items : []).filter(i => Number(i.qty) > 0);
    const discPct = Math.min(100, Math.max(0, Number($('ed-disc').value || 0)));
    const discAmt = state.editDraft ? Number(state.editDraft.computedDiscountAmt || 0) : 0;
    const res = await PCT.api('verifyAndEditJob', {
      jobId, editCode,
      customerName: $('ed-cname').value.trim(),
      customerPhone: $('ed-cphone').value.trim(),
      items,
      extraDiscount: discAmt,
      discountNote: (discPct > 0 ? `[ลด ${discPct}%] ` : '') + $('ed-dnote').value.trim()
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

  function initKnowledgeBase() {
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
      <h3 style="margin:0 0 8px;">🔗 Google Apps Script URL</h3>
      <div class="field"><label>Web App URL (/exec)</label><input id="cfg-api-url" type="url" value="${PCT.esc(curr)}" /></div>
      <div class="btn-row" style="justify-content:flex-end;">
        <button class="btn btn-ghost" onclick="MobileApp.closeModal()">${T('common.cancel')}</button>
        <button class="btn btn-primary" onclick="MobileApp.saveApiUrl()">${T('common.save')}</button>
      </div>`;
    $('modal-root').classList.remove('hidden');
  }

  function saveApiUrl() { PCT.setApiUrl($('cfg-api-url').value.trim()); PCT.setSession(null); location.reload(); }

  function openQrZoom(kind) {
    const comp = (state.boot && state.boot.company) || window.PCT_CONFIG.defaultCompany;
    let html = '';
    if (kind === 'payment' || kind === 'payment_svc') {
      html = `
        <h3 style="margin:0 0 6px;color:var(--primary);">${T('s4.qr_title')}</h3>
        <img src="assets/qr-payment.jpg?v=3" class="qr-lightbox-img" alt="QR" />
        <div style="font-weight:800;color:var(--primary);">${PCT.esc(comp.bankName)}</div>
        <div style="font-size:20px;font-weight:900;">${PCT.esc(comp.bankAccountNo)}</div>
        <button class="btn btn-primary btn-block" style="margin-top:12px;" onclick="MobileApp.closeQrZoom()">${T('common.close')}</button>`;
    } else if (kind === 'line') {
      html = `
        <h3 style="margin:0 0 6px;color:#06C755;">LINE OA: @703mukgs</h3>
        <img src="assets/qr-line-oa.png?v=2" class="qr-lightbox-img" alt="LINE" />
        <button class="btn btn-primary btn-block" style="margin-top:12px;" onclick="MobileApp.closeQrZoom()">${T('common.close')}</button>`;
    } else if (kind === 'survey') {
      const svg = $('online-survey-qr') ? $('online-survey-qr').innerHTML : '';
      html = `
        <h3 style="margin:0 0 6px;color:var(--primary);">${T('s5.title')}</h3>
        <div class="qr-lightbox-svg">${svg}</div>
        <button class="btn btn-primary btn-block" style="margin-top:12px;" onclick="MobileApp.closeQrZoom()">${T('common.close')}</button>`;
    }
    $('qr-lightbox-body').innerHTML = html;
    $('qr-lightbox').classList.remove('hidden');
  }

  function closeQrZoom() { $('qr-lightbox').classList.add('hidden'); }
  function closeModal() { $('modal-root').classList.add('hidden'); }

  window.MobileApp = {
    goStep, startFreshDraft, preSaveCase, addItem, openCustomItemModal, confirmCustomItem, setDiscountPct,
    updateQty(idx, val) {
      if (state.selectedItems[idx]) state.selectedItems[idx].qty = Math.max(0.1, Number(val || 1));
      renderSelectedItems(); renderTechTotals(); scheduleAutoSave();
    },
    removeItem(idx) { state.selectedItems.splice(idx, 1); renderSelectedItems(); renderTechTotals(); scheduleAutoSave(); },
    toggleRisk(id, checked) { state.riskWaiver[id] = checked; scheduleAutoSave(); },
    toggleCheck(id, checked) { state.checklist[id] = checked; scheduleAutoSave(); },
    pickSurvey(qid, val) { state.survey[qid] = val; renderSurvey(); scheduleAutoSave(); },
    showLineOaPostScreen,
    clearSig(k) { if (state.sigs[k]) state.sigs[k].clear(); },
    onPhotoSelected, onVideoSelected, regenSystemImage, exportCustomerPng,
    submitTransfer, confirmReceipt,
    resumeDraft, removeLocalDraft,
    openEditJobModal, syncEditMeta, renderEditItems, addEditItem, submitEditJob,
    previewEditCustomerSummary, previewSubmittedJobSummary,
    updateEditQty(idx, val) { if (state.editDraft && state.editDraft.items[idx]) state.editDraft.items[idx].qty = Math.max(0.1, Number(val || 1)); renderEditItems(); },
    removeEditItem(idx) { if (state.editDraft) { state.editDraft.items.splice(idx, 1); renderEditItems(); } },
    saveApiUrl, openQrZoom, openSpecPhotoZoom, closeQrZoom, closeModal
  };

  document.addEventListener('DOMContentLoaded', init);
})();
