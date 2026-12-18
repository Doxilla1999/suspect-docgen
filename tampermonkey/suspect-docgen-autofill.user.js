// ==UserScript==
// @name         suspect-docgen auto-fill (DOPA + e-Saraban)
// @namespace    suspect-docgen
// @version      1.4
// @description  กรอกข้อมูลอัตโนมัติจากเว็บแอป suspect-docgen ลงเว็บ arrest.dopa.go.th และ saraban.police.go.th (ไม่กดบันทึก/ส่งให้)
// @match        https://arrest.dopa.go.th/*
// @match        https://saraban.police.go.th/saraban/*
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  function setVal(id, val) {
    const el = document.getElementById(id);
    if (!el || !val) return false;
    // ใช้ native setter ตรงๆ (ไม่ผ่าน el.value ปกติ) เพราะบางฟิลด์ของเว็บนี้ (เช่น place_date)
    // ถูกควบคุมด้วย framework ฝั่งหน้าเว็บ ซึ่งจะเซ็ตค่าทับกลับถ้าไม่ทำแบบนี้
    const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value') && Object.getOwnPropertyDescriptor(proto, 'value').set;
    if (nativeSetter) nativeSetter.call(el, val); else el.value = val;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
    return true;
  }

  function selectByText(selectEl, text) {
    if (!selectEl || !text) return false;
    const opt = [...selectEl.options].find(o => o.textContent.trim() === text.trim());
    if (!opt) return false;
    selectEl.value = opt.value;
    selectEl.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  function waitForOptions(selectEl, timeoutMs) {
    return new Promise(resolve => {
      if (selectEl.options.length > 1) return resolve(true);
      const obs = new MutationObserver(() => {
        if (selectEl.options.length > 1) { obs.disconnect(); resolve(true); }
      });
      obs.observe(selectEl, { childList: true });
      setTimeout(() => { obs.disconnect(); resolve(selectEl.options.length > 1); }, timeoutMs);
    });
  }

  // ---------- หน้า detainee/ ("แจ้งการควบคุมตัว" — ขั้นตอนที่ 1) ----------
  async function fillDopaStep1(data) {
    const notes = [];

    setVal('place_name', data.place_name);
    setVal('place_date', data.place_date);

    const pSel = document.getElementById('place_pcode');
    if (pSel && data.province_code) {
      const ok = selectByText(pSel, data.province_name) ||
        (pSel.value = data.province_code, pSel.dispatchEvent(new Event('change', { bubbles: true })), true);
      if (ok && typeof dochange === 'function') {
        dochange('amphoe', data.province_code);
        const aSel = document.getElementById('place_acode');
        if (aSel) {
          await waitForOptions(aSel, 4000);
          if (selectByText(aSel, data.amphoe_name)) {
            const tSel = document.getElementById('place_tcode');
            if (tSel) {
              await waitForOptions(tSel, 4000);
              if (!selectByText(tSel, data.tambon_name)) {
                notes.push('เลือก "ตำบล" เองด้วยนะครับ (ระบบไม่เติมตัวเลือกให้อัตโนมัติ หรือหาชื่อตำบลไม่เจอในรายการ)');
              }
            }
          } else {
            notes.push('เลือก "อำเภอ" และ "ตำบล" เองด้วยนะครับ (หาชื่ออำเภอไม่เจอในรายการที่โหลดมา)');
          }
        }
      } else {
        notes.push('เลือก "อำเภอ" และ "ตำบล" เองด้วยนะครับ');
      }
    }

    // 1.2 เจ้าหน้าที่ของรัฐผู้รับผิดชอบ (ม.22) — มากับข้อมูลที่คัดลอกจากเว็บแอป (ตั้งค่าไว้ในเครื่องผู้ใช้)
    // ห้ามเขียนเลขบัตร/เบอร์โทรของใครลงในสคริปต์นี้ — ไฟล์นี้อยู่บน GitHub สาธารณะ
    const RESPONSIBLE_OFFICER = data.responsible_officer;
    const otherRadio = document.getElementById('other');
    if (!RESPONSIBLE_OFFICER || !RESPONSIBLE_OFFICER.pid) {
      notes.push('กรอก "1.2 เจ้าหน้าที่ของรัฐผู้รับผิดชอบ (ม.22)" เองด้วยนะครับ (ยังไม่ได้ตั้งค่าในเว็บแอป หน้า DOPA)');
    } else if (otherRadio) {
      otherRadio.checked = true;
      otherRadio.dispatchEvent(new Event('change', { bubbles: true }));
      if (typeof check1_1 === 'function') check1_1(otherRadio);
      setVal('com_pid', RESPONSIBLE_OFFICER.pid);
      setVal('com_title', RESPONSIBLE_OFFICER.title);
      setVal('com_fname', RESPONSIBLE_OFFICER.fname);
      setVal('com_lname', RESPONSIBLE_OFFICER.lname);
      setVal('com_position', RESPONSIBLE_OFFICER.position);
      setVal('com_org', RESPONSIBLE_OFFICER.org);
      setVal('com_tel', RESPONSIBLE_OFFICER.tel);
    } else {
      notes.push('กรอก "1.2 เจ้าหน้าที่ของรัฐผู้รับผิดชอบ (ม.22)" เองด้วยนะครับ (หาปุ่มตัวเลือกไม่เจอ)');
    }

    let msg = 'กรอกข้อมูลที่ทำได้อัตโนมัติแล้ว — ตรวจสอบทุกช่องก่อนกด "เพิ่มสถานที่" เสมอ';
    if (notes.length) msg += '\n\n' + notes.join('\n');
    alert(msg);
  }

  // ---------- หน้า "บันทึกการแจ้งการควบคุมตัว" (ขั้นตอนที่ 2 — ต่อจากกด "เพิ่มสถานที่") ----------
  // URL ยังอยู่ใต้ /detainee/ เหมือนหน้าแรก จึงดูจากฟอร์มแทน: มี caught_date (สถานที่จับจากหน้าแรก) + รายชื่อ fname[]
  function isDopaStep2() {
    return !!document.getElementById('caught_date') && document.getElementsByName('fname[]').length > 0;
  }

  // ตั้งค่าให้ element ตรง ๆ (ช่องของคนที่ 2 เป็นต้นไปไม่มี id) — ค่าว่างก็ตั้งให้ เพื่อไม่ให้ข้อมูลจากการกดครั้งก่อนค้าง
  function setEl(el, val) {
    if (!el) return;
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, val || '');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  async function waitFor(fn, timeoutMs) {
    const end = Date.now() + timeoutMs;
    for (;;) {
      const r = fn();
      if (r) return r;
      if (Date.now() > end) return null;
      await new Promise(res => setTimeout(res, 100));
    }
  }

  // จังหวัด → อำเภอ → ตำบล: หน้าเว็บโหลดรายการถัดไปมาแทน <select> ทั้งตัวในกล่อง id นั้น ต้องรอทีละชั้น
  async function cascade(boxIds, names) {
    for (let n = 0; n < boxIds.length; n++) {
      if (!names[n]) return true;   // ไม่มีข้อมูล = ปล่อยให้เลือกเอง ไม่ถือว่าพลาด
      const find = () => {
        const sel = document.querySelector('#' + boxIds[n] + ' select');
        if (!sel) return null;
        const opt = [...sel.options].find(o => o.textContent.trim() === names[n]);
        return opt && { sel, opt };
      };
      const hit = await waitFor(find, 5000);
      if (!hit) return false;
      const below = boxIds[n + 1] && document.querySelector('#' + boxIds[n + 1] + ' select');
      hit.sel.value = hit.opt.value;
      hit.sel.dispatchEvent(new Event('change', { bubbles: true }));
      // รอให้รายการชั้นล่างถูกเปลี่ยนเป็นของใหม่ก่อน กันไปเลือกจากรายการเก่า
      if (below && names[n + 1]) await waitFor(() => document.querySelector('#' + boxIds[n + 1] + ' select') !== below, 5000);
    }
    return true;
  }

  function pickRadio(scope, namePrefix, value) {
    const r = [...scope.querySelectorAll('input[type=radio]')].find(x => x.name.startsWith(namePrefix) && x.value === value);
    if (!r) return;
    r.checked = true;
    r.dispatchEvent(new Event('change', { bubbles: true }));
  }

  async function fillDopaStep2(data) {
    const people = data.detainees || [];
    if (!people.length) {
      alert('ข้อมูลที่คัดลอกมาไม่มีรายชื่อผู้ถูกจับ — กลับไปแนบบันทึกจับกุมในเว็บแอป แล้วกด "คัดลอกข้อมูลสำหรับ DOPA" ใหม่');
      return;
    }
    // สถานที่/เวลาที่บันทึกไว้จากหน้าแรกต้องเป็นเหตุเดียวกับข้อมูลที่คัดลอกมา ไม่งั้นจะใส่ชื่อผิดคดี
    const onPage = (document.getElementById('caught_date').getAttribute('value') || '').replace(' ', 'T').slice(0, 16);
    const copied = (data.place_date || '').slice(0, 16);
    if (onPage && copied && onPage !== copied &&
      !confirm('⚠️ วันเวลาที่จับไม่ตรงกัน อาจเป็นคนละคดี\n\nในหน้านี้: ' + onPage.replace('T', ' ') + '\nที่คัดลอกมา: ' + copied.replace('T', ' ') + '\n\nจะกรอกต่อไหม?')) return;

    const notes = [];
    const c = data.custody || {};
    const proDate = document.getElementsByName('pro_date')[0];
    if (proDate && proDate._flatpickr && c.date) proDate._flatpickr.setDate(c.date, true);
    else setEl(proDate, c.date);
    setEl(document.getElementById('pro_place'), c.place);
    if (!c.date) notes.push('• วันเวลาที่นำตัวไปควบคุม');
    if (!await cascade(['province_c_0', 'amphoe_c_0', 'tambol_c_0'], [c.province, c.amphoe, c.tambon]) || !c.tambon) notes.push('• จังหวัด/อำเภอ/ตำบล ของสถานที่ควบคุมตัว');

    // ช่องของคนที่ 1 มีอยู่แล้ว คนต่อ ๆ ไปใช้ฟังก์ชัน "เพิ่มผู้ถูกควบคุมตัว" ของหน้าเว็บเอง
    const added = () => [...document.querySelectorAll('#add_btn > div')];
    while (added().length < people.length - 1 && typeof add_input === 'function') add_input();
    const form = document.getElementById('form1') || document;
    for (let n = 0; n < people.length; n++) {
      const p = people[n];
      const scope = n === 0 ? form : added()[n - 1];
      const who = 'คนที่ ' + (n + 1) + ' ' + (p.fname || '');
      if (!scope) { notes.push('• ' + who + ': เพิ่มช่องไม่ได้ กรอกเอง'); continue; }
      const field = name => scope.querySelector('[name="' + name + '[]"]');   // คนที่ 1 อยู่ก่อนช่องที่เพิ่ม จึงได้ตัวแรกเสมอ
      const radio = scope.querySelector('input[type=radio][name^="idType"]');
      const idx = radio ? radio.name.replace('idType', '') : String(n);

      const idFields = { 1: 'pid', 2: 'pp', 3: 'outlander', 4: 'other' };
      Object.values(idFields).forEach(f => setEl(field(f), ''));
      if (p.idType && p.idNumber) {
        pickRadio(scope, 'idType', p.idType);
        setEl(field(idFields[p.idType]), p.idNumber);
      } else {
        scope.querySelectorAll('input[type=radio][name^="idType"]').forEach(r => { if (n > 0 || r.name === 'idType0') r.checked = false; });
        notes.push('• ' + who + ': ไม่มีเลขเอกสาร (เว้นไว้)');
      }
      setEl(field('title'), p.title);
      setEl(field('fname'), p.fname);
      setEl(field('lname'), p.lname);
      if (field('age')) setEl(field('age'), p.age);
      setEl(field('tel'), (p.tel || '').replace(/\D/g, ''));
      setEl(field('addr'), p.addr);
      if (p.province && !await cascade(['province_' + idx, 'amphoe_' + idx, 'tambol_' + idx], [p.province, p.amphoe, p.tambon])) notes.push('• ' + who + ': จังหวัด/อำเภอ/ตำบล ของที่อยู่');
      setEl(field('accusation'), p.charge);
      setEl(field('behavior'), p.behavior);
      // เลือก "ไม่มีเหตุสุดวิสัย เพราะบันทึกภาพและเสียงไว้" เฉพาะเมื่อบันทึกจับกุมเขียนไว้อย่างนั้น
      if (p.recorded) pickRadio(scope, 'dont_have', '0');
      else notes.push('• ' + who + ': เลือกเรื่องการบันทึกภาพและเสียง');
    }
    if (added().length > people.length - 1) notes.push('• หน้านี้มีช่องผู้ถูกจับเกินมา ' + (added().length - people.length + 1) + ' ช่อง กด "ลบ" ช่องที่เกิน');
    notes.push('• แนบรูปผู้ถูกจับทุกคน อย่างน้อยคนละ 1 รูป (.png .jpg .jpeg)');
    alert('กรอกให้แล้ว ' + people.length + ' คน — ตรวจทุกช่องก่อนกด "บันทึกข้อมูลการแจ้ง" เอง\n\nที่ต้องทำเอง/เช็ค:\n' + notes.join('\n'));
  }

  // ---------- e-Saraban: หน้า "สร้าง/หนังสือส่งภายใน" (ฟอร์ม #adddocform) ----------
  // ฟอร์มนี้ใช้ jQuery ธรรมดา เซ็ตค่าลง input ตรงๆ ได้
  // ไม่แตะ: เลขที่เอกสาร (txtwid/txtregno) ระบบ/ผู้ใช้จัดการเอง, วันที่ (ระบบเติมวันปัจจุบันให้แล้ว),
  //         dropdown ชั้นความเร็ว/ความลับ/หมวดหนังสือ (ค่าเฉพาะหน่วยงาน) และไม่กดปุ่ม "สร้าง"
  // dropdown ในฟอร์มเป็น select2 — เซ็ตผ่าน jQuery ถ้ามี เพื่อให้ตัว dropdown และ handler ของหน้าเว็บ
  // อัปเดตเหมือนคนเลือกเอง; เลือกได้ทั้งจากรหัส (value) หรือข้อความที่แสดง (text)
  function selectOption(selectId, { value, text }) {
    const sel = document.getElementById(selectId);
    if (!sel) return false;
    const opt = [...sel.options].find(o => value !== undefined ? o.value === value : o.textContent.trim() === text);
    if (!opt) return false;
    if (window.jQuery) window.jQuery(sel).val(opt.value).trigger('change');
    else { sel.value = opt.value; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    return true;
  }

  // หมวดหนังสือสำหรับส่งตรวจปัสสาวะ = "หนังสือส่งภายนอก" ตัวแรกถัดจาก "หนังสือส่งภายใน" ใน dropdown
  // ชื่อซ้ำกันหลายรายการ จึงต้องอ้างด้วยรหัส (ค่าที่หน่วยตั้งเอง ถ้ารายการเปลี่ยนจะไม่เจอ ให้เลือกเองแทน)
  const SARABAN_BOOKGROUP_EXTERNAL = '0043';

  // ช่องที่สถานีกำหนดให้กรอกสำหรับส่งตรวจปัสสาวะ — นอกเหนือจากนี้ปล่อยว่าง/ใช้ค่าที่ระบบเติมให้
  // (จาก, ลงวันที่, เลขที่เอกสาร ระบบเติมเอง / รายละเอียด อ้างถึง สิ่งที่ส่งมาด้วย ฯลฯ เว้นว่าง)
  async function fillSarabanUrine(data) {
    if (!document.getElementById('adddocform')) {
      alert('ยังไม่เจอฟอร์มสร้างหนังสือ — เปิดเมนู ลงทะเบียนรับส่ง → สร้าง/หนังสือส่งภายใน ก่อน แล้วค่อยกดปุ่มนี้');
      return;
    }
    const sel = document.getElementById('selbookgroup');
    const bookGroupOpt = sel && [...sel.options].find(o => o.value === SARABAN_BOOKGROUP_EXTERNAL);
    if (!bookGroupOpt || !bookGroupOpt.textContent.includes('ภายนอก')) {
      alert('หาหมวด "หนังสือส่งภายนอก" ในรายการไม่เจอ — เลือกหมวดหนังสือเองก่อน แล้วกดปุ่มนี้อีกครั้ง');
      return;
    }
    // ตั้ง dropdown ก่อนแล้วรอให้หน้าเว็บจัดการ ค่อยกรอกข้อความ (กันกรณีเปลี่ยน dropdown แล้วฟอร์มรีเซ็ต)
    selectOption('selbookgroup', { value: SARABAN_BOOKGROUP_EXTERNAL });
    selectOption('selpriority', { text: 'ปกติ' });
    selectOption('selseclev', { text: 'ปกติ' });
    selectOption('selreceivedoc', { text: 'รับไปดำเนินการ' });
    selectOption('selintaction', { text: 'ปกติ' });
    await new Promise(r => setTimeout(r, 800));

    setVal('txtto', data.to);
    setVal('txtwsubject', data.subject);
    alert('กรอก ถึง/เรื่อง และตั้งหมวดหนังสือส่งภายนอก, ชั้นความเร็ว/ความลับ/การลงนาม=ปกติ, วิธีรับ-ส่ง=รับไปดำเนินการ ให้แล้ว\n\nตรวจสอบทุกช่อง แล้วกด "สร้าง" เองนะครับ');
  }

  async function handleClick() {
    let data;
    try {
      data = JSON.parse(await navigator.clipboard.readText());
    } catch (e) {
      alert('อ่านข้อมูลจาก clipboard ไม่ได้ — กดปุ่ม "คัดลอกข้อมูล..." ในเว็บแอป suspect-docgen ก่อน แล้วค่อยกดปุ่มนี้');
      return;
    }
    if (!data || !data.source) {
      alert('ข้อมูลใน clipboard ไม่ใช่ข้อมูลจาก suspect-docgen — คัดลอกใหม่อีกครั้ง');
      return;
    }

    const onSaraban = location.hostname === 'saraban.police.go.th';
    if (data.source === 'suspect-docgen-saraban-urine' && onSaraban) {
      await fillSarabanUrine(data);
    } else if (data.source === 'suspect-docgen-dopa-step1' && isDopaStep2()) {
      await fillDopaStep2(data);
    } else if (data.source === 'suspect-docgen-dopa-step1' && document.getElementById('place_name')) {
      await fillDopaStep1(data);
    } else {
      alert('ข้อมูลใน clipboard ไม่ตรงกับหน้าเว็บนี้ (คัดลอกข้อมูลให้ตรงขั้นตอนก่อนนะครับ)');
    }
  }

  function injectButton() {
    if (document.getElementById('sdg-autofill-btn')) return;
    const btn = document.createElement('button');
    btn.id = 'sdg-autofill-btn';
    btn.textContent = '📋 กรอกจาก suspect-docgen';
    btn.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:99999;background:#B68D40;color:#201808;' +
      'border:none;border-radius:8px;padding:12px 18px;font-size:14px;font-weight:600;cursor:pointer;' +
      'box-shadow:0 2px 10px rgba(0,0,0,.3);font-family:sans-serif';
    btn.addEventListener('click', handleClick);
    document.body.appendChild(btn);
  }

  if (location.hostname === 'saraban.police.go.th') {
    // e-Saraban เป็นเว็บหน้าเดียว (URL ไม่เปลี่ยนตามเมนู) ฟอร์มถูกโหลดเข้ามาทีหลัง
    // จึงเช็คเป็นระยะว่าฟอร์มสร้างหนังสือโผล่มาหรือยัง แล้วค่อยโชว์/ซ่อนปุ่ม
    injectButton();
    const btn = document.getElementById('sdg-autofill-btn');
    setInterval(() => {
      const form = document.getElementById('adddocform');
      btn.style.display = (form && form.offsetParent !== null) ? '' : 'none';
    }, 1000);
  } else if (location.pathname.includes('/detainee/') || location.pathname.includes('/update_place/')) {
    injectButton();
  }
})();
