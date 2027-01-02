import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const html=fs.readFileSync('index.html','utf8');
const app=fs.readFileSync('app.js','utf8');
const data=fs.readFileSync('data.js','utf8');
const sw=fs.readFileSync('sw.js','utf8');

const ids=[...html.matchAll(/\\bid="([^"]+)"/g)].map(match=>match[1]);
const duplicates=ids.filter((id,index)=>ids.indexOf(id)!==index);
assert.deepEqual(duplicates,[],'HTML must not contain duplicate IDs');
for(const id of ['view-dashboard','view-pipeline','view-followups','view-emailwatch','view-playbook','leadForm','contactForm','logForm','bulkForm','restoreForm','csvImportDialog','csvImportFile','csvImportBtn','csvImportConfirm','responseFilter','fDoNotContact']) {
  assert.ok(html.includes('id="'+id+'"'),'Missing required element: '+id);
}
assert.ok(html.indexOf('<script src="./data.js"></script>')<html.indexOf('<script src="./app.js"></script>'),'Seed data must load before app code');
assert.ok(app.includes("const STORAGE_KEY = 'powersAssetsProspectDesk.v1'"),'Existing localStorage key must be preserved');
assert.ok(app.includes('function parseCSV(')&&app.includes('function importCSV('),'CSV import must be available');
assert.ok(app.includes('function applyBackupRestore('),'Safe backup restore must be available');
assert.ok(app.includes('lead.doNotContact')&&app.includes('fDoNotContact'),'Do-not-contact guard must exist');
assert.ok(app.includes('responseFilter'),'Response filter must be wired');
assert.ok(app.includes('PA Prospect Replies'),'Gmail watch label should remain documented in app code');
assert.ok(!/localStorage\\.clear\\s*\\(/.test(app),'App must not clear all browser storage');
assert.ok(!/indexedDB\\.deleteDatabase\\s*\\(/.test(app),'App must not delete the browser database');
assert.ok(sw.includes('powers-assets-prospect-desk-v1.2'),'Service-worker cache should be versioned');
assert.ok(!/(AIza[0-9A-Za-z_-]{30,}|sk-[A-Za-z0-9]{20,}|gh[pousr]_[A-Za-z0-9]{20,})/.test(app+html+data),'Do not commit obvious API tokens');

const sandbox={};
vm.runInNewContext(data,sandbox);
assert.ok(Array.isArray(sandbox.INITIAL_PROSPECTS),'Seed data should expose an array');
assert.ok(sandbox.INITIAL_PROSPECTS.length>0,'Seed data should not be empty');
for(const lead of sandbox.INITIAL_PROSPECTS){
  assert.ok(lead.company&&lead.country,'Every seed record needs company and country');
  assert.ok(Array.isArray(lead.contacts),'Every seed record should have a contacts array');
}
console.log('Prospect Desk smoke checks passed.');
