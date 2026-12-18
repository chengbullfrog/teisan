# 第三方数据与许可

## OpenJLPT

- 仓库：https://github.com/evanclan/OpenJLPT
- 许可：**CC BY-SA 4.0**（https://creativecommons.org/licenses/by-sa/4.0/）
- 本项目使用的部分：`data/openjlpt.sqlite` 中的 `vocab`（词汇）与 `grammar`（语法）表。
- 由此派生的文件：`levels/n5/words.json`、`levels/n5/grammar.json`（含机器生成的中文释义）。
- 义务：**署名** + **相同方式共享**。上述派生数据文件继续以 CC BY-SA 4.0 分发；
  对外发布时须在页面或文档中保留本署名。商用允许。

## 本地生成内容

中文释义、中文语法说明由本机 `ollama qwen2.5:7b` 生成，尚未人工校订，已在文件内以
`zh_missing` 字段标记缺失数量。校订后请更新 `tools/.cache/zh_cache.json` 并重跑构建。
