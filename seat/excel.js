// 엑셀/CSV 학생 명단 인식
// - 머리글(번호/이름/성별)을 찾아서 자동 인식, 머리글이 없으면 내용으로 추측
// - "번호 이름 성별 | 번호 이름 성별" 처럼 옆으로 여러 묶음이 있는 명렬표도 인식
(function () {
  const norm = (v) => String(v == null ? '' : v).replace(/\s+/g, '').toLowerCase();
  const RX = {
    num: /^(번호|번|출석번호|학생번호|순번|no\.?|number|num)$/,
    stuId: /^(학번)$/,
    name: /^(이름|성명|학생명|학생이름|학생성명|성함|name)$/,
    gender: /^(성별|남녀|남\/여|남여|gender|sex)$/
  };

  function normGender(v) {
    const s = norm(v);
    if (!s) return '';
    if (/^(남|남자|남학생|m|male|boy|man|1)$/.test(s)) return '남';
    if (/^(여|여자|여학생|f|female|girl|woman|2)$/.test(s)) return '여';
    return '';
  }

  function decodeBytes(bytes, fileName) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (/\.csv$/i.test(fileName || '')) {
      let text = new TextDecoder('utf-8').decode(u8);
      if (text.includes('\uFFFD')) text = new TextDecoder('euc-kr').decode(u8);
      return XLSX.read(text.replace(/^\uFEFF/, ''), { type: 'string' });
    }
    return XLSX.read(u8, { type: 'array' });
  }

  function findHeader(rows) {
    for (let r = 0; r < Math.min(rows.length, 15); r++) {
      const row = rows[r] || [];
      const nameCols = [], numCols = [], genderCols = [], idCols = [];
      row.forEach((cell, c) => {
        const v = norm(cell);
        if (RX.name.test(v)) nameCols.push(c);
        else if (RX.num.test(v)) numCols.push(c);
        else if (RX.gender.test(v)) genderCols.push(c);
        else if (RX.stuId.test(v)) idCols.push(c);
      });
      if (nameCols.length && (numCols.length || genderCols.length || idCols.length)) {
        // 이름 열마다 묶음(block) 만들기
        const blocks = nameCols.map((nc, bi) => {
          const lo = bi > 0 ? nameCols[bi - 1] : -1, hi = bi < nameCols.length - 1 ? nameCols[bi + 1] : Infinity;
          const pick = (arr) => {
            const cand = arr.filter(c => c > lo && c < hi);
            cand.sort((a, b) => Math.abs(a - nc) - Math.abs(b - nc));
            return cand.length ? cand[0] : -1;
          };
          let num = pick(numCols);
          if (num < 0) num = pick(idCols);
          return { num, name: nc, gender: pick(genderCols) };
        });
        return { headerRow: r, blocks };
      }
    }
    return null;
  }

  // 머리글이 없을 때: 열 내용으로 추측
  function guessColumns(rows) {
    const width = Math.max(0, ...rows.map(r => r.length));
    const score = [];
    for (let c = 0; c < width; c++) {
      let n = 0, num = 0, gen = 0, name = 0;
      for (const row of rows.slice(0, 60)) {
        const v = String(row[c] == null ? '' : row[c]).trim();
        if (!v) continue;
        n++;
        if (/^\d{1,5}$/.test(v)) num++;
        if (normGender(v)) gen++;
        if (/^[가-힣]{2,5}$/.test(v) && !normGender(v)) name++;
      }
      score.push({ c, num: n ? num / n : 0, gen: n ? gen / n : 0, name: n ? name / n : 0 });
    }
    const best = (k, exclude) => score.filter(s => !exclude.includes(s.c) && s[k] > 0.6).sort((a, b) => b[k] - a[k])[0];
    const nameS = best('name', []);
    if (!nameS) return null;
    const genS = best('gen', [nameS.c]);
    const numS = best('num', [nameS.c, genS ? genS.c : -1]);
    return { headerRow: -1, blocks: [{ num: numS ? numS.c : -1, name: nameS.c, gender: genS ? genS.c : -1 }] };
  }

  function extract(rows, headerRow, blocks) {
    const out = [];
    const seen = new Set();
    for (const b of blocks) {
      for (let r = headerRow + 1; r < rows.length; r++) {
        const row = rows[r] || [];
        const name = String(row[b.name] == null ? '' : row[b.name]).trim();
        if (!name || RX.name.test(norm(name))) continue;
        if (/^(합계|계|남|여|총원|인원)$/.test(name)) continue;
        let num = b.num >= 0 ? parseInt(String(row[b.num]).replace(/[^\d]/g, ''), 10) : NaN;
        if (num >= 1000) num = num % 100; // 학번(30105) → 5번
        const gender = b.gender >= 0 ? normGender(row[b.gender]) : '';
        const key = name + '#' + num;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ num: isNaN(num) ? null : num, name: name.slice(0, 20), gender });
      }
    }
    // 번호가 없으면 순서대로 매기기
    let next = 1;
    const used = new Set(out.filter(s => s.num != null).map(s => s.num));
    for (const s of out) {
      if (s.num == null) { while (used.has(next)) next++; s.num = next; used.add(next); }
    }
    out.sort((a, b) => a.num - b.num);
    return out;
  }

  function parse(bytes, fileName) {
    const wb = decodeBytes(bytes, fileName);
    let best = null;
    for (const sheetName of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '', raw: false, blankrows: false });
      if (!rows.length) continue;
      const det = findHeader(rows) || guessColumns(rows);
      if (!det) continue;
      const students = extract(rows, det.headerRow, det.blocks);
      if (!best || students.length > best.students.length) {
        const header = det.headerRow >= 0 ? rows[det.headerRow] : [];
        const width = Math.max(0, ...rows.slice(0, 50).map(r => r.length));
        const columns = Array.from({ length: width }, (_, c) => {
          const h = String(header[c] == null ? '' : header[c]).trim();
          return h ? `${XLSX.utils.encode_col(c)}열 (${h})` : `${XLSX.utils.encode_col(c)}열`;
        });
        best = { sheetName, rows, headerRow: det.headerRow, blocks: det.blocks, students, columns };
      }
    }
    return best;
  }

  function templateBytes() {
    const ws = XLSX.utils.aoa_to_sheet([
      ['번호', '이름', '성별'],
      [1, '김하늘', '여'], [2, '이바다', '남'], [3, '박구름', '여'], [4, '최햇살', '남']
    ]);
    ws['!cols'] = [{ wch: 8 }, { wch: 14 }, { wch: 8 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '학생명단');
    return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
  }

  window.RosterImport = { parse, extract, normGender, templateBytes };
})();
