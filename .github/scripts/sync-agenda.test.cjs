const {test} = require('node:test');
const assert = require('node:assert/strict');
const {convert, busyDates, privateEvents, mergePrivate} = require('./sync-agenda.cjs');
const now = new Date('2026-09-24T12:00:00Z');
const calendar = events => 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\n' + events + '\r\nEND:VCALENDAR';
const event = (uid, fields) => `BEGIN:VEVENT\r\nUID:${uid}\r\n${fields}\r\nEND:VEVENT`;
test('preserva dia inteiro e fim exclusivo, converte horário e endereço', () => {
  const data = convert(calendar([
    event('all','DTSTART;VALUE=DATE:20261003\r\nDTEND;VALUE=DATE:20261005\r\nSUMMARY:Festival'),
    event('time','DTSTART:20261004T010000Z\r\nDTEND:20261004T030000Z\r\nSUMMARY:Show\r\nLOCATION:Rua A\\, 10')
  ].join('\r\n')),now).eventos;
  assert.equal(data.length,2);
  assert.equal(data[0].data,'2026-10-03');
  assert.equal(data[0].dataFim,'2026-10-04');
  assert.equal(data[0].horario,'');
  assert.equal(data[1].data,'2026-10-03');
  assert.equal(data[1].horario,'22:00');
  assert.equal(data[1].endereco,'Rua A, 10');
  assert.match(data[1].linkMapa,/Rua%20A%2C%2010/);
});
test('show que vira a madrugada fica só no dia em que começa', () => {
  // 23/01 23:00 a 24/01 02:00 em São Paulo
  const [show] = convert(calendar(event('late','DTSTART:20261024T020000Z\r\nDTEND:20261024T050000Z\r\nSUMMARY:Gelaguela')),now).eventos;
  assert.equal(show.data,'2026-10-23');
  assert.equal(show.dataFim,'');
});
test('recorrências respeitam exclusões e cancelamentos', () => {
  const source=calendar([
    event('repeat','DTSTART;VALUE=DATE:20261003\r\nDTEND;VALUE=DATE:20261004\r\nRRULE:FREQ=WEEKLY;COUNT=3\r\nEXDATE;VALUE=DATE:20261010\r\nSUMMARY:Semanal'),
    event('cancel','DTSTART;VALUE=DATE:20261004\r\nSUMMARY:Cancelado\r\nSTATUS:CANCELLED'),
    event('private','DTSTART;VALUE=DATE:20261004\r\nSUMMARY:Privado\r\nCLASS:PRIVATE'),
    event('hide','DTSTART;VALUE=DATE:20261004\r\nSUMMARY:Lembrete [nao-site]')
  ].join('\r\n'));
  assert.deepEqual(convert(source,now).eventos.map(e=>e.data),['2026-10-03','2026-10-17']);
});
test('agenda vazia remove eventos anteriores; erro não vira agenda vazia', () => {
  assert.deepEqual(convert(calendar(''),now).eventos,[]);
  assert.throws(()=>convert('<html>Erro</html>',now));
});
test('datas ocupadas: só datas, inclui privados e [nao-site], ignora cancelados', () => {
  const source=calendar([
    event('all','DTSTART;VALUE=DATE:20261003\r\nDTEND;VALUE=DATE:20261005\r\nSUMMARY:Casamento'),
    event('night','DTSTART:20261010T010000Z\r\nDTEND:20261010T060000Z\r\nSUMMARY:Show'),
    event('private','DTSTART;VALUE=DATE:20261012\r\nSUMMARY:Busy\r\nCLASS:PRIVATE'),
    event('hide','DTSTART;VALUE=DATE:20261013\r\nSUMMARY:Não marcar show [nao-site]'),
    event('cancel','DTSTART;VALUE=DATE:20261014\r\nSUMMARY:Cancelado\r\nSTATUS:CANCELLED'),
    event('old','DTSTART;VALUE=DATE:20260901\r\nSUMMARY:Passado')
  ].join('\r\n'));
  assert.deepEqual(busyDates(source,now),['2026-10-03','2026-10-04','2026-10-09','2026-10-12','2026-10-13']);
});
test('bloqueios viram "Particular" sem título nem local, e somem no dia que já tem show', () => {
  const source=calendar([
    event('casamento','DTSTART;VALUE=DATE:20261003\r\nDTEND;VALUE=DATE:20261005\r\nSUMMARY:CASAMENTO (LUCAS)\r\nLOCATION:Igreja X'),
    event('noite','DTSTART:20261011T010000Z\r\nDTEND:20261011T040000Z\r\nSUMMARY:TEATRO'),
    event('cancel','DTSTART;VALUE=DATE:20261014\r\nSUMMARY:Cancelado\r\nSTATUS:CANCELLED'),
    event('old','DTSTART;VALUE=DATE:20260901\r\nSUMMARY:Passado')
  ].join('\r\n'));
  const privates=privateEvents(source,now);
  assert.deepEqual(privates.map(p=>[p.data,p.dataFim]),[['2026-10-03','2026-10-04'],['2026-10-10','']]);
  assert.ok(privates.every(p=>p.evento==='Particular' && p.particular && !p.local && !p.horario && !p.linkMapa));
  assert.ok(!JSON.stringify(privates).match(/CASAMENTO|LUCAS|Igreja|TEATRO/));
  const shows=[{id:'s',data:'2026-10-10',horario:'21:00',evento:'Show'}];
  assert.deepEqual(mergePrivate(shows,[...privates,...privates]).map(e=>e.evento),['Particular','Show']);
});
