import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, 'assets', 'js', 'data', 'nursing.js');

const CHORDER = ['c1','c2','c3','c4','c5','c6','c7','c8','c9','c10'];
const BAN = ['首先','其次','综上所述','值得注意的是','众所周知','随着社会的发展'];

function rd(p) { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')); }
function walk(dir) { return fs.existsSync(dir) ? fs.readdirSync(dir) : []; }

/* 1. 章节源数据 */
const chapters = [], quiz = [], fill = [], short = [];
for (const f of walk(path.join(SRC, 'chapters')).filter(f => f.endsWith('.json'))) {
  const c = rd(path.join(SRC, 'chapters', f));
  chapters.push({ id: c.chapter, title: c.title, n: (c.cards || []).length });
  (c.quiz || []).forEach((q, i) => quiz.push({
    id: c.chapter + '-q' + (i + 1), ch: c.chapter,
    q: q.q, opts: q.o || q.opts || [], ans: (typeof q.a === 'number' ? q.a : 0), why: q.w || q.why || ''
  }));
  (c.blanks || []).forEach((q, i) => {
    const arr = Array.isArray(q.a) ? q.a : [q.a || ''];
    fill.push({ id: c.chapter + '-f' + (i + 1), ch: c.chapter, q: q.q, ans: arr, ansText: arr.join(' / '), why: q.w || '' });
  });
  (c.short || []).forEach((q, i) => {
    const arr = Array.isArray(q.a) ? q.a : [q.a || ''];
    short.push({ id: c.chapter + '-s' + (i + 1), ch: c.chapter, q: q.q, pts: arr, ansText: arr.join(' '), why: '' });
  });
}
chapters.sort((a, b) => CHORDER.indexOf(a.id) - CHORDER.indexOf(b.id));

const report0 = [];
/* 1b. 扩充题库（src/authored/quiz-*.json） */
const qSeen = new Map();
quiz.forEach(q => qSeen.set(q.q.replace(/[\s　（）()]/g, ''), q.id));
const qNext = {};
quiz.forEach(q => { const m = /-q(\d+)$/.exec(q.id); qNext[q.ch] = Math.max(qNext[q.ch] || 0, m ? +m[1] : 0); });
const extra = { added: 0, bad: [], dup: [] };
for (const f of walk(path.join(SRC, 'authored')).filter(f => /^quiz-.*\.json$/.test(f))) {
  let arr;
  try { arr = rd(path.join(SRC, 'authored', f)); } catch (e) { report0.push(f + ' 解析失败'); continue; }
  if (!Array.isArray(arr)) { report0.push(f + ' 不是数组'); continue; }
  for (const q of arr) {
    const ch = q.ch;
    if (!CHORDER.includes(ch)) { extra.bad.push(f + ' 未知章节 ' + ch); continue; }
    const opts = q.o || q.opts || [];
    if (!Array.isArray(opts) || opts.length !== 4) { extra.bad.push(ch + ' 选项数不是 4：' + String(q.q).slice(0, 20)); continue; }
    if (typeof q.a !== 'number' || q.a < 0 || q.a > 3) { extra.bad.push(ch + ' 答案下标非法：' + String(q.q).slice(0, 20)); continue; }
    if (!q.w || String(q.w).length < 10) { extra.bad.push(ch + ' 缺解析：' + String(q.q).slice(0, 20)); continue; }
    if (new Set(opts).size !== 4) { extra.bad.push(ch + ' 选项重复：' + String(q.q).slice(0, 20)); continue; }
    const key = String(q.q).replace(/[\s　（）()]/g, '');
    if (qSeen.has(key)) { extra.dup.push(String(q.q).slice(0, 24)); continue; }
    qSeen.set(key, ch);
    qNext[ch] = (qNext[ch] || 0) + 1;
    quiz.push({ id: ch + '-q' + qNext[ch], ch, q: q.q, opts, ans: q.a, why: q.w });
    extra.added++;
  }
}

/* 2. 写手产出 */
const understand = {}, lectures = {};
const authoredFiles = walk(path.join(SRC, 'authored')).filter(f => f.endsWith('.json') && !/^quiz-/.test(f));
const report = { files: [], missing: [], counts: {}, warn: [] };
for (const f of authoredFiles) {
  const p = path.join(SRC, 'authored', f);
  let j;
  try { j = rd(p); } catch (e) { report.warn.push(f + ' JSON 解析失败: ' + e.message); continue; }
  const u = j.understand || {}, l = j.lectures || {};
  let n = 0;
  for (const k of Object.keys(u)) {
    if (!CHORDER.includes(k)) { report.warn.push(f + ' 未知章节 ' + k); continue; }
    if (understand[k]) report.warn.push(f + ' 重复提供 ' + k + '（后者覆盖前者的同名 id）');
    understand[k] = u[k].map((c, i) => Object.assign({}, c, { ch: k, idx: i, id: c.id || (k + '-' + (i + 1)) }));
    n += u[k].length;
  }
  for (const k of Object.keys(l)) lectures[k] = l[k];
  report.files.push({ file: f, chapters: Object.keys(u), cards: n, lectures: Object.keys(l).length });
}

/* 3. 校验 */
const ids = new Set();
for (const ch of chapters) {
  const got = understand[ch.id] || [];
  if (!got.length) { report.missing.push(ch.id + ' 无考点卡'); continue; }
  if (got.length !== ch.n) report.warn.push(ch.id + ' 卡片数 ' + got.length + ' ≠ 源文件 ' + ch.n);
  if (!lectures[ch.id]) report.missing.push(ch.id + ' 无讲解');
  got.forEach((c, i) => {
    if (ids.has(c.id)) report.warn.push('重复 id ' + c.id);
    ids.add(c.id);
    for (const k of ['q','title','one','why','eg','hook','exam']) if (!c[k]) report.warn.push(c.id + ' 缺字段 ' + k);
    if (!c.pts || !c.pts.length) report.warn.push(c.id + ' 缺 pts');
    const all = [c.one, c.why, c.eg, c.exam].join('');
    for (const b of BAN) if (all.includes(b)) report.warn.push(c.id + ' 出现模板腔「' + b + '」');
  });
}
for (const l of Object.keys(lectures)) {
  const L = lectures[l];
  if (!L.sections || L.sections.length < 4) report.warn.push(l + ' 讲解段落过少');
  if (!L.pitfalls || !L.pitfalls.length) report.warn.push(l + ' 讲解缺 pitfalls');
}

/* 4. 速查表 */
let ref = { tables: [], mnemonics: [] };
const refPath = path.join(SRC, 'ref.json');
if (fs.existsSync(refPath)) { try { ref = Object.assign(ref, rd(refPath)); } catch (e) { report.warn.push('ref.json 解析失败'); } }

/* 5. 输出 */
const data = { meta: { title: '护理学导论', chapters: chapters.length, cards: ids.size, built: new Date().toISOString().slice(0, 10) }, chapters, understand, lectures, quiz, fill, short, tables: ref.tables, mnemonics: ref.mnemonics };
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, 'window.NURSING = ' + JSON.stringify(data) + ';\n', 'utf8');
const kb = (fs.statSync(OUT).size / 1024).toFixed(1);
console.log('已生成 ' + OUT + '  ' + kb + ' KB');
console.log('章节 ' + chapters.length + ' · 考点卡 ' + ids.size + ' · 选择 ' + quiz.length + ' · 填空 ' + fill.length + ' · 简答 ' + short.length + ' · 讲解 ' + Object.keys(lectures).length + ' · 表 ' + ref.tables.length + ' · 口诀 ' + ref.mnemonics.length);
if (report.missing.length) console.log('缺失: ' + report.missing.join(' / '));
if (report.warn.length) { console.log('警告 ' + report.warn.length + ':'); report.warn.slice(0, 40).forEach(w => console.log('  - ' + w)); }
if (extra.added) console.log('新增题目 ' + extra.added + ' 道');
if (extra.bad.length) console.log('题目问题 ' + extra.bad.length + ':'); extra.bad.slice(0, 20).forEach(x => console.log('  - ' + x));
if (extra.dup.length) console.log('重复题干 ' + extra.dup.length + '（已跳过）');
console.log('产出: ' + report.files.map(f => f.file + '[' + f.chapters.join(',') + '] ' + f.cards + '卡').join(' | '));
