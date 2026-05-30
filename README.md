# Local LLM Service Platform

基于 Python FastAPI 和 vLLM 的本地大模型服务平台，支持 LoRA 微调和标准 Chat Completion API。

## 功能特性

- 📚 **数据集管理**：上传和管理 JSONL 格式的指令数据集
- 🎯 **LoRA 微调**：使用 HuggingFace Transformers + PEFT 进行高效微调
- 🔄 **自动合并**：训练完成后自动合并适配器权重
- ⚡ **vLLM 推理**：基于 vLLM 的高速推理引擎
- 💬 **Chat API**：标准 OpenAI 兼容的 Chat Completion API
- 🎨 **React 前端**：ChatGPT 风格的对话界面
- 📦 **模型版本管理**：支持多版本模型管理和一键切换

## 项目结构

```
o30/
├── backend/                     # Python 后端
│   └── app/
│       ├── api/                 # API 路由
│       │   ├── datasets.py      # 数据集管理 API
│       │   ├── training.py      # 训练任务 API
│       │   ├── models.py        # 模型管理 API
│       │   └── chat.py          # 对话 API
│       ├── core/                # 核心配置
│       │   ├── config.py        # 配置管理
│       │   └── database.py      # 数据库连接
│       ├── models/              # 数据库模型
│       ├── schemas/             # Pydantic 模型
│       ├── services/            # 业务逻辑层
│       ├── training/            # 训练模块
│       │   ├── lora_trainer.py  # LoRA 训练器
│       │   └── merge_adapter.py # 适配器合并
│       ├── inference/           # 推理模块
│       │   ├── vllm_engine.py   # vLLM 引擎封装
│       │   └── chat_service.py  # Chat 服务
│       └── main.py              # FastAPI 应用入口
├── frontend/                    # React 前端
│   └── src/
│       ├── components/          # UI 组件
│       ├── pages/               # 页面组件
│       ├── api/                 # API 客户端
│       ├── types/               # TypeScript 类型
│       └── styles/              # 样式文件
├── data/                        # 数据目录
│   ├── datasets/                # 数据集存储
│   ├── models/                  # 模型权重存储
│   └── adapters/                # LoRA 适配器存储
├── scripts/                     # 工具脚本
└── README.md
```

## 快速开始

### 环境要求

- Python >= 3.9
- Node.js >= 18
- CUDA >= 11.8 (推荐用于训练和推理)
- 显存 >= 8GB (用于 7B 模型 4bit 量化微调)

### 1. 安装后端依赖

```bash
cd backend
pip install -r requirements.txt
```

或使用脚本：
```bash
scripts\install_backend.bat
```

### 2. 安装前端依赖

```bash
cd frontend
npm install
```

或使用脚本：
```bash
scripts\install_frontend.bat
```

### 3. 启动后端服务

```bash
cd backend
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload
```

或使用脚本：
```bash
scripts\start_backend.bat
```

### 4. 启动前端服务

```bash
cd frontend
npm run dev
```

或使用脚本：
```bash
scripts\start_frontend.bat
```

### 5. 访问应用

- 前端界面: http://localhost:3000
- API 文档: http://localhost:8000/docs
- 健康检查: http://localhost:8000/health

## 使用指南

### 1. 准备数据集

数据集需要是 JSONL 格式，每行一个 JSON 对象，支持两种格式：

**格式 1: 消息列表格式（推荐）**
```jsonl
{"messages": [
  {"role": "system", "content": "You are a helpful assistant."},
  {"role": "user", "content": "用户问题"},
  {"role": "assistant", "content": "助手回答"}
]}
```

**格式 2: 指令-输出格式**
```jsonl
{"instruction": "用户指令", "input": "可选输入", "output": "期望输出"}
```

示例数据集已提供：`data/datasets/sample_instruction.jsonl`

### 2. 上传数据集

1. 打开前端界面，点击左侧"数据集"
2. 点击"上传数据集"按钮
3. 选择 JSONL 文件，输入名称和描述
4. 点击上传，系统会自动验证格式

### 3. 创建训练任务

1. 点击左侧"训练"
2. 点击"创建训练任务"
3. 填写任务名称，选择数据集
4. 配置训练参数：
   - LoRA Rank (默认 8)
   - LoRA Alpha (默认 32)
   - 学习率 (默认 2e-4)
   - Epochs (默认 3)
   - Batch Size (默认 4)
5. 点击"创建任务"
6. 在任务列表中点击"开始训练"

### 4. 查看训练状态

训练过程中可以：
- 实时查看训练日志
- 监控训练状态（等待中/运行中/已完成/失败）
- 取消运行中的任务

### 5. 加载模型推理

训练完成后：
1. 系统会自动合并适配器权重并注册模型版本
2. 点击左侧"模型"
3. 找到刚训练好的模型，点击"加载推理"
4. 等待模型加载完成

### 6. 开始对话

1. 点击左侧"对话"
2. 在顶部选择要使用的模型版本
3. 在输入框中输入问题，按 Enter 发送
4. 支持流式输出、Markdown 渲染、代码高亮

### 7. 模型切换

可以在"模型"页面管理所有模型：
- 注册基础模型（HuggingFace 或本地路径）
- 激活/切换不同版本的模型
- 删除不需要的模型版本

## API 文档

### 数据集 API

| 方法 | 路径 | 描述 |
|------|------|------|
| POST | `/api/v1/datasets/upload` | 上传数据集 |
| GET | `/api/v1/datasets` | 获取数据集列表 |
| GET | `/api/v1/datasets/{id}` | 获取数据集详情 |
| GET | `/api/v1/datasets/{id}/preview` | 预览数据集 |
| PUT | `/api/v1/datasets/{id}` | 更新数据集 |
| DELETE | `/api/v1/datasets/{id}` | 删除数据集 |

### 训练 API

| 方法 | 路径 | 描述 |
|------|------|------|
| POST | `/api/v1/training/jobs` | 创建训练任务 |
| GET | `/api/v1/training/jobs` | 获取训练任务列表 |
| GET | `/api/v1/training/jobs/{id}` | 获取训练任务详情 |
| POST | `/api/v1/training/jobs/{id}/start` | 开始训练 |
| POST | `/api/v1/training/jobs/{id}/cancel` | 取消训练 |
| GET | `/api/v1/training/jobs/{id}/logs` | 获取训练日志 |
| DELETE | `/api/v1/training/jobs/{id}` | 删除训练任务 |

### 模型 API

| 方法 | 路径 | 描述 |
|------|------|------|
| GET | `/api/v1/models` | 获取模型列表 |
| POST | `/api/v1/models` | 注册模型 |
| POST | `/api/v1/models/base/register` | 注册基础模型 |
| GET | `/api/v1/models/active/current` | 获取当前激活模型 |
| POST | `/api/v1/models/{id}/activate` | 激活模型 |
| DELETE | `/api/v1/models/{id}` | 删除模型 |

### Chat API (OpenAI 兼容)

| 方法 | 路径 | 描述 |
|------|------|------|
| POST | `/api/v1/chat/completions` | 对话补全（支持流式） |
| POST | `/api/v1/chat/completions/stream` | 流式对话补全 |
| GET | `/api/v1/chat/models/info` | 获取模型加载状态 |
| POST | `/api/v1/chat/models/{id}/switch` | 切换推理模型 |

## 命令行训练

也可以使用独立脚本直接进行训练：

```bash
python scripts/run_training.py \
  --dataset_path data/datasets/sample_instruction.jsonl \
  --base_model Qwen/Qwen1.5-7B-Chat \
  --output_dir output/my_model \
  --lora_r 8 \
  --lora_alpha 32 \
  --num_epochs 3 \
  --batch_size 4 \
  --merge
```

## 配置说明

可以通过环境变量或 `.env` 文件配置：

```env
BASE_MODEL_NAME_OR_PATH=Qwen/Qwen1.5-7B-Chat
MAX_SEQ_LEN=4096
LORA_R=8
LORA_ALPHA=32
LORA_DROPOUT=0.05
LEARNING_RATE=2e-4
NUM_EPOCHS=3
BATCH_SIZE=4
```

## 支持的模型

- Qwen / Qwen2 系列（推荐）
- Llama / Llama 2 / Llama 3 系列
- Mistral / Mixtral 系列
- Yi 系列
- DeepSeek 系列
- 其他基于 Transformer 的 Decoder 模型

## 技术栈

**后端:**
- FastAPI - Web 框架
- SQLAlchemy - ORM
- SQLite - 数据库
- Transformers / PEFT / TRL - 训练框架
- BitsAndBytes - 4bit 量化
- vLLM - 推理引擎
- PyTorch - 深度学习框架

**前端:**
- React 18 - UI 框架
- TypeScript - 类型系统
- Tailwind CSS - 样式框架
- Vite - 构建工具
- React Router - 路由
- Axios - HTTP 客户端
- Lucide React - 图标库

## 常见问题

### Q: 显存不足怎么办？
A: 可以：
1. 减小 `max_seq_len` (如 2048)
2. 减小 `batch_size` (如 1 或 2)
3. 减小 `lora_r` (如 4)
4. 使用更小的基础模型（如 3B 或 1.8B）

### Q: 训练速度太慢？
A: 可以：
1. 减小 `num_epochs`
2. 使用更大的 `batch_size`（如果显存允许）
3. 减少数据集大小
4. 使用更快的 GPU

### Q: vLLM 加载失败？
A: vLLM 对环境要求较高，如果加载失败，系统会自动回退到使用 Transformers 进行推理，只是速度会慢一些。

## 许可证

MIT License
