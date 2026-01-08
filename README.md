# Collab Demo - 在线协作演示项目

## 📋 项目简介

这是一个基于 WebRTC 的在线协作系统，支持实时音视频通信、聊天、笔记、转录等功能。项目采用前后端分离架构，使用 React + Vite 构建前端，Node.js + Express + Socket.io 构建后端。

## 🏗️ 项目结构

```
Collab_demo/
├── client/          # 前端应用（React + Vite）
│   ├── src/         # 源代码
│   ├── dist/        # 构建输出（已忽略）
│   └── package.json
├── server/          # 后端服务（Node.js + Express + Socket.io）
│   ├── index.js     # 服务器入口
│   └── package.json
├── demo/            # 演示版本
├── UI elements/     # UI 资源文件（SVG 图标等）
└── README.md        # 项目说明文档
```

## 🛠️ 技术栈

### 前端
- **React 18** - UI 框架
- **Vite** - 构建工具
- **Socket.io Client** - WebSocket 通信
- **WebRTC** - 实时音视频通信
- **D3.js / WordCloud** - 数据可视化（词云）
- **Simple Peer** - WebRTC 封装

### 后端
- **Node.js** - 运行环境
- **Express** - Web 框架
- **Socket.io** - WebSocket 服务器
- **Microsoft Cognitive Services Speech SDK** - 语音识别
- **FFmpeg** - 音视频处理
- **Multer** - 文件上传处理

## 📦 安装与运行

### 前置要求
- Node.js (推荐 v18 或更高版本)
- npm 或 yarn
- FFmpeg (用于音视频处理，后端需要)

### 1. 克隆项目

```bash
git clone https://github.com/你的用户名/Collab_demo.git
cd Collab_demo
```

### 2. 安装依赖

#### 安装服务端依赖
```bash
cd server
npm install
```

#### 安装客户端依赖
```bash
cd client
npm install
```

### 3. 配置环境变量

#### 服务端环境变量 (`server/.env`)

创建 `server/.env` 文件，配置以下变量：

```env
# OpenAI API Key (可选，用于某些 AI 功能)
OPENAI_API_KEY_LOCAL=sk-proj-你的API密钥

# 服务器端口（可选，默认 3000）
PORT=3000

# Socket.io CORS 配置（可选）
CORS_ORIGIN=http://localhost:5173
```

#### 客户端环境变量 (`client/.env`)

创建 `client/.env` 文件，配置以下变量：

```env
# TURN 服务器配置（用于 WebRTC NAT 穿透）
VITE_TURN_SERVER_URL=turn:your-turn-server.com:80
VITE_TURN_USERNAME=your-username
VITE_TURN_PASSWORD=your-password

# Socket.io 服务器地址（可选，默认 http://localhost:3000）
VITE_SOCKET_URL=http://localhost:3000
```

### 4. 运行项目

#### 启动服务端

```bash
cd server
npm start
# 或使用开发模式（自动重启）
npm run dev
```

服务端默认运行在 `http://localhost:3000`

#### 启动客户端

```bash
cd client
npm run dev
```

客户端默认运行在 `http://localhost:5173`

## 🚀 功能特性

- ✅ 实时音视频通信（WebRTC）
- ✅ 文字聊天
- ✅ 实时转录（语音转文字）
- ✅ 笔记功能
- ✅ 词云可视化
- ✅ 表情反应
- ✅ 屏幕共享
- ✅ 参与度提示

## 📝 开发说明

### 构建生产版本

```bash
# 构建客户端
cd client
npm run build

# 构建输出在 client/dist/ 目录
```

### 预览生产构建

```bash
cd client
npm run preview
```

## 🔧 配置说明

### TURN 服务器

WebRTC 需要 TURN 服务器来处理 NAT 穿透。你可以：
1. 使用公共 TURN 服务（如 Metered.ca）
2. 自建 TURN 服务器（使用 coturn）

### 语音识别

项目使用 Microsoft Cognitive Services Speech SDK，需要配置相应的 API 密钥。

## 📄 许可证

[添加你的许可证信息]

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

## 📮 联系方式

[添加你的联系方式]

