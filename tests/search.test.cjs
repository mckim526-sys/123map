const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const modelSource = read('v2/js/model.js');
function loadModel(data, globals = {}) {
  return vm.runInNewContext(`${data}\n${modelSource}\nModel;`, globals);
}

const model = loadModel(read('reader-data.js'));
const peopleIds = result => Array.from(result.people, person => person.id);
const recordIds = (result, model, id) => Array.from(result.recordsFor(model.get(id)), record => record.id);

test('search recognizes Korean spacing, punctuation and Unicode variants', () => {
  const base = peopleIds(model.search('all', '12·3 비상계엄'));
  assert.ok(base.includes('yoon'));
  assert.deepEqual(peopleIds(model.search('all', ' １２.３ 비상 계엄 ')), base);
  assert.equal(model.search('all', ' 윤 석열 ').query, '윤 석열');
  assert.equal(model.search('all', ' 윤 석열 ').people[0].id, 'yoon');
  assert.equal(model.search('all', '윤석열'.normalize('NFD')).people[0].id, 'yoon');
  assert.deepEqual(recordIds(model.search('all', '윤석열·내란'), model, 'yoon'), ['yoon-main']);
  assert.deepEqual(peopleIds(model.search('all', '채 해병')), peopleIds(model.search('all', '채상병')));
  assert.deepEqual(peopleIds(model.search('all', ' · ')), []);
});

test('case matching uses labels, charge names and stored docket numbers', () => {
  const gifts = model.search('all', '매관매직');
  assert.deepEqual(recordIds(gifts, model, 'keon'), ['keon-gifts']);
  assert.equal(gifts.entries.find(({ person }) => person.id === 'keon').personMatch, false);
  assert.deepEqual(recordIds(model.search('all', '내란 우두머리'), model, 'yoon'), ['yoon-main']);
  assert.deepEqual(recordIds(model.search('all', '명태균 여론조사'), model, 'p123'), ['case135']);
  const myeong = model.search('all', '명태균 여론조사').entries.find(({ person }) => person.name === '명태균');
  assert.ok(myeong.records.length);
  assert.ok(myeong.records.every(record => record.id !== 'myung-chang'));

  const appointments = model.search('내란특검', '2025 고합 1678');
  assert.deepEqual(peopleIds(appointments).sort(), ['p62', 'p66', 'p67', 'p69']);
  assert.deepEqual(recordIds(appointments, model, 'p62'), ['han-constitutional-appointments']);
  assert.deepEqual(recordIds(model.search('내란특검', '윤석열 2026도15403'), model, 'yoon'), ['yoon-perjury-han']);
  assert.deepEqual(recordIds(model.search('김건희 특검', '2025고합1756'), model, 'keon'), []);
});

test('main and drone docket numbers find the matching joint trial records', () => {
  const main = model.search('내란특검', '2025고합129');
  assert.equal(main.people.length, 8);
  assert.deepEqual(recordIds(main, model, 'yoon'), ['yoon-main']);
  assert.deepEqual(recordIds(model.search('내란특검', '2026노648'), model, 'yoon'), ['yoon-main']);
  const drone = model.search('내란특검', '2025고합1511');
  assert.deepEqual(peopleIds(drone), peopleIds(model.search('내란특검', '2026노1560')));
  assert.equal(drone.people.length, 4);
  assert.deepEqual(recordIds(drone, model, 'yoon'), ['drone-yoon']);
});

test('scope limits which records can match and which records person results expose', () => {
  assert.deepEqual(peopleIds(model.search('해병대 특검', '평양 무인기 일반이적')), []);
  const person = model.search('해병대 특검', '윤석열');
  assert.equal(person.entries[0].personMatch, true);
  assert.deepEqual(recordIds(person, model, 'yoon'), ['case123', 'case122']);
  assert.deepEqual(recordIds(model.search('all', '김건희 도이치모터스'), model, 'keon'), ['keon-three']);
  assert.deepEqual(recordIds(model.search('all', '윤석열 평양 디올백'), model, 'yoon'), []);
  assert.deepEqual(Array.from(model.filterPeople('해병대 특검', ''), person => person.id),
    peopleIds(model.search('해병대 특검', '')));
});

test('exact names rank ahead of name fragments, roles, and cases', () => {
  const record = { id: 'single', title: '다른 사건', agency: '기록 특검' };
  const people = [
    { id: 'case', name: '피고인1', records: [{ ...record, label: '홍길동 재판' }] },
    { id: 'role', name: '피고인2', role: '홍길동 보좌관', records: [record] },
    { id: 'partial', name: '민홍길동', records: [record] },
    { id: 'prefix', name: '홍길동민', records: [record] },
    { id: 'exact', name: '홍길동', records: [record] },
  ];
  const fixture = loadModel('', { persons: people, agencies: [], catalogSources: [] });
  assert.deepEqual(peopleIds(fixture.search('all', '홍길동')), ['exact', 'prefix', 'partial', 'role', 'case']);
});
