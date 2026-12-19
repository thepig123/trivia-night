// Pause bank edits while running, then redeploy so the server reloads its in-memory bank.
import {readFileSync,copyFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {BankStore} from '../dist/bank.js';
const directory=process.env.BANK_DATA_DIR ?? fileURLToPath(new URL('../runtime/',import.meta.url));
const path=resolve(directory,'question-bank.json');
const store=new BankStore(path), bank=store.get();
const pack=JSON.parse(readFileSync(new URL('../dist/data/sorting-pack.json',import.meta.url),'utf8'));
const known=new Set(bank.questions.map(q=>q.id));
const additions=pack.questions.filter(q=>!known.has(q.id));
if(!additions.length){console.log(JSON.stringify({added:0,revision:bank.revision,total:bank.questions.length}));}
else {
  copyFileSync(path,resolve(directory,`question-bank.before-sortering-r${bank.revision}.json`));
  bank.questions.push(...additions);
  bank.packs.find(p=>p.id===bank.activePackId).questionIds.push(...additions.map(q=>q.id));
  const saved=store.save(bank);
  console.log(JSON.stringify({added:additions.length,revision:saved.revision,total:saved.questions.length,activePackId:saved.activePackId}));
}
