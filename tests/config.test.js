import test from 'node:test';
import assert from 'node:assert/strict';
// 用独立模块实例读取纯配置，避免测试进程后续集成测试注入的环境变量互相影响。
const { STYLES, createModelConfigMap, listPublicModels, modelConfigMap } = await import('../api/_config.js?config-unit');

test('modelConfigMap 集中登记四家模型，默认地址符合各自官方兼容接口', () => {
  const map = createModelConfigMap({});
  assert.deepEqual(Object.keys(map), ['doubao', 'deepseek', 'qwen', 'kimi']);
  assert.equal(map.doubao.baseURL, 'https://ark.cn-beijing.volces.com/api/v3');
  assert.equal(map.deepseek.baseURL, 'https://api.deepseek.com/v1');
  assert.equal(map.qwen.baseURL, 'https://dashscope.aliyuncs.com/compatible-mode/v1');
  assert.equal(map.kimi.baseURL, 'https://api.moonshot.cn/v1');
  assert.equal(Object.keys(modelConfigMap).length, 4);
});

test('环境变量注入密钥与模型 ID，未配置密钥的模型不会伪装成可用', () => {
  const map = createModelConfigMap({
    DOUBAO_API_KEY: ' d-key ', DOUBAO_MODEL: ' custom-doubao ',
    DEEPSEEK_API_KEY: 'ds-key',
    DASHSCOPE_API_KEY: 'qwen-alias-key', QWEN_MODEL: 'qwen-test',
    MOONSHOT_API_KEY: 'kimi-alias-key', KIMI_BASE_URL: 'http://127.0.0.1:9000/kimi/',
  });
  assert.equal(map.doubao.apiKey, 'd-key');
  assert.equal(map.doubao.model, 'custom-doubao');
  assert.equal(map.deepseek.apiKey, 'ds-key');
  assert.equal(map.qwen.apiKey, 'qwen-alias-key');
  assert.equal(map.qwen.model, 'qwen-test');
  assert.equal(map.kimi.apiKey, 'kimi-alias-key');
  assert.equal(map.kimi.baseURL, 'http://127.0.0.1:9000/kimi');
  assert.equal(listPublicModels(map).find((m) => m.key === 'doubao').configured, true);
  assert.equal(listPublicModels(map).find((m) => m.key === 'deepseek').configured, true);
});

test('公开模型列表不包含 apiKey 或 baseURL', () => {
  const all = Object.fromEntries([
    ['DOUBAO_API_KEY', 'secret-d'], ['DEEPSEEK_API_KEY', 'secret-ds'], ['QWEN_API_KEY', 'secret-q'], ['KIMI_API_KEY', 'secret-k'],
  ]);
  const models = listPublicModels(createModelConfigMap(all));
  const serialized = JSON.stringify(models);
  assert.equal(models.length, 4);
  assert.ok(models.every((m) => m.configured));
  assert.ok(models.every((m) => !('apiKey' in m) && !('baseURL' in m)));
  for (const secret of Object.values(all)) assert.ok(!serialized.includes(secret));
});

test('拔高拓展登记了三种起名风格', () => {
  assert.deepEqual(Object.values(STYLES).map((style) => style.label), ['国风', '现代简约', '英文名字']);
});

test('演示模式可让四个模型下拉均显示已就绪，但不会凭空产生真实密钥', () => {
  const map = createModelConfigMap({});
  assert.ok(listPublicModels(map).every((m) => !m.configured));
  assert.ok(listPublicModels(map, { demo: true }).every((m) => m.configured));
  assert.ok(Object.values(map).every((m) => m.apiKey === ''));
});
