// Frozen 0.5.0 parser, compiled from the source in the verified delivered package.
// Tests historical normalized fixtures; does not enable legacy66 imports in 0.5.1.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),file=path.join(__dirname,'fixtures/legacy050-schema.cjs');
if(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')!=='b84b681a953ec4ed209a3b8a2e4c0b55fec257903fd2e200cdbd7e46df267f5f')throw Error('Historical parser fixture changed');
module.exports=require(file);
