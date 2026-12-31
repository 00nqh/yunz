import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const rulesText = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'firebase-blueprint.json'), 'utf8')
) as {
  entities: Record<string, { required?: string[]; properties: Record<string, unknown> }>;
  firestore: Record<string, { schema: { $ref: string } | string; description: string }>;
};

test('firestore.rules starts with rules_version 2 and global default-deny catch-all', () => {
  assert.match(rulesText, /^rules_version = '2';/);
  const catchAllIndex = rulesText.indexOf('match /{document=**}');
  const firstCollectionIndex = rulesText.indexOf('match /admins/{uid}');
  assert.ok(catchAllIndex > 0, 'Global default-deny catch-all must exist');
  assert.ok(
    catchAllIndex < firstCollectionIndex,
    'Global default-deny catch-all must be first match block'
  );
  assert.match(
    rulesText,
    /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/
  );
});

test('every collection in firebase-blueprint.json has a matching rule block in firestore.rules', () => {
  for (const collectionPath of Object.keys(blueprint.firestore)) {
    assert.ok(
      rulesText.includes(`match ${collectionPath}`),
      `Missing match block in firestore.rules for blueprint path: ${collectionPath}`
    );
  }
});

test('Dirty Dozen #1 & #2: enforces email_verified == true and blocks client writes to /admins', () => {
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(
    rulesText,
    /match \/admins\/\{uid\}[\s\S]*?allow write: if false;/
  );
});

test('Dirty Dozen #4 & #5: sample likes and poll votes use strict affectedKeys().hasOnly, +/-1 delta, and block votes when poll is disabled', () => {
  assert.match(
    rulesText,
    /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['likes', 'updatedAt'\]\)/
  );
  assert.match(
    rulesText,
    /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['leftVotes', 'rightVotes', 'updatedAt'\]\)/
  );
  assert.match(
    rulesText,
    /\(!\('enabled' in data\) \|\| data\.enabled is bool\)/
  );
  assert.match(
    rulesText,
    /\(!\('enabled' in existing\(\)\) \|\| existing\(\)\.enabled == true\)/
  );
});

test('Dirty Dozen #6, #7, #8, #9: PII orders & private settings & sampleVault are strictly Admin-only for reads', () => {
  assert.match(
    rulesText,
    /match \/orders\/\{orderId\}[\s\S]*?allow get: if isValidId\(orderId\) && isAdmin\(\);[\s\S]*?allow list: if isAdmin\(\);/
  );
  assert.match(
    rulesText,
    /match \/orders\/\{orderId\}[\s\S]*?tiktok\\\\\.com[\s\S]*?'payerTransferInfo' in incoming\(\)[\s\S]*?incoming\(\)\.paidAmountVnd == 0[\s\S]*?'Edit theo yêu cầu', 'Nhập code'\][\s\S]*?incoming\(\)\.needPrivacy == false[\s\S]*?incoming\(\)\.needPrivacy == true[\s\S]*?incoming\(\)\.status == 'pending'/
  );
  assert.match(
    rulesText,
    /match \/orders\/\{orderId\}[\s\S]*?allow update:[\s\S]*?affectedKeys\(\)\.hasOnly\(\[\s*'status', 'paidAmountVnd', 'transferDate', 'transferGateway',\s*'transferContent', 'transferDescription', 'transferRef', 'transferMethod'\s*\]\)[\s\S]*?isAdmin\(\);/
  );
  assert.match(
    rulesText,
    /match \/settings\/private[\s\S]*?allow get: if isAdmin\(\);/
  );
  assert.match(
    rulesText,
    /match \/sampleVault\/\{sampleId\}[\s\S]*?allow get: if isValidId\(sampleId\) && isAdmin\(\);[\s\S]*?allow list: if isAdmin\(\);/
  );
});

test('Payment sessions enforce capability-scoped get, Admin-only list/update, and anti-forgery create', () => {
  assert.match(
    rulesText,
    /match \/paymentSessions\/\{sessionId\}[\s\S]*?allow list: if isAdmin\(\);/
  );
  assert.match(
    rulesText,
    /match \/paymentSessions\/\{sessionId\}[\s\S]*?sessionId\.size\(\) >= 32/
  );
  assert.match(
    rulesText,
    /match \/paymentSessions\/\{sessionId\}[\s\S]*?incoming\(\)\.amountVnd >= 11000[\s\S]*?incoming\(\)\.status == 'pending'[\s\S]*?incoming\(\)\.paidAmountVnd == 0[\s\S]*?incoming\(\)\.deliveredItems\.size\(\) == 0/
  );
  assert.match(
    rulesText,
    /data\.status in \['pending', 'paid', 'expired', 'rejected_zalopay'\]/
  );
  assert.match(
    rulesText,
    /\(data\.status != 'rejected_zalopay' \|\| data\.deliveredItems\.size\(\) == 0\)/
  );
  assert.match(
    rulesText,
    /match \/paymentSessions\/\{sessionId\}[\s\S]*?allow update:[\s\S]*?isAdmin\(\);/
  );
});

test('Dirty Dozen #10, #11, #12: enforces isValidId, server request.time timestamps, and no bare open read/write', () => {
  assert.equal(rulesText.includes('allow read: if true'), false);
  assert.equal(rulesText.includes('allow write: if true'), false);
  assert.equal(rulesText.includes('allow get: if true'), false);
  assert.equal(rulesText.includes('allow list: if true'), false);
  assert.match(rulesText, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rulesText, /isSafeOptionalUrl/);
});

test('Order serviceName bound is >= 1 .. <= 100 and no duplicate upper-bound size() typos exist', () => {
  assert.match(
    rulesText,
    /data\.serviceName is string && data\.serviceName\.size\(\) >= 1 && data\.serviceName\.size\(\) <= 100/
  );
  const duplicateUpperBoundPattern =
    /([a-zA-Z0-9_.]+)\.size\(\)\s*<=\s*(\d+)\s*&&\s*\1\.size\(\)\s*<=\s*(\d+)/g;
  assert.equal(
    duplicateUpperBoundPattern.test(rulesText),
    false,
    'Found duplicate <= size() bound typo instead of >= min && <= max'
  );
  const rangePattern =
    /([a-zA-Z0-9_.]+)\.size\(\)\s*>=\s*(\d+)\s*&&\s*\1\.size\(\)\s*<=\s*(\d+)/g;
  let matchCount = 0;
  for (const m of rulesText.matchAll(rangePattern)) {
    const minVal = Number(m[2]);
    const maxVal = Number(m[3]);
    assert.ok(
      minVal <= maxVal,
      `Invalid size() range for ${m[1]}: ${minVal}..${maxVal}`
    );
    matchCount += 1;
  }
  assert.ok(matchCount >= 15, 'Expected at least 15 >= min && <= max size() checks');
});

test('Pavilion events enforce Admin-only writes, category-isolated Intro/Pj discount bounds, and strict server request.time window on /events/active_reward', () => {
  assert.match(
    rulesText,
    /match \/events\/active\s*\{[\s\S]*?isValidPavilionEvent\(incoming\(\)\)[\s\S]*?incoming\(\)\.updatedAt == request\.time[\s\S]*?isAdmin\(\);/
  );
  assert.match(
    rulesText,
    /function isValidEventDiscountScope\(scope\)\s*\{\s*return scope in \['flat_price', 'exact_price', 'min_price', 'amount_off'\];\s*\}/
  );
  assert.match(rulesText, /'introDiscountEnabled'/);
  assert.match(rulesText, /'pjDiscountEnabled'/);
  assert.match(
    rulesText,
    /match \/events\/active_reward\s*\{[\s\S]*?allow get: if isAdmin\(\) \|\| isActiveEventShareWindow\(\);/
  );
  assert.match(
    rulesText,
    /function isActiveEventShareWindow\(\)[\s\S]*?request\.time >= get\(\/databases\/\$\(database\)\/documents\/events\/active\)\.data\.startAt[\s\S]*?request\.time <= get\(\/databases\/\$\(database\)\/documents\/events\/active\)\.data\.endAt/
  );
});


