import test from 'node:test';
import assert from 'node:assert/strict';
import { demoAnswerFor, demoHistory, isDemoMode, streamDemoCompletion } from '../api/_demo.js';

test('演示模式开关默认关闭，DEMO_MODE=1 才启用', () => {
  assert.equal(isDemoMode({}), false);
  assert.equal(isDemoMode({ DEMO_MODE: '0' }), false);
  assert.equal(isDemoMode({ DEMO_MODE: '1' }), true);
});

test('演示文案覆盖三风格与男女线索，每种都恰好三组名字', () => {
  for (const style of ['guofeng', 'modern', 'english']) {
    for (const requirement of ['男孩、国风、简约，希望有书卷气', '女孩，温婉、诗意，有古典文学出处']) {
      const answer = demoAnswerFor({ requirement, style });
      assert.equal(answer.match(/^\d+\. /gm)?.length, 3, `${style} / ${requirement}`);
      assert.equal(answer.match(/^寓意：/gm)?.length, 3);
      assert.equal(answer.match(/^推荐：/gm)?.length, 3);
    }
  }
  assert.match(demoAnswerFor({ requirement: '女孩，国风', style: 'guofeng' }), /清漪[\s\S]*静姝[\s\S]*望舒/);
  assert.match(demoAnswerFor({ requirement: '男孩，国风', style: 'guofeng' }), /景行[\s\S]*怀瑾[\s\S]*知远/);
  assert.match(demoAnswerFor({ requirement: '男孩英文名', style: 'english' }), /Ethan[\s\S]*Leo[\s\S]*Julian/);
});

test('演示调用逐片回调、拼接无损、可中止，示例档案字段完整', async () => {
  const expected = demoAnswerFor({ requirement: '女孩，国风', style: 'guofeng' });
  const pieces = [];
  const result = await streamDemoCompletion({
    config: { label: '豆包', model: 'demo-model' },
    requirement: '女孩，国风',
    style: 'guofeng',
    delayMs: 1,
    onDelta: (piece) => pieces.push(piece),
  });
  assert.ok(pieces.length >= 20, '应按多个片段返回，供页面展示流式效果');
  assert.equal(pieces.join(''), expected);
  assert.equal(result.text, expected);
  assert.equal(result.provider, '豆包');

  const aborted = new AbortController();
  aborted.abort();
  await assert.rejects(() => streamDemoCompletion({ config: { label: '豆包', model: 'demo-model' }, requirement: '男孩', style: 'modern', signal: aborted.signal, onDelta: () => {} }));

  const rows = demoHistory();
  assert.equal(rows.length, 3);
  for (const row of rows) {
    for (const field of ['id', 'user_requirement', 'name_result', 'model_name', 'created_at']) assert.ok(field in row);
    assert.ok(!Number.isNaN(Date.parse(row.created_at)));
    assert.equal(row.name_result.match(/^\d+\. /gm)?.length, 3);
  }
});
