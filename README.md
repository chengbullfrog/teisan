# 程师父 · TEISHISHOU — 日文学习 RPG（8-bit 像素风）

在浏览器里玩的日文（N5）学习 RPG：一边在村里学词、学语法，一边用学到的词跟魔物拼词战斗。

## 怎么跑

纯静态站点，零依赖、零构建。用任意静态服务器打开 `index.html` 即可（要 http，不能 `file://`，因为要 fetch 数据）：

```bash
python3 -m http.server 8000
# 然后浏览器打开 http://localhost:8000/
```

## 操作

- 方向键 / WASD 走路；点地图格子自动寻路（手机可用）
- `E` / 空格 / Enter 调查、对话
- `Esc` 菜单（情報 / 持ち物 / セーブ）
- 支持手柄（标准映射）

## 目录

```
index.html      入口
js/             引擎 + 玩法模块（纯 JS，无框架）
levels/n5/      关卡数据（词 / 语法 / 课程 / 卡牌 / 地图）
assets/         立绘 / 敌人 / 背景
NOTICE.md       第三方数据来源与许可
```

## 许可 / 数据来源

词汇与语法数据部分派生自 [OpenJLPT](https://github.com/evanclan/OpenJLPT)（CC BY-SA 4.0），
详见 `NOTICE.md`。派生数据文件继续以 CC BY-SA 4.0 分发。
