'use strict';

const fs = require('node:fs/promises');
const {join} = require('node:path');
const {createHash} = require('node:crypto');
const {csv, name, values} = require('./fixtures-ka.cjs');

// One original file, batches of complete logical records. The permutation
// covers the prime-sized key space exactly once before repeating a key.
async function invoiceBase(directory, minimumBytes = 150_000_000) {
  const modulus = 1_000_003;
  const day = '2026-12-07';
  await fs.mkdir(directory,{recursive:true});
  const filename = name('KA_001',day).replace('_'+day,'_BASE_'+day);
  const path = join(directory, filename);
  const output = await fs.open(path,'wx');
  const hash = createHash('sha256');
  let bytes = 0, rows = 0, gas = 0, amountCents = 0;
  try {
    while (bytes < minimumBytes) {
      const batch = [];
      for (let i=0; i<1024; i++) {
        const id = (rows * 65_537 + 385_053) % modulus;
        if (rows >= modulus) throw new Error('Das Fixture überschreitet seinen eindeutigen Schlüsselraum.');
        const cents = 100 + id % 120_000;
        const isGas = id%3 === 0;
        const date = String(1+id%28).padStart(2,'0')+'.11.2026';
        batch.push(values.invoice('SYN-R-'+id,'SYN-A-'+id,'SYN-V-'+(id>>1),date,{
          RECHNUNG:'Synthetische Rechnung Nr. '+id, VERTRAG:'Synthetischer Liefervertrag '+(id>>1),
          VERTRAGSART:isGas?'Belief_G':'Belief_S', VERTRAGSVERSION:String(id%8+1),
          RECHNUNGSSTATUS:'Gebucht', RECHNUNGSART:id%4?'JVA':'SR', EXPORT_TYP:'BASE',
          GESAMTRECHNUNG:(cents/100).toFixed(2).replace('.',','),
          LIEFERANT:'Synthetischer Anbieter '+(id%23),
          EXPORT_GRUND:id%97?'Ausgangsbestand; geprüfter Abrechnungslauf':'Nachprüfung\r\n"Termin" bestätigt',
        }));
        rows++; gas+=Number(isGas); amountCents+=cents;
      }
      const chunk = csv('KA_001',batch);
      const data = Buffer.from(bytes ? chunk.slice(chunk.indexOf('\n')+1) : chunk);
      await output.writeFile(data);hash.update(data);bytes+=data.length;
    }
  } finally { await output.close(); }
  return {path, rows, bytes, seed:385053, distinctInvoices:rows, gas, amountCents, sha256:hash.digest('hex')};
}
module.exports = {invoiceBase};
if(require.main===module) invoiceBase(process.argv[2]).then(result=>console.log(JSON.stringify(result))).catch(error=>{console.error(error);process.exitCode=1;});
