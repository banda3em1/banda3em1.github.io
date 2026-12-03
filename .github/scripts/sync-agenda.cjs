const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ical = require('node-ical');

const root = path.resolve(__dirname, '../..');
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'dist/conteudo.js'), 'utf8'), context);
const config = context.window.BANDA.agendaGoogle;
const zone = config.fusoHorario;
const text = value => typeof value === 'string' ? value : value?.val || '';
function day(date, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en', {
    timeZone, year:'numeric', month:'2-digit', day:'2-digit'
  }).formatToParts(date).map(p => [p.type,p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function convert(source, now = new Date()) {
  if (!source.includes('BEGIN:VCALENDAR') || !source.includes('END:VCALENDAR')) throw Error('Resposta inválida do Google');
  const parsed = ical.sync.parseICS(source);
  const from = new Date(now.getTime() - 86400000);
  const to = new Date(now.getTime() + 730 * 86400000);
  const events = [];
  for (const event of Object.values(parsed)) {
    if (event.type !== 'VEVENT') continue;
    for (const instance of ical.expandRecurringEvent(event, { from, to, expandOngoing:true })) {
      const data = instance.event;
      if (data.status === 'CANCELLED' || ['PRIVATE','CONFIDENTIAL'].includes(data.class)) continue;
      const title = text(instance.summary || data.summary).trim();
      if (!title || /\[nao-site\]/i.test(title + text(data.description))) continue;
      const timeZone = instance.isFullDay ? (instance.start.tz || event.start.tz || Intl.DateTimeFormat().resolvedOptions().timeZone) : zone;
      const start = day(instance.start, timeZone);
      let end = instance.end ? day(new Date(instance.end.getTime() - 1), timeZone) : start;
      if (end < day(now, zone)) continue;
      // Show com horário que termina de madrugada (menos de 24h) fica só no dia em que começa.
      if (!instance.isFullDay && instance.end && instance.end - instance.start < 86400000) end = start;
      const location = text(data.location).trim();
      events.push({
        id: String(data.uid) + ':' + instance.start.toISOString(),
        data: start, dataFim: end > start ? end : '', evento:title,
        horario: instance.isFullDay ? '' : new Intl.DateTimeFormat('pt-BR', { timeZone:zone, hour:'2-digit', minute:'2-digit' }).format(instance.start),
        local:location, cidade:'', endereco:location,
        linkMapa: location ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(location) : '',
        mapaEmbed: location ? 'https://www.google.com/maps?q=' + encodeURIComponent(location) + '&output=embed' : ''
      });
    }
  }
  return { atualizadoEm:now.toISOString(), eventos:events.sort((a,b) => (a.data+a.horario).localeCompare(b.data+b.horario)) };
}

// Só as datas ocupadas, sem nome, local ou horário. Usado pelo calendário de datas livres.
// Entram todos os eventos não cancelados, inclusive privados e os marcados com [nao-site].
function busyDates(source, now = new Date()) {
  if (!source.includes('BEGIN:VCALENDAR') || !source.includes('END:VCALENDAR')) throw Error('Resposta inválida do Google');
  const parsed = ical.sync.parseICS(source);
  const from = new Date(now.getTime() - 86400000);
  const to = new Date(now.getTime() + 730 * 86400000);
  const today = day(now, zone);
  const dates = new Set();
  for (const event of Object.values(parsed)) {
    if (event.type !== 'VEVENT') continue;
    for (const instance of ical.expandRecurringEvent(event, { from, to, expandOngoing:true })) {
      if (instance.event.status === 'CANCELLED') continue;
      const timeZone = instance.isFullDay ? (instance.start.tz || event.start.tz || Intl.DateTimeFormat().resolvedOptions().timeZone) : zone;
      const start = day(instance.start, timeZone);
      const end = instance.end ? day(new Date(instance.end.getTime() - 1), timeZone) : start;
      // Show que passa da meia-noite ocupa só o dia em que começa.
      const last = !instance.isFullDay && instance.end && instance.end - instance.start < 86400000 ? start : end;
      for (let d = new Date(start + 'T12:00:00Z'); day(d, 'UTC') <= last; d = new Date(d.getTime() + 86400000)) {
        const value = day(d, 'UTC');
        if (value >= today) dates.add(value);
      }
    }
  }
  return [...dates].sort();
}

// Compromissos das agendas de bloqueio viram "Particular" na lista de shows.
// Nunca leva título, local ou horário reais: só as datas.
function privateEvents(source, now = new Date()) {
  if (!source.includes('BEGIN:VCALENDAR') || !source.includes('END:VCALENDAR')) throw Error('Resposta inválida do Google');
  const parsed = ical.sync.parseICS(source);
  const from = new Date(now.getTime() - 86400000);
  const to = new Date(now.getTime() + 730 * 86400000);
  const today = day(now, zone);
  const events = [];
  for (const event of Object.values(parsed)) {
    if (event.type !== 'VEVENT') continue;
    for (const instance of ical.expandRecurringEvent(event, { from, to, expandOngoing:true })) {
      if (instance.event.status === 'CANCELLED') continue;
      const timeZone = instance.isFullDay ? (instance.start.tz || event.start.tz || Intl.DateTimeFormat().resolvedOptions().timeZone) : zone;
      const start = day(instance.start, timeZone);
      let end = instance.end ? day(new Date(instance.end.getTime() - 1), timeZone) : start;
      if (!instance.isFullDay && instance.end && instance.end - instance.start < 86400000) end = start;
      if (end < today) continue;
      events.push({
        id: 'particular:' + start + ':' + end,
        data: start, dataFim: end > start ? end : '', evento:'Particular', particular:true,
        horario:'', local:'', cidade:'', endereco:'', linkMapa:'', mapaEmbed:''
      });
    }
  }
  return events;
}

// Junta os particulares aos shows: some o repetido e o dia que já tem show.
function mergePrivate(shows, privates) {
  const showDays = new Set(shows.map(s => s.data));
  const seen = new Set();
  const extra = privates.filter(p => !showDays.has(p.data) && !seen.has(p.id) && seen.add(p.id));
  return [...shows, ...extra].sort((a,b) => (a.data+a.horario).localeCompare(b.data+b.horario));
}

async function download(id) {
  const url = /^https:\/\//.test(id) ? id : 'https://calendar.google.com/calendar/ical/' + encodeURIComponent(id) + '/public/basic.ics';
  const label = /^https:\/\//.test(id) ? 'agenda secreta' : id;
  const response = await fetch(url, {signal:AbortSignal.timeout(30000)});
  if (!response.ok) throw Error('Google Agenda (' + label + '): HTTP ' + response.status);
  return response.text();
}

function write(file, data) {
  const destination = path.join(root, 'dist/assets', file);
  fs.writeFileSync(destination + '.tmp', JSON.stringify(data,null,2) + '\n');
  fs.renameSync(destination + '.tmp', destination);
}

async function main() {
  const source = process.argv[2] ? fs.readFileSync(process.argv[2], 'utf8') : await download(config.id);
  const output = convert(source);
  // Agendas extras (ex.: "NÃO MARCAR SHOW").
  // Endereço secreto iCal fica no segredo AGENDA_BLOQUEIOS_ICS do GitHub (nunca no código).
  const extras = [...(context.window.BANDA.agendaBloqueios?.ids || []), process.env.AGENDA_BLOQUEIOS_ICS].filter(Boolean);
  const dates = new Set(busyDates(source));
  let privates = [];
  for (const id of extras) {
    const extra = await download(id);
    busyDates(extra).forEach(d => dates.add(d));
    privates = privates.concat(privateEvents(extra));
  }
  output.eventos = mergePrivate(output.eventos, privates);
  write('agenda.json', output);
  console.log(`Agenda atualizada: ${output.eventos.length} eventos (${output.eventos.filter(e => e.particular).length} particulares).`);
  write('bloqueios.json', {atualizadoEm:output.atualizadoEm, datas:[...dates].sort()});
  console.log(`Datas ocupadas: ${dates.size} (${extras.length} agenda(s) de bloqueio).`);
}
if (require.main === module) main().catch(error => {console.error(error.message); process.exitCode=1;});
module.exports = {convert, busyDates, privateEvents, mergePrivate};
