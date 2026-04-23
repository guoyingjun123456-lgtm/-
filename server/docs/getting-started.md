# 快速开始

欢迎使用 API 监控系统！

## 功能概览

- **LLM 监控**: 实时监控 OpenAI、Claude、Gemini 等主流 LLM API 的可用性和响应时间
- **发票管理**: 创建和管理发票，支持公司税务信息、支付截图、PDF 导出
- **文档中心**: 展示 HTML/Markdown 文档，支持分类和版本管理

## 系统架构

后端使用 Node.js + Express + SQLite，前端使用 React + Vite + Tailwind CSS。

## 超管操作

### CLI 方式

```bash
# 初始化超管密码
npm run cli admin:init

# 添加 LLM 服务商
npm run cli llm:add

# 设置公司信息
npm run cli company:set
```

### Web 后台

访问 `/admin` 页面，输入超管密码即可进入管理后台。
