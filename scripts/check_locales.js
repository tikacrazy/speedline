// Every language must have the same messages as English, with the same $1 placeholders.
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'extension', '_locales');
const load = (lang) => JSON.parse(fs.readFileSync(path.join(dir, lang, 'messages.json'), 'utf8'));
const en = load('en');
let errors = 0;
for (const lang of fs.readdirSync(dir)) {
  const m = load(lang);
  for (const key of Object.keys(en)) {
    if (!m[key]) { console.error(`${lang}: missing ${key}`); errors++; continue; }
    const want = (en[key].message.match(/\$\d/g) || []).sort().join();
    const got = (m[key].message.match(/\$\d/g) || []).sort().join();
    if (want !== got) { console.error(`${lang}: ${key} placeholders ${got} != ${want}`); errors++; }
  }
  for (const key of Object.keys(m)) if (!en[key]) { console.error(`${lang}: extra ${key}`); errors++; }
}
if (errors) process.exit(1);
