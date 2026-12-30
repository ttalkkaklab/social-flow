import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

import {
  applyMasterParityToCommerce,
  assertCommerceGate,
  commerceGate,
  manageCommerceParity,
} from '../dist/commerce-parity.js';
import { verifyImageFile } from '../dist/image-media.js';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

// Minimal valid 1x1 PNG (transparent) and distinct 1x1 white PNG for fast unit cases.
const PNG_A = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const PNG_B = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC',
  'base64',
);

function makeCommerceFixture(t) {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'commerce-parity-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  const channelDir = path.join(root, 'data', 'mochi-bo');
  const episodeDir = path.join(channelDir, 'episodes', 'ep01');
  const boardDir = path.join(episodeDir, 'storyboard');
  const propDir = path.join(channelDir, 'assets', 'props', 'red-shoes');
  mkdirSync(boardDir, { recursive: true });
  mkdirSync(propDir, { recursive: true });

  const listingPhoto = path.join(propDir, 'listing-front.png');
  writeFileSync(listingPhoto, PNG_A);
  const listingSha = sha256(PNG_A);

  const still1 = path.join(boardDir, 's0001-start.png');
  const still2 = path.join(boardDir, 's0001-guide-2.png');
  const stillOther = path.join(boardDir, 's0002-start.png');
  writeFileSync(still1, PNG_A);
  writeFileSync(still2, PNG_B);
  writeFileSync(stillOther, PNG_A);

  const writeProduct = (overrides = {}) => {
    const productJson = {
      id: 'red-shoes',
      name: 'Slingback shoes',
      image: 'listing-front.png',
      parity: {
        variant: 'Deep red, 6 cm block heel',
        photos: [{ file: 'listing-front.png', sha256: listingSha, view: 'front' }],
        invariants: [
          { id: 'ribbon', expect: 'Flat black grosgrain band across the vamp', required: true },
          { id: 'ornament', expect: 'Dark metal rose at the centre', required: true },
          { id: 'brand-mark', expect: 'Printed insole brand mark', exactText: 'Dầu Gió Xanh' },
        ],
        unverifiedViews: ['sole'],
        ...overrides,
      },
    };
    writeFileSync(path.join(propDir, 'product.json'), JSON.stringify(productJson, null, 2));
    return productJson;
  };
  writeProduct();

  const board = {
    STORY: { shotVideoVersion: 2, language: 'vi' },
    STRUCTURE: { scenes: [{ no: 1 }] },
    SB_DOC: {
      props: [{ id: 'red-shoes', name: 'Slingback shoes', imageUrl: 's0001-start.png' }],
    },
    SCENES: [
      {
        id: 's0001',
        scene: 1,
        referenceImage: 's0001-start.png',
        moments: [
          { id: 'm1', visible: 'Shoes emerge from box.', requiresRead: true, readWindow: { start: 0.4, end: 2.0 } },
        ],
        visual: {
          props: ['red-shoes'],
          guideFrames: [{ path: 's0001-guide-2.png' }],
        },
      },
      {
        id: 's0002',
        scene: 1,
        referenceImage: 's0002-start.png',
        moments: [{ id: 'm2', visible: 'Mochi smiles.', requiresRead: true, readWindow: { start: 0.2, end: 1.5 } }],
        visual: { props: [] },
      },
    ],
  };

  const writeBoard = () => {
    const content = Object.entries(board)
      .map(([k, v]) => `window.${k} = ${JSON.stringify(v)};`)
      .join('\n');
    writeFileSync(path.join(boardDir, 'scenes.js'), content);
  };
  writeBoard();

  const writeCommerce = (record) => {
    writeFileSync(path.join(boardDir, 'commerce.json'), JSON.stringify(record, null, 2));
  };

  const confirmedRecord = (extra = {}) => ({
    version: 1,
    status: 'confirmed',
    integrationType: 'T1',
    products: [
      {
        productName: 'Red slingback shoes',
        propId: 'red-shoes',
        reads: [{ shotId: 's0001', momentId: 'm1' }],
      },
    ],
    serial: null,
    revisions: { verifiedMasterSha256: null, storyRevision: 'rev-1' },
    holds: ['human_legal_hold'],
    customExtraField: { keepMe: true },
    ...extra,
  });

  return {
    root,
    channelDir,
    episodeDir,
    boardDir,
    propDir,
    listingPhoto,
    listingSha,
    still1,
    still2,
    stillOther,
    board,
    writeBoard,
    writeProduct,
    writeCommerce,
    confirmedRecord,
  };
}

describe('commerceGate & commerce_parity contract', () => {
  it('stays off when commerce.json is absent, unconfirmed, or unlinked serial even with broken products', (t) => {
    const f = makeCommerceFixture(t);
    assert.equal(commerceGate(f.episodeDir, f.board, ['s0001', 's0002']).status, 'off');

    for (const inactive of [
      { status: 'declined', products: 'broken-on-purpose' },
      { status: 'pending_evidence', products: [{ propId: '' }] },
      { status: 'pending_selection', products: [] },
      { status: 'confirmed', serial: { phase: 'plant', linkThisEpisode: false }, products: [{ propId: 'missing' }] },
    ]) {
      f.writeCommerce(inactive);
      const res = commerceGate(f.episodeDir, f.board, ['s0001', 's0002']);
      assert.equal(res.status, 'off');
      assert.deepEqual(res.issues, []);
    }
  });

  it('scopes commerce_record_invalid appropriately across broken JSON, bad propId, photo drift, empty reads, and missing moments', (t) => {
    const f = makeCommerceFixture(t);

    // 1. Malformed JSON blocks the episode
    writeFileSync(path.join(f.boardDir, 'commerce.json'), '{ broken json');
    assert.equal(commerceGate(f.episodeDir, f.board, ['s0002']).issues[0]?.code, 'commerce_record_invalid');

    // 2. Empty or unregistered propId blocks every shot in the episode
    f.writeCommerce(f.confirmedRecord({ products: [{ propId: '' }] }));
    assert.equal(commerceGate(f.episodeDir, f.board, ['s0002']).issues[0]?.code, 'commerce_record_invalid');

    // 3. Listing photo SHA drift blocks product shots (s0001) while leaving non-product shots (s0002) clear
    f.writeCommerce(f.confirmedRecord());
    writeFileSync(f.listingPhoto, PNG_B);
    assert.equal(commerceGate(f.episodeDir, f.board, ['s0001']).issues[0]?.code, 'commerce_record_invalid');
    assert.equal(commerceGate(f.episodeDir, f.board, ['s0002']).status, 'clear');
    writeFileSync(f.listingPhoto, PNG_A);

    // 4. Empty reads blocks product shots (s0001) while leaving non-product shots (s0002) clear
    f.writeCommerce(f.confirmedRecord({ products: [{ propId: 'red-shoes', reads: [] }] }));
    assert.equal(commerceGate(f.episodeDir, f.board, ['s0001']).issues[0]?.code, 'commerce_record_invalid');
    assert.equal(commerceGate(f.episodeDir, f.board, ['s0002']).status, 'clear');

    // 5. Missing read moment blocks product shots (s0001) while leaving non-product shots (s0002) clear
    f.writeCommerce(
      f.confirmedRecord({
        products: [{ propId: 'red-shoes', reads: [{ shotId: 's0001', momentId: 'm_missing' }] }],
      }),
    );
    assert.equal(commerceGate(f.episodeDir, f.board, ['s0001']).issues[0]?.code, 'commerce_record_invalid');
    assert.equal(commerceGate(f.episodeDir, f.board, ['s0002']).status, 'clear');
  });

  it('enforces declared read still receipts (missing, pass + not_shown, fail, and contract hash invalidation)', (t) => {
    const f = makeCommerceFixture(t);
    f.writeCommerce(f.confirmedRecord());

    // No submitted stills -> required
    assert.throws(
      () => assertCommerceGate(f.episodeDir, f.board, ['s0001'], []),
      /commerce_parity_required/,
    );

    // Unreviewed stills -> required
    assert.throws(
      () => assertCommerceGate(f.episodeDir, f.board, ['s0001']),
      /commerce_parity_required/,
    );

    // Prepare & pass still1, mark still2 notShown:true -> clear!
    const prep1 = manageCommerceParity({
      action: 'prepare',
      episodeDir: f.episodeDir,
      propId: 'red-shoes',
      target: 'still',
      mediaPath: f.still1,
      views: [{ box: [0, 0, 1, 1] }],
    });
    const rev1 = manageCommerceParity({
      action: 'review',
      episodeDir: f.episodeDir,
      evidenceId: prep1.evidenceId,
      reviewer: 'qa',
      observations: [
        { id: 'ribbon', state: 'match', seen: 'Flat black grosgrain band' },
        { id: 'ornament', state: 'match', seen: 'Dark metal rose ornament' },
        { id: 'brand-mark', state: 'not_visible', seen: 'Insole covered by foot' },
      ],
    });
    assert.equal(rev1.verdict, 'pass');

    // Still2 still unreviewed -> still blocked when both stills are submitted
    assert.equal(commerceGate(f.episodeDir, f.board, ['s0001']).issues[0]?.code, 'commerce_parity_required');

    const prep2 = manageCommerceParity({
      action: 'prepare',
      episodeDir: f.episodeDir,
      propId: 'red-shoes',
      target: 'still',
      mediaPath: f.still2,
      views: [{ box: [0, 0, 1, 1] }],
    });
    const rev2 = manageCommerceParity({
      action: 'review',
      episodeDir: f.episodeDir,
      evidenceId: prep2.evidenceId,
      reviewer: 'qa',
      notShown: true,
    });
    assert.equal(rev2.verdict, 'not_shown');
    assert.equal(commerceGate(f.episodeDir, f.board, ['s0001']).status, 'clear');

    // Replacing still2 with a fail blocks the shot with commerce_parity_failed and returns editPrompt
    const failed2 = manageCommerceParity({
      action: 'review',
      episodeDir: f.episodeDir,
      evidenceId: prep2.evidenceId,
      reviewer: 'qa',
      observations: [
        { id: 'ribbon', state: 'mismatch', seen: 'Tied patent bow instead of flat band' },
        { id: 'ornament', state: 'match', seen: 'Dark metal rose' },
        { id: 'brand-mark', state: 'not_visible', seen: 'Hidden' },
      ],
    });
    assert.equal(failed2.verdict, 'fail');
    assert.match(failed2.editPrompt, /ribbon: expected/);
    assert.throws(() => assertCommerceGate(f.episodeDir, f.board, ['s0001']), /commerce_parity_failed/);

    // Prior fail cannot be overwritten without supersede
    assert.throws(
      () =>
        manageCommerceParity({
          action: 'review',
          episodeDir: f.episodeDir,
          evidenceId: prep2.evidenceId,
          reviewer: 'qa',
          notShown: true,
        }),
      /commerce_fail_kept/,
    );

    // Supersede with reason restores pass + not_shown
    manageCommerceParity({
      action: 'review',
      episodeDir: f.episodeDir,
      evidenceId: prep2.evidenceId,
      reviewer: 'qa',
      notShown: true,
      supersede: 'Verified guide-2 frames upper torso only without shoes.',
    });
    assert.equal(commerceGate(f.episodeDir, f.board, ['s0001']).status, 'clear');

    // Changing unverifiedViews does NOT invalidate reviews, whereas changing variant/invariants DOES
    f.writeProduct({ unverifiedViews: ['sole', 'inside-heel'] });
    assert.equal(commerceGate(f.episodeDir, f.board, ['s0001']).status, 'clear');

    f.writeProduct({ variant: 'Emerald green, 6 cm block heel' });
    assert.equal(commerceGate(f.episodeDir, f.board, ['s0001']).issues[0]?.code, 'commerce_parity_required');
  });

  it('normalizes decomposed Vietnamese exactText and rejects tone mismatches even when caller sends state:"match"', (t) => {
    const f = makeCommerceFixture(t);
    f.writeCommerce(f.confirmedRecord());

    const prep = manageCommerceParity({
      action: 'prepare',
      episodeDir: f.episodeDir,
      propId: 'red-shoes',
      target: 'still',
      mediaPath: f.still1,
      views: [{ box: [0, 0, 1, 1] }],
    });

    // Decomposed NFD Vietnamese ("Dâ\u0300u Gio\u0301 Xanh") matches NFC "Dầu Gió Xanh"
    const decomposed = 'Dầu Gió Xanh'.normalize('NFD');
    const passRes = manageCommerceParity({
      action: 'review',
      episodeDir: f.episodeDir,
      evidenceId: prep.evidenceId,
      reviewer: 'qa',
      observations: [
        { id: 'ribbon', state: 'match', seen: 'Flat black grosgrain band' },
        { id: 'ornament', state: 'match', seen: 'Dark metal rose' },
        { id: 'brand-mark', state: 'not_visible', seen: 'Printed label clearly visible', read: `  ${decomposed}  ` },
      ],
    });
    assert.equal(passRes.verdict, 'pass');
    assert.equal(passRes.observations.find((o) => o.id === 'brand-mark').state, 'match');

    // Wrong Vietnamese tone ("Dấu Gió Xanh" instead of "Dầu Gió Xanh") forces mismatch -> fail even if caller wrote state:"match"
    const wrongTone = manageCommerceParity({
      action: 'review',
      episodeDir: f.episodeDir,
      evidenceId: prep.evidenceId,
      reviewer: 'qa',
      observations: [
        { id: 'ribbon', state: 'match', seen: 'Flat black grosgrain band' },
        { id: 'ornament', state: 'match', seen: 'Dark metal rose' },
        { id: 'brand-mark', state: 'match', seen: 'Printed label visible', read: 'Dấu Gió Xanh' },
      ],
    });
    assert.equal(wrongTone.verdict, 'fail');
    assert.equal(wrongTone.observations.find((o) => o.id === 'brand-mark').state, 'mismatch');
  });

  it('crops accurately with ffmpeg, withholds exactText answers in prepare, and updates verifiedMasterSha256 while preserving unknown keys and human holds', (t) => {
    const f = makeCommerceFixture(t);
    f.writeCommerce(f.confirmedRecord({ holds: ['human_legal_hold', 'visual_parity_mismatch', 'visual_parity_mismatch:red-shoes:ribbon'] }));

    // Synthesize a small 80x60 1-second video for master prepare/review
    const masterVideo = path.join(f.episodeDir, 'output-master.mp4');
    execFileSync('ffmpeg', [
      '-nostdin',
      '-v',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'color=c=red:s=80x60:r=10:d=1',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      masterVideo,
    ]);

    // Master prepare requires 3 distinct timestamps per declared read
    assert.throws(
      () =>
        manageCommerceParity({
          action: 'prepare',
          episodeDir: f.episodeDir,
          propId: 'red-shoes',
          target: 'master',
          mediaPath: masterVideo,
          views: [
            { box: [0.25, 0.25, 0.5, 0.5], atSeconds: 0.1, read: { shotId: 's0001', momentId: 'm1' } },
            { box: [0.25, 0.25, 0.5, 0.5], atSeconds: 0.4, read: { shotId: 's0001', momentId: 'm1' } },
          ],
        }),
      /commerce_reads_pending/,
    );

    const prepared = manageCommerceParity({
      action: 'prepare',
      episodeDir: f.episodeDir,
      propId: 'red-shoes',
      target: 'master',
      mediaPath: masterVideo,
      views: [
        { box: [0.25, 0.25, 0.5, 0.5], atSeconds: 0.1, read: { shotId: 's0001', momentId: 'm1' } },
        { box: [0.25, 0.25, 0.5, 0.5], atSeconds: 0.4, read: { shotId: 's0001', momentId: 'm1' } },
        { box: [0.25, 0.25, 0.5, 0.5], atSeconds: 0.7, read: { shotId: 's0001', momentId: 'm1' } },
      ],
    });

    // Verify cropped pixel dimensions (50% of 80x60 = 40x30) and zero leakage of exactText answer
    assert.deepEqual(prepared.views[0].nativeCropSize, { width: 40, height: 30 });
    const cropMeta = verifyImageFile(prepared.views[0].cropFile);
    assert.equal(cropMeta.width, 40);
    assert.equal(cropMeta.height, 30);
    assert.equal(cropMeta.mimeType, 'image/png');
    assert.equal(existsSync(prepared.views[0].compareFile), true);
    assert.equal(JSON.stringify(prepared).includes('Dầu Gió Xanh'), false);

    // Concurrent edit detection when expectedCommerceSha256 is stale
    assert.throws(
      () => applyMasterParityToCommerce(f.episodeDir, 'red-shoes', prepared.mediaSha256, 'pass', [], '0'.repeat(64)),
      /commerce_record_changed/,
    );

    const reviewed = manageCommerceParity({
      action: 'review',
      episodeDir: f.episodeDir,
      evidenceId: prepared.evidenceId,
      reviewer: 'qa',
      observations: [
        { id: 'ribbon', state: 'match', seen: 'Flat black grosgrain band' },
        { id: 'ornament', state: 'match', seen: 'Dark metal rose' },
        { id: 'brand-mark', state: 'match', seen: 'Insole text crisp', read: 'Dầu Gió Xanh' },
      ],
    });
    assert.equal(reviewed.verdict, 'pass');

    const updatedCommerce = JSON.parse(readFileSync(path.join(f.boardDir, 'commerce.json'), 'utf8'));
    assert.equal(updatedCommerce.revisions.verifiedMasterSha256, prepared.mediaSha256);
    assert.equal(updatedCommerce.revisions.storyRevision, 'rev-1');
    assert.deepEqual(updatedCommerce.customExtraField, { keepMe: true });
    // Tool-owned hold for red-shoes removed; human holds and bare visual_parity_mismatch preserved
    assert.deepEqual(updatedCommerce.holds, ['human_legal_hold', 'visual_parity_mismatch']);
  });
});
