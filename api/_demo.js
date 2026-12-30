// 公开演示模式（DEMO_MODE=1）：不访问任何模型或数据库，返回明确标注的内置示例。
// 仅用于没有 API Key 时展示页面与流式交互；页面会自动显示“演示模式”，不会冒充真实 AI 结果。
export function isDemoMode(env = process.env) {
  return env.DEMO_MODE === '1';
}

const GUOFENG_MALE = [
  '1. 景行｜jǐng xíng',
  '寓意：出自《诗经·小雅》“高山仰止，景行行止”，景行指光明正大的德行，也有大道、正路之意。',
  '推荐：读音清朗，字形简净；“景”含日光与远景，“行”有笃行之态，书卷气与男孩的明朗气质兼得。',
  '',
  '2. 怀瑾｜huái jǐn',
  '寓意：出自《楚辞·九章》“怀瑾握瑜兮”，瑾、瑜皆为美玉，比喻怀有纯洁美好的品德。',
  '推荐：温润而不柔弱，含蓄而有分量。简约两字，把古典的珍重与少年的赤诚藏进名字里。',
  '',
  '3. 知远｜zhī yuǎn',
  '寓意：化用诸葛亮《诫子书》“非淡泊无以明志，非宁静无以致远”，知而能远，寓意见识通达、志存高远。',
  '推荐：笔画利落，读来沉稳舒展；既有现代简约的清爽，也保留了国风“致远”的余韵。',
].join('\n');

const GUOFENG_FEMALE = [
  '1. 清漪｜qīng yī',
  '寓意：出自《诗经·魏风·伐檀》“河水清且涟猗”，清漪指清澈的水波，也喻清新柔美的气质。',
  '推荐：音韵轻柔，画面澄净，如春水初生，温婉中自有灵气。',
  '',
  '2. 静姝｜jìng shū',
  '寓意：出自《诗经·邶风·静女》“静女其姝”，形容娴静美好的女子。',
  '推荐：典雅端庄，字面温润；“静”是定力，“姝”是美好，愿她自在从容。',
  '',
  '3. 望舒｜wàng shū',
  '寓意：出自《楚辞·离骚》“前望舒使先驱兮”，望舒是为月亮驾车的神，后借指明月。',
  '推荐：读来舒展清朗，带有月光般的温柔与高洁，诗意悠长。',
].join('\n');

const MODERN_MALE = [
  '1. 云舟｜yún zhōu',
  '寓意：如一叶轻舟行于云水之间，寓意愿你自在从容，也有乘风远行的勇气。',
  '推荐：清朗疏阔，现代而不失诗意，适合追求简约气质的男孩。',
  '',
  '2. 望舒｜wàng shū',
  '寓意：古代神话中为月亮驾车的女神，也指名士的高洁风骨。',
  '推荐：优雅大气，读音舒展，在现代语境中依然清新。',
  '',
  '3. 嘉树｜jiā shù',
  '寓意：出自《楚辞》“后皇嘉树，橘徕服兮”，赞美挺拔美好的树木。',
  '推荐：端正温厚，寓意品格美好、茁壮成长。',
].join('\n');

const MODERN_FEMALE = [
  '1. 初晴｜chū qíng',
  '寓意：雨后初晴，天色澄明，寓意走过风雨后总能遇见光亮。',
  '推荐：两个字清亮轻快，没有堆砌，适合明亮爱笑的女孩。',
  '',
  '2. 知夏｜zhī xià',
  '寓意：知晓盛夏，也惜取光阴；如夏天一样明朗、热烈、有生命力。',
  '推荐：简洁好写，读音舒展，带着向阳生长的朝气。',
  '',
  '3. 予安｜yǔ ān',
  '寓意：予人安宁，也愿自己被世界温柔以待。',
  '推荐：柔和克制，干净耐听，是现代生活里的一份从容祝愿。',
].join('\n');

const ENGLISH_FEMALE = [
  '1. Ava｜AY-vuh',
  '寓意：简洁、优雅，带有生命与活力的联想。',
  '推荐：两个音节好读易记，自信大方，适合独立开朗的女生。',
  '',
  '2. Claire｜klair',
  '寓意：源自法语，意为明亮、清澈。',
  '推荐：知性而温柔，拼写直观，适合希望名字有书卷气的孩子。',
  '',
  '3. Iris｜EYE-ris',
  '寓意：源自希腊语，意为彩虹，也是鸢尾花的名字。',
  '推荐：短小有辨识度，寓意多彩与希望，清新而坚定。',
].join('\n');

const ENGLISH_MALE = [
  '1. Ethan｜EE-thun',
  '寓意：源自希伯来语，常被解释为坚定、可靠、有恒心。',
  '推荐：两个音节沉稳清朗，拼写直观，适合真诚笃定的男孩。',
  '',
  '2. Leo｜LEE-oh',
  '寓意：源自拉丁语，意为狮子，象征勇气、力量与自信。',
  '推荐：短小明亮、国际通用、易读易记，带着阳光般的朝气。',
  '',
  '3. Julian｜JOO-lee-un',
  '寓意：源自拉丁语家族的名称，带有青春、温文尔雅的气质。',
  '推荐：优雅而不刻意，既有书卷气，也适合现代国际交流。',
].join('\n');

/** 根据风格与需求中的性别线索选择内置示例；仅用于演示。 */
export function demoAnswerFor({ requirement = '', style = 'guofeng' } = {}) {
  const asksForFemale = /女|她|公主|妹妹|姐姐/.test(requirement);
  if (style === 'english') return asksForFemale ? ENGLISH_FEMALE : ENGLISH_MALE;
  if (style === 'modern') return asksForFemale ? MODERN_FEMALE : MODERN_MALE;
  return asksForFemale ? GUOFENG_FEMALE : GUOFENG_MALE;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 按小片段模拟流式返回。接口与真实 streamChatCompletion 相同，便于 name.js 复用同一个 SSE 写出循环。
 * @param {{config:{label:string,model:string},requirement:string,style:string,signal?:AbortSignal,onDelta:(chunk:string)=>void,delayMs?:number}} params
 */
export async function streamDemoCompletion({ config, requirement, style, signal, onDelta, delayMs = 32 }) {
  const text = demoAnswerFor({ requirement, style });
  const chunks = text.match(/[\s\S]{1,5}/g) || [];
  for (const chunk of chunks) {
    if (signal?.aborted) throw signal.reason || new DOMException('Aborted', 'AbortError');
    onDelta(chunk);
    await sleep(delayMs);
  }
  if (signal?.aborted) throw signal.reason || new DOMException('Aborted', 'AbortError');
  return { text, model: config.model, provider: config.label };
}

/** 演示模式的静态示例档案，明确不属于真实数据库记录。 */
export function demoHistory() {
  const now = Date.now();
  return [
    { id: 'demo-3', user_requirement: '女孩，温婉、诗意，名字最好有古典文学出处', name_result: GUOFENG_FEMALE, model_name: modelName('doubao'), created_at: new Date(now - 62 * 60_000).toISOString() },
    { id: 'demo-2', user_requirement: '独立自信的女生英文名，简洁好读，寓意积极', name_result: ENGLISH_FEMALE, model_name: modelName('kimi'), created_at: new Date(now - 125 * 60_000).toISOString() },
    { id: 'demo-1', user_requirement: '女孩，现代简约，希望名字干净明亮', name_result: MODERN_FEMALE, model_name: modelName('qwen'), created_at: new Date(now - 188 * 60_000).toISOString() },
  ];
}

function modelName(key) {
  const names = { doubao: 'doubao-seed-1-6-250615', kimi: 'moonshot-v1-8k', qwen: 'qwen-plus', deepseek: 'deepseek-chat' };
  return names[key];
}
