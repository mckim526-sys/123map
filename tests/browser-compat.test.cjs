// 브라우저에서 도는 코드에 옛 아이폰 사파리가 모르는 문법이 들어가지 않았는지 검사
//  · 정규식 뒤보기 (?<!…) (?<=…): 사파리 16.4 미만은 문법 오류로 그 파일 전체가 멈춤
//  · Array.prototype.at(): 사파리 15.4 미만에 없음 → 그 줄에서 오류
// 대상: 루트의 화면용 .js와 v2/js 아래 전부 (scripts/·tests/는 Node에서만 돌므로 제외)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

function browserFiles() {
  const out = fs.readdirSync(root).filter(f => f.endsWith('.js')).map(f => path.join(root, f));
  const walk = dir => fs.readdirSync(dir, {withFileTypes: true}).forEach(d => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) walk(p); else if (d.name.endsWith('.js')) out.push(p);
  });
  walk(path.join(root, 'v2', 'js'));
  return out;
}

// 주석 줄은 빼고 검사 (설명으로 문법 이름을 적을 수 있게)
const code = text => text.split('\n').map(l => l.replace(/^\s*\/\/.*$/, '').replace(/\s\/\/\s.*$/, '')).join('\n');

test('browser code avoids regex lookbehind and Array.prototype.at (old iOS Safari)', () => {
  const bad = [];
  for (const file of browserFiles()) {
    const lines = code(fs.readFileSync(file, 'utf8')).split('\n');
    lines.forEach((line, i) => {
      if (/\(\?<[!=]/.test(line)) bad.push(`${path.relative(root, file)}:${i + 1} 정규식 뒤보기`);
      if (/\.at\(\s*-?\d/.test(line)) bad.push(`${path.relative(root, file)}:${i + 1} .at()`);
    });
  }
  assert.deepEqual(bad, []);
});
