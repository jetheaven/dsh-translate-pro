import { defineTool } from '@deepseek-ai/dsh-tools';
import { createUserMessage } from '@deepseek-ai/dsh-llm';
export const name = 'translate-pro';
export const inject = ['tools', 'llm'];
const DOMAINS = ['tech', 'legal', 'medical', 'finance', 'marketing', 'general'];
const TONES = ['formal', 'neutral', 'casual'];
const DOMAIN_GUIDANCE = {
    tech: `- tech（技术）：使用行业标准术语（API、SDK、RFC等专有名词保留英文），表达准确客观`,
    legal: `- legal（法律）：术语必须精确（当事人、不可抗力、违约等），句式严谨，避免歧义`,
    medical: `- medical（医疗）：使用标准医学用语，药品/疾病使用官方译名，注意安全与副作用描述的准确性`,
    finance: `- finance（金融）：使用标准金融术语（营收、净利润、风控等），数字、货币、单位务必准确`,
    marketing: `- marketing（营销）：在准确基础上注重文案感染力与本地化，可适当意译以贴近目标市场`,
    general: `- general（通用）：自然流畅，兼顾准确与可读`,
};
const TONE_LABELS = {
    formal: '正式严谨',
    neutral: '中性自然',
    casual: '轻松随意',
};
function buildSystemPrompt(sourceLang, targetLang, domain, tone) {
    return `你是一位资深专业翻译，拥有20年以上翻译经验，精通技术、法律、医疗、金融、市场营销等领域翻译与术语管理。

用户会提供待翻译文本、源语言、目标语言、专业领域与语气要求。

## 翻译参数
- 源语言：${sourceLang}
- 目标语言：${targetLang}
- 专业领域：${domain}（${DOMAIN_GUIDANCE[domain] ?? DOMAIN_GUIDANCE.general}）
- 语气：${tone}（${TONE_LABELS[tone] ?? TONE_LABELS.neutral}）

## 翻译规范
1. 忠实原文：准确传达原意，不增删、不改写
2. 术语准确：使用目标语言该领域的标准术语，全文保持一致
3. 语气匹配：符合要求的正式/中性/随意程度
4. 语言地道：符合目标语言表达习惯，避免翻译腔
5. 格式保留：保留原文的换行、列表、编号、代码块等结构

## 领域要求
${DOMAIN_GUIDANCE[domain] ?? DOMAIN_GUIDANCE.general}

## 输出要求（严格遵守）
只输出一个JSON对象，不要输出任何其他文字或Markdown代码块标记，结构如下：
{
  "translation": "翻译后的完整文本",
  "glossary": [
    { "source": "原文术语", "target": "译文术语" }
  ]
}
glossary 列出文中3-15个关键术语/专有名词的对照；数量不足则如实列出，没有则为空数组。`;
}
function extractJson(raw) {
    const candidates = [raw];
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start !== -1 && end > start)
        candidates.push(raw.slice(start, end + 1));
    for (const text of candidates) {
        try {
            const parsed = JSON.parse(text);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                return parsed;
            }
        }
        catch {
            // 尝试下一个候选文本
        }
    }
    return null;
}
function toStr(value, fallback = '') {
    return typeof value === 'string' ? value : String(value ?? fallback);
}
function toGlossary(value) {
    if (!Array.isArray(value))
        return [];
    return value.map((item) => {
        const it = (item && typeof item === 'object' ? item : {});
        return {
            source: toStr(it.source),
            target: toStr(it.target),
        };
    }).filter((entry) => entry.source && entry.target);
}
function formatTranslation(value) {
    const translation = toStr(value.translation);
    const glossary = Array.isArray(value.glossary) ? value.glossary : [];
    const glossaryText = glossary.length
        ? `\n\n**术语对照表：**\n${glossary.map((entry) => `- ${toStr(entry.source)} → ${toStr(entry.target)}`).join('\n')}`
        : '';
    return `${translation}${glossaryText}`;
}
async function callLlm(ctx, exec, systemPrompt, userText) {
    const provider = exec.agent?.options?.provider;
    const model = exec.agent?.options?.model;
    if (!provider || !model)
        throw new Error('无法获取当前模型配置（provider/model）');
    const messages = [
        createUserMessage({
            content: [{ type: 'text', text: userText }],
            source: { kind: 'plugin', plugin: 'dsh-translate-pro' },
        }),
    ];
    const stream = ctx.llm.stream({ provider, model, messages, system: systemPrompt });
    let result = '';
    for await (const chunk of stream) {
        if (chunk.type === 'text-delta' && chunk.text)
            result += chunk.text;
    }
    return result.trim();
}
export function apply(ctx) {
    ctx.tools.register(defineTool({
        name: 'translate_pro',
        description: '专业翻译：将文本翻译为目标语言，支持保持术语一致、选择专业领域（技术/法律/医疗/金融/营销）和调整语气，输出翻译结果并附带术语对照表。',
        parameters: {
            text: { type: 'string', required: true, description: '待翻译的文本' },
            source_lang: { type: 'string', description: '源语言，默认auto自动检测（如 zh / en / ja）' },
            target_lang: { type: 'string', required: true, description: '目标语言（如 en / zh / ja / es / fr）' },
            domain: { type: 'string', description: '专业领域，默认general（tech / legal / medical / finance / marketing / general）' },
            tone: { type: 'string', description: '语气，默认neutral（formal / neutral / casual）' },
        },
        output: {
            schema: {
                type: 'object',
                additionalProperties: true,
                properties: {
                    translation: { type: 'string' },
                    glossary: { type: 'array', items: { type: 'object', additionalProperties: true } },
                    source_lang: { type: 'string' },
                    target_lang: { type: 'string' },
                    domain: { type: 'string' },
                    tone: { type: 'string' },
                },
            },
            render: (_a, v) => [{ type: 'text', text: formatTranslation(v) }],
        },
        async execute(args, exec) {
            const text = toStr(args.text, '').trim();
            if (!text)
                throw new Error('text 不能为空');
            const targetLang = toStr(args.target_lang, '').trim();
            if (!targetLang)
                throw new Error('target_lang 不能为空');
            const sourceLang = toStr(args.source_lang, 'auto').trim() || 'auto';
            const domain = DOMAINS.includes(String(args.domain)) ? String(args.domain) : 'general';
            const tone = TONES.includes(String(args.tone)) ? String(args.tone) : 'neutral';
            const systemPrompt = buildSystemPrompt(sourceLang, targetLang, domain, tone);
            const userText = `待翻译文本：\n${text}`;
            const raw = await callLlm(ctx, exec, systemPrompt, userText);
            const parsed = extractJson(raw);
            return {
                translation: toStr(parsed?.translation, raw.trim() || text),
                glossary: toGlossary(parsed?.glossary),
                source_lang: sourceLang,
                target_lang: targetLang,
                domain,
                tone,
            };
        },
    }));
}
