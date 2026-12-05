# 06-笔记

这里放你自己的学习笔记，`05-工具\笔记.py` 会把它们和已有学习文档一起汇总、分类。

## 写法

一篇笔记一个 `.md` 文件，开头可以写 frontmatter：

```markdown
---
title: 一个概念怎么用
subject: 专业课
type: 随手笔记
tags: 概念, 易错
---

# 一个概念怎么用

正文……
```

- `subject` 用 `05-工具\工作台配置.json` 里的科目名，例如专业课 / 基础课 / 数学 / 英语。
- `type` 建议用：随手笔记 / 概念 / 方法 / 易错 / 错题 / 实验记录 / 阅读 / 复盘。
- 不写 frontmatter 也能被扫到，按目录和文件名自动归类。

## 命令

```powershell
python 05-工具\笔记.py stats
python 05-工具\笔记.py list --subject 专业课
python 05-工具\笔记.py build
```

DSH 右侧栏「学习」底部的「笔记汇总」卡片会读 `05-工具\笔记汇总.json`；也可以在卡片里直接新建笔记。
