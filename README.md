# dsh-translate-pro

> DeepSeek Harness 插件：专业翻译

## 功能

- 高质量翻译，保持**术语一致**、避免翻译腔
- 支持专业领域：tech（技术）/ legal（法律）/ medical（医疗）/ finance（金融）/ marketing（营销）/ general（通用）
- 支持语气调整：formal（正式）/ neutral（中性）/ casual（随意）
- 输出附带**术语对照表**（Glossary）
- 保留原文换行、列表、编号、代码块等结构

适合：技术文档、合同条款、医疗资料、财报、营销文案等专业翻译场景。

## 安装

```bash
dsh plugin add dsh-translate-pro
```

或在 DSH profile 的 bundles 中手动添加。

## 使用

对话式：

```
把这段合同条款翻译成英文，领域选legal，语气formal
```

工具调用：

```json
{
  "name": "translate_pro",
  "arguments": {
    "text": "本合同自双方签字之日起生效。",
    "source_lang": "zh",
    "target_lang": "en",
    "domain": "legal",
    "tone": "formal"
  }
}
```

## 参数说明

| 参数 | 必填 | 默认值 | 说明 |
|------|------|--------|------|
| text | 是 | - | 待翻译文本 |
| source_lang | 否 | auto | 源语言（自动检测） |
| target_lang | 是 | - | 目标语言 |
| domain | 否 | general | tech / legal / medical / finance / marketing / general |
| tone | 否 | neutral | formal / neutral / casual |

## 开发

```bash
pnpm install
pnpm run build
```

## License

MIT
