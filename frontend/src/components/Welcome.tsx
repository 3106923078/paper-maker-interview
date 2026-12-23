import { BulbOutlined, CodeOutlined, EditOutlined, FunctionOutlined, GlobalOutlined, ThunderboltOutlined } from '@ant-design/icons';

const SUGGESTIONS = [
  {
    icon: <CodeOutlined />,
    text: '用 Python 写一个带缓存的异步请求函数',
  },
  {
    icon: <FunctionOutlined />,
    text: '解释一下一元二次方程的求根公式',
  },
  {
    icon: <EditOutlined />,
    text: '帮我写一段产品发布文案',
  },
  {
    icon: <BulbOutlined />,
    text: '介绍一下深度学习和神经网络的区别',
  },
];

interface WelcomeProps {
  onPick: (text: string) => void;
}

export default function Welcome({ onPick }: WelcomeProps) {
  return (
    <div className="welcome">
      <div className="welcome-logo">
        <span>DS</span>
      </div>
      <h1>我是 DeepSeek，很高兴见到你！</h1>
      <p className="welcome-subtitle">可以帮你写作、编程、解答数学题，或开启深度思考与联网搜索深入探索。</p>

      <div className="welcome-features">
        <span>
          <ThunderboltOutlined /> V4 Flash 快速响应
        </span>
        <span>
          <BulbOutlined /> 深度思考
        </span>
        <span>
          <GlobalOutlined /> 联网搜索
        </span>
      </div>

      <div className="suggestion-grid">
        {SUGGESTIONS.map((item) => (
          <button key={item.text} type="button" className="suggestion-card" onClick={() => onPick(item.text)}>
            <span className="suggestion-icon">{item.icon}</span>
            <span>{item.text}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
