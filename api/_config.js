// 四家平台都提供 OpenAI 兼容的 /chat/completions。
// 只需在这里维护“叫什么、请求发往哪里、用哪个模型、读哪个环境变量”。
const DEFAULT_BASE_URLS = {
  doubao: 'https://ark.cn-beijing.volces.com/api/v3',
  deepseek: 'https://api.deepseek.com/v1',
  qwen: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  kimi: 'https://api.moonshot.cn/v1',
};

const DEFAULT_MODELS = {
  doubao: 'doubao-seed-1-6-250615',
  deepseek: 'deepseek-chat',
  qwen: 'qwen-plus',
  kimi: 'moonshot-v1-8k',
};

/** 拔高拓展：三种起名风格。新增风格只需在此登记并补充提示词。 */
export const STYLES = Object.freeze({
  guofeng: {
    label: '国风',
    description: '诗词典故，清雅有出处',
    guidance: '偏国风：名字优先从诗经、楚辞、唐诗宋词等古典文学中取意，说明出处；适合中文名。',
  },
  modern: {
    label: '现代简约',
    description: '干净好听，日常不费力',
    guidance: '偏现代简约：优先选用笔画简洁、读音清亮、现代感强的中文名，寓意用当代语言表达，不必强求出处。',
  },
  english: {
    label: '英文名字',
    description: '地道易读，含义有温度',
    guidance: '英文名字：给出 3 个地道、易拼读的英文名，注明适用性别倾向、中文含义和气质联想；不要用拼音硬凑英文名。',
  },
});

const clean = (value) => (typeof value === 'string' ? value.trim() : '');
const baseURL = (value, fallback) => (clean(value) || fallback).replace(/\/+$/, '');

/**
 * 配置工厂：显式传入 env 便于单元测试；应用运行时直接使用 process.env。
 * 这里仅在服务端执行，apiKey 永远不会由 /api/models 或页面脚本下发。
 */
export function createModelConfigMap(env = process.env) {
  return {
    doubao: {
      label: '豆包',
      baseURL: baseURL(env.DOUBAO_BASE_URL, DEFAULT_BASE_URLS.doubao),
      apiKey: clean(env.DOUBAO_API_KEY),
      model: clean(env.DOUBAO_MODEL) || DEFAULT_MODELS.doubao,
    },
    deepseek: {
      label: 'DeepSeek',
      baseURL: baseURL(env.DEEPSEEK_BASE_URL, DEFAULT_BASE_URLS.deepseek),
      apiKey: clean(env.DEEPSEEK_API_KEY),
      model: clean(env.DEEPSEEK_MODEL) || DEFAULT_MODELS.deepseek,
    },
    qwen: {
      label: '通义千问',
      baseURL: baseURL(env.QWEN_BASE_URL, DEFAULT_BASE_URLS.qwen),
      apiKey: clean(env.QWEN_API_KEY || env.DASHSCOPE_API_KEY),
      model: clean(env.QWEN_MODEL) || DEFAULT_MODELS.qwen,
    },
    kimi: {
      label: 'Kimi',
      baseURL: baseURL(env.KIMI_BASE_URL, DEFAULT_BASE_URLS.kimi),
      apiKey: clean(env.KIMI_API_KEY || env.MOONSHOT_API_KEY),
      model: clean(env.KIMI_MODEL) || DEFAULT_MODELS.kimi,
    },
  };
}

/**
 * 阶段 2 的核心：一份模型配置表。
 * 调用代码只认 modelConfigMap[key] 的 baseURL / apiKey / model，
 * 不再为 doubao、deepseek、qwen、kimi 写四套请求分支。
 */
export const modelConfigMap = createModelConfigMap(process.env);

/** 只返回可公开的元数据，绝不包含 apiKey / baseURL。 */
export function listPublicModels(map = modelConfigMap, { demo = false } = {}) {
  return Object.entries(map).map(([key, config]) => ({
    key,
    label: config.label,
    model: config.model,
    configured: Boolean(config.apiKey) || demo,
  }));
}
