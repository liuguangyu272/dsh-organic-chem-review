# DSH Organic Chem Review（有机化学复习与自动配图插件）

面向 **DeepSeek Harness (DSH)** 的有机化学教学与复习插件。在聊天输入框底部提供一键 **「有机配图」** 开关：开启后，助手会在解答有机化学结构、命名、酸碱比较、立体化学、反应机理与合成设计时**自动生成并内嵌高清二维键线式、红箭电子流分步机理图与双排逆合成/正向合成路线图**；关闭后零提示词注入，不影响日常编程与普通对话。

[English](README.en.md) · [问题反馈](https://github.com/liuguangyu272/dsh-organic-chem-review/issues)

![License MIT](https://img.shields.io/badge/license-MIT-4176E6) ![DSH >=0.1.1-rc.2](https://img.shields.io/badge/DSH-%3E%3D0.1.1--rc.2-4176E6)

## 核心功能

- **聊天界面一键开关（按会话独立控制）**：
  - 在输入框左下角工具栏点击 **「有机配图」** 按钮（或输入斜杠命令 `/chem`、`/chem on`、`/chem off`）随时开启或关闭。
  - **开启时**：每次涉及有机分子、为什么追问、机理推导、合成设计、错题订正或出题自测，自动调用原生 `organic_chem_draw` 工具出图并紧接中文解析。
  - **关闭时**：不注入任何教学提示词，不干扰代码开发或其他任务。
- **四种原生化学绘图模式（聊天内嵌白底高清卡片 + 点击全屏放大）**：
  1. **二维键线式与并列对比（`structures`）**：基于 RDKit 生成底物、共轭酸碱对、共振式、异构体与自测题面图，支持关键反应原子与新成键高亮。
  2. **电子记账校验双视图机理（`mechanism`）**：基于 `MechanismSpec 2.1` 自动校验价态、原子映射、孤对电子与形式电荷守恒，同时生成 **「分步机理」** 与 **「完整总图」** 标签页（黑色骨架、红色电子流弯箭、青绿色进攻试剂）及独立 HTML 讲义页。
  3. **有机合成双排总览与分步方程式（`route`）**：支持「上排双线逆合成箭头 `⇒` + 下排正向条件」双排总览图，或标明每步脱去小分子副产物（如 `H₂O`、`EtOH`、`CO₂`）的逐行分步反应方程式。
  4. **11 个经典反应内置校验图（`example`）**：内置 Reformatsky、Grignard、SN2、氰醇加成、酯皂化、环氧开环、丙二酸酯合成、乙酰乙酸乙酯合成、Rosenmund、Sandmeyer、腈水解，无 RDKit 时亦可离线展示。
- **面向本科生的主动回忆教学设计**：出题自测阶段严格只渲染题面底物，不提前泄露产物图形；支持按课程 PPT 页序逐步带学。

## 安装

### 1. 安装 DSH 插件

从 GitHub Release 下载 `.tgz` 安装包，或直接通过 GitHub 仓库安装到你的 DSH Profile（例如 `desktop` 或 `web`）：

```sh
# 方式 A：通过本地/下载的 .tgz 包安装
dsh plugin --profile desktop add ./dsh-organic-chem-review-0.1.0.tgz

# 方式 B：直接从 GitHub 安装
dsh plugin --profile desktop add github:liuguangyu272/dsh-organic-chem-review
```

也可在 DSH 自定义插件索引中添加：

```text
https://raw.githubusercontent.com/liuguangyu272/dsh-organic-chem-review/main/plugin-index.json
```

### 2. 配置独立 Python 绘图依赖（推荐）

插件不会修改系统全局 Python。运行内置脚本即可在 `$DSH_HOME/storages/organic-chem-review/venv`（或已有的 `%LOCALAPPDATA%\OrganicChemReview\venv`）一键安装 `rdkit`、`Pillow` 与进程内中文矢量转换库 `resvg-py`：

```sh
python scripts/setup_python.py
```

## 怎么用

1. 打开 DeepSeek Harness 聊天界面，点击输入框左下角的 **「有机配图」** 按钮使其高亮（状态点亮起）。
2. 直接用中文提问，**无需额外写“请画图”**：
   - `讲解 Reformatsky 反应并画出分步机理`
   - `为什么乙酰乙酸乙酯在浓碱下会发生碳碳键断裂的酸式分解？`
   - `以环己酮及适当有机原料合成 2-苄基环戊酮，画出每一步合成方程式`
   - `围绕 SN1/SN2/E1/E2 竞争给我出一道自测题`
3. 命令行/快捷键控制：
   - `/chem`：切换当前会话的「有机配图」开关
   - `/chem on` / `/chem off`：显式开启或关闭当前会话配图
   - `/chem default on` / `/chem default off`：设置新建会话是否默认开启
   - `/chem status`：查看当前会话与默认开关状态

## 开发与测试

```sh
npm test
npm pack --dry-run
```

## 许可证

[MIT](LICENSE)，第三方组件及开源声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
