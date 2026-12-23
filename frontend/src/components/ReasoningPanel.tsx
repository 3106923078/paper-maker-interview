import { useEffect, useRef, useState } from 'react';
import { BulbOutlined, DownOutlined, UpOutlined } from '@ant-design/icons';

interface ReasoningPanelProps {
  reasoning: string;
  /** 是否仍处于“思考阶段”（已开始输出正文后变为 false） */
  thinking: boolean;
}

/** 深度思考折叠面板：思考时自动展开，正文开始输出后自动折叠。 */
export default function ReasoningPanel({ reasoning, thinking }: ReasoningPanelProps) {
  const [open, setOpen] = useState(thinking);
  const userToggledRef = useRef(false);

  useEffect(() => {
    if (!userToggledRef.current) {
      setOpen(thinking);
    }
  }, [thinking]);

  const toggle = () => {
    userToggledRef.current = true;
    setOpen((v) => !v);
  };

  return (
    <div className={`reasoning-panel${open ? ' open' : ''}${thinking ? ' thinking' : ''}`}>
      <button type="button" className="reasoning-header" onClick={toggle}>
        <span className="reasoning-icon">
          <BulbOutlined />
        </span>
        <span className="reasoning-label">{thinking ? '正在深度思考…' : '已深度思考'}</span>
        {thinking && <span className="reasoning-dots">···</span>}
        <span className="reasoning-arrow">{open ? <UpOutlined /> : <DownOutlined />}</span>
      </button>
      {open && (
        <div className="reasoning-body">
          <div className="reasoning-content">{reasoning}</div>
        </div>
      )}
    </div>
  );
}
