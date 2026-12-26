import assert from 'node:assert/strict';
import test from 'node:test';
import { createDatabaseAdapter, runMigrations } from '../server/db/adapter.js';
import { generateCustomerSupportReply } from '../server/services/customerSupportAi.js';

async function createKnowledgeDb() {
  const db = createDatabaseAdapter({ client: 'sqlite', sqlitePath: ':memory:' });
  await runMigrations(db);
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO courses (
      id, title, subtitle, category, level, instructor_name, instructor_id,
      price_bdt, lesson_count, syllabus_json, created_at, updated_at, published, enrolled_count
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ['published-beginner', 'Beginner English', '', 'spoken-english', 'beginner', 'Alomgir Hossain', '', 4500, 24, '[]', now, now, 1, 20],
  );
  await db.run(
    `INSERT INTO courses (
      id, title, subtitle, category, level, instructor_name, instructor_id,
      price_bdt, lesson_count, syllabus_json, created_at, updated_at, published, enrolled_count
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ['hidden-course', 'Hidden Course', '', 'test', 'advanced', 'Alomgir Hossain', '', 99999, 10, '[]', now, now, 0, 100],
  );
  return db;
}

const provider = {
  endpoint: 'https://ai.example.test/v1/chat/completions',
  apiKey: 'test-only-key',
  model: 'test-model',
};

test('customer support AI uses only published course facts and accepts a verified BDT fee', async () => {
  const db = await createKnowledgeDb();
  try {
    let sentPayload: Record<string, unknown> | undefined;
    const result = await generateCustomerSupportReply(
      'Beginner English course fee কত?',
      'bn',
      db,
      {
        provider,
        transport: async (_provider, payload) => {
          sentPayload = payload;
          return {
            choices: [{
              message: {
                content: JSON.stringify({
                  reply: 'Beginner English কোর্সের ফি ৳৪,৫০০।',
                  needsHuman: false,
                  confidence: 0.96,
                }),
              },
            }],
          };
        },
      },
    );
    assert.equal(result.status, 'replied');
    assert.equal(result.reply, 'Beginner English কোর্সের ফি ৳৪,৫০০।');
    const messages = sentPayload?.messages as Array<{ role: string; content: string }>;
    assert.match(messages[0].content, /Beginner English/);
    assert.doesNotMatch(messages[0].content, /Hidden Course/);
    assert.match(messages[0].content, /4500/);
    assert.doesNotMatch(messages[0].content, /99999/);
  } finally {
    await db.close();
  }
});

test('customer support AI hands off unverified prices instead of inventing fees', async () => {
  const db = await createKnowledgeDb();
  try {
    const result = await generateCustomerSupportReply(
      'What is the fee?',
      'en',
      db,
      {
        provider,
        transport: async () => ({
          choices: [{
            message: {
              content: JSON.stringify({
                reply: 'The course fee is BDT 99,999.',
                needsHuman: false,
                confidence: 0.99,
              }),
            },
          }],
        }),
      },
    );
    assert.equal(result.status, 'handoff');
    assert.match(result.reply || '', /team/i);
  } finally {
    await db.close();
  }
});

test('customer support AI rejects unverified prices written with Bangla numerals', async () => {
  const db = await createKnowledgeDb();
  try {
    const result = await generateCustomerSupportReply(
      'কোর্সের ফি কত?',
      'bn',
      db,
      {
        provider,
        transport: async () => ({
          choices: [{
            message: {
              content: JSON.stringify({
                reply: 'এই কোর্সের ফি ৳৯৯,৯৯৯।',
                needsHuman: false,
                confidence: 0.99,
              }),
            },
          }],
        }),
      },
    );
    assert.equal(result.status, 'handoff');
    assert.match(result.reply || '', /টিম/);
  } finally {
    await db.close();
  }
});

test('customer support AI hands off when the model is uncertain or the facts are insufficient', async () => {
  const db = await createKnowledgeDb();
  try {
    const result = await generateCustomerSupportReply(
      'Can you guarantee admission tomorrow?',
      'en',
      db,
      {
        provider,
        transport: async () => ({
          choices: [{
            message: {
              content: JSON.stringify({
                reply: 'Admission is guaranteed tomorrow.',
                needsHuman: true,
                confidence: 0.98,
              }),
            },
          }],
        }),
      },
    );
    assert.equal(result.status, 'handoff');
    assert.match(result.reply || '', /team/i);
  } finally {
    await db.close();
  }
});

test('customer support AI remains unavailable without a configured provider', async () => {
  const db = await createKnowledgeDb();
  try {
    const result = await generateCustomerSupportReply('Hello', 'en', db, { provider: null });
    assert.deepEqual(result, { status: 'not_configured' });
  } finally {
    await db.close();
  }
});


test('customer support AI rejects unlabelled or foreign-currency fee claims', async () => {
  const db = await createKnowledgeDb();
  try {
    for (const reply of ['The course fee is 5,000.', 'The course fee is $45.']) {
      const result = await generateCustomerSupportReply(
        'What is the course fee?',
        'en',
        db,
        {
          provider,
          transport: async () => ({
            choices: [{
              message: {
                content: JSON.stringify({ reply, needsHuman: false, confidence: 0.99 }),
              },
            }],
          }),
        },
      );
      assert.equal(result.status, 'handoff', reply);
      assert.match(result.reply || '', /team/i);
    }
  } finally {
    await db.close();
  }
});

test('customer support AI accepts an exact published fee when the currency marker is omitted', async () => {
  const db = await createKnowledgeDb();
  try {
    const result = await generateCustomerSupportReply(
      'What is the course fee?',
      'en',
      db,
      {
        provider,
        transport: async () => ({
          choices: [{
            message: {
              content: JSON.stringify({
                reply: 'The Beginner English course fee is 4,500.',
                needsHuman: false,
                confidence: 0.99,
              }),
            },
          }],
        }),
      },
    );
    assert.equal(result.status, 'replied');
  } finally {
    await db.close();
  }
});
