const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const hash = text => createHash('sha256').update(text).digest('hex');

function publishedSource(snapshot, release, kind) {
  const descriptor = release.slicedLw.find(index => index.source === kind);
  assert.equal(descriptor.projection, 'lw-fixed-kpi-1');
  assert.equal(descriptor.slices.length, 1);
  const piece = descriptor.slices[0];
  const text = new Map(snapshot.results).get('ka-lw-slice-' + piece.hash + '.json');
  assert.equal(hash(text), piece.hash);
  return JSON.parse(text);
}

function publishedSources(snapshot, release) {
  return Object.fromEntries(release.slicedLw.map(({source}) => [source, publishedSource(snapshot, release, source)]));
}
module.exports = { publishedSource, publishedSources };
