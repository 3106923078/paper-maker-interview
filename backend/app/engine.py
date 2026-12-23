"""对话引擎。

未配置 DEEPSEEK_API_KEY 时使用内置模拟引擎，完整复现
"联网搜索 -> 深度思考 -> Markdown 回答" 三阶段流式时序；
配置后自动切换为真实 DeepSeek OpenAI 兼容接口。

事件协议（dict）：
  {"type": "search", "results": [SearchReference...]}
  {"type": "reasoning", "delta": str}
  {"type": "message", "delta": str}
"""

import asyncio
import json
import random
import re
from collections.abc import AsyncIterator, Awaitable, Callable
from urllib.parse import quote_plus

import httpx

from app.config import settings

MODEL_FLASH = "deepseek-v4-flash"
MODEL_PRO = "deepseek-v4-pro"

MODEL_META = {
    MODEL_FLASH: {"name": "DeepSeek V4 Flash", "upstream": "deepseek-flash"},
    MODEL_PRO: {"name": "DeepSeek V4 Pro", "upstream": "deepseek-reasoner"},
}

StopCheck = Callable[[], Awaitable[bool]]


class EngineAborted(Exception):
    pass


async def _sleep(ms: float) -> None:
    await asyncio.sleep(ms / 1000)


def _pieces(text: str, max_size: int = 3) -> list[str]:
    """逐字符切分（中文友好），模拟真实 token 流。"""
    out: list[str] = []
    buf = ""
    for ch in text:
        buf += ch
        if len(buf) >= max_size or ch.isspace():
            out.append(buf)
            buf = ""
    if buf:
        out.append(buf)
    return out


# ============================ 模拟：联网搜索 ============================

_SEARCH_SITES = [
    ("知乎", "zhuanlan.zhihu.com"),
    ("CSDN", "blog.csdn.net"),
    ("掘金", "juejin.cn"),
    ("维基百科", "zh.wikipedia.org"),
    ("博客园", "cnblogs.com"),
    ("GitHub", "github.com"),
    ("开源中国", "oschina.net"),
    ("InfoQ", "infoq.cn"),
]


def _build_search_results(question: str) -> list[dict]:
    q = question.strip()[:30]
    enc = quote_plus(q)
    picked = sorted(_SEARCH_SITES, key=lambda _: random.random())[:4]
    return [
        {
            "title": f"{q} - {site} 精选解答与实践经验（{2024 + i % 2}）",
            "url": f"https://www.{domain}/search?q={enc}",
            "snippet": f"本文围绕「{q}」展开，梳理了核心概念、常见误区与落地步骤，附带真实案例与代码示例。",
            "site": site,
        }
        for i, (site, domain) in enumerate(picked)
    ]


# ============================ 模拟：深度思考 ============================

def _build_reasoning(question: str, model: str) -> list[str]:
    q = question.strip()[:60]
    is_pro = model == MODEL_PRO
    if re.search(r"代码|程序|编程|bug|算法|python|js|java|函数|接口|前端|后端", q, re.I):
        kind = "工程技术"
    elif re.search(r"数学|计算|方程|概率|推导|积分|微分|矩阵|证明", q):
        kind = "数理推导"
    else:
        kind = "知识解释"
    lines = [
        f"用户的问题是关于「{q}」。我先判断问题类型：这是一个{kind}类问题。",
        "明确核心诉求：用户希望得到准确、结构清晰且可直接使用的回答，而不是泛泛的概念堆砌。",
        '我计划按"结论先行 -> 原理拆解 -> 实践步骤 -> 常见问题"组织内容，并给出示例帮助理解。',
    ]
    if is_pro:
        lines += [
            "进一步考虑边界情况：需要说明适用范围与注意事项，避免在特殊场景下误用。",
            "对可能产生歧义的术语加一句澄清，最后给出延伸方向，方便继续深入。",
        ]
    return lines


# ============================ 模拟：Markdown 回答 ============================

def _detect_topic(q: str) -> str:
    if re.fullmatch(r"\s*(你好|您好|hi|hello|嗨|在吗|hey)[\s!！。.?？]*", q, re.I):
        return "greeting"
    if re.search(r"代码|编程|程序|算法|bug|python|java|script|函数|接口|前端|后端|react|next", q, re.I):
        return "code"
    if re.search(r"数学|计算|方程|几何|概率|积分|微分|矩阵|证明", q):
        return "math"
    if re.search(r"写|文案|作文|邮件|方案|报告|润色|文章|脚本", q):
        return "writing"
    return "general"


def _build_answer(question: str, model: str, thinking: bool, search: bool) -> str:
    q = question.strip()
    is_pro = model == MODEL_PRO
    name = MODEL_META[model]["name"]
    search_note = "> 🔎 已结合联网搜索到的最新资料进行回答，参考来源见回答上方的引用卡片。\n\n" if search else ""
    pro_code = (
        "\n### 进阶建议\n\n可以进一步引入 **LRU 淘汰策略** 与请求去重（in-flight Promise 复用），"
        "在高并发场景下显著降低重复请求。\n"
        if is_pro
        else ""
    )
    pro_math = (
        "\n### 拓展\n\n当系数含参数时，需要对 $\\Delta$ 的符号分类讨论；"
        "结合函数图像 $y=ax^2+bx+c$ 可以更直观地判断根的分布。\n"
        if is_pro
        else ""
    )
    pro_write = (
        "\n### 进阶技巧\n\n同一篇内容建议准备**正式 / 轻松**两个语气版本做 A/B；"
        "数据型标题（带数字、对比）通常打开率更高。\n"
        if is_pro
        else ""
    )
    pro_general = (
        "\n### 深入分析\n\n从更宏观的视角看，还需要评估它与现有体系的兼容性、团队学习成本与长期可维护性"
        "——任何脱离场景的「最优解」都只是理论最优。\n"
        if is_pro
        else ""
    )

    topic = _detect_topic(q)
    if topic == "greeting":
        return (
            "你好！👋 我是 **DeepSeek**，可以帮你：\n\n"
            "- 📚 解答知识问题、讲解复杂概念\n"
            "- 💻 编写和调试代码（Python / JS / Java 等）\n"
            "- ✍️ 写作润色、翻译摘要、方案策划\n"
            "- 🧮 数学推导、数据分析与逻辑推理\n\n"
            f"当前使用的是 **{name}**{'，并开启了深度思考' if thinking else ''}，直接输入问题即可开始。"
        )
    if topic == "code":
        return "\n".join(
            [
                f"{search_note}## 关于「{q[:40]}」",
                "",
                "先给出结论：关键在于**理清输入输出与边界条件**，再选择最小可行实现，最后逐步优化。",
                "",
                "### 实现步骤",
                "",
                "1. 明确函数签名与异常输入（空值、超长、并发）",
                "2. 编写最小可运行版本，保证逻辑正确",
                "3. 补充单元测试覆盖边界用例",
                "4. 评估时间 / 空间复杂度，按需优化",
                "",
                "### 示例代码",
                "",
                "```typescript",
                "// 带缓存的异步请求",
                "const cache = new Map<string, unknown>();",
                "",
                "async function fetchWithCache<T>(key: string, loader: () => Promise<T>): Promise<T> {",
                "  if (cache.has(key)) return cache.get(key) as T;",
                "  const data = await loader();",
                "  cache.set(key, data);",
                "  return data;",
                "}",
                "```",
                "",
                "### 常见坑",
                "",
                "- 忘记处理 `reject`，导致未捕获的 Promise 异常",
                "- 缓存未设过期策略，脏数据长期残留",
                "- 在循环中直接 `await`，可改用 `Promise.all` 并发",
                pro_code,
                "如果贴出具体代码或报错栈，我可以做针对性的 review。",
            ]
        )
    if topic == "math":
        return "\n".join(
            [
                f"{search_note}## 「{q[:40]}」解题思路",
                "",
                "建议按 **审题 → 建模 → 推导 → 验证** 四步进行。",
                "",
                "### 1. 建立模型",
                "",
                "设目标量为 $x$，一元二次方程的一般形式：",
                "",
                "$$ax^2 + bx + c = 0 \\quad (a \\neq 0)$$",
                "",
                "### 2. 求根公式",
                "",
                "$$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$",
                "",
                "判别式 $\\Delta = b^2 - 4ac$ 决定根的个数：",
                "",
                "| 判别式 | 根的情况 |",
                "| --- | --- |",
                "| $\\Delta > 0$ | 两个不相等的实根 |",
                "| $\\Delta = 0$ | 一个重根 |",
                "| $\\Delta < 0$ | 一对共轭复根 |",
                "",
                "### 3. 验证",
                "",
                "把结果代回原式，并检查单位、量纲是否一致。",
                pro_math,
                "把具体题目发我，可以给出完整推导过程。",
            ]
        )
    if topic == "writing":
        return "\n".join(
            [
                f"{search_note}## 关于「{q[:40]}」",
                "",
                "好的文案 = **明确的读者对象** + **清晰的核心信息** + **恰当的语气**。推荐结构：",
                "",
                "### 推荐结构",
                "",
                "1. **开头**：一句话点明价值，抓住注意力",
                "2. **主体**：用 2~3 个论据 / 场景支撑观点",
                "3. **结尾**：给出明确的行动号召（CTA）",
                "",
                "### 示例片段",
                "",
                "> 我们花了 80% 的时间在重复沟通，却很少升级沟通的工具。",
                "> 新版本把需求、文档、任务收进同一处，让团队把精力留给真正重要的事。",
                "",
                "### 检查清单",
                "",
                "- [ ] 第一句话是否与读者相关",
                "- [ ] 是否删掉了形容词堆砌",
                "- [ ] 结尾是否有且仅有一个明确动作",
                pro_write,
                "告诉我具体主题和目标读者，可以直接产出一篇完整初稿。",
            ]
        )
    return "\n".join(
        [
            f"{search_note}## 关于「{q[:50]}」",
            "",
            "简要结论：这个问题可以从**概念、原理、实践**三个层面来理解。",
            "",
            "### 核心要点",
            "",
            f"- **是什么**：先给{q[:20] or '该问题'}一个准确的定义，划清边界",
            "- **为什么**：理解背后的运作机制与设计动机",
            "- **怎么做**：按步骤落地，并关注常见误区",
            "",
            "### 对比分析",
            "",
            "| 维度 | 方案 A | 方案 B |",
            "| --- | --- | --- |",
            "| 上手成本 | 低 | 中 |",
            "| 灵活性 | 一般 | 高 |",
            "| 适用场景 | 快速验证 | 长期维护 |",
            "",
            "### 实践建议",
            "",
            "1. 先用最小成本跑通主流程",
            "2. 记录过程中遇到的问题与解决方式",
            "3. 根据实际反馈迭代，而不是过早优化",
            pro_general,
            "如果补充一下具体使用场景，可以给出更有针对性的方案。",
        ]
    )


# ============================ 流式生成 ============================

async def _emit_text(
    text: str, event_type: str, stop: StopCheck, base_delay: float
) -> AsyncIterator[dict]:
    for piece in _pieces(text):
        if await stop():
            raise EngineAborted()
        await _sleep(base_delay + random.uniform(0, 24))
        yield {"type": event_type, "delta": piece}


async def _mock_chat(
    question: str, model: str, thinking: bool, search: bool, stop: StopCheck
) -> AsyncIterator[dict]:
    is_pro = model == MODEL_PRO
    if search:
        await _sleep(700)
        if await stop():
            raise EngineAborted()
        yield {"type": "search", "results": _build_search_results(question)}
        await _sleep(200)
    if thinking or is_pro:
        for line in _build_reasoning(question, model):
            async for ev in _emit_text(line + "\n", "reasoning", stop, 26 if is_pro else 18):
                yield ev
        await _sleep(150)
    async for ev in _emit_text(
        _build_answer(question, model, thinking, search), "message", stop, 20 if is_pro else 9
    ):
        yield ev


# ============================ 真实 DeepSeek ============================

async def _real_chat(
    question: str,
    model: str,
    thinking: bool,
    search: bool,
    history: list[dict],
    stop: StopCheck,
) -> AsyncIterator[dict]:
    if search:
        await _sleep(500)
        yield {"type": "search", "results": _build_search_results(question)}

    is_pro = model == MODEL_PRO
    payload: dict = {
        "model": MODEL_META[model]["upstream"],
        "messages": [
            {"role": "system", "content": "你是 DeepSeek，一个乐于助人、严谨专业的中文 AI 助手。"},
            *history,
        ],
        "stream": True,
        "temperature": 0.3 if is_pro else 0.7,
    }
    # flash 通过 extra body 开关思考；pro 映射 deepseek-reasoner（始终思考）
    if not is_pro:
        payload["thinking"] = {"type": "enabled" if thinking else "disabled"}

    headers = {"Authorization": f"Bearer {settings.deepseek_api_key}"}
    url = f"{settings.deepseek_base_url.rstrip('/')}/chat/completions"
    async with httpx.AsyncClient(timeout=httpx.Timeout(120.0)) as client:
        async with client.stream("POST", url, json=payload, headers=headers) as resp:
            if resp.status_code != 200:
                body = await resp.aread()
                raise RuntimeError(f"DeepSeek 上游请求失败（{resp.status_code}）：{body[:200]!r}")
            async for raw in resp.aiter_lines():
                if await stop():
                    raise EngineAborted()
                if not raw.startswith("data:"):
                    continue
                data = raw[5:].strip()
                if not data or data == "[DONE]":
                    continue
                try:
                    chunk = json.loads(data)
                    delta = chunk.get("choices", [{}])[0].get("delta", {})
                    if delta.get("reasoning_content"):
                        yield {"type": "reasoning", "delta": delta["reasoning_content"]}
                    if delta.get("content"):
                        yield {"type": "message", "delta": delta["content"]}
                except Exception:
                    continue


async def run_chat_engine(
    *,
    question: str,
    model: str,
    thinking: bool,
    search: bool,
    history: list[dict],
    stop: StopCheck,
) -> AsyncIterator[dict]:
    if settings.deepseek_api_key:
        gen = _real_chat(question, model, thinking, search, history, stop)
    else:
        gen = _mock_chat(question, model, thinking, search, stop)
    async for event in gen:
        yield event
